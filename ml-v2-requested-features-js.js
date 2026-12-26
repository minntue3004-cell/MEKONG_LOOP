(function(){
  const ML_COMMISSION_RATE=0.025; // phía Chủ hàng (cộng thêm). Phía Chủ xe (trừ bớt) = 2,5% — xem ML_PLATFORM_FEE_RATE_CARRIER
  const ML_META=(tag,obj)=>`[${tag}]${JSON.stringify(obj)}[/${tag}]`;
  function num(id){return Number(document.getElementById(id)?.value||0)||0;}
  function cleanNum(v){const n=Number(v);return Number.isFinite(n)&&n>0?n:0;}
  window.mlCommissionRate=ML_COMMISSION_RATE;
  window.mlRate=(trip)=>cleanNum(trip?.base_cost||trip?.estimated_base_cost||0);
  window.readCargoDims=(x)=>{try{const m=String(x?.notes||'').match(/\[ML_CARGO_DIMS\](.*?)\[\/ML_CARGO_DIMS\]/s);return m?JSON.parse(m[1]):null}catch{return null}};
  window.readVehicleDims=(x)=>{try{const m=String(x?.notes||'').match(/\[ML_VEHICLE_DIMS\](.*?)\[\/ML_VEHICLE_DIMS\]/s);return m?JSON.parse(m[1]):null}catch{return null}};
  window.readCargoDimsFromForm=()=>({length:cleanNum(num('sCargoLength')),width:cleanNum(num('sCargoWidth')),height:cleanNum(num('sCargoHeight')),packages:Math.max(1,parseInt(document.getElementById('sPackages')?.value||'1',10)||1)});
  window.readVehicleDimsFromForm=()=>({length:cleanNum(num('tVehicleLength')),width:cleanNum(num('tVehicleWidth')),height:cleanNum(num('tVehicleHeight'))});
  window.volumeOfDims=(d)=>{if(!d)return 0;return cleanNum(d.length)*cleanNum(d.width)*cleanNum(d.height)*Math.max(1,Number(d.packages||1));};
  window.singlePackageVolume=(d)=>{if(!d)return 0;return cleanNum(d.length)*cleanNum(d.width)*cleanNum(d.height);};
  window.updateShipmentVolumeUI=()=>{const d=readCargoDimsFromForm(),v=volumeOfDims(d),el=document.getElementById('sCargoVolumeInfo');if(el)el.textContent=v?`Thể tích dự kiến: ${v.toLocaleString('vi-VN',{maximumFractionDigits:3})} m³ (${d.packages} kiện). Hệ thống kiểm tra cả thể tích và kích thước kiện khi ghép xe.`:'Thể tích dự kiến: — m³. Hệ thống kiểm tra L × R × C × số kiện khi ghép xe.';};
  window.updateVehicleVolumeUI=()=>{const d=readVehicleDimsFromForm(),v=volumeOfDims({...d,packages:1}),el=document.getElementById('tVehicleVolumeInfo');if(el)el.textContent=v?`Thể tích thùng xe: ${v.toLocaleString('vi-VN',{maximumFractionDigits:3})} m³. Kích thước dùng để kiểm tra khả năng chứa hàng.`:'Thể tích thùng xe: — m³.';};
  window.syncVehicleDimensionPreset=()=>{
    const type=document.getElementById('tType')?.value||'Xe tải',size=document.getElementById('tContainerSize')?.value||'20';
    const presets={
      'Container khô-20':[5.90,2.35,2.39], 'Container khô-40':[12.03,2.35,2.39],
      'Container lạnh-20':[5.44,2.28,2.26], 'Container lạnh-40':[11.58,2.28,2.26]
    };
    const p=presets[`${type}-${size}`];
    if(p){['tVehicleLength','tVehicleWidth','tVehicleHeight'].forEach((id,i)=>{const e=document.getElementById(id);if(e)e.value=p[i];});}
    updateVehicleVolumeUI();
  };
  function sortedDims(d){return [cleanNum(d?.length),cleanNum(d?.width),cleanNum(d?.height)].sort((a,b)=>b-a);}
  window.dimensionCompatible=(cargo,vehicle)=>{
    if(!cargo||!vehicle)return {ok:true,reason:'Chưa có dữ liệu kích thước'};
    const cv=volumeOfDims(cargo),vv=volumeOfDims({...vehicle,packages:1});
    if(!cv||!vv)return {ok:true,reason:'Chưa đủ dữ liệu kích thước'};
    // Chừa 10% thể tích cho khoảng hở/xếp dỡ; đây là giả định vận hành bảo thủ cho MVP.
    if(cv>vv*0.9+1e-9)return {ok:false,reason:`Thể tích hàng ${cv.toFixed(2)} m³ vượt 90% thể tích thùng ${vv.toFixed(2)} m³`};
    const c1=sortedDims(cargo),v1=sortedDims(vehicle);
    if(c1.some((x,i)=>x>v1[i]+1e-9))return {ok:false,reason:'Một kiện hàng có kích thước lớn hơn kích thước lọt lòng của xe'};
    return {ok:true,reason:'Kích thước và thể tích phù hợp'};
  };
  window.tripRating=(trip)=>{
    const r=(()=>{try{return JSON.parse(localStorage.getItem('bm_ratings')||'{}')}catch{return {}}})();
    const vals=[];
    Object.values(r).forEach(x=>{const m=matchesCache.find(mm=>String(mm.id)===String(x.match_id));if(!m)return;const t=tripsCache.find(tt=>String(tt.id)===String(m.trip_id));if(t&&String(t.id)===String(trip?.id))vals.push(Number(x.stars||0));});
    if(!vals.length)return {avg:0,count:0};
    return {avg:Math.round(vals.reduce((a,b)=>a+b,0)/vals.length*10)/10,count:vals.length};
  };
  window.tripRatingLabel=(trip)=>{const r=tripRating(trip);return r.count?`⭐ ${r.avg.toFixed(1)}/5 (${r.count})`:'☆ Chưa có đánh giá';};
  window.tripWarningLabel=(trip)=>{const text=String(trip?.notes||'');const m=text.match(/(?:Điểm cảnh báo|Cảnh báo)\s*:\s*(\d+)/i);return m?`⚠️ Cảnh báo ${m[1]}`:'';};

  // Giá: nhà vận tải nhập đơn giá đ/km; chủ hàng chỉ thấy tổng sau khi chọn xe.
  window.carrierTransportFare=(trip,distanceKm)=>Math.round(Math.max(0,mlRate(trip))*Math.max(0,Number(distanceKm||0)));
  window.customerCostFromTrip=(trip,distanceKm,handling=0)=>{const fare=carrierTransportFare(trip,distanceKm);const commission=Math.round(fare*ML_COMMISSION_RATE);return {fare,commission,handling:Math.max(0,Number(handling||0)),total:fare+commission+Math.max(0,Number(handling||0))};};
  window.carrierPostedTripCost=(trip)=>{const r=mlRate(trip);return r>0?r:0;};
  /* [gộp v8] bỏ định nghĩa cũ của finalMatchCost (đã bị ghi đè ở lớp sau) */
  /* [gộp v8] bỏ định nghĩa cũ của costBreakdownByWeight (đã bị ghi đè ở lớp sau) */
  /* [gộp v8] bỏ định nghĩa cũ của costBreakdown (đã bị ghi đè ở lớp sau) */
  window.selectedTotalCost=()=>Object.keys(selected).reduce((sum,id)=>{const sh=shipmentsCache.find(x=>String(x.id)===String(id));return sum+finalMatchCost(sh,currentTrip,selected[id]);},0);

  // Volume check được ghép vào điều kiện bắt buộc hiện tại.
  const originalCompat=window.getShipmentCompatibility;
  window.getShipmentCompatibility=function(shipment,trip){
    const base=originalCompat?originalCompat(shipment,trip):{ok:false,reason:'Không xác định được điều kiện ghép'};
    if(!base.ok)return base;
    const cd=readCargoDims(shipment),vd=readVehicleDims(trip);
    const dim=dimensionCompatible(cd,vd);
    if(!dim.ok)return {...base,ok:false,reason:dim.reason};
    return {...base,reason:dim.reason==='Chưa có dữ liệu kích thước'?base.reason:`${base.reason}; ${dim.reason}`};
  };

  /* [gộp v8] bỏ định nghĩa cũ của updateTripEstimatedCost (đã bị ghi đè ở lớp sau) */
  /* [gộp v8] bỏ định nghĩa cũ của updateEditEstimatedCost (đã bị ghi đè ở lớp sau) */

  // Bộ lọc/đánh giá/chọn xe.
  const oldRenderVehicles=window.renderSuitableVehicles;
  window.renderSuitableVehicles=function(){
    if(typeof oldRenderVehicles!=='function')return;
    oldRenderVehicles();
    const body=document.getElementById('suitableVehiclesResults'); if(!body)return;
    // old renderer may have created rows; rebuild only when there is a selected shipment.
    const firstSelected=currentRole==='owner'?shipmentsCache.find(s=>String(s.id)===String(ownerSelectedShipmentId)):null;
    if(currentRole!=='owner'||!firstSelected)return;
    const maxRate=Number(document.getElementById('vehicleFilterMaxRate')?.value||0);
    const minRating=Number(document.getElementById('vehicleFilterRating')?.value||0);
    const sort=document.getElementById('vehicleSort')?.value||'match';
    const origin=document.getElementById('vehicleSearchOrigin')?.value||firstSelected.origin||'';
    const dest=document.getElementById('vehicleSearchDest')?.value||firstSelected.destination||'';
    const date=document.getElementById('vehicleSearchDate')?.value||firstSelected.departure_date||'';
    const type=document.getElementById('vehicleSearchType')?.value||'';
    const weight=Number(firstSelected.weight||0),fullTruck=firstSelected.order_type==='Đơn hàng nguyên chuyến';
    let trips=tripsCache.map(t=>{
      const remain=tripAvailableCapacity(t),c=getShipmentCompatibility(firstSelected,t),rate=mlRate(t),rating=tripRating(t);
      const routeOk=(!origin||!dest)||((t.origin===origin&&t.destination===dest)||(t.origin===dest&&t.destination===origin));
      const dateOk=!date||!t.departure_date||Math.abs((new Date(t.departure_date+'T00:00:00')-new Date(date+'T00:00:00'))/86400000)<1;
      const typeOk=!type||vehicleCategory(t.vehicle_type)===type;
      return {...t,remain,compatibility:c.ok&&routeOk&&dateOk&&typeOk&&weight<=remain+1e-9,score:matchScore(firstSelected,t),rate,rating};
    }).filter(t=>t.remain>0&&String(t.user_id)!==String(currentUserId||'')&&t.compatibility&&(!maxRate||t.rate<=maxRate)&&(!minRating||t.rating.avg>=minRating));
    trips.sort((a,b)=>sort==='priceAsc'?(a.rate||Infinity)-(b.rate||Infinity):sort==='ratingDesc'?(b.rating.avg||0)-(a.rating.avg||0):sort==='timeAsc'?String(a.departure_time||'99:99').localeCompare(String(b.departure_time||'99:99')):b.score-a.score);
    const countEl=document.getElementById('vehicleResultCount');if(countEl)countEl.textContent=trips.length?`Tìm thấy ${trips.length} xe phù hợp · lọc theo giá/đánh giá/thời gian`:'Không có xe phù hợp với bộ lọc';
    if(!trips.length){body.innerHTML='<tr><td colspan="8" class="muted" style="padding:24px;text-align:center">⚠️ Không có xe phù hợp. Hãy nới bộ lọc hoặc chọn đơn khác.</td></tr>';return;}
    body.innerHTML=trips.slice(0,20).map(t=>{
      const code=t.trip_code||('CX-'+String(t.id).slice(0,6).toUpperCase()),plate=t.plate_number||t.license_plate||t.plate||'Chưa cập nhật';
      const status=fullTruck?'<span class="small matchTag full">🚛 Xe trống</span>':'<span class="small matchTag merge">🤝 Nhận ghép</span>';
      const rateText=t.rate?`Từ ${fmtMoney(t.rate)} đ/km`:'Chưa cập nhật';
      const ratingText=t.rating.count?`<span class="ml-rating-inline">⭐ ${t.rating.avg.toFixed(1)}/5</span>`:'<span class="ml-rating-empty">☆ Chưa có đánh giá</span>';
      const warning=tripWarningLabel(t);
      return `<tr class="ml-clickable-row" onclick="selectVehicleForOwner('${esc(String(t.id))}')"><td><b>${esc(code)}</b><br><span class="small muted">${esc(t.vehicle_type||'Xe')}</span><br><span class="small">${esc(plate)}</span><br>${status}</td><td>${routeText(t.origin,t.destination,t.origin_ward,t.destination_ward)}</td><td>${esc(t.departure_date||'—')}<br>${esc(t.departure_time||'—')}</td><td><b>${fmt(t.remain)} tấn</b></td><td><span class="ml-rate">${rateText}</span><small class="muted">Bấm xe để xem tổng chi phí</small></td><td>${ratingText}${warning?`<br><span class="ml-warning-separate">${warning}</span>`:''}</td><td class="score">★ ${Math.min(100,t.score)}%</td><td><button class="btn green" onclick="event.stopPropagation();selectVehicleForOwner('${esc(String(t.id))}')">Xem chi phí</button></td></tr>`;
    }).join('');
  };

  // Hiển thị chi phí thật chỉ sau khi chủ hàng chọn xe.
  const originalShowDetail=window.showSelectedDetail;
  window.showSelectedDetail=function(){
    if(typeof originalShowDetail==='function')originalShowDetail();
    const sh=shipmentsCache.find(x=>String(x.id)===String(Object.keys(selected)[0]||''));
    if(!sh||!currentTrip)return;
    const cb=document.getElementById('detailCostBreakdown');if(!cb)return;
    const c=costBreakdown(sh,currentTrip);
    if(!c.rate){cb.innerHTML='<b>Chi phí thực tế</b><br><span class="muted">Nhà vận tải chưa nhập giá cước theo km.</span>';return;}
    cb.innerHTML=`<b>Chi phí thực tế theo xe đã chọn</b><br>📍 Quãng đường tham chiếu: <b>${fmt(c.distance)} km</b><br>💰 Giá cước nhà vận tải: <b>${fmtMoney(c.rate)} đ/km</b><br>🚚 Cước vận chuyển: <b>${fmtMoney(c.transport)} đ</b><br>🌐 Phí nền tảng Chủ hàng (2,5%): <b>${fmtMoney(c.commission)} đ</b>${c.loading?`<br>👷 Phụ phí xếp hàng: <b>${fmtMoney(c.loading)} đ</b>${c.dirLabel?`<br>Chiều: <b>${c.dirLabel}</b>`:''}${c.fullNote?`<br><b style="color:#b45309">${c.fullNote}</b>`:''}`:''}<br>🧾 <b>Tổng chủ hàng dự kiến trả: ${fmtMoney(c.total)} đ</b><div class="ml-price-detail">Công thức: <b>(giá cước/km × km thực tế) + 2,5% phí nền tảng + phụ phí (nếu có)</b>. Giá cuối cùng cần được hai bên xác nhận trong giao dịch.</div>`;
  };

  // ===== Ghép nhiều đơn: tính tuyến chung + phân bổ chi phí phát sinh =====
  function mlSelectedShipments(trip, selection){
    return Object.keys(selection||{}).map(id=>shipmentsCache.find(x=>String(x.id)===String(id))).filter(Boolean);
  }
  function mlShipmentPointText(s, kind){
    if(!s)return '';
    if(kind==='pickup') return s.origin||'';
    return s.destination||'';
  }
  function mlShipmentOrder(a,b){
    const ta=String(a?.departure_time||'99:99'),tb=String(b?.departure_time||'99:99');
    return ta.localeCompare(tb)||routeDistanceKm(currentTrip?.origin||'',a?.origin||'')-routeDistanceKm(currentTrip?.origin||'',b?.origin||'');
  }
  function mlBuildMergedRoute(trip, shipments){
    if(!trip)return {points:[],distance:0,baseDistance:0,detour:0};
    const list=(shipments||[]).filter(Boolean);
    const baseDistance=routeDistanceKm(trip.origin||'',trip.destination||'');
    if(!list.length)return {points:[trip.origin,trip.destination].filter(Boolean),distance:baseDistance,baseDistance,detour:0};
    // Heuristic nhẹ: ưu tiên pickup theo giờ yêu cầu; sau pickup mới được phép giao đơn đó.
    const pending=list.map((s,i)=>({s,i,picked:false,delivered:false}));
    const points=[]; let current=trip.origin||''; let distance=0;
    while(pending.some(x=>!x.delivered)){
      const available=[];
      pending.forEach(x=>{
        if(!x.picked){available.push({x,kind:'pickup',place:mlShipmentPointText(x.s,'pickup'),priority:0});}
        else if(!x.delivered){available.push({x,kind:'delivery',place:mlShipmentPointText(x.s,'delivery'),priority:1});}
      });
      available.sort((a,b)=>a.priority-b.priority || String(a.x.s.departure_time||'99:99').localeCompare(String(b.x.s.departure_time||'99:99')) || routeDistanceKm(current,a.place)-routeDistanceKm(current,b.place));
      const next=available[0]; if(!next)break;
      const d=routeDistanceKm(current,next.place); distance+=d; current=next.place; points.push({shipment:next.x.s,kind:next.kind,place:next.place,distanceFromPrev:d});
      if(next.kind==='pickup')next.x.picked=true; else next.x.delivered=true;
    }
    distance+=routeDistanceKm(current,trip.destination||'');
    return {points,distance,baseDistance,detour:Math.max(0,distance-baseDistance)};
  }
  function mlRouteWithoutShipment(trip, shipments, omitId){
    return mlBuildMergedRoute(trip,(shipments||[]).filter(s=>String(s.id)!==String(omitId))).distance;
  }
  function mlCostAllocation(trip, shipments, selection){
    const list=(shipments||[]).filter(Boolean);
    const route=mlBuildMergedRoute(trip,list);
    const rate=mlRate(trip);
    const baseFare=Math.round(rate*route.baseDistance);
    const totalFare=Math.round(rate*route.distance);
    const detourFare=Math.max(0,totalFare-baseFare);
    const weights=list.map(s=>Math.max(0,Number(selection?.[String(s.id)]??s.weight??0)));
    const totalWeight=weights.reduce((a,b)=>a+b,0);
    const marginals=list.map((s,i)=>Math.max(0,route.distance-mlRouteWithoutShipment(trip,list,s.id)));
    const marginalSum=marginals.reduce((a,b)=>a+b,0);
    const alloc={};
    list.forEach((s,i)=>{
      const weightShare=totalWeight>0?weights[i]/totalWeight:1/list.length;
      const basePart=Math.round(baseFare*weightShare);
      const detourPart=marginalSum>0?Math.round(detourFare*(marginals[i]/marginalSum)):0;
      alloc[String(s.id)]={
        baseKm:route.baseDistance,
        mergedKm:route.distance,
        detourKm:Math.round((marginals[i]||0)*10)/10,
        basePart,
        detourPart,
        transport:basePart+detourPart,
        weightShare,
        marginalKm:marginals[i]||0
      };
    });
    // Sửa sai số làm tròn để tổng phân bổ đúng bằng tổng cước tuyến.
    let diff=totalFare-Object.values(alloc).reduce((a,x)=>a+x.transport,0);
    if(list.length&&diff){
      const target=list.slice().sort((a,b)=>Number(selection?.[String(b.id)]||b.weight||0)-Number(selection?.[String(a.id)]||a.weight||0))[0];
      alloc[String(target.id)].transport+=diff;
      alloc[String(target.id)].basePart+=diff;
    }
    const commission=Math.round(totalFare*ML_COMMISSION_RATE);
    return {route,rate,baseFare,totalFare,detourFare,commission,alloc,totalWeight};
  }
  /* [gộp v8] bỏ định nghĩa cũ của mergedTripCost (đã bị ghi đè ở lớp sau) */
  window.selectedTotalCost=function(){
    if(!currentTrip||!Object.keys(selected).length)return 0;
    const c=mergedTripCost(currentTrip,selected); return c?c.total:0;
  };
  /* [gộp v8] bỏ định nghĩa cũ của costBreakdownByWeight (đã bị ghi đè ở lớp sau) */
  /* [gộp v8] bỏ định nghĩa cũ của costBreakdown (đã bị ghi đè ở lớp sau) */

  const originalShowDetailV2=window.showSelectedDetail;
  window.showSelectedDetail=function(){
    if(typeof originalShowDetailV2==='function')originalShowDetailV2();
    if(!currentTrip||!Object.keys(selected).length)return;
    const cb=document.getElementById('detailCostBreakdown'); if(!cb)return;
    const c=mergedTripCost(currentTrip,selected);
    if(!c){cb.innerHTML='<b>Chi phí thực tế</b><br><span class="muted">Nhà vận tải chưa nhập giá cước theo km.</span>';return;}
    const rows=Object.keys(selected).map(id=>{
      const s=shipmentsCache.find(x=>String(x.id)===String(id)),a=c.alloc[id];
      return `<tr><td>${esc(s?.order_code||id)}</td><td>${fmt(a?.detourKm||0)} km</td><td>${fmtMoney(a?.transport||0)} đ</td><td>${fmtMoney(a?.commission||0)} đ</td><td>${fmtMoney(a?.loading||0)} đ</td><td><b>${fmtMoney(a?.total||0)} đ</b></td></tr>`;
    }).join('');
    cb.innerHTML=`<b>Chi phí tuyến ghép thực tế</b>
      <div class="small muted" style="margin-top:5px">Tuyến cơ sở: ${fmt(c.route.baseDistance)} km · Tuyến sau khi ghép: <b>${fmt(c.route.distance)} km</b> · Phát sinh do ghép: <b>${fmt(c.route.detour)} km</b></div>
      <div style="overflow:auto;margin-top:9px"><table style="width:100%;font-size:12px"><thead><tr><th>Đơn</th><th>Km phát sinh</th><th>Cước</th><th>2,5%</th><th>Xếp hàng</th><th>Tổng</th></tr></thead><tbody>${rows}</tbody></table></div>
      <div class="ml-price-detail">Tổng cước tuyến: <b>${fmtMoney(c.totalFare)} đ</b> · Phí nền tảng 2,5%: <b>${fmtMoney(c.commission)} đ</b>${c.loading?` · Phí xếp hàng: <b>${fmtMoney(c.loading)} đ</b>`:''} · <b>Tổng ${fmtMoney(c.total)} đ</b><br><span class="small muted">Km phát sinh của từng đơn được phân bổ theo phần đóng góp vào tuyến ghép; không mặc định thu “phụ phí người thứ 2/3”.</span></div>`;
  };

  // ===== Đánh giá hai chiều: Chủ hàng ↔ Nhà vận tải =====
  function mlRatingDirection(){return currentRole==='owner'?'owner_to_carrier':'carrier_to_owner';}
  function mlRatingKey(matchId){return `${String(matchId)}_${String(currentUserId||'')}_${mlRatingDirection()}`;}
  window.ratingKey=mlRatingKey;
  window.tripRating=function(trip){
    const r=getRatings(),vals=[];
    Object.values(r).forEach(x=>{
      if(x.direction!=='owner_to_carrier')return;
      const m=matchesCache.find(mm=>String(mm.id)===String(x.match_id));
      if(!m)return;
      if(String(m.trip_id)===String(trip?.id))vals.push(Number(x.stars||0));
    });
    if(!vals.length)return {avg:0,count:0};
    return {avg:Math.round(vals.reduce((a,b)=>a+b,0)/vals.length*10)/10,count:vals.length};
  };
  window.ownerRating=function(userId){
    const r=getRatings(),vals=[];
    Object.values(r).forEach(x=>{
      if(x.direction!=='carrier_to_owner'||String(x.target_user_id||'')!==String(userId||''))return;
      vals.push(Number(x.stars||0));
    });
    if(!vals.length)return {avg:0,count:0};
    return {avg:Math.round(vals.reduce((a,b)=>a+b,0)/vals.length*10)/10,count:vals.length};
  };
  window.openRatingModal=function(matchId){
    document.body.classList.add('modal-open');
    const mm=matchesCache.find(x=>String(x.id)===String(matchId));
    const delivery=latestDeliveryUpdate(matchId)?.status||'';
    if(mm?.status!=='Đã xác nhận'||!['Đã giao hàng','Hoàn tất'].includes(delivery)){alert('Chỉ có thể đánh giá sau khi đơn hàng đã giao hàng.');return;}
    const s=shipmentsCache.find(x=>String(x.id)===String(mm?.shipment_id)),t=tripsCache.find(x=>String(x.id)===String(mm?.trip_id));
    if(currentRole==='owner'&&String(s?.user_id)!==String(currentUserId)){alert('Bạn không có quyền đánh giá đơn này.');return;}
    if(currentRole==='carrier'&&String(t?.user_id)!==String(currentUserId)){alert('Bạn không có quyền đánh giá chuyến này.');return;}
    ratingTarget=String(matchId);
    const targetName=currentRole==='owner'?(t?.trip_code||'Nhà vận tải'):(s?.order_code||'Chủ hàng');
    const title=currentRole==='owner'?'⭐ Đánh giá nhà vận tải':'⭐ Đánh giá chủ hàng';
    const heading=document.querySelector('#ratingModal h2');if(heading)heading.textContent=title;
    document.getElementById('ratingSubtitle').textContent=`${targetName} · đánh giá sau khi giao nhận hoàn tất`;
    const existing=getRatings()[mlRatingKey(matchId)]||{};
    renderStars(existing.stars||0);
    document.getElementById('ratingComment').value=existing.comment||'';
    document.getElementById('ratingMsg').textContent='';
    document.getElementById('ratingModal').classList.add('show');
  };
  window.saveRating=function(){
    if(!ratingTarget)return;
    const box=document.getElementById('starPicker'),stars=Number(box?.dataset.value||0);
    if(!stars){document.getElementById('ratingMsg').textContent='Hãy chọn số sao.';return;}
    const m=matchesCache.find(x=>String(x.id)===String(ratingTarget));
    const s=shipmentsCache.find(x=>String(x.id)===String(m?.shipment_id)),t=tripsCache.find(x=>String(x.id)===String(m?.trip_id));
    const targetUserId=currentRole==='owner'?t?.user_id:s?.user_id;
    const r=getRatings();
    r[mlRatingKey(ratingTarget)]={match_id:String(ratingTarget),user_id:String(currentUserId||''),target_user_id:String(targetUserId||''),direction:mlRatingDirection(),stars,comment:document.getElementById('ratingComment').value.trim(),updated_at:new Date().toISOString()};
    localStorage.setItem('bm_ratings',JSON.stringify(r));
    closeRatingModal();renderReviews();renderSuitableVehicles();
  };
  window.renderReviews=function(){
    const box=document.getElementById('reviewArea');if(!box)return;
    const r=getRatings();
    const list=matchesCache.filter(m=>m.status==='Đã xác nhận' && ['Đã giao hàng','Hoàn tất'].includes(latestDeliveryUpdate(m.id)?.status||'') && !r[mlRatingKey(m.id)] && ((currentRole==='owner'&&shipmentsCache.some(s=>String(s.id)===String(m.shipment_id)&&String(s.user_id)===String(currentUserId)))||(currentRole==='carrier'&&tripsCache.some(t=>String(t.id)===String(m.trip_id)&&String(t.user_id)===String(currentUserId)))));
    if(!list.length){box.innerHTML='<div class="muted">Không có đơn nào đang chờ đánh giá.</div>';return;}
    box.innerHTML=list.slice(0,20).map(m=>{
      const s=shipmentsCache.find(x=>String(x.id)===String(m.shipment_id)),t=tripsCache.find(x=>String(x.id)===String(m.trip_id)),rr=r[mlRatingKey(m.id)];
      const target=currentRole==='owner'?(t?.trip_code||'Nhà vận tải'):(s?.order_code||'Chủ hàng');
      const done=rr?`<div>Đã đánh giá ${currentRole==='owner'?'nhà vận tải':'chủ hàng'}: <span class="ratingStars">${'★'.repeat(rr.stars)}${'☆'.repeat(5-rr.stars)}</span></div><div class="small muted">${esc(rr.comment||'Không có nhận xét')}</div><button class="btn ghost" style="margin-top:8px" onclick="openRatingModal('${esc(String(m.id))}')">✏️ Sửa đánh giá</button>`:`<button class="btn green" onclick="openRatingModal('${esc(String(m.id))}')">⭐ Đánh giá ${currentRole==='owner'?'nhà vận tải':'chủ hàng'}</button>`;
      return `<div class="matchCard"><b>${esc(s?.order_code||'Đơn')} ↔ ${esc(t?.trip_code||'Chuyến')}</b><p class="muted">${routeText(s?.origin||t?.origin,s?.destination||t?.destination)} · ${fmt(m.weight)} tấn · ${esc(target)}</p>${done}</div>`;
    }).join('');
  };

  // Khởi tạo preset kích thước và UI.
  document.addEventListener('DOMContentLoaded',()=>{syncVehicleDimensionPreset();updateShipmentVolumeUI();updateVehicleVolumeUI();updateTripEstimatedCost();});
  window.addEventListener('load',()=>{syncVehicleDimensionPreset();updateShipmentVolumeUI();updateVehicleVolumeUI();});
  // MEKONG FIX: các script khác gọi các hàm này nên phải xuất ra phạm vi toàn cục.
  try{
    window.ML_COMMISSION_RATE=ML_COMMISSION_RATE;
    window.mlSelectedShipments=mlSelectedShipments;
    window.mlBuildMergedRoute=mlBuildMergedRoute;
    window.mlRouteWithoutShipment=mlRouteWithoutShipment;
    if(typeof mlCostAllocation==='function') window.mlCostAllocation=mlCostAllocation;
  }catch(e){ console.warn('[ML] export helpers failed',e); }
})();