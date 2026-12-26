(function(){
  function money(n){try{return fmtMoney(Number(n)||0)+' đ'}catch(e){return (Number(n)||0).toLocaleString('vi-VN')+' đ'}}
  function ensureCostBox(id){
    const el=document.getElementById(id); if(!el||el.parentElement.querySelector('.costExplainCard')) return el?.parentElement?.querySelector('.costExplainCard');
    const box=document.createElement('div'); box.className='costExplainCard'; box.innerHTML='<b>💡 Chi phí này được tính từ đâu?</b><div class="costBody">Đang tính...</div>';
    el.parentElement.appendChild(box); return box;
  }
  function shipmentBreakdown(){
    const el=document.getElementById('sEstimatedCost'); if(!el)return;
    const box=ensureCostBox('sEstimatedCost'); if(!box)return;
    const body=box.querySelector('.costBody');
    const origin=document.getElementById('sOriginCity')?.value||'';
    const destination=document.getElementById('sDestCity')?.value||'';
    const weight=Number(document.getElementById('sWeight')?.value||0);
    const orderType=document.getElementById('sOrderType')?.value||'Đơn hàng cần ghép';
    const loading=document.getElementById('sLoadingRequirement')?.value||'Tự xếp hàng';
    if(!origin||!destination||weight<=0){body.innerHTML='Chọn điểm đi, điểm đến và khối lượng để hệ thống tính dự toán.';return;}
    try{
      const vehicle=getShipmentVehicleSpec();
      const shipment={origin,destination,weight,vehicle_type:vehicle,order_type:orderType,allow_merge:orderType==='Đơn hàng cần ghép',loading_requirement:loading};
      const cap=mlCapacityFromVehicle(vehicle,vehicleTruckCapacity(vehicle)||weight);
      const full=mlPlatformFullTripFare(origin,destination,vehicle,cap);
      const base=orderType==='Đơn hàng nguyên chuyến'?full:mlPlatformSharedFare(origin,destination,vehicle,weight,cap);
      const handling=mlLoadingFee(shipment,weight);
      const platformFee=mlPlatformFee(base);
      const total=mlShipmentCost(shipment,null,weight);
      const distance=routeDistanceKm(origin,destination);
      body.innerHTML=`<div class="costLine"><span>📍 Cự ly tham chiếu</span><strong>${Number(distance||0).toLocaleString('vi-VN')} km</strong></div><div class="costLine"><span>🚛 Cước theo loại xe + tuyến</span><strong>${money(base)}</strong></div><div class="costLine"><span>👷 Bốc xếp</span><strong>${money(handling)}</strong></div><div class="costLine"><span>🌐 Phí nền tảng Chủ hàng (2,5%)</span><strong>${money(platformFee)}</strong></div><div class="costLine"><span>🧾 Tổng dự toán khách hàng trả</span><strong>${money(total)}</strong></div><div class="costNote">Giá thay đổi theo tải trọng, loại xe, cự ly và chiều vận chuyển. Phí nền tảng 2,5% mỗi bên (Chủ hàng +2,5%, Chủ xe −2,5%) là <b>giả định doanh thu của MEKONG LOOP</b> trong mô hình thử nghiệm; không phải mức phí bắt buộc của thị trường. Chiều TP.HCM → ĐBSCL được áp dụng mức nền thấp hơn để phản ánh việc tận dụng tải trống.</div>`;
    }catch(e){body.textContent='Chưa đủ dữ liệu để giải thích chi phí.';}
  }
  function tripBreakdown(){
    const el=document.getElementById('tEstimatedCost'); if(!el)return;
    const box=ensureCostBox('tEstimatedCost'); if(!box)return;
    const body=box.querySelector('.costBody');
    const destination=document.getElementById('tDestCity')?.value||'';
    const capacity=Number(document.getElementById('tCapacity')?.value||0);
    const loaded=Number(document.getElementById('tLoaded')?.value||0);
    const vehicle=document.getElementById('tType')?.value||'Xe tải';
    const remaining=Math.max(0,capacity-loaded);
    if(!destination||remaining<=0){body.innerHTML='Nhập điểm đến và tải trống để xem dự toán.';return;}
    try{
      const fare=mlPlatformSharedFare('TP. Hồ Chí Minh',destination,vehicle,remaining,remaining);
      const fee=mlPlatformFee(fare); const cfee=mlCarrierPlatformFee(fare);
      body.innerHTML=`<div class="costLine"><span>📦 Tải trống dự kiến</span><strong>${remaining.toLocaleString('vi-VN')} tấn</strong></div><div class="costLine"><span>💰 Cước vận chuyển (báo giá)</span><strong>${money(fare)}</strong></div><div class="costLine"><span>🌐 Phí nền tảng Chủ xe (−2,5%)</span><strong>−${money(cfee)}</strong></div><div class="costLine"><span>✅ Chủ xe thực nhận</span><strong>${money(fare-cfee)}</strong></div><div class="costLine"><span>🌐 Phí nền tảng Chủ hàng (+2,5%)</span><strong>+${money(fee)}</strong></div><div class="costLine"><span>💳 Khách hàng dự kiến trả</span><strong>${money(fare+fee)}</strong></div><div class="costNote">MEKONG LOOP thu <b>2,5% phí nền tảng mỗi bên</b> (Chủ hàng cộng thêm, Chủ xe bị trừ vào cước; tổng 5%) trong mô hình thử nghiệm. Đây là giả định doanh thu của web; bốc xếp được tính riêng theo yêu cầu đơn.</div>`;
    }catch(e){body.textContent='Chưa đủ dữ liệu để giải thích chi phí.';}
  }
  function wrap(fnName, after){
    const original=window[fnName];
    if(typeof original!=='function'||original.__v7wrapped)return;
    function wrapped(){const r=original.apply(this,arguments);try{after()}catch(e){}return r}
    wrapped.__v7wrapped=true; window[fnName]=wrapped;
  }
  function init(){
    ensureCostBox('sEstimatedCost'); ensureCostBox('tEstimatedCost');
    wrap('updateShipmentEstimatedCost',shipmentBreakdown);
    wrap('updateTripEstimatedCost',tripBreakdown);
    shipmentBreakdown(); tripBreakdown();
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();