(function(){
  function num(v){return Number(String(v??'').replace(/[^0-9.-]/g,''))||0;}
  function money(v){return typeof fmtMoney==='function'?fmtMoney(v)+' đ':Number(v||0).toLocaleString('vi-VN')+' đ';}
  function fee(v){return Math.round(Math.max(0,Number(v||0))*0.025/1000)*1000;}
  function preview(){
    const out=document.getElementById('tEstimatedCost');
    const baseInput=document.getElementById('tBaseCost');
    if(!out||!baseInput)return;
    const base=num(baseInput.value);
    const method=document.getElementById('tPricingMethod')?.value||'per_km';
    const dest=document.getElementById('tDestCity')?.value||'';
    const origin=document.getElementById('tOriginCity')?.value||'TP. Hồ Chí Minh';
    const cap=Math.max(0,num(document.getElementById('tCapacity')?.value)-num(document.getElementById('tLoaded')?.value));
    if(base<=0){out.value='Nhập giá cước để xem'; return;}
    let fare=0, label='';
    if(method==='per_km'){
      const d=typeof routeDistanceKm==='function'?routeDistanceKm(origin,dest):0;
      fare=d>0?base*d:0; label=d>0?`${money(fare)} · ${d.toLocaleString('vi-VN')} km`:`Nhập điểm đến để tính tổng`;
    }else if(method==='per_ton'){
      fare=base*cap; label=`${money(fare)} · ${cap.toLocaleString('vi-VN')} tấn tải trống`;
    }else if(method==='per_m3'){
      out.value=`${money(base)}/m³ · Phí nền tảng tính theo từng đơn`;
      renderBox(base,null,method);
      return;
    }else{
      fare=base; label=method==='route_fixed'?'Theo tuyến cố định':'Theo chuyến';
    }
    if(fare<=0){out.value='Nhập đủ tuyến và giá cước để xem'; renderBox(base,null,method); return;}
    const platform=fee(fare), total=fare+platform;
    out.value=`${money(total)} · Khách hàng dự kiến trả`;
    renderBox(fare,platform,method,label);
  }
  function renderBox(fare,platform,method,label){
    const out=document.getElementById('tEstimatedCost'); if(!out)return;
    let box=document.getElementById('mlTripCostPreview');
    if(!box){box=document.createElement('div');box.id='mlTripCostPreview';box.className='costExplainCard';out.parentElement.appendChild(box);}
    if(fare==null){box.innerHTML='<div class="costLine"><span>💰 Giá Chủ xe nhập</span><strong>'+money(num(document.getElementById('tBaseCost')?.value))+' / m³</strong></div><div class="costLine"><span>🌐 Phí nền tảng</span><strong>Tính khi có thể tích đơn</strong></div><div class="costNote">Phí nền tảng 2,5% mỗi bên được tính trên phần cước vận chuyển thực tế của đơn/chuyến, trước khi chốt giao dịch.</div>';return;}
    box.innerHTML='<div class="costLine"><span>💰 Cước vận chuyển (Chủ xe báo giá)</span><strong>'+money(fare)+'</strong></div>'+
      '<div class="costLine"><span>🌐 Phí nền tảng Chủ xe (−2,5%)</span><strong>−'+money(platform)+'</strong></div>'+
      '<div class="costLine"><span>✅ Chủ xe thực nhận</span><strong>'+money(fare-platform)+'</strong></div>'+
      '<div class="costLine"><span>🌐 Phí nền tảng Chủ hàng (+2,5%)</span><strong>+'+money(platform)+'</strong></div>'+
      '<div class="costLine"><span>🧾 Tổng khách hàng dự kiến trả</span><strong>'+money(fare+platform)+'</strong></div>'+
      '<div class="costNote">'+(label?label+' · ':'')+'Phí nền tảng 2,5% mỗi bên (Chủ hàng cộng thêm, Chủ xe bị trừ) được hiển thị ngay sau khi nhập giá cước để Chủ xe biết số tiền thực nhận trước khi đăng chuyến. Khi ghép thực tế, phí được tính lại theo cước của các đơn đã chọn.</div>';
  }
  function bind(){
    ['tBaseCost','tPricingMethod','tDestCity','tCapacity','tLoaded','tType'].forEach(id=>{
      const e=document.getElementById(id); if(e&&!e.__v13bound){e.addEventListener('input',preview);e.addEventListener('change',preview);e.__v13bound=true;}
    });
    preview();
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',bind);else bind();
  window.mlV13PreviewCost=preview;
})();