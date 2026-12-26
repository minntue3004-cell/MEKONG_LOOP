(function(){
  'use strict';
  if(window.__ML_FINAL_CARRIER_STEP_BRIDGE)return;
  window.__ML_FINAL_CARRIER_STEP_BRIDGE=true;
  function role(){
    try{return String((typeof currentRole!=='undefined'?currentRole:'')||window.currentRole||'').toLowerCase();}
    catch(e){return String(window.currentRole||'').toLowerCase();}
  }
  function carrier(){return role()==='carrier';}
  function sel(){
    try{if(typeof selected==='object'&&selected)return selected;}catch(e){}
    return (window.selected&&typeof window.selected==='object')?window.selected:{};
  }
  function trip(){
    try{if(typeof currentTrip!=='undefined'&&currentTrip)return currentTrip;}catch(e){}
    return window.currentTrip||null;
  }
  function orders(){
    const cache=Array.isArray(window.shipmentsCache)?window.shipmentsCache:[];
    return Object.keys(sel()).map(id=>cache.find(s=>String(s.id)===String(id))).filter(Boolean);
  }
  function remain(t){
    try{if(typeof tripAvailableCapacity==='function')return Number(tripAvailableCapacity(t)||0);}catch(e){}
    return Math.max(0,Number(t?.capacity||0)-Number(t?.loaded||0)-Number(t?.matched_weight||0));
  }
  function finish(){
    if(!carrier())return;
    if(typeof window.mlGuardCarrierSelection==='function'&&window.mlGuardCarrierSelection())return;
    const t=trip(), os=orders();
    if(!t){alert('Vui lòng chọn chuyến xe trước.');return;}
    if(!os.length){alert('Vui lòng chọn ít nhất một đơn hàng trước khi sang bước tiếp theo.');return;}
    const total=os.reduce((a,s)=>a+Number(s.weight||0),0), cap=remain(t);
    if(total>cap+1e-9){alert('Tổng khối lượng các đơn đã chọn vượt công suất còn trống của chuyến xe.');return;}
    const full=os.some(s=>s.order_type==='Đơn hàng nguyên chuyến'||s.allow_merge===false);
    if(full&&os.length>1){alert('Đơn nguyên chuyến phải được chọn riêng.');return;}
    for(const s of os){
      try{
        const c=typeof getShipmentCompatibility==='function'?getShipmentCompatibility(s,t):{ok:true};
        if(!c?.ok){alert('Đơn '+(s.order_code||s.id)+' chưa đủ điều kiện: '+(c.reason||'Không phù hợp')+'.');return;}
      }catch(e){}
    }
    // Đồng bộ cả hai vùng trạng thái để các hàm cũ và mới nhìn cùng một lựa chọn.
    try{window.selected=sel();}catch(e){}
    try{window.currentTrip=t;}catch(e){}
    try{window.ownerSelectedShipmentIds=os.map(s=>String(s.id));window.ownerSelectedShipmentId=String(os[0].id);}catch(e){}
    try{window.mlMergeFlow={...(window.mlMergeFlow||{}),shipmentIds:os.map(s=>String(s.id)),tripId:t.id,vehicleId:t.vehicle_id||null,status:'orders_selected'};}catch(e){}
    // Đi thẳng sang trang chi tiết, không gọi chuỗi showSelectedDetail cũ để tránh render/scroll chồng.
    try{
      const route=(t.origin||'—')+' → '+(t.destination||'—');
      const set=(id,v)=>{const el=document.getElementById(id);if(el)el.textContent=v;};
      const first=os[0];
      set('detailVehicle',(t.vehicle_type||'Xe')+' '+(t.capacity||0)+' tấn');
      set('detailTripRoute',route+' · '+(t.departure_date||'—')+' · '+(t.departure_time||'—'));
      set('detailSelectedWeight',typeof fmt==='function'?fmt(total):total);
      set('detailReturnCapacity',typeof fmt==='function'?fmt(cap):cap);
      set('detailLoadedWeight',typeof fmt==='function'?fmt(t.loaded||0)+' tấn':String(t.loaded||0)+' tấn');
      set('detailTotalCost',typeof fmtMoney==='function'&&typeof selectedTotalCost==='function'?fmtMoney(Number(selectedTotalCost()||0))+' đ':'Đang cập nhật');
      set('detailSelectedCapacity',typeof fmt==='function'?fmt(cap):cap);
      set('detailRouteOrigin',t.origin||'—'); set('detailRouteDestination',t.destination||'—');
      set('detailRouteText','Chiều về: '+(t.destination||'—')+' → '+(t.origin||'—')+' · Thời gian dự kiến '+(t.departure_time||'—'));
      const rows=document.getElementById('detailSelectedRows');
      if(rows&&typeof routeText==='function'&&typeof esc==='function') rows.innerHTML=os.map(s=>`<tr><td>${esc(s.order_code||String(s.id).slice(0,8))}</td><td>${routeText(s.origin,s.destination)}</td><td>${typeof fmt==='function'?fmt(s.weight):s.weight} tấn</td><td>${typeof shipmentLoadingLabel==='function'?esc(shipmentLoadingLabel(s)):''}</td><td>${typeof getShipmentOwnerInfo==='function'?esc(getShipmentOwnerInfo(s).name):''}</td></tr>`).join('');
      if(typeof window.go==='function'){window.go('detail');return;}
      const detail=document.getElementById('detail'); if(detail){document.querySelectorAll('.page').forEach(p=>p.classList.remove('active'));detail.classList.add('active');}
    }catch(e){console.error('[ML final carrier bridge]',e);alert('Không thể mở bước tiếp theo. Vui lòng thử lại.');}
  }
  window.mlCarrierFinishSelection=finish;
  window.mlCarrierOwnerFinish=finish;
  window.mlFinalCarrierFinish=finish;
  function sync(){
    if(!carrier())return;
    const has=Object.keys(sel()).length>0;
    document.querySelectorAll('#mlCarrierOrderPicker .ml-v8-next,#suitableOrdersCard .ml-v8-next,#mlCarrierFinalCard .ml-selection-next,#mlCarrierFinalCard .btn.primary').forEach(b=>{b.disabled=!has;b.title=has?'':'Vui lòng tick chọn ít nhất một đơn hàng trước khi tiếp tục';});
  }
  document.addEventListener('change',e=>{if(e.target?.matches?.('#mlCarrierOrderPicker input[type="checkbox"],#suitableOrdersCard input[type="checkbox"],#mlCarrierFinalCard input[type="checkbox"]'))setTimeout(sync,0);},true);
  document.addEventListener('click',e=>{
    if(!carrier())return;
    const b=e.target?.closest?.('#mlCarrierOrderPicker .ml-v8-next,#suitableOrdersCard .ml-v8-next,#mlCarrierFinalCard .ml-selection-next');
    if(!b)return;
    e.preventDefault();e.stopImmediatePropagation();finish();
  },true);
  setTimeout(sync,200);
})();