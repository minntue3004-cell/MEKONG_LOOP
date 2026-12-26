(function(){
  'use strict';
  const $=id=>document.getElementById(id);
  const E=v=>typeof esc==='function'?esc(v):String(v??'');
  const F=v=>typeof fmt==='function'?fmt(v):Number(v||0).toLocaleString('vi-VN');
  const M=v=>typeof fmtMoney==='function'?fmtMoney(v):Number(v||0).toLocaleString('vi-VN');
  const owner=()=>String(typeof currentRole!=='undefined'?currentRole:'')==='owner';
  function selectedOrdersSafe(){
    const cache=Array.isArray(window.shipmentsCache)?window.shipmentsCache:(typeof shipmentsCache!=='undefined'?shipmentsCache:[]);
    const ids=Array.isArray(window.ownerSelectedShipmentIds)?window.ownerSelectedShipmentIds.map(String):[];
    return cache.filter(s=>ids.includes(String(s.id)));
  }
  function safeCompat(s,t){
    try{return typeof getShipmentCompatibility==='function'?getShipmentCompatibility(s,t):{ok:true,reason:''};}
    catch(e){console.warn('compatibility error',e);return {ok:false,reason:'Không kiểm tra được điều kiện ghép'};}
  }
  function safeScore(s,t){try{return typeof matchScore==='function'?Number(matchScore(s,t)||0):0}catch(e){return 0}}
  function safeCost(s,t){try{
    if(typeof finalMatchCost==='function'){
      const x=finalMatchCost(s,t,Number(s.weight||0));
      if(typeof x==='number')return x;
      if(x&&typeof x.total==='number')return x.total;
    }
  }catch(e){console.warn('cost error',e)}
  return 0;}
  function safeRemain(t){
    try{
      if(typeof tripAvailableCapacity==='function')return Math.max(0,Number(tripAvailableCapacity(t)||0));
    }catch(e){}
    return Math.max(0,Number(t.capacity||0)-Number(t.loaded||0)-Number(t.matched_weight||0));
  }
  function safeRating(t){try{return typeof tripRating==='function'?tripRating(t):{avg:0,count:0}}catch(e){return {avg:0,count:0}}}
  function safeMerge(t){try{return typeof tripAllowsMerge==='function'?tripAllowsMerge(t):t.allow_merge!==false}catch(e){return t.allow_merge!==false}}
  async function loadTripsFresh(){
    if(typeof db==='undefined')throw new Error('Chưa kết nối Supabase (db chưa sẵn sàng).');
    const r=await db.from('bm_trips').select('*').order('departure_date',{ascending:true}).order('departure_time',{ascending:true}).limit(500);
    if(r.error)throw new Error(r.error.message||'Không đọc được bm_trips');
    const data=Array.isArray(r.data)?r.data:[];
    try{if(typeof tripsCache!=='undefined')tripsCache=data;}catch(e){}
    window.__mlFreshTrips=data;
    return data;
  }
  window.mlRenderOwnerVehiclesSafe=async function(){
    if(!owner())return;
    const body=$('suitableVehiclesResults'),count=$('vehicleResultCount');
    const orders=selectedOrdersSafe();
    if(!body)return;
    if(!orders.length){body.innerHTML='<tr><td colspan="8" style="padding:24px;text-align:center">📦 Hãy chọn ít nhất một đơn hàng.</td></tr>';return;}
    const total=orders.reduce((a,s)=>a+Number(s.weight||0),0);
    if(count)count.textContent='Bước 2/3 · Đang tải chuyến xe…';
    let trips;
    try{trips=await loadTripsFresh();}
    catch(e){
      console.error('LOAD TRIPS ERROR:',e);
      if(count)count.textContent='Không tải được dữ liệu chuyến xe';
      body.innerHTML=`<tr><td colspan="8" style="padding:24px;text-align:center;color:#b42318">⚠️ Không tải được danh sách xe.<br><span class="small">${E(e.message||e)}</span><br><button class="btn primary" style="margin-top:10px" onclick="window.mlRenderOwnerVehiclesSafe()">↻ Thử lại</button></td></tr>`;
      return;
    }
    const first=orders[0];
    const origin=$('vehicleSearchOrigin')?.value||first.origin||'';
    const dest=$('vehicleSearchDest')?.value||first.destination||'';
    const date=$('vehicleSearchDate')?.value||first.departure_date||'';
    const type=$('vehicleSearchType')?.value||'';
    const full=orders.some(s=>s.order_type==='Đơn hàng nguyên chuyến'||s.allow_merge===false);
    const result=[];
    for(const t of trips){
      try{
        if(String(t.user_id)===String(typeof currentUserId!=='undefined'?currentUserId:''))continue;
        if(typeof tripAvailableForMatching==='function' && !tripAvailableForMatching(t))continue;
        const remain=safeRemain(t); if(remain+1e-9<total||remain<=0)continue;
        const checks=orders.map(s=>safeCompat(s,t));
        if(!checks.every(c=>c&&c.ok))continue;
        if(full){if(safeMerge(t)||Number(t.loaded||0)+Number(t.matched_weight||0)>1e-9)continue;}
        else if(!safeMerge(t))continue;
        const routeOk=(!origin||!dest)||(
          (typeof samePlace==='function' ? samePlace(t.origin,origin)&&samePlace(t.destination,dest) : String(t.origin)===String(origin)&&String(t.destination)===String(dest)) ||
          (typeof samePlace==='function' ? samePlace(t.origin,dest)&&samePlace(t.destination,origin) : String(t.origin)===String(dest)&&String(t.destination)===String(origin))
        );
        if(!routeOk)continue;
        const dateOk=!date||!t.departure_date||Math.abs((new Date(String(t.departure_date).slice(0,10)+'T00:00:00')-new Date(String(date).slice(0,10)+'T00:00:00'))/86400000)<1;
        if(!dateOk)continue;
        const typeOk=!type||typeof vehicleCategory!=='function'||vehicleCategory(t.vehicle_type)===type;
        if(!typeOk)continue;
        const scores=orders.map((s,i)=>safeScore(s,t));
        const rating=safeRating(t);
        const price=orders.reduce((a,s)=>a+safeCost(s,t),0);
        result.push({...t,remain,score:scores.length?Math.round(scores.reduce((a,b)=>a+b,0)/scores.length):0,rating,price});
      }catch(e){console.warn('Skip trip due to row error',t?.id,e)}
    }
    result.sort((a,b)=>(b.score-a.score)||(a.price-b.price));
    if(count)count.textContent=result.length?`Bước 2/3 · Tìm thấy ${result.length} xe · ${orders.length} đơn · Tổng ${F(total)} tấn`:`Bước 2/3 · Chưa có xe phù hợp cho ${orders.length} đơn (${F(total)} tấn)`;
    if(!result.length){body.innerHTML=`<tr><td colspan="8" style="padding:24px;text-align:center">⚠️ Không có xe phù hợp với toàn bộ ${orders.length} đơn đã chọn.<br><span class="small muted">Hãy kiểm tra tuyến, ngày, tải trọng hoặc điều kiện nhận ghép.</span></td></tr>`;return;}
    body.innerHTML=result.slice(0,30).map(t=>`<tr>
      <td><b>${E(t.trip_code||('CX-'+String(t.id).slice(0,6).toUpperCase()))}</b><br><span class="small">${E(t.vehicle_type||'Xe')}</span><br><span class="small">🚘 ${E(t.vehicle_plate||t.plate_number||t.plate||'—')}</span></td>
      <td><b>${E(t.origin||'—')} → ${E(t.destination||'—')}</b></td>
      <td>${E(t.departure_date||'—')}<br>${E(t.departure_time||'—')}</td>
      <td><b>${F(t.remain)} tấn</b><br><span class="small">Cần ${F(total)} tấn</span></td>
      <td><b>${M(t.price)} đ</b></td>
      <td>${t.rating?.count?`⭐ ${Number(t.rating.avg).toFixed(1)}/5`:'☆ Chưa đánh giá'}</td>
      <td><b>★ ${Math.min(100,Math.round(t.score))}%</b></td>
      <td><button class="btn green" onclick="window.mlSelectOwnerMultiVehicleSafe('${E(String(t.id))}')">Chọn xe</button></td>
    </tr>`).join('');
  };
  window.mlSelectOwnerMultiVehicleSafe=function(id){
    const orders=selectedOrdersSafe();
    const trips=Array.isArray(window.__mlFreshTrips)?window.__mlFreshTrips:(typeof tripsCache!=='undefined'?tripsCache:[]);
    const t=trips.find(x=>String(x.id)===String(id));
    if(!t||!orders.length){alert('Chưa có đơn hoặc chuyến xe.');return;}
    const remain=safeRemain(t),total=orders.reduce((a,s)=>a+Number(s.weight||0),0);
    if(total>remain+1e-9){alert('Tổng khối lượng vượt tải trọng còn lại của xe.');return;}
    const bad=orders.map(s=>({s,c:safeCompat(s,t)})).find(x=>!x.c.ok);
    if(bad){alert(`Đơn ${bad.s.order_code||bad.s.id} chưa phù hợp: ${bad.c.reason||'không xác định'}`);return;}
    selected={};orders.forEach(s=>selected[String(s.id)]=Number(s.weight||0));
    currentTripId=t.id;currentTrip=t;
    if(typeof showSelectedDetail==='function')showSelectedDetail();
    else if(typeof go==='function')go('detail');
  };
  const oldFinish=window.mlFinalFinishOwnerSelection;
  window.mlFinalFinishOwnerSelection=async function(){
    if(!owner())return;
    const orders=selectedOrdersSafe();
    if(!orders.length){alert('Vui lòng tick ít nhất một đơn hàng trước khi sang bước tiếp theo.');return;}
    const full=orders.some(s=>s.order_type==='Đơn hàng nguyên chuyến'||s.allow_merge===false);
    if(full&&orders.length>1){alert('Đơn nguyên chuyến phải được chọn riêng, không ghép chung với đơn khác.');return;}
    const card=$('suitableVehiclesCard');card?.classList.remove('ml-owner-hide');
    await window.mlRenderOwnerVehiclesSafe();
    card?.scrollIntoView({behavior:'smooth',block:'start'});
  };
})();