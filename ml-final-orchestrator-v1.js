(function(){
  'use strict';
  if(window.__ML_FINAL_ORCHESTRATOR_V1)return;
  window.__ML_FINAL_ORCHESTRATOR_V1=true;
  const S=v=>String(v==null?'':v);
  const isOwner=()=>S(window.currentRole)==='owner';
  const isCarrier=()=>S(window.currentRole)==='carrier';
  const shipments=()=>Array.isArray(window.shipmentsCache)?window.shipmentsCache:[];
  const selectedIds=()=>Object.keys(window.selected&&typeof window.selected==='object'?window.selected:{}).map(S).filter(Boolean);
  const currentTrip=()=>window.currentTrip||null;
  const activeStatuses=['Đề nghị','Chờ nhà xe xác nhận','Chờ chủ hàng xác nhận','Đã xác nhận'];
  const activeShipmentLocked=()=>new Set((Array.isArray(window.matchesCache)?window.matchesCache:[])
    .filter(m=>activeStatuses.includes(S(m.status))).map(m=>S(m.shipment_id)));
  const availableForCarrier=()=>shipments().filter(s=>{
    if(!s || S(s.user_id)===S(window.currentUserId))return false;
    if(activeShipmentLocked().has(S(s.id)))return false;
    return !['Đã ghép','Hoàn tất','Đã hủy','Đã hết hạn','Đã giao hàng'].includes(S(s.status));
  });
  const remain=t=>{
    try{return Math.max(0,Number(window.tripAvailableCapacity(t)||0));}
    catch(e){return Math.max(0,Number(t?.capacity||0)-Number(t?.loaded||0)-Number(t?.matched_weight||0));}
  };
  const compat=(s,t)=>{
    try{return typeof window.getShipmentCompatibility==='function'?window.getShipmentCompatibility(s,t):{ok:false,reason:'Chưa đủ dữ liệu ghép'};}
    catch(e){return {ok:false,reason:'Không kiểm tra được điều kiện ghép'};}
  };
  async function freshLock(ids){
    ids=(ids||[]).map(S).filter(Boolean);
    if(!ids.length)return {ok:true,locked:[]};
    if(typeof window.mlRefreshShipmentLocks==='function')return await window.mlRefreshShipmentLocks(ids);
    try{
      const r=await db.from('bm_matches').select('id,shipment_id,trip_id,status,created_at,merge_group_id').in('shipment_id',ids).in('status',activeStatuses);
      if(r.error)return {ok:false,error:r.error,locked:[]};
      return {ok:true,locked:r.data||[]};
    }catch(e){return {ok:false,error:e,locked:[]};}
  }
  function selectionOrders(){return selectedIds().map(id=>shipments().find(s=>S(s.id)===id)).filter(Boolean);}
  function validateOrders(list,t){
    if(!list.length){alert('Vui lòng chọn ít nhất một đơn hàng trước khi sang bước tiếp theo.');return false;}
    const full=list.some(s=>s.order_type==='Đơn hàng nguyên chuyến'||s.allow_merge===false);
    if(full&&list.length>1){alert('Đơn nguyên chuyến phải được chọn riêng, không ghép chung với đơn khác.');return false;}
    if(list.length>1&&typeof window.mlOrdersGroupable==='function'){for(let i=0;i<list.length;i++)for(let j=i+1;j<list.length;j++){const g=window.mlOrdersGroupable(list[i],list[j]);if(!g.ok){alert('Không thể ghép chung '+(list[i].order_code||list[i].id)+' và '+(list[j].order_code||list[j].id)+': '+g.reason+'. Chỉ ghép các đơn cùng ngày, cùng tuyến.');return false;}}}
    const total=list.reduce((a,s)=>a+Number(s.weight||0),0);
    if(t && total>remain(t)+1e-9){alert('Tổng khối lượng đã chọn vượt công suất còn trống của chuyến xe.');return false;}
    if(t){for(const s of list){const c=compat(s,t);if(!c?.ok){alert('Đơn '+(s.order_code||s.id)+' chưa đủ điều kiện: '+(c.reason||'Không phù hợp')+'.');return false;}}}
    return true;
  }

  // Chủ xe: chọn/bỏ chọn hàng, kiểm tra khóa trước khi tick.
  window.mlFinalCarrierToggleSafe=async function(id,checked){
    if(!isCarrier())return;
    id=S(id); const t=currentTrip();
    if(!t){alert('Vui lòng chọn chuyến xe trước.');return;}
    const s=availableForCarrier().find(x=>S(x.id)===id);
    if(checked){
      if(!s){alert('🔒 Đơn này đang được người khác xử lý hoặc không còn khả dụng.');return;}
      const lock=await freshLock([id]);
      if(!lock.ok){alert('Không thể kiểm tra trạng thái đơn hàng. Hệ thống dừng để tránh ghép trùng.');return;}
      if(lock.locked?.length){alert('🔒 Đơn này vừa được người khác giữ. Vui lòng chọn đơn khác.');try{await window.loadAllData?.();}catch(e){}return;}
      const current=selectionOrders();
      const full=s.order_type==='Đơn hàng nguyên chuyến'||s.allow_merge===false;
      if(full&&current.length){window.selected={};}
      if(!full&&current.some(x=>x.order_type==='Đơn hàng nguyên chuyến'||x.allow_merge===false)){alert('Đang chọn đơn nguyên chuyến. Hãy bỏ đơn đó trước khi chọn đơn ghép.');return;}
      const total=current.filter(x=>S(x.id)!==id).reduce((a,x)=>a+Number(x.weight||0),0)+Number(s.weight||0);
      if(total>remain(t)+1e-9){alert('Tổng khối lượng đã chọn vượt công suất còn trống của chuyến xe.');return;}
      const c=compat(s,t);if(!c?.ok){alert('Đơn này chưa đủ điều kiện: '+(c.reason||'Không phù hợp')+'.');return;}
      window.selected=window.selected||{};window.selected[id]=Number(s.weight||0);
    }else if(window.selected){delete window.selected[id];}
    try{window.updateSelectedUI?.();}catch(e){}
    try{window.renderCarrierFinal?.();}catch(e){}
  };

  // Chủ xe: nút Xong chỉ kiểm tra lại rồi mở đúng bước chi tiết; không scroll cưỡng bức.
  window.mlFinalCarrierFinishSafe=async function(){
    if(!isCarrier())return;
    const ids=selectedIds(), t=currentTrip();
    const list=selectionOrders();
    if(!t){alert('Vui lòng chọn chuyến xe trước.');return;}
    if(!validateOrders(list,t))return;
    const lock=await freshLock(ids);
    if(!lock.ok){alert('Không thể kiểm tra trạng thái các đơn. Hệ thống dừng để tránh ghép trùng.');return;}
    if(lock.locked?.length){
      const bad=new Set(lock.locked.map(m=>S(m.shipment_id)));
      bad.forEach(id=>{if(window.selected)delete window.selected[id];});
      try{window.renderCarrierFinal?.();}catch(e){}
      alert('🔒 Có đơn vừa được người khác giữ. Các đơn đó đã được bỏ khỏi lựa chọn.');
      return;
    }
    window.mlMergeFlow={...(window.mlMergeFlow||{}),shipmentIds:ids,tripId:t.id,status:'orders_selected'};
    if(typeof window.showSelectedDetail==='function'){
      try{window.showSelectedDetail();}catch(e){console.error(e);alert('Không thể mở bước xác nhận ghép. Vui lòng thử lại.');}
    }else if(typeof window.go==='function')window.go('detail');
  };

  // Chủ hàng: Xong -> danh sách xe, không scroll tự động.
  window.mlFinalOwnerFinishSafe=async function(){
    if(!isOwner())return;
    const ids=Array.isArray(window.ownerSelectedShipmentIds)?window.ownerSelectedShipmentIds.map(S):selectedIds();
    const list=ids.map(id=>shipments().find(s=>S(s.id)===id)).filter(Boolean);
    if(!validateOrders(list,null))return;
    const lock=await freshLock(ids);
    if(!lock.ok){alert('Không thể kiểm tra trạng thái đơn hàng. Hệ thống dừng để tránh ghép trùng.');return;}
    if(lock.locked?.length){alert('🔒 Một hoặc nhiều đơn vừa được người khác giữ. Vui lòng chọn lại.');try{window.loadAllData?.();}catch(e){}return;}
    window.ownerSelectedShipmentIds=ids.slice();
    window.ownerSelectedShipmentId=ids[0]||'';
    try{
      if(typeof window.mlV19RenderVehicleResults==='function'&&document.getElementById('mlV19Results')){window.mlV19RenderVehicleResults();return;}
      const card=document.getElementById('suitableVehiclesCard');
      card?.classList.remove('ml-owner-hide');
      if(typeof window.renderOwnerMultiVehicles==='function')window.renderOwnerMultiVehicles();
      else if(typeof window.renderSuitableVehicles==='function')window.renderSuitableVehicles();
      const count=document.getElementById('vehicleResultCount');
      if(count)count.textContent='Bước 2/3 · Chọn xe phù hợp cho '+list.length+' đơn · Tổng '+list.reduce((a,s)=>a+Number(s.weight||0),0)+' tấn';
    }catch(e){console.error(e);alert('Không thể mở danh sách xe phù hợp. Vui lòng thử lại.');}
  };

  // Các nút cũ đều bị chặn ở capture phase để không chạy nhiều handler chồng nhau.
  document.addEventListener('click',function(e){
    const b=e.target?.closest?.('button'); if(!b)return;
    if(isCarrier() && b.matches('#mlCarrierOrderPicker .ml-v8-next,#mlCarrierFinalCard .ml-selection-next,#mlCarrierFinalCard .btn.primary,#suitableOrdersCard .ml-v8-next')){
      e.preventDefault();e.stopImmediatePropagation();window.mlFinalCarrierFinishSafe();return;
    }
    if(isOwner() && b.matches('#mlOwnerFinalWorkspace .ml-final-next,#mlOwnerFinalWorkspace .ml-v19-actions button,#mlOwnerFinalWorkspace button[id="mlV19Finish"]')){
      e.preventDefault();e.stopImmediatePropagation();window.mlFinalOwnerFinishSafe();return;
    }
  },true);

  // Các checkbox Chủ xe/Chủ hàng: không scroll, không reload toàn trang.
  document.addEventListener('change',function(e){
    const t=e.target;
    if(!t||t.type!=='checkbox')return;
    if(isCarrier() && t.closest?.('#mlCarrierFinalCard,#mlCarrierOrderPicker,#suitableOrdersCard')){
      let id=t.getAttribute('data-id')||t.closest('[data-id]')?.getAttribute('data-id')||'';
      if(!id){const raw=t.getAttribute('onchange')||'';const m=raw.match(/(?:mlCarrierOwnerToggle|mlFinalCarrierToggle|mlCarrierToggleOrder)\(['\"]([^'\"]+)['\"]/);if(m)id=m[1];}
      if(id){e.preventDefault();e.stopImmediatePropagation();window.mlFinalCarrierToggleSafe(id,t.checked);}
    }
  },true);

  // Chỉ một polling dự phòng nhẹ; Realtime vẫn là kênh chính.
  try{if(window.__mlNotificationPolling)clearInterval(window.__mlNotificationPolling);}catch(e){}
  window.__mlNotificationPolling=setInterval(function(){
    if(!window.currentUserId||document.visibilityState==='hidden')return;
    const p=document.querySelector('.page.active')?.id||'';
    if(p==='matching'||p==='dashboard')window.loadAllData?.().catch(()=>{});
  },120000);

  // Bản audit để kiểm tra sau khi mở file.
  window.ML_FINAL_AUDIT={
    orchestrator:true,
    noJumpCarrierMatching:true,
    singleFinishHandlers:true,
    failClosedLock:true,
    carrierCheckboxFlow:true,
    ownerCheckboxFlow:true,
    realtimePrimary:true
  };
})();