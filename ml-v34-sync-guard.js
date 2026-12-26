(function(){
  'use strict';
  if(window.__mlV34SyncGuard)return; window.__mlV34SyncGuard=true;
  const $=id=>document.getElementById(id);
  const role=()=>{try{return String((typeof currentRole!=='undefined'?currentRole:window.currentRole)||'').toLowerCase();}catch(e){return '';}};
  const uid=()=>{try{return String((typeof currentUserId!=='undefined'?currentUserId:'')||'');}catch(e){return '';}};
  const TERMINAL=['Đã ghép','Hoàn tất','Đã giao','Đã hủy','Đã hết hạn'];
  const shipments=()=>{try{return Array.isArray(shipmentsCache)?shipmentsCache:[];}catch(e){return [];}};
  const tripsList=()=>{try{return Array.isArray(tripsCache)?tripsCache:[];}catch(e){return [];}};
  const avail=s=>!!s&&!TERMINAL.includes(String(s.status||''))&&!(typeof shipmentHasActiveMatch==='function'&&shipmentHasActiveMatch(s.id));
  window.mlOrderAvailable=avail;
  const held=id=>typeof window.mlHeldByOther==='function'&&window.mlHeldByOther(id);
  // Với chủ xe: đơn đang được chủ xe khác tick chọn cũng coi như không còn khả dụng.
  const availMe=s=>avail(s)&&!(role()==='carrier'&&held(s.id));
  const onMatching=()=>!!$('matching')&&$('matching').classList.contains('active');

  const css=document.createElement('style');css.id='ml-v34-css';
  css.textContent='.ml-auto-next{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-top:10px;padding:10px 12px;border:1px solid #cfe0ff;border-radius:10px;background:#f4f8ff;font-size:13px}'+
    '.ml-auto-next .btn{white-space:nowrap}.ml-auto-next .btn:disabled{opacity:.55;cursor:not-allowed}'+
    '@media(max-width:760px){.ml-auto-next{flex-direction:column;align-items:stretch}}'+
    '.ml-v34-toast{position:fixed;left:50%;bottom:22px;transform:translateX(-50%);max-width:92vw;padding:10px 16px;border-radius:10px;background:#1f2937;color:#fff;font-size:13px;z-index:99999;box-shadow:0 6px 20px rgba(0,0,0,.25)}';
  document.head.appendChild(css);
  let toastT=0;
  function toast(msg){
    let el=$('mlV34Toast'); if(!el){el=document.createElement('div');el.id='mlV34Toast';el.className='ml-v34-toast';document.body.appendChild(el);}
    el.textContent=msg;el.style.display='block';clearTimeout(toastT);toastT=setTimeout(()=>{el.style.display='none';},5000);
  }

  // Bỏ khỏi lựa chọn những đơn vừa bị khóa/ghép bởi bên khác. Trả về số đơn bị bỏ.
  function prune(){
    let n=0;
    try{
      if(role()==='carrier'&&typeof selected==='object'&&selected){
        Object.keys(selected).forEach(id=>{const s=shipments().find(x=>String(x.id)===String(id));if(!s||!availMe(s)){delete selected[id];n++;}});
      }
      if(role()==='owner'&&Array.isArray(window.ownerSelectedShipmentIds)){
        const keep=window.ownerSelectedShipmentIds.filter(id=>avail(shipments().find(x=>String(x.id)===String(id))));
        n=window.ownerSelectedShipmentIds.length-keep.length;
        if(n){window.ownerSelectedShipmentIds=keep;try{ownerSelectedShipmentId=keep[0]||'';}catch(e){}}
      }
    }catch(e){console.warn('v34 prune',e);}
    return n;
  }

  // Chữ ký trạng thái: chỉ render lại khi danh sách đơn/chuyến thật sự đổi -> hết giật do render thừa.
  function signature(){
    try{
      const r=role();
      if(r==='carrier'){
        const t=typeof currentTrip!=='undefined'?currentTrip:null;
        const rem=t&&typeof tripAvailableCapacity==='function'?tripAvailableCapacity(t):0;
        return 'c|'+(t?.id||'')+'|'+rem+'|'+shipments().filter(s=>availMe(s)&&String(s.user_id||'')!==uid()).map(s=>s.id).sort().join(',');
      }
      if(r==='owner'){
        return 'o|'+shipments().filter(s=>String(s.user_id||'')===uid()&&avail(s)).map(s=>s.id).sort().join(',')+'|'+
          tripsList().filter(t=>String(t.user_id||'')!==uid()).map(t=>{let m=0;try{m=tripAvailableCapacity(t);}catch(e){}return m>0?t.id+':'+m:'';}).filter(Boolean).sort().join(',');
      }
    }catch(e){}
    return '';
  }
  let lastSig='';
  function rerender(){
    const r=role();
    try{
      if(r==='carrier'){
        if(window.__mlCarrierUserPicking)return;
        if(typeof updateSelectedUI==='function')updateSelectedUI();
        if(typeof window.renderCarrierFinal==='function')window.renderCarrierFinal();
      }else if(r==='owner'){
        if(typeof window.renderSuitableVehicles==='function')window.renderSuitableVehicles();
      }
    }catch(e){console.warn('v34 rerender',e);}
  }
  function sync(force){
    const r=role(); if(r!=='carrier'&&r!=='owner')return;
    const removed=prune();
    if(removed)toast(removed===1?'1 đơn bạn đang chọn đang được bên khác chọn/ghép nên đã bị bỏ khỏi lựa chọn của bạn.':removed+' đơn bạn đang chọn đang được bên khác chọn/ghép nên đã bị bỏ khỏi lựa chọn của bạn.');
    const sig=signature();
    if(!force&&!removed&&sig===lastSig)return;
    lastSig=sig;
    if(onMatching())rerender();
  }
  window.mlSyncAfterLock=sync;

  // Sau mỗi lần tải dữ liệu (realtime / 60s / thao tác): đồng bộ cả hai vai trò từ cùng một nguồn.
  const oldLoad=window.loadAllData;
  if(typeof oldLoad==='function'&&!window.__ML_V34_LOAD){
    window.__ML_V34_LOAD=true;
    window.loadAllData=async function(){
      const r=await oldLoad.apply(this,arguments);
      window.__mlLastLoadAt=Date.now();
      try{sync(false);}catch(e){console.warn('v34 sync',e);}
      return r;
    };
  }
  // Khi mở trang ghép: lần render đầu luôn chạy.
  const oldGo=window.go;
  if(typeof oldGo==='function'&&!window.__ML_V34_GO){
    window.__ML_V34_GO=true;
    window.go=function(page){const r=oldGo.apply(this,arguments);if(page==='matching')lastSig='';return r;};
  }

  // Chặn "Tiếp tục" nếu có đơn đã bị khóa (kiểm tra cache, đồng bộ). Trả true = đã chặn.
  window.mlGuardCarrierSelection=function(){
    try{
      if(typeof selected!=='object'||!selected)return false;
      const bad=Object.keys(selected).filter(id=>!availMe(shipments().find(x=>String(x.id)===String(id))));
      if(!bad.length)return false;
      const names=bad.map(id=>{const s=shipments().find(x=>String(x.id)===String(id));return s?.order_code||('DH-'+String(id).slice(0,6).toUpperCase());});
      bad.forEach(id=>delete selected[id]);
      alert('🔒 Đơn '+names.join(', ')+' đang được xe khác chọn hoặc ghép nên đã được bỏ khỏi lựa chọn. Vui lòng chọn đơn khác.');
      sync(true);
      return true;
    }catch(e){return false;}
  };

  // Kiểm tra lại trên server ngay sau khi tick: tránh hai xe cùng giữ một đơn trong vài giây trễ của realtime.
  window.mlVerifyPicked=async function(id){
    try{
      if(typeof window.mlRefreshShipmentLocks!=='function')return;
      const r=await window.mlRefreshShipmentLocks([String(id)]);
      if(r&&r.ok&&Array.isArray(r.locked)&&r.locked.length){
        if(typeof selected==='object'&&selected)delete selected[String(id)];
        toast('🔒 Đơn vừa được xe khác giữ để ghép, đã bỏ khỏi lựa chọn.');
        try{if(typeof loadAllData==='function')await loadAllData();}catch(e){}
        sync(true);
      }
    }catch(e){console.warn('v34 verify',e);}
  };

  // ===== Giữ chỗ tạm thời: đơn đang được chủ xe khác tick chọn thì ẩn / khóa với người còn lại =====
  // Dùng Supabase Realtime Presence: không cần bảng mới; đóng tab/mất mạng thì giữ chỗ tự biến mất.
  const HOLD_STALE_MS=180000;                       // không còn heartbeat > 3 phút thì bỏ qua
  const myKey='c-'+Math.random().toString(36).slice(2,10);
  const myTs={}; const seen={}; let holds={}, beat=0, chan=null, ready=false, lastPub='';
  const mySel=()=>{ if(role()!=='carrier')return []; try{return Object.keys(selected||{}).map(String);}catch(e){return [];} };
  const iWin=(id,h)=>myTs[id]!==undefined&&(myTs[id]<h.ts||(myTs[id]===h.ts&&myKey<h.key));

  window.mlHeldByOther=function(id){
    const h=holds[String(id)];
    if(!h)return false;
    return !iWin(String(id),h);      // nếu mình tick trước thì mình giữ, người kia mới là người bị loại
  };

  function publish(force){
    if(!chan||!ready)return;
    const ids=mySel();
    ids.forEach(id=>{if(myTs[id]===undefined)myTs[id]=Date.now();});
    Object.keys(myTs).forEach(id=>{if(!ids.includes(id))delete myTs[id];});
    const sig=ids.slice().sort().join(',');
    if(!force&&sig===lastPub)return;
    lastPub=sig; beat++;
    try{
      if(ids.length)chan.track({uid:uid(),ids:ids.map(id=>[id,myTs[id]]),beat:beat});
      else chan.untrack();
    }catch(e){console.warn('v34 hold publish',e);}
  }
  window.mlPublishHold=publish;

  function recompute(){
    let st={}; try{st=chan.presenceState()||{};}catch(e){return;}
    const now=Date.now(), next={};
    Object.keys(st).forEach(k=>{
      if(k===myKey)return;
      const metas=st[k]||[]; const m=metas[metas.length-1];
      if(!m||!Array.isArray(m.ids))return;
      if(!seen[k]||seen[k].beat!==m.beat)seen[k]={beat:m.beat,at:now};
      if(now-seen[k].at>HOLD_STALE_MS)return;
      if(m.uid&&m.uid===uid())return;               // cùng tài khoản mở nhiều tab: không tự khóa nhau
      m.ids.forEach(p=>{
        const id=String(p[0]),ts=Number(p[1])||0,cur=next[id];
        if(!cur||ts<cur.ts||(ts===cur.ts&&k<cur.key))next[id]={key:k,ts:ts};
      });
    });
    holds=next;
    // Hai người tick gần như cùng lúc: ai tick sau (ts lớn hơn) bị loại, cả hai máy cùng kết luận như nhau.
    const lost=mySel().filter(id=>holds[id]&&!iWin(id,holds[id]));
    if(lost.length){
      try{lost.forEach(id=>{delete selected[id];});}catch(e){}
      publish(false);
    }
    sync(!!lost.length);
  }

  function startHolds(){
    if(chan||typeof db==='undefined'||!db||!db.channel)return;
    try{
      chan=db.channel('ml-order-holds',{config:{presence:{key:myKey}}});
      chan.on('presence',{event:'sync'},recompute).subscribe(status=>{if(status==='SUBSCRIBED'){ready=true;publish(true);}});
    }catch(e){console.warn('v34 holds start',e);chan=null;}
  }
  setTimeout(startHolds,800);
  setInterval(()=>publish(false),1500);                                  // bắt mọi thay đổi lựa chọn, kể cả từ code cũ
  setInterval(()=>{if(mySel().length)publish(true);},45000);             // heartbeat
  setInterval(()=>{if(chan&&ready)recompute();},30000);                  // dọn giữ chỗ quá hạn
  window.addEventListener('pagehide',()=>{try{chan&&chan.untrack();}catch(e){}});
})();