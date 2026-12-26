/* MEKONG LOOP — Yêu cầu cuối: giá chỉ xuất hiện khi chọn xe / có yêu cầu ghép */
(function(){
  function money(v){return (Number(v)||0).toLocaleString('vi-VN',{maximumFractionDigits:0})+' đ';}
  function safe(v){return typeof esc==='function'?esc(v):String(v??'');}
  function selectedShipment(){
    if(typeof currentRole==='undefined'||currentRole!=='owner') return null;
    return (typeof shipmentsCache!=='undefined'?shipmentsCache:[]).find(x=>String(x.id)===String(typeof ownerSelectedShipmentId!=='undefined'?ownerSelectedShipmentId:''))||null;
  }
  function quote(sh,t){
    try{
      const w=Number(sh?.weight||0);
      const c=typeof costBreakdownByWeight==='function'?costBreakdownByWeight(sh,t,w):null;
      const total=Number(c?.total||0);
      return {total,transport:Number(c?.transport||0),commission:Number(c?.commission||0),loading:Number(c?.loading||0),distance:Number(c?.distance||0)};
    }catch(e){return {total:0,transport:0,commission:0,loading:0,distance:0};}
  }

  /* 1) Chủ hàng đăng đơn: tuyệt đối không hiện chi phí dự kiến. */
  function hideOwnerPostingCost(){
    if(typeof currentRole!=='undefined' && currentRole==='owner'){
      const el=document.getElementById('sEstimatedCost');
      if(el){
        el.value='Chi phí hiển thị sau khi chọn xe';
        const wrap=el.closest('.full')||el.parentElement;
        if(wrap) wrap.style.display='none';
      }
      document.querySelectorAll('#shipment .costExplainCard,#shipment .uxMicrocopy').forEach(x=>x.remove());
    }
  }

  /* 2) Chủ hàng chọn đơn -> mỗi chuyến hiện một mức giá riêng cho đúng đơn đó.
        Hai con số được gọi là "Chi phí đơn hàng" và "Tổng chi phí xe cho đơn này"
        nhưng luôn lấy từ cùng một quote để không thể lệch nhau. */
  function renderOwnerMarketplace(){
    if(typeof currentRole==='undefined' || currentRole!=='owner') return;
    const body=document.getElementById('suitableVehiclesResults');
    const sh=selectedShipment();
    if(!body||!sh)return;

    const maxPrice=Number(document.getElementById('vehicleFilterMaxPrice')?.value||0)||0;
    const minRating=Number(document.getElementById('vehicleFilterRating')?.value||0)||0;
    const minCapacity=Number(document.getElementById('vehicleFilterMinCapacity')?.value||0)||0;
    const merge=document.getElementById('vehicleFilterMerge')?.value||'all';
    const loading=document.getElementById('vehicleFilterLoading')?.value||'all';
    const sort=document.getElementById('vehicleSort')?.value||'match';
    const origin=document.getElementById('vehicleSearchOrigin')?.value||sh.origin||'';
    const dest=document.getElementById('vehicleSearchDest')?.value||sh.destination||'';
    const date=document.getElementById('vehicleSearchDate')?.value||sh.departure_date||'';
    const type=document.getElementById('vehicleSearchType')?.value||'';

    let trips=(typeof tripsCache!=='undefined'?tripsCache:[]).map(t=>{
      const remain=tripAvailableCapacity(t);
      const compat=getShipmentCompatibility(sh,t);
      const rating=typeof tripRating==='function'?tripRating(t):{avg:0,count:0};
      const price=quote(sh,t);
      const routeOk=(!origin||!dest)||((t.origin===origin&&t.destination===dest)||(t.origin===dest&&t.destination===origin));
      const dateOk=!date||!t.departure_date||Math.abs((new Date(t.departure_date+'T00:00:00')-new Date(date+'T00:00:00'))/86400000)<1;
      const typeOk=!type||vehicleCategory(t.vehicle_type)===type;
      const acceptsMerge=tripAllowsMerge(t);
      const supportsLoading=/Hỗ trợ xếp hàng\s*:\s*Có/i.test(String(t.notes||'')) || /\bloading_support\b/i.test(String(t.loading_support||''));
      return {...t,remain,compatibility:compat.ok&&routeOk&&dateOk&&typeOk&&Number(sh.weight||0)<=remain+1e-9,score:matchScore(sh,t),rating,price,acceptsMerge,supportsLoading};
    }).filter(t=>{
      if(t.remain<=0||String(t.user_id)===String(currentUserId||''))return false;
      if(!t.compatibility)return false;
      if(maxPrice&&t.price.total>maxPrice)return false;
      if(minRating&&(!t.rating.count||t.rating.avg<minRating))return false;
      if(minCapacity&&t.remain<minCapacity)return false;
      if(merge==='merge'&&!t.acceptsMerge)return false;
      if(merge==='full'&&t.acceptsMerge)return false;
      if(loading==='yes'&&!t.supportsLoading)return false;
      if(loading==='no'&&t.supportsLoading)return false;
      return true;
    });

    trips.sort((a,b)=>{
      if(sort==='priceAsc')return (a.price.total||Infinity)-(b.price.total||Infinity);
      if(sort==='ratingDesc')return (b.rating.avg||0)-(a.rating.avg||0);
      if(sort==='timeAsc')return String(a.departure_time||'99:99').localeCompare(String(b.departure_time||'99:99'));
      if(sort==='capacityDesc')return (b.remain||0)-(a.remain||0);
      return (b.score||0)-(a.score||0)||(a.price.total||Infinity)-(b.price.total||Infinity);
    });

    const count=document.getElementById('vehicleResultCount');
    if(count)count.textContent=trips.length?`Tìm thấy ${trips.length} chuyến xe · giá đã tính riêng cho đơn ${sh.order_code||''}`:'Không có chuyến xe phù hợp';
    if(!trips.length){
      body.innerHTML='<tr><td colspan="8" class="muted" style="padding:24px;text-align:center">⚠️ Chưa có chuyến xe đáp ứng tuyến, ngày, tải trọng và loại xe của đơn.</td></tr>';
      return;
    }

    body.innerHTML=trips.slice(0,20).map(t=>{
      const code=t.trip_code||('CX-'+String(t.id).slice(0,6).toUpperCase());
      const plate=t.plate_number||t.license_plate||t.plate||'Chưa cập nhật';
      const p=typeof mlPricing==='function'?mlPricing(t):{method:'per_km',value:Number(t.base_cost||0)};
      const ratingText=t.rating.count?`⭐ ${t.rating.avg.toFixed(1)}/5 (${t.rating.count} đánh giá)`:'☆ Chưa có đánh giá';
      const loadText=t.supportsLoading?'👷 Có hỗ trợ xếp hàng':'📦 Tự xếp hàng';
      const mode=sh.order_type==='Đơn hàng nguyên chuyến'?'🚛 Nguyên chuyến':'🤝 Ghép hàng';
      const total=Number(t.price.total||0);
      return `<tr class="ml-clickable-row" onclick="selectVehicleForOwner('${safe(String(t.id))}')">
        <td><b>${safe(code)}</b><br><span class="small muted">${safe(t.vehicle_type||'Xe')}</span><br><span class="small">🚘 ${safe(plate)}</span><br><span class="small matchTag ${sh.order_type==='Đơn hàng nguyên chuyến'?'full':'merge'}">${mode}</span></td>
        <td><b>${safe(t.origin||'—')} → ${safe(t.destination||'—')}</b><br><span class="small muted">${safe(t.origin_ward||'')} → ${safe(t.destination_ward||'')}</span></td>
        <td><b>${safe(t.departure_date||'—')}</b><br>${safe(t.departure_time||'—')}<br><span class="small muted">${loadText}</span></td>
        <td><b>${fmt(t.remain)} tấn</b><br><span class="small muted">Đơn cần ${fmt(sh.weight)} tấn</span></td>
        <td><div style="font-weight:900;color:#087a4d;font-size:17px">${money(total)}</div><span class="small">💰 Chi phí đơn hàng</span><br><span class="small muted">= Tổng chi phí xe cho đơn này</span><br><span class="small muted">${safe(PRICE_MODES[p.method]?.label||'Theo km')} · ${money(p.value)}</span></td>
        <td>${ratingText}</td>
        <td class="score">★ ${Math.min(100,Number(t.score||0))}%<br><span class="small muted">Phù hợp</span></td>
        <td><button class="btn green" onclick="event.stopPropagation();selectVehicleForOwner('${safe(String(t.id))}')">Xem giá & chọn</button></td>
      </tr>`;
    }).join('');
  }

  /* 3) Khi chọn xe, cùng một quote được dùng cho mọi màn hình. */
  function syncSelectedQuote(){
    if(typeof currentRole==='undefined'||currentRole!=='owner'||!currentTrip)return;
    const ids=Object.keys(selected||{});
    if(!ids.length)return;
    let total=0;
    ids.forEach(id=>{
      const sh=(typeof shipmentsCache!=='undefined'?shipmentsCache:[]).find(x=>String(x.id)===String(id));
      if(sh)total+=quote(sh,currentTrip).total;
    });
    const sc=document.getElementById('selectedCost'); if(sc)sc.textContent=money(total);
    const dt=document.getElementById('detailTotalCost'); if(dt)dt.textContent=money(total);
    const oc=document.getElementById('detailOrdersCost'); if(oc)oc.textContent=money(total);
    const cb=document.getElementById('detailCostBreakdown');
    if(cb&&ids.length===1){
      const sh=(typeof shipmentsCache!=='undefined'?shipmentsCache:[]).find(x=>String(x.id)===String(ids[0]));
      const c=sh?quote(sh,currentTrip):null;
      if(c)cb.innerHTML=`<b>Chi phí đã tính theo chuyến xe được chọn</b><br>🚛 Tổng chi phí xe cho đơn: <b>${money(c.total)}</b><br>💰 Chi phí đơn hàng: <b>${money(c.total)}</b><br>📍 Cự ly tham chiếu: <b>${fmt(c.distance)} km</b><br><span class="small muted">Hai khoản trên luôn lấy cùng một giá chốt cho cặp đơn ↔ chuyến; không tạo thêm một mức giá thứ hai.</span>`;
    }
  }

  /* 4) Khi nhà xe gửi yêu cầu, bên chủ hàng nhìn thấy đúng cùng một mức tiền. */
  function addPendingMatchCosts(){
    if(typeof currentRole==='undefined'||currentRole!=='owner')return;
    document.querySelectorAll('#dashboard .matchCard').forEach(card=>{
      if(card.querySelector('.ml-pending-cost'))return;
      const text=card.textContent||'';
      const m=(typeof matchesCache!=='undefined'?matchesCache:[]).find(x=>{
        if(!['Đề nghị','Chờ nhà xe xác nhận','Chờ chủ hàng xác nhận'].includes(x.status))return false;
        const s=(typeof shipmentsCache!=='undefined'?shipmentsCache:[]).find(a=>String(a.id)===String(x.shipment_id));
        const t=(typeof tripsCache!=='undefined'?tripsCache:[]).find(a=>String(a.id)===String(x.trip_id));
        return (s?.order_code&&text.includes(s.order_code)) || (t?.trip_code&&text.includes(t.trip_code));
      });
      if(!m)return;
      const s=shipmentsCache.find(x=>String(x.id)===String(m.shipment_id));
      const t=tripsCache.find(x=>String(x.id)===String(m.trip_id));
      if(!s||!t)return;
      const c=quote(s,t); if(!c.total)return;
      const div=document.createElement('div');div.className='ml-pending-cost';div.style.cssText='margin-top:8px;padding:9px 11px;border-radius:10px;background:#ecfdf3;border:1px solid #a7f3d0;color:#065f46';
      div.innerHTML=`💰 <b>Chi phí đơn hàng: ${money(c.total)}</b> · Tổng chi phí xe cho đơn này: <b>${money(c.total)}</b>`;
      card.querySelector('.mlNoticeTop')?.insertAdjacentElement('afterend',div);
    });
  }

  /* 5) Không cho hàm dự toán lúc đăng đơn tự hiện lại giá. */
/* [gộp v8] bỏ biến oldUpdate không dùng */
  /* [gộp v8] bỏ định nghĩa cũ của updateShipmentEstimatedCost (đã bị ghi đè ở lớp sau) */

  const oldRender=window.renderSuitableVehicles;
  window.renderSuitableVehicles=function(){
    if(typeof currentRole!=='undefined'&&currentRole==='owner'&&selectedShipment()){
      renderOwnerMarketplace();
      return;
    }
    if(typeof oldRender==='function')return oldRender.apply(this,arguments);
  };

  const oldShow=window.showSelectedDetail;
  window.showSelectedDetail=function(){
    const r=typeof oldShow==='function'?oldShow.apply(this,arguments):undefined;
    setTimeout(syncSelectedQuote,0);
    return r;
  };
  const oldCalc=window.calculateSelectedCost;
  window.calculateSelectedCost=function(){
    const r=typeof oldCalc==='function'?oldCalc.apply(this,arguments):0;
    setTimeout(syncSelectedQuote,0); return r;
  };
  const oldNotifications=window.renderAutoNotifications;
  window.renderAutoNotifications=function(){
    const r=typeof oldNotifications==='function'?oldNotifications.apply(this,arguments):undefined;
    setTimeout(addPendingMatchCosts,30); return r;
  };

  function init(){
    hideOwnerPostingCost();
    if(typeof currentRole!=='undefined'&&currentRole==='owner'&&selectedShipment())renderOwnerMarketplace();
    addPendingMatchCosts();
  }
  document.addEventListener('DOMContentLoaded',()=>setTimeout(init,200));
  window.addEventListener('load',()=>setTimeout(init,300));
  const mo=new MutationObserver(()=>{hideOwnerPostingCost();});
  /* performance: removed broad body observer; explicit render hooks handle updates */
})();