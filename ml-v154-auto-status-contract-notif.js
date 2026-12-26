(function(){
  var HOLD_MS=2*60*60*1000, busy=false;
  function g(n){try{return (0,eval)(n)}catch(_){return undefined}}
  function uid(){return String(g('currentUserId')||'')}
  function role(){return g('currentRole')}
  function arr(n){var a=g(n);return Array.isArray(a)?a:[]}
  function same(a,b){return String(a)===String(b)}
  function fmtLeft(ms){var m=Math.max(0,Math.ceil(ms/60000));return Math.floor(m/60)+' giờ '+('0'+(m%60)).slice(-2)+' phút'}

  /* ---------- 1) Trạng thái tự cập nhật ---------- */
  function activeConfirmed(shipId){return arr('matchesCache').some(function(m){return same(m.shipment_id,shipId)&&m.status==='Đã xác nhận'})}
  async function syncStatuses(){
    var u=uid(),r=role(); if(!u||r!=='owner')return;
    var changed=false;
    for(const s of arr('shipmentsCache')){
      if(!same(s.user_id,u))continue;
      var want=null;
      if(s.status==='Đang chờ'&&activeConfirmed(s.id))want='Đã ghép';
      else if(s.status==='Đã ghép'&&!activeConfirmed(s.id))want='Đang chờ';
      if(want){
        s.status=want;changed=true;
        try{await db.from('bm_shipments').update({status:want}).eq('id',s.id).eq('user_id',u)}catch(e){}
      }
    }
    paintStatuses(changed);
  }
  function paintStatuses(rerender){
    document.querySelectorAll('select[onchange*="updateShipmentStatus"]').forEach(function(sel){
      var m=(sel.getAttribute('onchange')||'').match(/updateShipmentStatus\('([^']+)'/); if(!m)return;
      var s=arr('shipmentsCache').find(function(x){return same(x.id,m[1])});
      if(s&&sel.value!==s.status&&document.activeElement!==sel)sel.value=s.status;
    });
    if(rerender){try{renderDashboardTable()}catch(_){}}
  }

  /* ---------- 2) Hợp đồng quá 2 giờ chưa đủ 2 bên xác nhận: tự hủy ---------- */
  function seenAt(id){
    var k='ml_match_seen_'+id; try{var v=Number(localStorage.getItem(k)); if(v)return v; v=Date.now(); localStorage.setItem(k,String(v)); return v}catch(_){return Date.now()}
  }
  async function contractsFor(ids){
    var out={};
    try{var r=await db.from('bm_contracts').select('*').in('match_id',ids); (r&&r.data||[]).forEach(function(c){out[String(c.match_id)]=c})}catch(_){}
    (window.mlContractsCache||[]).forEach(function(c){if(!out[String(c.match_id)])out[String(c.match_id)]=c});
    return out;
  }
  function mine(m){
    var u=uid(),r=role();
    var s=arr('shipmentsCache').find(function(x){return same(x.id,m.shipment_id)});
    var t=arr('tripsCache').find(function(x){return same(x.id,m.trip_id)});
    if(r==='owner'&&s&&same(s.user_id,u))return {s:s,t:t};
    if(r==='carrier'&&t&&same(t.user_id,u))return {s:s,t:t};
    return null;
  }
  function startOf(m,c){
    var d=(c&&c.created_at)||m.confirmed_at||m.updated_at; var t=d?Date.parse(d):NaN;
    return isNaN(t)?seenAt(m.id):t;
  }
  async function cancelStale(m,ctx){
    var now=new Date().toISOString();
    var up=await db.from('bm_matches').update({status:'Đã hủy',cancel_reason:'contract_timeout',cancel_note:'Quá 2 giờ chưa đủ hai bên xác nhận hợp đồng',cancelled_at:now}).eq('id',m.id);
    if(up&&up.error)up=await db.from('bm_matches').update({status:'Đã hủy'}).eq('id',m.id);
    if(up&&up.error){console.warn('auto cancel',up.error.message);return false}
    m.status='Đã hủy';
    try{await db.from('bm_contracts').update({status:'cancelled',updated_at:now}).eq('match_id',m.id)}catch(_){}
    var t=ctx.t,s=ctx.s;
    try{if(t){var w=Number(m.weight||0),nm=Math.max(0,Number(t.matched_weight||0)-w),rem=Math.max(0,Number(t.capacity||0)-Number(t.loaded||0)-nm);
      t.matched_weight=nm;await db.from('bm_trips').update({matched_weight:nm,status:rem>0?'Đang chờ':'Đã ghép'}).eq('id',t.id)}}catch(_){}
    try{if(s&&!activeConfirmed(s.id)){s.status='Đang chờ';await db.from('bm_shipments').update({status:'Đang chờ'}).eq('id',s.id)}}catch(_){}
    var msg=(s&&s.order_code||'Đơn hàng')+' ↔ '+(t&&t.trip_code||'Chuyến xe')+': hợp đồng quá 2 giờ chưa được hai bên xác nhận nên đã tự hủy. Vui lòng ghép lại.';
    try{if(typeof pushExpiryNotification==='function'){
      if(s)await pushExpiryNotification(s.user_id,'⏰ Hợp đồng tự hủy – cần ghép lại',msg,'contract-timeout-'+m.id+'-'+s.user_id);
      if(t&&(!s||!same(t.user_id,s.user_id)))await pushExpiryNotification(t.user_id,'⏰ Hợp đồng tự hủy – cần ghép lại',msg,'contract-timeout-'+m.id+'-'+t.user_id);
    }}catch(_){}
    return true;
  }
  async function checkContracts(){
    if(busy||!uid())return; busy=true;
    try{
      var cands=arr('matchesCache').filter(function(m){return m.status==='Đã xác nhận'&&mine(m)});
      if(!cands.length)return;
      var cs=await contractsFor(cands.map(function(m){return m.id}));
      var did=false;
      for(const m of cands){
        var c=cs[String(m.id)];
        if(c&&(c.fully_confirmed_at||String(c.status)==='confirmed'))continue;
        try{var p=typeof getPaymentForMatch==='function'?getPaymentForMatch(m.id):null; if(p&&['held','pending_admin','released'].indexOf(p.status)>-1)continue}catch(_){}
        if(Date.now()-startOf(m,c)>HOLD_MS){ if(await cancelStale(m,mine(m)))did=true; }
      }
      if(did){
        try{await loadAllData()}catch(_){}
        try{renderDashboardTable();renderAutoNotifications();updateNotificationCount()}catch(_){}
        try{alert('⏰ Có hợp đồng quá 2 giờ chưa được hai bên xác nhận nên đã tự hủy. Vui lòng ghép lại.')}catch(_){}
      }
    }catch(e){console.warn('checkContracts',e)}finally{busy=false}
  }

  /* ---------- 3) Thông báo xóa được ---------- */
  function hiddenKey(){return 'ml_hidden_notif_v1_'+uid()}
  function hidden(){try{return new Set(JSON.parse(localStorage.getItem(hiddenKey())||'[]'))}catch(_){return new Set()}}
  function saveHidden(x){try{localStorage.setItem(hiddenKey(),JSON.stringify(Array.from(x).slice(-400)))}catch(_){}}
  function keyOf(el){
    var k=el.getAttribute('data-notification-key'); if(k)return k;
    var t=(el.innerText||'').replace(/\s+/g,' ').trim().slice(0,160),h=0;
    for(var i=0;i<t.length;i++)h=(h*31+t.charCodeAt(i))|0;
    return 'txt:'+h;
  }
  function deletable(el){return !el.querySelector('.ml-request-actions')&&!/Chờ bạn xác nhận/.test(el.innerText||'')}
  async function delOne(el){
    var k=keyOf(el),h=hidden();h.add(k);saveHidden(h);
    el.style.display='none';
    try{if(typeof deleteDashboardNotification==='function'&&el.getAttribute('data-notification-key'))await deleteDashboardNotification(k)}catch(_){}
    try{updateNotificationCount()}catch(_){}
  }
  function decorate(){
    var box=document.getElementById('dashboardNotifications'); if(!box)return;
    var h=hidden(), items=Array.prototype.filter.call(box.children,function(e){return e.nodeType===1&&!e.classList.contains('mlNotifBar')&&!e.classList.contains('muted')});
    items.forEach(function(el){
      if(h.has(keyOf(el))&&deletable(el)){el.style.display='none';return}
      if(!deletable(el)||el.querySelector('.mlNotifDel'))return;
      var b=document.createElement('button');b.type='button';b.className='mlNotifDel';b.title='Xóa thông báo';b.setAttribute('aria-label','Xóa thông báo');b.textContent='✕';
      b.addEventListener('click',function(ev){ev.stopPropagation();ev.preventDefault();delOne(el)});
      el.appendChild(b);
    });
    var vis=items.filter(function(e){return e.style.display!=='none'&&deletable(e)});
    var bar=box.querySelector('.mlNotifBar');
    if(vis.length>1&&!bar){
      bar=document.createElement('div');bar.className='mlNotifBar';
      var a=document.createElement('button');a.type='button';a.className='btn ghost';a.textContent='🗑 Xóa tất cả thông báo';
      a.addEventListener('click',function(){
        if(!confirm('Xóa tất cả thông báo? (Yêu cầu đang chờ bạn xác nhận sẽ được giữ lại)'))return;
        Array.prototype.forEach.call(box.children,function(e){if(e.nodeType===1&&!e.classList.contains('mlNotifBar')&&deletable(e)&&e.style.display!=='none')delOne(e)});
        bar.remove();
      });
      bar.appendChild(a);box.insertBefore(bar,box.firstChild);
    }else if(vis.length<=1&&bar){bar.remove()}
    /* đếm ngược 2 giờ cho hợp đồng chưa đủ xác nhận */
    box.querySelectorAll('[data-notification-key^="match-confirmed"]').forEach(function(el){
      var id=(el.getAttribute('data-notification-key')||'').split(':')[1]; if(!id||el.querySelector('.mlHoldNote'))return;
      var m=arr('matchesCache').find(function(x){return same(x.id,id)}); if(!m||m.status!=='Đã xác nhận')return;
      var c=(window.mlContractsCache||[]).find(function(x){return same(x.match_id,id)});
      if(c&&(c.fully_confirmed_at||String(c.status)==='confirmed'))return;
      var left=startOf(m,c)+HOLD_MS-Date.now();
      var n=document.createElement('div');n.className='mlHoldNote';
      n.textContent=left>0?('⏳ Hợp đồng sẽ tự hủy sau '+fmtLeft(left)+' nếu hai bên chưa xác nhận.'):'⏳ Hợp đồng đã quá 2 giờ, hệ thống sẽ tự hủy và yêu cầu ghép lại.';
      el.appendChild(n);
    });
  }
  var box=document.getElementById('dashboardNotifications');
  if(box){var busyDec=false;new MutationObserver(function(){if(busyDec)return;busyDec=true;setTimeout(function(){try{decorate()}catch(_){}busyDec=false},60)}).observe(box,{childList:true});}

  /* ---------- Chạy định kỳ + sau mỗi lần tải dữ liệu ---------- */
  var oldLoad=window.loadAllData;
  if(typeof oldLoad==='function'){
    window.loadAllData=async function(){var r=await oldLoad.apply(this,arguments);setTimeout(function(){syncStatuses();checkContracts();decorate()},50);return r;};
  }
  setInterval(function(){if(document.visibilityState==='hidden')return;syncStatuses();checkContracts();paintStatuses(false);decorate()},30000);
  setTimeout(function(){syncStatuses();checkContracts();decorate()},4000);
  window.mlAutoTools={syncStatuses:syncStatuses,checkContracts:checkContracts,decorate:decorate};
})();