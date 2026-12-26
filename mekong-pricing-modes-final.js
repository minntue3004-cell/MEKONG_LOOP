/* MEKONG LOOP – PRICING MODES / MARKETPLACE FINAL LAYER
   Mô hình: nhà vận tải tự chọn cách báo giá; chủ hàng luôn nhìn thấy tổng tiền dự kiến.
   Các mode: per_km, per_trip, per_ton, per_m3, route_fixed.
*/
(function(){
  const ML_PRICING_VERSION='2.0';
  const PRICE_MODES={
    per_km:{label:'Theo km',unit:'đ/km'},
    per_trip:{label:'Theo chuyến',unit:'đ/chuyến'},
    per_ton:{label:'Theo tấn',unit:'đ/tấn'},
    per_m3:{label:'Theo m³',unit:'đ/m³'},
    route_fixed:{label:'Giá cố định tuyến',unit:'đ/tuyến'}
  };
  window.ML_PRICE_MODES=PRICE_MODES;
  function n(v){return Number(v)||0;}
  function parseMeta(x){
    try{const m=String(x?.notes||'').match(/\[ML_PRICING\](.*?)\[\/ML_PRICING\]/s);if(m){const o=JSON.parse(m[1]);return {version:o.version||ML_PRICING_VERSION,method:o.method||'per_km',value:n(o.value||x?.base_cost),detourRate:n(o.detourRate),minimum:n(o.minimum),currency:o.currency||'VND'};}}catch(e){}
    return {version:ML_PRICING_VERSION,method:'per_km',value:n(x?.base_cost||x?.estimated_base_cost),detourRate:0,minimum:0,currency:'VND'};
  }
  function formMeta(prefix){
    const p=prefix==='edit'?'e':'';
    const method=document.getElementById(p+'PricingMethod')?.value||'per_km';
    return {version:ML_PRICING_VERSION,method,value:n(document.getElementById(p+'BaseCost')?.value),detourRate:n(document.getElementById(p+'DetourRate')?.value),minimum:0,currency:'VND'};
  }
  /* [gộp v8] bỏ định nghĩa cũ của mlPricingForm (đã bị ghi đè ở lớp sau) */
  window.mlPricingUnit=function(x){return PRICE_MODES[x?.method||'per_km']?.unit||'đ';};
  window.mlPricingLabel=function(x){return PRICE_MODES[x?.method||'per_km']?.label||'Theo km';};
  window.mlPricing=function(trip){return parseMeta(trip);};
  window.mlPricingDisplay=function(trip){const p=parseMeta(trip);return p.value?`${fmtMoney(p.value)} ${PRICE_MODES[p.method]?.unit||'đ'}`:'Chưa cập nhật';};
  function cargoVol(s){
    const d=readCargoDims(s); if(!d||!d.length||!d.width||!d.height)return 0;
    return n(d.length)*n(d.width)*n(d.height)*Math.max(1,n(d.packages||1));
  }
  function priceBasis(shipment){return {weight:n(shipment?.weight),volume:cargoVol(shipment)};}
  function round1000(v){return Math.round(Math.max(0,n(v))/1000)*1000;}
  function transportFor(method,value,shipment,distance){
    const b=priceBasis(shipment);
    if(method==='per_km')return value*Math.max(0,n(distance));
    if(method==='per_ton')return value*b.weight;
    if(method==='per_m3')return value*b.volume;
    return value;
  }
  function mergedBasis(list,selection,method){
    const rows=list.map(s=>({s,w:Math.max(0,n(selection?.[String(s.id)]??s.weight)),v:cargoVol(s)}));
    return {rows,totalW:rows.reduce((a,x)=>a+x.w,0),totalV:rows.reduce((a,x)=>a+x.v,0)};
  }
  function allocationShare(row,basis,method){
    if(method==='per_m3' && basis.totalV>0)return row.v/basis.totalV;
    if(method==='per_ton' && basis.totalW>0)return row.w/basis.totalW;
    return basis.totalW>0?row.w/basis.totalW:(basis.rows.length?1/basis.rows.length:0);
  }
  function effectiveDistanceCost(p,route){
    if(p.method==='per_km')return p.value*Math.max(0,n(route?.distance));
    const detour=Math.max(0,n(route?.detour));
    return p.value + (p.detourRate>0?detour*p.detourRate:0);
  }
  /* [gộp v8] bỏ định nghĩa cũ của mlTransportForShipment (đã bị ghi đè ở lớp sau) */
  window.mlMergedPricing=function(trip,list,selection){
    const p=parseMeta(trip), route=mlBuildMergedRoute(trip,list||[]), basis=mergedBasis(list||[],selection,p.method);
    const baseDistance=Math.max(0,n(route.baseDistance)), mergedDistance=Math.max(0,n(route.distance)), detourKm=Math.max(0,n(route.detour));
    let baseFare=0, detourFare=0;
    if(p.method==='per_km'){
      baseFare=p.value*baseDistance;
      detourFare=p.value*detourKm;
    }else if(p.method==='per_ton'){
      baseFare=p.value*basis.totalW;
      detourFare=p.detourRate*detourKm;
    }else if(p.method==='per_m3'){
      baseFare=p.value*basis.totalV;
      detourFare=p.detourRate*detourKm;
    }else{
      baseFare=p.value;
      detourFare=p.detourRate*detourKm;
    }
    const totalTransport=round1000(Math.max(baseFare+detourFare,p.minimum||0));
    const marginals=(list||[]).map(s=>Math.max(0,route.distance-mlRouteWithoutShipment(trip,list,s.id)));
    const marginalSum=marginals.reduce((a,b)=>a+b,0);
    const alloc={};
    (basis.rows||[]).forEach((row,i)=>{
      const share=allocationShare(row,basis,p.method);
      const basePart=Math.round(baseFare*share);
      const detourPart=marginalSum>0?Math.round(detourFare*(marginals[i]/marginalSum)):Math.round(detourFare*share);
      const transport=basePart+detourPart;
      alloc[String(row.s.id)]={basePart,detourPart,transport,share,detourKm:Math.round((marginals[i]||0)*10)/10,mergedKm:mergedDistance,baseKm:baseDistance};
    });
    let diff=totalTransport-Object.values(alloc).reduce((a,x)=>a+x.transport,0);
    if(diff && Object.keys(alloc).length){const id=Object.keys(alloc).sort((a,b)=>(alloc[b].share||0)-(alloc[a].share||0))[0];alloc[id].transport+=diff;alloc[id].basePart+=diff;}
    const commission=round1000(totalTransport*ML_COMMISSION_RATE);
    return {pricing:p,route,baseFare,detourFare,totalTransport,commission,alloc,basis,total:totalTransport+commission};
  };
  window.mergedTripCost=function(trip,selection){
    const list=mlSelectedShipments(trip,selection); if(!trip||!list.length)return null;
    const a=mlMergedPricing(trip,list,selection); let loading=0;
    list.forEach(s=>{const id=String(s.id),f=handlingFeeForShipment(s);loading+=f;if(a.alloc[id]){a.alloc[id].loading=f;a.alloc[id].commission=round1000(a.alloc[id].transport*ML_COMMISSION_RATE);a.alloc[id].total=a.alloc[id].transport+a.alloc[id].commission+f;}});
    let cdiff=a.commission-Object.values(a.alloc).reduce((x,y)=>x+(y.commission||0),0); if(cdiff&&list.length)a.alloc[String(list[0].id)].commission+=cdiff,a.alloc[String(list[0].id)].total+=cdiff;
    a.loading=loading;a.total=a.totalTransport+a.commission+loading;return a;
  };
  /* [gộp v8] bỏ định nghĩa cũ của costBreakdownByWeight (đã bị ghi đè ở lớp sau) */
  /* [gộp v8] bỏ định nghĩa cũ của costBreakdown (đã bị ghi đè ở lớp sau) */
  /* [gộp v8] bỏ định nghĩa cũ của finalMatchCost (đã bị ghi đè ở lớp sau) */
  /* [gộp v8] bỏ định nghĩa cũ của estimateShipmentCost (đã bị ghi đè ở lớp sau) */
  /* [gộp v8] bỏ định nghĩa cũ của updateTripEstimatedCost (đã bị ghi đè ở lớp sau) */
  window.updateEditEstimatedCost=function(){const el=document.getElementById('eEstimatedCost'),p=formMeta('edit');if(el)el.value=p.value?`${fmtMoney(p.value)} ${PRICE_MODES[p.method].unit}`:'Chưa nhập';};

  function injectPricingUI(prefix,existing){
    const id=prefix==='edit'?'e':'t',base=document.getElementById(id+'BaseCost');if(!base||document.getElementById(id+'PricingMethod'))return;
    const wrap=base.closest('div');
    const box=document.createElement('div');box.innerHTML=`<label>Phương thức tính cước *</label><select id="${id}PricingMethod"><option value="per_km">Theo km — đ/km</option><option value="per_trip">Theo chuyến — đ/chuyến</option><option value="per_ton">Theo tấn — đ/tấn</option><option value="per_m3">Theo m³ — đ/m³</option><option value="route_fixed">Giá cố định tuyến — đ/tuyến</option></select><div class="privateHint" id="${id}PricingHint"></div>`;
    wrap.parentNode.insertBefore(box,wrap);
    const d=document.createElement('div');d.innerHTML=`<label>Phí phát sinh do lệch tuyến (tùy chọn, đ/km)</label><input id="${id}DetourRate" type="number" min="0" step="500" placeholder="0 = không thu riêng"><div class="privateHint">Chỉ dùng khi ghép nhiều đơn làm tuyến dài hơn. Không tự động thu “phụ phí đơn thứ 2/3”.</div>`;wrap.parentNode.insertBefore(d,wrap.nextSibling);
    const method=document.getElementById(id+'PricingMethod'),det=document.getElementById(id+'DetourRate');
    const p=existing||{method:'per_km',detourRate:0};method.value=PRICE_MODES[p.method]?p.method:'per_km';det.value=p.detourRate||'';
    function sync(){const m=PRICE_MODES[method.value];base.placeholder=`Ví dụ: ${method.value==='per_km'?'15.000':method.value==='per_trip'?'2.000.000':method.value==='per_ton'?'500.000':method.value==='per_m3'?'300.000':'2.000.000'} ${m.unit}`;document.getElementById(id+'PricingHint').textContent=`Nhà vận tải nhập ${m.unit}. Chủ hàng sẽ luôn thấy tổng chi phí dự kiến cho đơn đã chọn.`;updateTripEstimatedCost();updateEditEstimatedCost();}
    method.addEventListener('change',sync);base.addEventListener('input',()=>{updateTripEstimatedCost();updateEditEstimatedCost();});det.addEventListener('input',updateTripEstimatedCost);sync();
  }
  /* [gộp v8] đã hấp thụ lớp bọc của v33: ô "Phí lệch tuyến" để trống => detourRate=null (tự quy đổi từ cước); nhập số (kể cả 0) => dùng đúng số đó */
  window.mlPricingForm=function(prefix){const id=prefix==='edit'?'e':'t';const det=document.getElementById(id+'DetourRate');return {version:ML_PRICING_VERSION,method:document.getElementById(id+'PricingMethod')?.value||'per_km',value:n(document.getElementById(id+'BaseCost')?.value),detourRate:(det&&String(det.value).trim()==='')?null:n(det?.value),minimum:0,currency:'VND'};};

  // Bộ lọc xe: so sánh bằng tổng chi phí dự kiến của đúng đơn, không so giá/km.
  const oldRender=window.renderSuitableVehicles;
  window.renderSuitableVehicles=function(){
    if(currentRole!=='owner'){if(typeof oldRender==='function')oldRender();return;}
    const body=document.getElementById('suitableVehiclesResults'),sh=shipmentsCache.find(x=>String(x.id)===String(ownerSelectedShipmentId));if(!body||!sh){if(typeof oldRender==='function')oldRender();return;}
    const maxPrice=n(document.getElementById('vehicleFilterMaxPrice')?.value),minRating=n(document.getElementById('vehicleFilterRating')?.value),sort=document.getElementById('vehicleSort')?.value||'match';
    const origin=document.getElementById('vehicleSearchOrigin')?.value||sh.origin||'',dest=document.getElementById('vehicleSearchDest')?.value||sh.destination||'',date=document.getElementById('vehicleSearchDate')?.value||sh.departure_date||'',type=document.getElementById('vehicleSearchType')?.value||'';
    let trips=tripsCache.map(t=>{const remain=tripAvailableCapacity(t),compat=getShipmentCompatibility(sh,t),rating=tripRating(t),price=costBreakdownByWeight(sh,t,n(sh.weight));const routeOk=(!origin||!dest)||((t.origin===origin&&t.destination===dest)||(t.origin===dest&&t.destination===origin));const dateOk=!date||!t.departure_date||Math.abs((new Date(t.departure_date+'T00:00:00')-new Date(date+'T00:00:00'))/86400000)<1;const typeOk=!type||vehicleCategory(t.vehicle_type)===type;return {...t,remain,compatibility:compat.ok&&routeOk&&dateOk&&typeOk&&n(sh.weight)<=remain+1e-9,score:matchScore(sh,t),rating,price};}).filter(t=>t.remain>0&&String(t.user_id)!==String(currentUserId||'')&&t.compatibility&&(!maxPrice||t.price.total<=maxPrice)&&(!minRating||t.rating.avg>=minRating));
    trips.sort((a,b)=>sort==='priceAsc'?(a.price.total||Infinity)-(b.price.total||Infinity):sort==='ratingDesc'?(b.rating.avg||0)-(a.rating.avg||0):sort==='timeAsc'?String(a.departure_time||'99:99').localeCompare(String(b.departure_time||'99:99')):b.score-a.score);
    const count=document.getElementById('vehicleResultCount');if(count)count.textContent=trips.length?`Tìm thấy ${trips.length} xe phù hợp · so sánh chi phí thực tế dự kiến`:'Không có xe phù hợp với bộ lọc';
    if(!trips.length){body.innerHTML='<tr><td colspan="8" class="muted" style="padding:24px;text-align:center">⚠️ Không có xe phù hợp. Hãy nới bộ lọc hoặc chọn đơn khác.</td></tr>';return;}
    body.innerHTML=trips.slice(0,20).map(t=>{const code=t.trip_code||('CX-'+String(t.id).slice(0,6).toUpperCase()),plate=t.plate_number||t.license_plate||t.plate||'Chưa cập nhật',p=mlPricing(t),status=sh.order_type==='Đơn hàng nguyên chuyến'?'<span class="small matchTag full">🚛 Xe trống</span>':'<span class="small matchTag merge">🤝 Nhận ghép</span>',ratingText=t.rating.count?`<span class="ml-rating-inline">⭐ ${t.rating.avg.toFixed(1)}/5</span>`:'<span class="ml-rating-empty">☆ Chưa có đánh giá</span>',warning=tripWarningLabel(t);return `<tr class="ml-clickable-row" onclick="selectVehicleForOwner('${esc(String(t.id))}')"><td><b>${esc(code)}</b><br><span class="small muted">${esc(t.vehicle_type||'Xe')}</span><br><span class="small">${esc(plate)}</span><br>${status}</td><td>${routeText(t.origin,t.destination,t.origin_ward,t.destination_ward)}</td><td>${esc(t.departure_date||'—')}<br>${esc(t.departure_time||'—')}</td><td><b>${fmt(t.remain)} tấn</b></td><td><span class="ml-rate"><b>${fmtMoney(t.price.total)} đ</b></span><br><span class="small muted">${esc(PRICE_MODES[p.method]?.label||'Theo km')} · ${fmtMoney(p.value)} ${esc(PRICE_MODES[p.method]?.unit||'đ')}</span><br><small class="muted">Đã gồm 2,5% phí nền tảng, chưa gồm phát sinh ngoài dữ liệu</small></td><td>${ratingText}${warning?`<br><span class="ml-warning-separate">${warning}</span>`:''}</td><td class="score">★ ${Math.min(100,t.score)}%</td><td><button class="btn green" onclick="event.stopPropagation();selectVehicleForOwner('${esc(String(t.id))}')">Xem chi phí</button></td></tr>`;}).join('');
  };

  function updateDetailPricing(){
    if(!currentTrip||!Object.keys(selected||{}).length)return;const cb=document.getElementById('detailCostBreakdown');if(!cb)return;const c=mergedTripCost(currentTrip,selected);if(!c)return;
    const p=c.pricing,rows=Object.keys(selected).map(id=>{const s=shipmentsCache.find(x=>String(x.id)===String(id)),a=c.alloc[id]||{};return `<tr><td>${esc(s?.order_code||id)}</td><td>${fmt(a.detourKm||0)} km</td><td>${fmtMoney(a.transport||0)} đ</td><td>${fmtMoney(a.commission||0)} đ</td><td>${fmtMoney(a.loading||0)} đ</td><td><b>${fmtMoney(a.total||0)} đ</b></td></tr>`;}).join('');
    cb.innerHTML=`<b>Chi phí tuyến ghép</b><div class="small muted" style="margin-top:5px">Cách tính: <b>${esc(PRICE_MODES[p.method]?.label||'Theo km')}</b> · Mức nhà vận tải nhập: <b>${fmtMoney(p.value)} ${esc(PRICE_MODES[p.method]?.unit||'đ')}</b>${p.detourRate?` · Phát sinh lệch tuyến: ${fmtMoney(p.detourRate)} đ/km`:''}</div><div class="small muted">Tuyến cơ sở ${fmt(c.route.baseDistance)} km → tuyến ghép ${fmt(c.route.distance)} km · phát sinh ${fmt(c.route.detour)} km.</div><div style="overflow:auto;margin-top:9px"><table style="width:100%;font-size:12px"><thead><tr><th>Đơn</th><th>Km phát sinh</th><th>Cước</th><th>2,5%</th><th>Xếp hàng</th><th>Tổng</th></tr></thead><tbody>${rows}</tbody></table></div><div class="ml-price-detail">Tổng cước vận chuyển: <b>${fmtMoney(c.totalTransport)} đ</b> · Phí nền tảng 2,5%: <b>${fmtMoney(c.commission)} đ</b> · Phí xếp hàng: <b>${fmtMoney(c.loading)} đ</b> · <b>Tổng: ${fmtMoney(c.total)} đ</b><br><span class="small muted">Không thu cố định phụ phí “đơn thứ 2/3”; chỉ phân bổ phần chi phí thực tế phát sinh từ tuyến ghép.</span></div>`;
  }
  const oldShow=window.showSelectedDetail;window.showSelectedDetail=function(){if(typeof oldShow==='function')oldShow();updateDetailPricing();};

  function injectEditWhenReady(){const base=document.getElementById('eBaseCost');if(base&&!document.getElementById('ePricingMethod'))injectPricingUI('edit',parseMeta(currentEditTrip||{}));}
  // currentEditTrip may not exist; observe modal creation and infer from eBaseCost value.
  const obs=new MutationObserver(()=>{if(document.getElementById('eBaseCost')&&!document.getElementById('ePricingMethod'))injectPricingUI('edit',null);});/* performance: no body observer */
  document.addEventListener('DOMContentLoaded',()=>{injectPricingUI('trip',parseMeta({base_cost:n(document.getElementById('tBaseCost')?.value)}));const sel=document.getElementById('tPricingMethod');if(sel)sel.addEventListener('change',updateTripEstimatedCost);});
  window.addEventListener('load',()=>{injectPricingUI('trip',parseMeta({base_cost:n(document.getElementById('tBaseCost')?.value)}));});
})();