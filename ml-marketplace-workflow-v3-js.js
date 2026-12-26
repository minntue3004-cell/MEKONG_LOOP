(function(){
 'use strict';
 const $=id=>document.getElementById(id);
 const escx=v=>typeof esc==='function'?esc(v):String(v??'');
 const money=v=>(Number(v)||0).toLocaleString('vi-VN',{maximumFractionDigits:0})+' đ';
 function myShipments(){return (window.shipmentsCache||[]).filter(s=>String(s.user_id)===String(window.currentUserId||'')&&typeof shipmentAvailableForMatching==='function'&&shipmentAvailableForMatching(s));}
 function ownerQuote(s,t){
   try{
     const c=typeof costBreakdownByWeight==='function'?costBreakdownByWeight(s,t,Number(s.weight||0)):null;
     return Number(c?.total||0);
   }catch(e){return Number(t?.estimated_cost||0);}
 }
 function compat(s,t){try{return typeof getShipmentCompatibility==='function'?getShipmentCompatibility(s,t):{ok:false,reason:'Thiếu dữ liệu ghép'};}catch(e){return {ok:false,reason:'Thiếu dữ liệu ghép'};}}
 function buildFlow(role){
   const host=$('matching'); if(!host)return;
   let flow=host.querySelector('.ml-flow');
   if(!flow){flow=document.createElement('div');flow.className='ml-flow';host.insertBefore(flow,host.firstElementChild?.nextElementSibling||host.firstChild);}
   const owner=role==='owner';
   flow.innerHTML=owner
    ? '<div class="step active"><b>1. Chọn đơn</b>Đơn hàng bạn đã đăng</div><div class="step"><b>2. Tìm xe</b>Hệ thống lọc xe đủ điều kiện</div><div class="step"><b>3. So sánh giá</b>Mỗi xe báo giá riêng cho đơn</div><div class="step"><b>4. Gửi đề nghị</b>Chờ nhà xe xác nhận</div>'
    : '<div class="step active"><b>1. Chọn chuyến</b>Chuyến xe bạn đã đăng</div><div class="step"><b>2. Tìm hàng</b>Hệ thống lọc đơn đủ điều kiện</div><div class="step"><b>3. Chọn đơn</b>Kiểm tra tải trọng & thời gian</div><div class="step"><b>4. Gửi đề nghị</b>Chờ chủ hàng xác nhận';
 }
 function renderOwnerOrders(){
   if(window.currentRole!=='owner')return;
   const panel=$('suitableVehiclesCard'); if(!panel)return;
   let box=$('mlOwnerOrderPicker');
   if(!box){
     box=document.createElement('div');box.id='mlOwnerOrderPicker';box.className='card';
     panel.parentNode.insertBefore(box,panel);
   }
   const orders=myShipments();
   const selected=String(window.ownerSelectedShipmentId||'');
   box.innerHTML=`<div class="resultHead"><div><h3>📦 Chọn đơn hàng cần tìm xe</h3><p class="muted">Chỉ hiển thị các đơn hàng bạn đã đăng và chưa hoàn tất. Chọn 1 đơn để xem xe phù hợp.</p></div><button class="btn ghost" onclick="go('shipment')">+ Đăng đơn</button></div>`+
    (orders.length?`<div class="ml-owner-orders">${orders.map(s=>{
      const code=s.order_code||('DH-'+String(s.id).slice(0,6).toUpperCase());
      const type=s.order_type==='Đơn hàng nguyên chuyến'?'🚛 Nguyên chuyến':'🤝 Ghép hàng';
      const active=String(s.id)===selected;
      return `<div class="ml-order-card ${active?'selected':''}" onclick="mlChooseOwnerOrder('${escx(String(s.id))}')">
        <div class="ml-order-top"><div><b>${escx(code)}</b><div class="small muted">${escx(s.origin||'—')} → ${escx(s.destination||'—')}</div></div><span class="ml-chip">${type}</span></div>
        <div class="ml-order-meta"><span class="ml-chip">📅 ${escx(s.departure_date||'—')}</span><span class="ml-chip">🕐 ${escx(s.departure_time||'—')}</span><span class="ml-chip">⚖️ ${typeof fmt==='function'?fmt(s.weight):s.weight} tấn</span></div>
        <div class="small muted" style="margin-top:9px">${active?'✓ Đang chọn đơn này':'Bấm để tìm xe'}</div>
      </div>`;
    }).join('')}</div>`:'<div class="subtleCard">Bạn chưa có đơn hàng đang chờ tìm xe. Hãy đăng đơn trước.</div>');
 }
 window.mlChooseOwnerOrder=function(id){
   window.ownerSelectedShipmentId=String(id||'');
   const s=(window.shipmentsCache||[]).find(x=>String(x.id)===String(id));
   if(!s)return;
   const old=$('ownerShipmentSelect');if(old)old.value=String(id);
   // đồng bộ các giá trị nội bộ nhưng không buộc người dùng nhìn thấy bộ lọc.
   ['vehicleSearchOrigin','vehicleSearchDest','vehicleSearchDate','vehicleSearchType'].forEach((k,i)=>{const e=$(k);if(e)e.value=[s.origin||'',s.destination||'',s.departure_date||'',typeof vehicleCategory==='function'?vehicleCategory(s.vehicle_type):''][i];});
   renderOwnerMarketplaceClean();
   // Giữ nguyên vị trí người dùng đang thao tác; không tự cuộn cả trang.

 };
 function renderOwnerMarketplaceClean(){
   if(window.currentRole!=='owner')return;
   const body=$('suitableVehiclesResults'); if(!body)return;
   const s=(window.shipmentsCache||[]).find(x=>String(x.id)===String(window.ownerSelectedShipmentId||''));
   const count=$('vehicleResultCount');
   if(!s){if(count)count.textContent='Chọn một đơn hàng để xem xe phù hợp';body.innerHTML='<tr><td colspan="8" class="muted" style="padding:24px;text-align:center">📦 Chọn một đơn ở phía trên. Hệ thống sẽ tự tìm các chuyến xe đủ điều kiện.</td></tr>';return;}
   const sort=$('vehicleSort')?.value||'match';
   const type=$('vehicleSearchType')?.value||'';
   let trips=(window.tripsCache||[]).map(t=>{
     const c=compat(s,t), remain=typeof tripAvailableCapacity==='function'?tripAvailableCapacity(t):Number(t.remaining_capacity||0);
     const rating=typeof tripRating==='function'?tripRating(t):{avg:0,count:0};
     const price=ownerQuote(s,t);
     return {...t,remain,c,score:typeof matchScore==='function'?matchScore(s,t):0,rating,price};
   }).filter(t=>{
     if(!t.remain||t.remain<Number(s.weight||0)||!t.c?.ok)return false;
     if(String(t.user_id)===String(window.currentUserId||''))return false;
     if(type&&typeof vehicleCategory==='function'&&vehicleCategory(t.vehicle_type)!==type)return false;
     // nguyên chuyến: chỉ xe không có hàng ghép; ghép: chỉ chuyến cho phép ghép
     if(s.order_type==='Đơn hàng nguyên chuyến' && typeof tripAllowsMerge==='function' && tripAllowsMerge(t)) return false;
     if(s.order_type!=='Đơn hàng nguyên chuyến' && typeof tripAllowsMerge==='function' && !tripAllowsMerge(t)) return false;
     return true;
   });
   trips.sort((a,b)=>sort==='priceAsc'?(a.price-b.price):sort==='timeAsc'?String(a.departure_time||'99:99').localeCompare(String(b.departure_time||'99:99')):(b.score-a.score)||(a.price-b.price));
   if(count)count.textContent=trips.length?`${trips.length} chuyến phù hợp · Giá được tính riêng cho ${s.order_code||'đơn này'}`:'Chưa có chuyến xe phù hợp';
   if(!trips.length){body.innerHTML='<tr><td colspan="8" class="muted" style="padding:24px;text-align:center">⚠️ Chưa có chuyến đáp ứng đồng thời tuyến, ngày, tải trọng và hình thức vận chuyển của đơn này.</td></tr>';return;}
   body.innerHTML=trips.slice(0,20).map(t=>{
     const code=t.trip_code||('CX-'+String(t.id).slice(0,6).toUpperCase());
     const plate=t.plate_number||t.license_plate||t.plate||'Chưa cập nhật';
     const rating=t.rating.count?`⭐ ${Number(t.rating.avg).toFixed(1)}/5`:'☆ Chưa đánh giá';
     const mode=s.order_type==='Đơn hàng nguyên chuyến'?'🚛 Nguyên chuyến':'🤝 Ghép hàng';
     return `<tr><td><b>${escx(code)}</b><br><span class="small">${escx(t.vehicle_type||'Xe')}</span><br><span class="small muted">🚘 ${escx(plate)}</span></td><td>${escx(t.origin||'—')} → ${escx(t.destination||'—')}</td><td>${escx(t.departure_date||'—')}<br>${escx(t.departure_time||'—')}</td><td><b>${typeof fmt==='function'?fmt(t.remain):t.remain} tấn</b></td><td><span class="ml-quote">${money(t.price)}</span><div class="ml-price-note">Giá riêng cho ${escx(s.order_code||'đơn đang chọn')}</div></td><td>${rating}</td><td>★ ${Math.min(100,Math.round(t.score||0))}%</td><td><button class="btn green" onclick="event.stopPropagation();selectVehicleForOwner('${escx(String(t.id))}')">Chọn xe</button></td></tr>`;
   }).join('');
 }
 function simplifyOwnerUI(){
   if(window.currentRole!=='owner')return;
   const panel=$('suitableVehiclesCard');if(!panel)return;
   // Các bộ lọc thủ công không còn là bước bắt buộc; hệ thống đã lọc theo đơn.
   ['vehicleSearchOrigin','vehicleSearchDest','vehicleSearchDate','vehicleSearchType','vehicleFilterMaxPrice','vehicleFilterRating','vehicleFilterMinCapacity','vehicleFilterMerge','vehicleFilterLoading'].forEach(id=>$(id)?.closest('.formgrid>div')?.classList.add('ml-owner-hide'));
   const sort=$('vehicleSort');if(sort){const wrap=sort.closest('.formgrid>div');if(wrap){wrap.classList.remove('ml-owner-hide');wrap.innerHTML='<label>🔎 Lọc kết quả</label><select id="vehicleSort" onchange="renderSuitableVehicles()"><option value="priceAsc">💰 Giá cước: thấp → cao</option><option value="match">🎯 Mức độ phù hợp: cao → thấp</option><option value="ratingDesc">⭐ Đánh giá: cao → thấp</option></select>';}}
   $('ownerShipmentSelect')?.closest('.formgrid')?.classList.add('ml-owner-hide');
   $('ownerMatchHint')?.classList.add('ml-owner-hide');
   // Chủ hàng không cần nhìn các khối ghép nhiều đơn / đề xuất xe theo chuyến.
   ['carrierMatchingPanel','suitableOrdersCard','mergeSuggestionCard','carrierOptimalCard','autoMatchCard'].forEach(id=>$(id)?.classList.add('ml-owner-hide'));
   panel.querySelector('.resultHead .btn')?.classList.add('ml-owner-hide');
 }
 function simplifyCarrierUI(){
   if(window.currentRole!=='carrier')return;
   $('mlOwnerOrderPicker')?.classList.add('ml-owner-hide');
   // Nhà xe chỉ cần chọn chuyến; bỏ bộ lọc sâu, giữ tìm theo ngày/loại xe nếu muốn.
   ['vehicleFilterMaxPrice','vehicleFilterRating','vehicleFilterMinCapacity','vehicleFilterMerge','vehicleFilterLoading'].forEach(id=>$(id)?.closest('.formgrid>div')?.classList.add('ml-owner-hide'));
   ['vehicleSearchOrigin','vehicleSearchDest','vehicleSearchDate','vehicleSearchType'].forEach(id=>$(id)?.closest('.formgrid>div')?.classList.add('ml-owner-hide'));
   $('suitableVehiclesCard')?.classList.add('ml-owner-hide');
 }
 function convertTimeInput(id){
   const e=$(id);if(!e||e.dataset.ml24==='1')return;
   const val=e.value||'';
   if(e.type==='time'){
     e.type='text';e.inputMode='numeric';e.placeholder='HH:mm';e.maxLength=5;e.pattern='[0-9]{2}:[0-9]{2}';
     e.value=val;
   }
   e.dataset.ml24='1';
 }
 function bindTime24(){
   ['sTime','sLatestTime','tTime','eTime','eLatestTime'].forEach(convertTimeInput);
 }
 function normalizeTimeValue(id){
   const e=$(id);if(!e)return '';
   let v=String(e.value||'').trim().toUpperCase();
   const am=v.match(/^(\d{1,2})(?::(\d{2}))?\s*AM$/), pm=v.match(/^(\d{1,2})(?::(\d{2}))?\s*PM$/);
   if(am||pm){let h=Number((am||pm)[1]),m=Number((am||pm)[2]||0);if((pm)&&h<12)h+=12;if(am&&h===12)h=0;v=String(h).padStart(2,'0')+':'+String(m).padStart(2,'0');e.value=v;}
   v=v.replace(/[^0-9:]/g,'');
   if(/^\d{4}$/.test(v))v=v.slice(0,2)+':'+v.slice(2);
   if(/^\d{1}:\d{2}$/.test(v))v='0'+v;
   if(/^\d{2}:\d{2}$/.test(v)){let h=Number(v.slice(0,2)),m=Number(v.slice(3));if(h>23)h=23;if(m>59)m=59;v=String(h).padStart(2,'0')+':'+String(m).padStart(2,'0');e.value=v;}
   return v;
 }
 document.addEventListener('input',e=>{if(/^((s|t|e)Time|eLatestTime)$/.test(e.target?.id||'')){normalizeTimeValue(e.target.id);}},true);
 document.addEventListener('blur',e=>{if(/^((s|t|e)Time|eLatestTime)$/.test(e.target?.id||''))normalizeTimeValue(e.target.id);},true);
 function enforceOwnerTime(){
   const d=$('sDateNative')?.value||$('sDate')?.value||''; const a=normalizeTimeValue('sTime'); const b=normalizeTimeValue('sLatestTime');
   const latest=$('sLatestTime'); if(latest){latest.style.borderColor=(b&&a&&b<=a)?'#ef4444':'';latest.title=(b&&a&&b<=a)?'Giờ nhận hàng muộn nhất phải sau giờ lấy hàng':'';}
 }
 document.addEventListener('change',e=>{if(['sTime','sLatestTime','sDateNative','sDate'].includes(e.target?.id))enforceOwnerTime();},true);
 function refresh(){
   if(typeof window.currentRole==='undefined')return;
   buildFlow(window.currentRole);bindTime24();
   if(window.currentRole==='owner'){renderOwnerOrders();simplifyOwnerUI();if(window.ownerSelectedShipmentId)renderOwnerMarketplaceClean();}
   else if(window.currentRole==='carrier')simplifyCarrierUI();
 }
 const oldLoad=window.loadMatching;
 window.loadMatching=async function(){const r=typeof oldLoad==='function'?await oldLoad.apply(this,arguments):undefined;setTimeout(refresh,60);return r;};
 const oldSelect=window.selectOwnerShipment;
 window.selectOwnerShipment=function(id){const r=typeof oldSelect==='function'?oldSelect.apply(this,arguments):undefined;window.ownerSelectedShipmentId=String(id||'');setTimeout(refresh,20);return r;};
 const oldRender=window.renderSuitableVehicles;
 window.renderSuitableVehicles=function(){if(window.currentRole==='owner'){renderOwnerMarketplaceClean();return;}return typeof oldRender==='function'?oldRender.apply(this,arguments):undefined;};
 document.addEventListener('DOMContentLoaded',()=>setTimeout(refresh,300));
 window.addEventListener('load',()=>setTimeout(refresh,400));
})();