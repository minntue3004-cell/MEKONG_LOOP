(function(){
  'use strict';
  function roleNow(){ try{return String((typeof currentRole!=='undefined'?currentRole:'') || window.currentRole || '').toLowerCase();}catch(e){return String(window.currentRole||'').toLowerCase();} }
  function isCarrier(){ return roleNow()==='carrier'; }
  function getSelected(){ try{ if(typeof selected==='object' && selected) return selected; }catch(e){} return (typeof window.selected==='object' && window.selected) ? window.selected : {}; }
  function getTrip(){ try{ if(typeof currentTrip!=='undefined' && currentTrip) return currentTrip; }catch(e){} return window.currentTrip || null; }
  function getOrders(){
    const ids=Object.keys(getSelected());
    let cache=[];
    try{ cache=(typeof shipmentsCache!=='undefined' && Array.isArray(shipmentsCache))?shipmentsCache:(Array.isArray(window.shipmentsCache)?window.shipmentsCache:[]); }catch(e){ cache=Array.isArray(window.shipmentsCache)?window.shipmentsCache:[]; }
    return ids.map(id=>cache.find(s=>String(s.id)===String(id))).filter(Boolean);
  }
  function finish(){
    if(!isCarrier()) return;
    if(typeof window.mlGuardCarrierSelection==='function'&&window.mlGuardCarrierSelection())return;
    const selected=getSelected(), ids=Object.keys(selected);
    if(!ids.length){ alert('Vui lòng chọn ít nhất một đơn hàng trước khi sang bước tiếp theo.'); return; }
    const trip=getTrip();
    if(!trip){ alert('Vui lòng chọn chuyến xe trước.'); return; }
    const orders=getOrders();
    if(!orders.length){ alert('Không tìm thấy đơn hàng đã chọn. Vui lòng chọn lại đơn.'); return; }
    const total=orders.reduce((sum,s)=>sum+Number(s.weight||0),0);
    let remain=0;
    try{ remain=typeof window.tripAvailableCapacity==='function' ? Number(window.tripAvailableCapacity(trip)||0) : Math.max(0,Number(trip.capacity||0)-Number(trip.loaded||0)-Number(trip.matched_weight||0)); }
    catch(e){ remain=Math.max(0,Number(trip.capacity||0)-Number(trip.loaded||0)-Number(trip.matched_weight||0)); }
    if(total>remain+1e-9){ alert('Tổng khối lượng các đơn đã chọn vượt công suất còn trống của chuyến xe.'); return; }
    for(const s of orders){
      try{
        const c=typeof window.getShipmentCompatibility==='function' ? window.getShipmentCompatibility(s,trip) : {ok:true};
        if(!c?.ok){ alert('Đơn '+(s.order_code||s.id)+' chưa phù hợp: '+(c.reason||'Không đủ điều kiện ghép')+'.'); return; }
      }catch(e){}
    }
    window.currentTrip=trip;
    window.selected=selected;
    window.ownerSelectedShipmentIds=ids;
    window.ownerSelectedShipmentId=ids[0];
    try{ window.mlMergeFlow={shipmentIds:ids,tripId:trip.id,vehicleId:trip.vehicle_id||null,status:'trip_selected',groupId:null}; }catch(e){}

    // Không gọi chuỗi showSelectedDetail cũ vì file có nhiều lớp patch chi phí/render.
    // Dùng luồng chi tiết nhẹ, chỉ dựng dữ liệu cần thiết rồi chuyển trang một lần.
    try{
      const firstShipment=orders[0];
      const route=(trip.origin||'—')+' → '+(trip.destination||'—');
      const totalCost=(typeof window.selectedTotalCost==='function') ? Number(window.selectedTotalCost()||0) : 0;
      const bd=(typeof window.scoreBreakdownForShipment==='function') ? window.scoreBreakdownForShipment(firstShipment,trip) : {route:0,capacity:0,time:0,vehicle:0,loading:0,overall:0,eligible:true,reason:''};
      const set=(id,v)=>{const el=document.getElementById(id);if(el)el.textContent=v;};
      window.pendingMatchSummary={orderCodes:orders.map(x=>x.order_code||String(x.id).slice(0,8)).join(', '),route,weight:total,cost:totalCost};
      set('detailVehicle',(trip.vehicle_type||'Xe')+' '+fmt(trip.capacity)+' tấn');
      set('detailTripRoute',route+' · '+(trip.departure_date||'—')+' · '+(trip.departure_time||'—'));
      const loaded=Number(trip.loaded||0)+Number(trip.matched_weight||0);
      const prog=document.getElementById('detailTripProgress'); if(prog)prog.style.width=(trip.capacity?Math.min(100,loaded/Number(trip.capacity)*100):0)+'%';
      set('detailLoadedWeight',fmt(trip.loaded||0)+' tấn'); set('detailReturnCapacity',fmt(remain)+' tấn');
      const support=typeof window.tripLoadingSupport==='function'?window.tripLoadingSupport(trip):'—';
      const supportEl=document.getElementById('detailLoadingSupport'); if(supportEl){supportEl.textContent=support;supportEl.className=support==='Có'?'supportYes':'supportNo';}
      set('detailTotalCost',fmtMoney(totalCost)+' đ'); set('detailSelectedWeight',fmt(total)); set('detailSelectedCapacity',fmt(remain));
      set('detailUtilization','Công suất sử dụng '+(remain?Math.round(total/remain*100):0)+'%'); set('detailOrdersCost',fmtMoney(totalCost)+' đ');
      set('detailRouteOrigin',trip.origin||'—'); set('detailRouteDestination',trip.destination||'—');
      set('detailRouteText','Chiều về: '+(trip.destination||'—')+' → '+(trip.origin||'—')+' · Thời gian dự kiến '+(trip.departure_time||'—'));
      set('detailRouteScore',(bd.route||0)+' điểm'); set('detailCapacityScore',(bd.capacity||0)+' điểm'); set('detailTimeScore',(bd.time||0)+' điểm'); set('detailVehicleScore',(bd.vehicle||0)+' điểm'); set('detailLoadingScore',(bd.loading||0)+' điểm'); set('detailOverallScore',bd.overall||0);
      const en=document.getElementById('detailEligibilityNote'); if(en)en.innerHTML='✅ <b>Đủ điều kiện ghép.</b> Trọng số: tuyến/chiều <b>30</b> · tải trọng <b>25</b> · thời gian <b>20</b> · loại xe <b>15</b> · xếp hàng <b>10</b>.';
      const cb=document.getElementById('detailCostBreakdown'); if(cb){
        let c=null; try{c=typeof window.costBreakdownByWeight==='function'?window.costBreakdownByWeight(firstShipment,trip,Number(firstShipment.weight||0)):null;}catch(e){}
        cb.innerHTML=c?`<b>Chi phí tham khảo</b><br>Quãng đường ước tính: <b>${fmt(c.distance)} km</b><br>Phí vận chuyển: <b>${fmtMoney(c.transport)} đ</b><br>Phí nền tảng: <b>${fmtMoney(c.commission)} đ</b><br>Phụ phí xếp hàng: <b>${fmtMoney(c.loading)} đ</b>${c.dirLabel?`<br>Chiều: <b>${c.dirLabel}</b>`:''}${c.fullNote?`<br><b style="color:#b45309">${c.fullNote}</b>`:''}`:'<b>Chi phí tham khảo</b><br><span class="muted">Đang cập nhật chi phí.</span>';
      }
      const detailRows=document.getElementById('detailSelectedRows'); if(detailRows)detailRows.innerHTML=orders.map(x=>`<tr><td>${esc(x?.order_code||String(x.id).slice(0,8))}</td><td>${routeText(x?.origin,x?.destination)}</td><td>${fmt(x?.weight)} tấn</td><td>${esc(shipmentLoadingLabel(x))}</td><td>${esc(getShipmentOwnerInfo(x).name)}</td></tr>`).join('');
      if(typeof window.go==='function')window.go('detail');
      return;
    }catch(err){ console.warn('[ML] clean detail fallback:',err); }

    try{
      const route=(trip.origin||'—')+' → '+(trip.destination||'—');
      const set=(id,v)=>{const el=document.getElementById(id);if(el)el.textContent=v;};
      set('detailVehicle',(trip.vehicle_type||'Xe')+' '+(trip.capacity||0)+' tấn');
      set('detailTripRoute',route+' · '+(trip.departure_date||'—')+' · '+(trip.departure_time||'—'));
      set('detailSelectedWeight',total);
      set('detailReturnCapacity',remain);
      set('detailTripProgress','');
      if(typeof window.go==='function') window.go('detail');
    }catch(e){ console.error('[ML] carrier finish fallback:',e); alert('Không thể mở bước tiếp theo. Vui lòng thử lại.'); }
  }
  // Override the final public handler after all older wrappers have loaded.
  window.mlCarrierFinishSelection=finish;
  // Also catch the visible button directly, so older inline handlers cannot block it.
  document.addEventListener('click',function(e){
    const btn=e.target?.closest?.('#mlCarrierOrderPicker .ml-v8-next, #suitableOrdersCard .ml-v8-next');
    if(!btn || !isCarrier()) return;
    e.preventDefault(); e.stopImmediatePropagation();
    finish();
  },true);
})();

(function(){
'use strict';
if(window.__ML_FINAL_NEXT_STATE)return;window.__ML_FINAL_NEXT_STATE=true;
function sync(){
 const role=(()=>{try{return String((typeof currentRole!=='undefined'?currentRole:'')||window.currentRole||'').toLowerCase()}catch(e){return String(window.currentRole||'').toLowerCase()}})(); if(role!=='carrier')return;
 let sel={}; try{sel=(typeof selected==='object'&&selected)?selected:(window.selected||{});}catch(e){sel=window.selected||{};}
 const has=Object.keys(sel).length>0;
 document.querySelectorAll('#mlCarrierOrderPicker .ml-v8-next,#suitableOrdersCard .ml-v8-next,#mlCarrierFinalCard .ml-v8-next,#mlCarrierFinalCard button.btn.primary').forEach(b=>{
   // Không đổi màu: chỉ khóa thao tác khi chưa chọn đơn.
   b.disabled=!has;
   b.title=has?'':'Vui lòng tick chọn ít nhất một đơn hàng trước khi tiếp tục';
 });
}
const oldLoad=window.loadAllData;
if(typeof oldLoad==='function'&&!window.__ML_FINAL_NEXT_LOAD){window.__ML_FINAL_NEXT_LOAD=true;window.loadAllData=async function(){const r=await oldLoad.apply(this,arguments);setTimeout(sync,20);return r;};}
document.addEventListener('change',e=>{if(e.target?.matches?.('#mlCarrierOrderPicker input[type="checkbox"],#suitableOrdersCard input[type="checkbox"],#mlCarrierFinalCard input[type="checkbox"]'))setTimeout(sync,0);},true);
setTimeout(sync,300);
})();


