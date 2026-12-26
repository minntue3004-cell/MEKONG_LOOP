/* MEKONG LOOP — Marketplace search refinement
   Bổ sung bộ lọc thực tế nhưng không thêm thư viện/ảnh/map mới, giữ trang nhẹ. */
(function(){
  function n(v){return Number(v)||0;}
  function install(){
    const old=window.renderSuitableVehicles;
    if(typeof old!=='function' || window.__mlSearchRefined)return;
    window.__mlSearchRefined=true;
    window.renderSuitableVehicles=function(){
      if(typeof currentRole!=='undefined' && currentRole!=='owner'){ return old.apply(this,arguments); }
      const body=document.getElementById('suitableVehiclesResults');
      const sh=(typeof shipmentsCache!=='undefined')?shipmentsCache.find(x=>String(x.id)===String(typeof ownerSelectedShipmentId!=='undefined'?ownerSelectedShipmentId:'')):null;
      if(!body||!sh)return old.apply(this,arguments);

      const maxPrice=n(document.getElementById('vehicleFilterMaxPrice')?.value);
      const minRating=n(document.getElementById('vehicleFilterRating')?.value);
      const minCapacity=n(document.getElementById('vehicleFilterMinCapacity')?.value);
      const merge=document.getElementById('vehicleFilterMerge')?.value||'all';
      const loading=document.getElementById('vehicleFilterLoading')?.value||'all';
      const sort=document.getElementById('vehicleSort')?.value||'match';
      const origin=document.getElementById('vehicleSearchOrigin')?.value||sh.origin||'';
      const dest=document.getElementById('vehicleSearchDest')?.value||sh.destination||'';
      const date=document.getElementById('vehicleSearchDate')?.value||sh.departure_date||'';
      const type=document.getElementById('vehicleSearchType')?.value||'';

      let trips=tripsCache.map(t=>{
        const remain=tripAvailableCapacity(t);
        const compat=getShipmentCompatibility(sh,t);
        const rating=tripRating(t);
        const price=costBreakdownByWeight(sh,t,n(sh.weight));
        const routeOk=(!origin||!dest)||((t.origin===origin&&t.destination===dest)||(t.origin===dest&&t.destination===origin));
        const dateOk=!date||!t.departure_date||Math.abs((new Date(t.departure_date+'T00:00:00')-new Date(date+'T00:00:00'))/86400000)<1;
        const typeOk=!type||vehicleCategory(t.vehicle_type)===type;
        const acceptsMerge=tripAllowsMerge(t);
        const supportsLoading=String(t.loading_support||t.loadingSupport||'').toLowerCase()==='có' || /có/i.test(String(t.notes||'').match(/Hỗ trợ xếp hàng[^\n]*/i)?.[0]||'');
        return {...t,remain,compatibility:compat.ok&&routeOk&&dateOk&&typeOk&&n(sh.weight)<=remain+1e-9,score:matchScore(sh,t),rating,price,acceptsMerge,supportsLoading};
      }).filter(t=>{
        if(t.remain<=0 || String(t.user_id)===String(currentUserId||''))return false;
        if(!t.compatibility)return false;
        if(maxPrice && t.price.total>maxPrice)return false;
        if(minRating && (!t.rating.count || t.rating.avg<minRating))return false;
        if(minCapacity && t.remain<minCapacity)return false;
        if(merge==='merge' && !t.acceptsMerge)return false;
        if(merge==='full' && t.acceptsMerge)return false;
        if(loading==='yes' && !t.supportsLoading)return false;
        if(loading==='no' && t.supportsLoading)return false;
        return true;
      });

      trips.sort((a,b)=>{
        if(sort==='priceAsc')return (a.price.total||Infinity)-(b.price.total||Infinity);
        if(sort==='ratingDesc')return (b.rating.avg||0)-(a.rating.avg||0);
        if(sort==='timeAsc')return String(a.departure_time||'99:99').localeCompare(String(b.departure_time||'99:99'));
        if(sort==='capacityDesc')return (b.remain||0)-(a.remain||0);
        return (b.score||0)-(a.score||0);
      });

      const count=document.getElementById('vehicleResultCount');
      if(count)count.textContent=trips.length?`Tìm thấy ${trips.length} xe phù hợp · đã áp dụng bộ lọc nâng cao`:'Không có xe phù hợp với bộ lọc hiện tại';
      if(!trips.length){
        body.innerHTML='<tr><td colspan="8" class="muted" style="padding:24px;text-align:center">⚠️ Chưa có xe thỏa tất cả điều kiện. Hãy thử nới giá, tải trọng, đánh giá hoặc hình thức nhận hàng.</td></tr>';
        return;
      }
      body.innerHTML=trips.slice(0,20).map(t=>{
        const code=t.trip_code||('CX-'+String(t.id).slice(0,6).toUpperCase());
        const plate=t.plate_number||t.license_plate||t.plate||'Chưa cập nhật';
        const p=mlPricing(t);
        const status=sh.order_type==='Đơn hàng nguyên chuyến'?'<span class="small matchTag full">🚛 Xe trống</span>':'<span class="small matchTag merge">🤝 Nhận ghép</span>';
        const ratingText=t.rating.count?`<span class="ml-rating-inline">⭐ ${t.rating.avg.toFixed(1)}/5 (${t.rating.count})</span>`:'<span class="ml-rating-empty">☆ Chưa có đánh giá</span>';
        const loadText=t.supportsLoading?'👷 Có hỗ trợ':'📦 Tự bốc xếp';
        const warning=tripWarningLabel(t);
        return `<tr class="ml-clickable-row" onclick="selectVehicleForOwner('${esc(String(t.id))}')"><td><b>${esc(code)}</b><br><span class="small muted">${esc(t.vehicle_type||'Xe')}</span><br><span class="small">${esc(plate)}</span><br>${status}</td><td>${routeText(t.origin,t.destination,t.origin_ward,t.destination_ward)}</td><td>${esc(t.departure_date||'—')}<br>${esc(t.departure_time||'—')}<br><span class="small muted">${loadText}</span></td><td><b>${fmt(t.remain)} tấn</b></td><td><span class="ml-rate"><b>${fmtMoney(t.price.total)} đ</b></span><br><span class="small muted">${esc(PRICE_MODES[p.method]?.label||'Theo km')} · ${fmtMoney(p.value)} ${esc(PRICE_MODES[p.method]?.unit||'đ')}</span><br><small class="muted">Đã gồm 2,5% phí nền tảng; phát sinh chỉ khi có dữ liệu.</small></td><td>${ratingText}${warning?`<br><span class="ml-warning-separate">${warning}</span>`:''}</td><td class="score">★ ${Math.min(100,t.score)}%</td><td><button class="btn green" onclick="event.stopPropagation();selectVehicleForOwner('${esc(String(t.id))}')">Xem & chọn</button></td></tr>`;
      }).join('');
    };
    window.renderSuitableVehicles();
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>setTimeout(install,0));
  else setTimeout(install,0);
})();