(function(){
  'use strict';
  const $=id=>document.getElementById(id);
  const arr=()=>Array.isArray(window.shipmentsCache)?window.shipmentsCache:[];
  const trips=()=>Array.isArray(window.tripsCache)?window.tripsCache:[];
  const uid=()=>String(window.currentUserId||'');
  const escV=v=>typeof window.esc==='function'?window.esc(v):String(v??'');
  const fmtV=v=>typeof window.fmt==='function'?window.fmt(v):Number(v||0).toLocaleString('vi-VN');
  const moneyV=v=>typeof window.fmtMoney==='function'?window.fmtMoney(v)+' đ':Number(v||0).toLocaleString('vi-VN')+' đ';

  function carrier(){return String(window.currentRole||'')==='carrier';}
  function owner(){return String(window.currentRole||'')==='owner';}
  function selectedIds(){return Object.keys(window.selected||{}).map(String);}
  function current(){return window.currentTrip||null;}
  function remain(t){
    try{return Number(window.tripAvailableCapacity(t)||0);}catch(e){return Math.max(0,Number(t?.capacity||0)-Number(t?.loaded||0)-Number(t?.matched_weight||0));}
  }
  function openOrders(){
    return arr().filter(s=>s && Number(s.weight||0)>0 && String(s.user_id||'')!==uid() && !['Đã ghép','Hoàn tất','Đã hủy','Đã hết hạn','Đã giao hàng'].includes(String(s.status||'')));
  }
  /* Phí nền tảng 2,5% trừ vào cước Chủ xe nhận */
  function cFee(tr){return typeof window.mlCarrierPlatformFee==='function'?window.mlCarrierPlatformFee(tr):Math.round(Math.max(0,Number(tr||0))*0.025/10000)*10000;}
  function cNet(tr){tr=Math.max(0,Number(tr||0));return Math.max(0,tr-cFee(tr));}
  function quote(s,t){
    if(!s||!t)return {total:0,transport:0,commission:0,loading:0,distance:0,rate:0,method:''};
    try{
      // Hai phía dùng cùng một engine chi phí để số tiền Chủ hàng trả và
      // chi phí phía Chủ xe nhìn thấy luôn lấy từ cùng một nguồn dữ liệu.
      if(typeof window.costBreakdownByWeight==='function'){
        const c=window.costBreakdownByWeight(s,t,Number(s.weight||0));
        if(c && Number(c.total||0)>0)return c;
      }
      const p=typeof window.mlPricing==='function'?window.mlPricing(t):{method:'per_km',value:Number(t.base_cost||0)};
      const d=typeof window.routeDistanceKm==='function'?Number(window.routeDistanceKm(t.origin||s.origin,t.destination||s.destination)||0):0;
      const w=Number(s.weight||0);
      const vol=typeof window.readCargoDims==='function'&&typeof window.volumeOfDims==='function'?Number(window.volumeOfDims(window.readCargoDims(s))||0):0;
      let transport=0;
      if(Number(p.value||0)>0){
        if(p.method==='per_km')transport=Number(p.value||0)*d;
        else if(p.method==='per_ton')transport=Number(p.value||0)*w;
        else if(p.method==='per_m3')transport=Number(p.value||0)*vol;
        else transport=Number(p.value||0);
      }
      // Khi chuyến chưa có cước hợp lệ, dùng cùng giá tham chiếu nội bộ
      // với phía Chủ hàng, thay vì để hai bên tự tính khác nhau.
      if(transport<=0 && typeof window.mlPlatformSharedFare==='function'){
        transport=Number(window.mlPlatformSharedFare(t.origin,t.destination,t.vehicle_type,Number(s.weight||0),Math.max(.5,Number(t.capacity||0)-Number(t.loaded||0)))||0);
      }
      transport=Math.round(Math.max(0,transport)/1000)*1000;
      const commission=Math.round(transport*0.025/1000)*1000;
      const loading=(typeof window.handlingFeeForShipment==='function')?Number(window.handlingFeeForShipment(s)||0):0;
      return {total:transport+commission+loading,transport,commission,loading,distance:d,rate:Number(p.value||0),method:p.method||'per_km'};
    }catch(e){return {total:0,transport:0,commission:0,loading:0,distance:0,rate:0,method:''};}
  }

  function compatible(s,t){
    try{return typeof window.getShipmentCompatibility==='function'?window.getShipmentCompatibility(s,t):{ok:false,reason:'Chưa đủ dữ liệu'};}
    catch(e){return {ok:false,reason:'Chưa đủ dữ liệu'};}
  }
  function score(s,t){
    try{return typeof window.matchScore==='function'?Number(window.matchScore(s,t)||0):0;}catch(e){return 0;}
  }

  function removeOwnerWorkspace(){
    ['mlOwnerFinalWorkspace','mlOwnerOrderPicker','mlFinalOwnerPicker','mlV19OwnerWorkspace'].forEach(id=>$(id)?.remove());
    document.querySelectorAll('#matching .ml-owner-v19').forEach(x=>x.classList.remove('ml-owner-v19'));
  }

  function applyRoleVisibility(){
    if(!window.currentRole)return;
    document.body.classList.toggle('ml-final-carrier-role',carrier());
    document.body.classList.toggle('ml-final-owner-role',owner());
    if(carrier()){
      removeOwnerWorkspace();
      $('matchingTitle')?.replaceChildren(document.createTextNode('📦 Tìm hàng phù hợp'));
      const sub=$('matchingSubtitle');if(sub)sub.textContent='Chọn chuyến xe của bạn để xem các đơn hàng phù hợp. Cước phí được tính theo đúng phương thức báo giá của chuyến xe.';
      ensureCarrierCard();
      renderCarrierCard();
    }else if(owner()){
      const card=$('mlCarrierFinalCard');if(card)card.remove();
      // Luồng Chủ hàng cũ/đang dùng được giữ nguyên.
    }else{
      const card=$('mlCarrierFinalCard');if(card)card.remove();
    }
  }

  function ensureCarrierCard(){
    if(!carrier())return null;
    const matching=$('matching');if(!matching)return null;
    let card=$('mlCarrierFinalCard');
    if(!card){
      card=document.createElement('div');card.id='mlCarrierFinalCard';card.className='ml-carrier-final-card';
      const panel=$('carrierMatchingPanel');
      (panel||matching.querySelector('.sectionTitle'))?.insertAdjacentElement('afterend',card);
    }
    return card;
  }

  function renderCarrierCard(){
    if(!carrier())return;
    const card=ensureCarrierCard();if(!card)return;
    const t=current();
    if(!t){
      card.innerHTML='<div class="ml-carrier-final-head"><div><span class="badge">📦 CHỦ XE / NHÀ VẬN TẢI</span><h3>Tìm đơn hàng phù hợp</h3><div class="ml-carrier-final-note">Chọn chuyến xe của bạn ở phía trên. Hệ thống sẽ tự kiểm tra tuyến, ngày/giờ, tải trọng, loại xe và điều kiện ghép.</div></div></div><div class="ml-carrier-final-empty" style="margin-top:12px">🚛 Hãy chọn một chuyến xe để bắt đầu tìm hàng.</div>';
      return;
    }
    const candidates=openOrders().map(s=>{
      const c=compatible(s,t); const q=quote(s,t); return {s,c,q,score:score(s,t)};
    }).filter(x=>x.c?.ok && Number(x.s.weight||0)<=remain(t)+1e-9)
      .sort((a,b)=>b.score-a.score || Number(a.q.total||Infinity)-Number(b.q.total||Infinity));
    const ids=new Set(selectedIds());
    const totalWeight=[...ids].reduce((sum,id)=>sum+Number(arr().find(s=>String(s.id)===id)?.weight||0),0);
    const totalCustomer=[...ids].reduce((sum,id)=>{const s=arr().find(x=>String(x.id)===id);return sum+(s?quote(s,t).total:0)},0);
    const totalCarrier=[...ids].reduce((sum,id)=>{const s=arr().find(x=>String(x.id)===id);return sum+(s?cNet(quote(s,t).transport):0)},0);
    const remainNow=remain(t);
    const selectedText=[...ids].map(id=>arr().find(s=>String(s.id)===id)?.order_code||('DH-'+id.slice(0,6).toUpperCase())).join(' + ')||'Chưa chọn đơn';
    card.innerHTML=`
      <div class="ml-carrier-final-head">
        <div><span class="badge">📦 CHỦ XE / NHÀ VẬN TẢI</span><h3>Đơn hàng phù hợp với chuyến xe</h3>
          <div class="ml-carrier-final-note"><b>${escV(t.trip_code||'Chuyến xe')}</b> · ${escV(t.origin||'—')} → ${escV(t.destination||'—')} · còn <b>${fmtV(remainNow)} tấn</b>.</div>
          <div class="ml-carrier-final-note">Cước bên dưới dùng cùng thuật toán giá hiện tại: theo phương thức báo giá của chuyến xe + phí nền tảng 2,5% (Chủ hàng trả thêm; Chủ xe bị trừ 2,5% riêng) + phí xếp hàng nếu có.</div>
        </div>
        <span class="matchTag merge">🤖 Hệ thống đã lọc</span>
      </div>
      ${candidates.length?`<div class="ml-carrier-final-list">${candidates.slice(0,20).map(x=>{
        const s=x.s,q=x.q,id=String(s.id),checked=ids.has(id),full=s.order_type==='Đơn hàng nguyên chuyến'||s.allow_merge===false;
        const costText=q.total>0?moneyV(q.total):'Chưa có cước chuyến';
        const carrierText=q.transport>0?moneyV(cNet(q.transport)):'—';
        return `<label class="ml-carrier-final-order ${checked?'selected':''}">
          <input type="checkbox" ${checked?'checked':''} onchange="window.mlFinalCarrierToggle('${escV(id)}',this.checked)">
          <div class="ml-carrier-final-main"><div class="ml-carrier-final-top"><div><b>${escV(s.order_code||('DH-'+id.slice(0,6).toUpperCase()))}</b><div class="small muted">${escV(s.origin||'—')} → ${escV(s.destination||'—')}</div></div><span class="matchTag ${full?'full':'merge'}">${full?'🚛 Nguyên chuyến':'🤝 Cần ghép'}</span></div>
          <div class="ml-carrier-final-meta"><span>📅 ${escV(s.departure_date||'—')}</span><span>🕐 ${escV(s.departure_time||'—')}</span><span>⚖️ ${fmtV(s.weight)} tấn</span><span>🎯 ${Math.min(100,Math.round(x.score))}% phù hợp</span></div>
          <div class="ml-carrier-final-cost"><span>💰 Chủ hàng dự kiến trả: <b class="customer">${costText}</b></span><span>🚚 Chủ xe thực nhận (sau phí 2,5%): <b class="carrier">${carrierText}</b></span>${q.commission?`<span>🌐 Phí nền tảng 2,5% mỗi bên: Chủ hàng +<b>${moneyV(q.commission)}</b> · Chủ xe −<b>${moneyV(cFee(q.transport))}</b></span>`:''}</div>
          ${q.total<=0?'<div class="ml-carrier-final-warning">⚠️ Chuyến xe chưa có mức cước hợp lệ nên hệ thống không tự hiển thị 0 đ. Hãy kiểm tra lại giá cước của chuyến.</div>':''}
          </div></label>`;
      }).join('')}</div>`:'<div class="ml-carrier-final-empty" style="margin-top:12px">🔎 Chưa có đơn nào đủ điều kiện với chuyến xe này.</div>'}
      <div class="ml-carrier-final-summary"><div><b>Đã chọn:</b> ${escV(selectedText)}<br><span class="small muted">Tổng ${fmtV(totalWeight)} / ${fmtV(remainNow)} tấn</span></div><div><span class="small muted">Chủ xe thực nhận (sau phí 2,5%)</span><br><strong>${moneyV(totalCarrier)}</strong> · <span class="small muted">Khách hàng dự kiến trả</span> <strong>${moneyV(totalCustomer)}</strong></div><button type="button" class="btn primary" onclick="window.mlFinalCarrierFinish()">✓ Xong – tiếp tục</button></div>`;
  }

  window.mlFinalCarrierToggle=function(id,checked){
    if(!carrier())return;
    const s=arr().find(x=>String(x.id)===String(id)),t=current();if(!s||!t)return;
    if(checked){
      const c=compatible(s,t);if(!c?.ok){alert('Đơn này chưa phù hợp: '+(c.reason||'Không đủ điều kiện')+'.');renderCarrierCard();return;}
      const total=selectedIds().reduce((sum,k)=>sum+Number(arr().find(x=>String(x.id)===k)?.weight||0),0)+Number(s.weight||0);
      if(total>remain(t)+1e-9){alert('Tổng khối lượng các đơn đã chọn vượt công suất còn trống của chuyến xe.');renderCarrierCard();return;}
      window.selected=window.selected||{};window.selected[String(id)]=Number(s.weight||0);
    }else if(window.selected){delete window.selected[String(id)];}
    if(typeof window.updateSelectedUI==='function')window.updateSelectedUI();
    renderCarrierCard();
  };

  window.mlFinalCarrierFinish=function(){
    if(!carrier())return;
    if(!selectedIds().length){alert('Vui lòng chọn ít nhất một đơn hàng.');return;}
    if(typeof window.showSelectedDetail==='function')window.showSelectedDetail();
  };

  function hook(){
    applyRoleVisibility();
    const oldSelect=window.selectMatchingTrip;
    if(typeof oldSelect==='function'&&!window.__mlFinalRoleSelect){
      window.__mlFinalRoleSelect=true;
      window.selectMatchingTrip=function(id){const r=oldSelect.apply(this,arguments);setTimeout(()=>{applyRoleVisibility();renderCarrierCard();},60);return r;};
    }
    const oldLoad=window.loadMatching;
    if(typeof oldLoad==='function'&&!window.__mlFinalRoleLoad){
      window.__mlFinalRoleLoad=true;
      window.loadMatching=async function(){const r=await oldLoad.apply(this,arguments);setTimeout(()=>{applyRoleVisibility();renderCarrierCard();},80);return r;};
    }
  }
  function boot(){
    hook();
    if(typeof window.getCurrentRole==='function'){
      Promise.resolve(window.getCurrentRole()).then(r=>{if(r)window.applyRoleUI?.(r);applyRoleVisibility();renderCarrierCard();}).catch(()=>{});
    }
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>setTimeout(boot,250),{once:true});else setTimeout(boot,250);
  window.addEventListener('load',()=>setTimeout(boot,400),{once:true});
  // Không render lại mỗi 1.5 giây; chỉ cập nhật khi có sự kiện hoặc người dùng thao tác.
})();
