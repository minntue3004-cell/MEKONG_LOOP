(function(){
  'use strict';

  function S(id){return document.getElementById(id);}
  function E(v){return typeof esc==='function'?esc(v):String(v??'');}
  function F(v){return typeof fmt==='function'?fmt(v):Number(v||0).toLocaleString('vi-VN');}
  function M(v){return typeof fmtMoney==='function'?fmtMoney(v):Number(v||0).toLocaleString('vi-VN');}
  function myOpenOrders(){
    return (typeof shipmentsCache!=='undefined'?shipmentsCache:[]).filter(s=>String(s.user_id)===String(typeof currentUserId!=='undefined'?currentUserId:'')&&!['Đã ghép','Hoàn tất','Đã hủy','Đã hết hạn'].includes(String(s.status||'')));
  }
  function selectedIds(){
    let ids=Array.isArray(window.ownerSelectedShipmentIds)?window.ownerSelectedShipmentIds.slice():[];
    ids=ids.map(String).filter(id=>myOpenOrders().some(s=>String(s.id)===id));
    if(!ids.length && typeof ownerSelectedShipmentId!=='undefined' && ownerSelectedShipmentId){
      ids=[String(ownerSelectedShipmentId)];
    }
    window.ownerSelectedShipmentIds=ids;
    if(typeof ownerSelectedShipmentId!=='undefined') ownerSelectedShipmentId=ids[0]||'';
    return ids;
  }
  function selectedOrders(){
    const ids=new Set(selectedIds());
    return myOpenOrders().filter(s=>ids.has(String(s.id)));
  }
  function syncLegacySelect(first){
    const old=S('ownerShipmentSelect');
    if(old) old.value=first?String(first.id):'';
  }
  function syncSearchFromFirst(first){
    if(!first)return;
    const vals={vehicleSearchOrigin:first.origin||'',vehicleSearchDest:first.destination||'',vehicleSearchDate:first.departure_date||'',vehicleSearchType:typeof vehicleCategory==='function'?vehicleCategory(first.vehicle_type):''};
    Object.entries(vals).forEach(([id,v])=>{const el=S(id);if(el)el.value=v;});
  }
  function updateOwnerMultiSelection(ids){
    let orders=myOpenOrders().filter(s=>ids.includes(String(s.id)));
    const full=orders.find(s=>s.order_type==='Đơn hàng nguyên chuyến'||s.allow_merge===false);
    if(full){ orders=[full]; }
    const clean=orders.map(s=>String(s.id));
    window.ownerSelectedShipmentIds=clean;
    if(typeof ownerSelectedShipmentId!=='undefined') ownerSelectedShipmentId=clean[0]||'';
    syncLegacySelect(orders[0]);
    syncSearchFromFirst(orders[0]);
    renderOwnerMultiPicker();
    renderOwnerMultiVehicles();
  }
  window.mlOwnerSetMultiSelection=updateOwnerMultiSelection;

  function renderOwnerMultiPicker(){
    if(typeof currentRole==='undefined'||currentRole!=='owner')return;
    const panel=S('suitableVehiclesCard');if(!panel)return;
    let box=S('mlOwnerOrderPicker');
    if(!box){
      box=document.createElement('div');box.id='mlOwnerOrderPicker';box.className='card';
      panel.parentNode.insertBefore(box,panel);
    }
    const orders=myOpenOrders().slice().sort((a,b)=>{
      const da=String(a.departure_date||'9999-12-31'), db=String(b.departure_date||'9999-12-31');
      if(da!==db)return da.localeCompare(db);
      return String(a.departure_time||'99:99').localeCompare(String(b.departure_time||'99:99'));
    });
    const ids=new Set(selectedIds());
    if(!orders.length){
      box.innerHTML='<div class="resultHead"><div><h3>📦 Chọn đơn để tìm xe</h3><p class="muted">Bạn chưa có đơn hàng đang chờ tìm xe.</p></div><button class="btn ghost" onclick="go(\'shipment\')">+ Đăng đơn</button></div>';
      return;
    }
    const selectedOrdersList=orders.filter(s=>ids.has(String(s.id)));
    const total=selectedOrdersList.reduce((a,s)=>a+Number(s.weight||0),0);
    const hasFull=selectedOrdersList.some(s=>s.order_type==='Đơn hàng nguyên chuyến'||s.allow_merge===false);
    const selectedText=selectedOrdersList.length
      ? selectedOrdersList.map(s=>s.order_code||('DH-'+String(s.id).slice(0,6).toUpperCase())).join(' + ')
      : 'Chưa chọn đơn';
    box.innerHTML=`
      <div class="resultHead"><div><h3>📦 Chọn nhiều đơn hàng để tìm xe</h3><p class="muted">Chọn <b>nhiều đơn cần ghép</b> nếu muốn hệ thống tìm một chuyến xe có đủ tải trọng cho tất cả đơn. Đơn nguyên chuyến chỉ được chọn riêng.</p></div><button class="btn ghost" onclick="go('shipment')">+ Đăng đơn</button></div>
      <div class="ml-multi-grid">${orders.map(s=>{
        const id=String(s.id), checked=ids.has(id), full=s.order_type==='Đơn hàng nguyên chuyến'||s.allow_merge===false;
        const type=full?'🚛 Nguyên chuyến':'🤝 Cần ghép';
        return `<label class="ml-multi-order ${checked?'selected':''}">
          <input type="checkbox" ${checked?'checked':''} onchange="window.mlOwnerToggleOrder('${E(id)}',this.checked)">
          <div class="ml-multi-main"><div class="ml-multi-top"><div><b>${E(s.order_code||('DH-'+String(s.id).slice(0,6).toUpperCase()))}</b><div class="small muted">${E(s.origin||'—')} → ${E(s.destination||'—')}</div></div><span class="matchTag ${full?'full':'merge'}">${type}</span></div>
          <div class="ml-order-meta" style="margin-top:7px"><span class="ml-chip">📅 ${E(s.departure_date||'—')}</span> <span class="ml-chip">🕐 ${E(s.departure_time||'—')}</span> <span class="ml-chip">⚖️ ${F(s.weight)} tấn</span></div></div>
        </label>`;
      }).join('')}</div>
      <div class="ml-multi-summary"><b>Đã chọn:</b> ${E(selectedText)} · <b>Tổng khối lượng:</b> ${F(total)} tấn${selectedOrdersList.length>1?' · <b>'+selectedOrdersList.length+' đơn</b>':''}</div>
      ${hasFull&&selectedOrdersList.length>1?'<div class="ml-multi-warning">⚠️ Đơn nguyên chuyến không thể ghép chung. Hệ thống đã giữ riêng đơn nguyên chuyến.</div>':''}
      <div class="ml-selection-footer">
        <span class="small muted">${selectedOrdersList.length?'Đã chọn '+selectedOrdersList.length+' đơn. Kiểm tra lại rồi bấm tiếp theo.':'Chưa chọn đơn hàng.'}</span>
        <button type="button" class="btn primary ml-selection-next" onclick="window.mlOwnerFinishSelection()">✓ Xong – Tìm xe phù hợp →</button>
      </div>
    `;
    const old=S('ownerShipmentSelect');if(old){old.closest('.formgrid')?.classList.add('ml-owner-hide');}
  }

  window.mlOwnerFinishSelection=function(){
    const orders=selectedOrders();
    if(!orders.length){alert('Vui lòng chọn ít nhất một đơn hàng trước khi sang bước tiếp theo.');return;}
    const hasFull=orders.some(s=>s.order_type==='Đơn hàng nguyên chuyến'||s.allow_merge===false);
    if(hasFull && orders.length>1){alert('Đơn nguyên chuyến phải được chọn riêng, không ghép chung với đơn khác.');return;}
    try{
      renderOwnerMultiVehicles();
      const card=S('suitableVehiclesCard');
      if(card) card.scrollIntoView({behavior:'smooth',block:'start'});
      const count=S('vehicleResultCount');
      if(count) count.textContent='Bước 2/3 · Chọn xe phù hợp cho '+orders.length+' đơn · Tổng '+F(orders.reduce((a,s)=>a+Number(s.weight||0),0))+' tấn';
    }catch(e){console.warn('Finish owner selection:',e);}
  };

  window.mlOwnerToggleOrder=function(id,checked){
    let ids=selectedIds(); id=String(id);
    if(checked){
      const s=myOpenOrders().find(x=>String(x.id)===id);
      if(!s)return;
      const isFull=s.order_type==='Đơn hàng nguyên chuyến'||s.allow_merge===false;
      if(isFull) ids=[id];
      else ids=ids.filter(x=>{
        const q=myOpenOrders().find(a=>String(a.id)===String(x));
        return q && q.order_type!=='Đơn hàng nguyên chuyến' && q.allow_merge!==false;
      }).concat(ids.includes(id)?[]:[id]);
    }else ids=ids.filter(x=>x!==id);
    updateOwnerMultiSelection(ids);
  };

  function renderOwnerMultiVehicles(){
    if(typeof currentRole==='undefined'||currentRole!=='owner')return;
    const body=S('suitableVehiclesResults');if(!body)return;
    const orders=selectedOrders();
    const count=S('vehicleResultCount');
    if(!orders.length){
      if(count)count.textContent='Chọn một hoặc nhiều đơn cần ghép để xem xe phù hợp';
      body.innerHTML='<tr><td colspan="8" class="muted" style="padding:24px;text-align:center">📦 Hãy chọn ít nhất một đơn hàng. Có thể chọn nhiều đơn <b>cần ghép</b> để tìm chung một chuyến xe.</td></tr>';
      return;
    }
    const full=orders.some(s=>s.order_type==='Đơn hàng nguyên chuyến'||s.allow_merge===false);
    const totalWeight=orders.reduce((a,s)=>a+Number(s.weight||0),0);
    const origin=S('vehicleSearchOrigin')?.value||orders[0].origin||'';
    const dest=S('vehicleSearchDest')?.value||orders[0].destination||'';
    const date=S('vehicleSearchDate')?.value||orders[0].departure_date||'';
    const type=S('vehicleSearchType')?.value||'';
    const maxPrice=Number(S('vehicleFilterMaxPrice')?.value||0)||0;
    const minRating=Number(S('vehicleFilterRating')?.value||0)||0;
    const minCapacity=Number(S('vehicleFilterMinCapacity')?.value||0)||0;
    const merge=S('vehicleFilterMerge')?.value||'all';
    const loading=S('vehicleFilterLoading')?.value||'all';
    const sort=S('vehicleSort')?.value||'match';

    let trips=(typeof tripsCache!=='undefined'?tripsCache:[]).filter(t=>{
      if(String(t?.user_id||'')===String(typeof currentUserId!=='undefined'?currentUserId:'')) return false;
      return typeof tripAvailableForMatching==='function' ? tripAvailableForMatching(t) : Math.max(0,Number(t.capacity||0)-Number(t.loaded||0)-Number(t.matched_weight||0))>1e-9;
    }).map(t=>{
      const remain=typeof tripAvailableCapacity==='function'?tripAvailableCapacity(t):Math.max(0,Number(t.capacity||0)-Number(t.loaded||0)-Number(t.matched_weight||0));
      const checks=orders.map(s=>typeof getShipmentCompatibility==='function'?getShipmentCompatibility(s,t):{ok:false,reason:'Thiếu dữ liệu ghép'});
      const compatible=checks.every(c=>c.ok)&&totalWeight<=remain+1e-9;
      const scores=orders.map((s,i)=>compatible&&checks[i].ok&&typeof matchScore==='function'?Number(matchScore(s,t)||0):0);
      const score=scores.length?Math.round(scores.reduce((a,b)=>a+b,0)/scores.length):0;
      const ratings=typeof tripRating==='function'?tripRating(t):{avg:0,count:0};
      const price=orders.reduce((sum,s)=>sum+(typeof finalMatchCost==='function'?Number(finalMatchCost(s,t,Number(s.weight||0))||0):0),0);
      const routeOk=(!origin||!dest)||((t.origin===origin&&t.destination===dest)||(t.origin===dest&&t.destination===origin));
      const dateOk=!date||!t.departure_date||Math.abs((new Date(t.departure_date+'T00:00:00')-new Date(date+'T00:00:00'))/86400000)<1;
      const typeOk=!type||typeof vehicleCategory!=='function'||vehicleCategory(t.vehicle_type)===type;
      const acceptsMerge=typeof tripAllowsMerge==='function'?tripAllowsMerge(t):true;
      const supportsLoading=typeof tripLoadingSupport==='function'?tripLoadingSupport(t)==='Có':/Hỗ trợ xếp hàng\s*:\s*Có/i.test(String(t.notes||''));
      return {...t,remain,checks,compatible:compatible&&routeOk&&dateOk&&typeOk,score,ratings,price,acceptsMerge,supportsLoading};
    }).filter(t=>{
      if(!t.compatible||t.remain<=0||String(t.user_id)===String(currentUserId||''))return false;
      if(full){if(t.acceptsMerge||Number(t.loaded||0)+Number(t.matched_weight||0)>1e-9)return false;}
      else if(!t.acceptsMerge)return false;
      if(maxPrice&&t.price>maxPrice)return false;
      if(minRating&&(!t.ratings.count||t.ratings.avg<minRating))return false;
      if(minCapacity&&t.remain<minCapacity)return false;
      if(merge==='merge'&&!t.acceptsMerge)return false;
      if(merge==='full'&&t.acceptsMerge)return false;
      if(loading==='yes'&&!t.supportsLoading)return false;
      if(loading==='no'&&t.supportsLoading)return false;
      return true;
    });
    trips.sort((a,b)=>{
      if(sort==='priceAsc') return (a.price-b.price)||(b.score-a.score)||((b.ratings.avg||0)-(a.ratings.avg||0));
      if(sort==='ratingDesc') return ((b.ratings.avg||0)-(a.ratings.avg||0))||(b.score-a.score)||(a.price-b.price);
      return (b.score-a.score)||((b.ratings.avg||0)-(a.ratings.avg||0))||(a.price-b.price);
    });
    if(count)count.textContent=trips.length?`Tìm thấy ${trips.length} chuyến · ${orders.length} đơn · tổng ${F(totalWeight)} tấn`:'Chưa có chuyến xe phù hợp cho toàn bộ đơn đã chọn';
    if(!trips.length){body.innerHTML=`<tr><td colspan="8" class="muted" style="padding:24px;text-align:center">⚠️ Không có xe nào đủ điều kiện cho <b>${orders.length} đơn đã chọn</b> với tổng ${F(totalWeight)} tấn. Hãy bỏ bớt đơn hoặc chọn lại.</td></tr>`;return;}
    body.innerHTML=trips.slice(0,20).map(t=>{
      const code=t.trip_code||('CX-'+String(t.id).slice(0,6).toUpperCase());
      const plate=t.plate_number||t.license_plate||t.plate||'Chưa cập nhật';
      const mode=full?'🚛 Xe trống / nguyên chuyến':'🤝 Nhận ghép';
      const rating=t.ratings.count?`⭐ ${Number(t.ratings.avg).toFixed(1)}/5`:'☆ Chưa đánh giá';
      return `<tr class="ml-clickable-row">
        <td><b>${E(code)}</b><br><span class="small muted">${E(t.vehicle_type||'Xe')}</span><br><span class="small">🚘 ${E(plate)}</span><br><span class="small matchTag ${full?'full':'merge'}">${mode}</span></td>
        <td><b>${E(t.origin||'—')} → ${E(t.destination||'—')}</b><br><span class="small muted">${E(t.origin_ward||'')} → ${E(t.destination_ward||'')}</span></td>
        <td><b>${E(t.departure_date||'—')}</b><br>${E(t.departure_time||'—')}<br><span class="small muted">${t.supportsLoading?'👷 Có hỗ trợ xếp hàng':'📦 Tự xếp hàng'}</span></td>
        <td><b>${F(t.remain)} tấn</b><br><span class="small muted">Đã chọn ${F(totalWeight)} tấn</span></td>
        <td><div style="font-weight:900;color:#087a4d;font-size:17px">${M(t.price)} đ</div><span class="small">💰 Tổng cho ${orders.length} đơn</span></td>
        <td>${rating}</td>
        <td class="score">★ ${Math.min(100,Math.round(t.score))}%</td>
        <td><button class="btn green" onclick="event.stopPropagation();window.mlSelectOwnerMultiVehicle('${E(String(t.id))}')">Chọn xe</button></td>
      </tr>`;
    }).join('');
  }

  window.mlSelectOwnerMultiVehicle=function(tripId){
    const orders=selectedOrders();
    const trip=(typeof tripsCache!=='undefined'?tripsCache:[]).find(t=>String(t.id)===String(tripId));
    if(!orders.length||!trip){alert('Vui lòng chọn đơn hàng trước.');return;}
    const remain=typeof tripAvailableCapacity==='function'?tripAvailableCapacity(trip):Number(trip.capacity||0)-Number(trip.loaded||0)-Number(trip.matched_weight||0);
    const total=orders.reduce((a,s)=>a+Number(s.weight||0),0);
    if(total>remain+1e-9){alert('Tổng khối lượng các đơn đã chọn vượt công suất còn trống của xe.');return;}
    const bad=orders.map(s=>({s,c:typeof getShipmentCompatibility==='function'?getShipmentCompatibility(s,trip):{ok:false,reason:'Thiếu dữ liệu'}})).find(x=>!x.c.ok);
    if(bad){alert('Đơn '+(bad.s.order_code||'đã chọn')+' chưa đủ điều kiện: '+bad.c.reason+'.');return;}
    selected={};
    orders.forEach(s=>{selected[String(s.id)]=Number(s.weight||0);});
    currentTripId=trip.id;currentTrip=trip;
    if(typeof showSelectedDetail==='function')showSelectedDetail();
  };

  const previousRenderSuitableVehicles=window.renderSuitableVehicles;
  window.renderSuitableVehicles=function(){
    if(typeof currentRole!=='undefined'&&currentRole==='owner')return renderOwnerMultiVehicles();
    // Nhà vận tải giữ nguyên luồng chọn nhiều đơn hiện có.
    return typeof previousRenderSuitableVehicles==='function'?previousRenderSuitableVehicles.apply(this,arguments):undefined;
  };

  window.resetVehicleSearch=function(){
    if(typeof currentRole!=='undefined'&&currentRole==='owner'){
      window.ownerSelectedShipmentIds=[];
      if(typeof ownerSelectedShipmentId!=='undefined')ownerSelectedShipmentId='';
      syncLegacySelect(null);
      ['vehicleSearchOrigin','vehicleSearchDest','vehicleSearchType'].forEach(id=>{const e=S(id);if(e)e.value='';});
      const d=S('vehicleSearchDate');if(d)d.value='';
      renderOwnerMultiPicker();renderOwnerMultiVehicles();return;
    }
  };

  // Bảo đảm mã đơn sinh ở client vẫn hiển thị trong giao diện ngay cả khi schema cũ
  // của bm_shipments chưa có cột order_code: mã được lưu thêm trong notes.
  function recoverOrderCodes(){
    if(typeof shipmentsCache==='undefined')return;
    shipmentsCache.forEach(s=>{
      if(s.order_code)return;
      const m=String(s.notes||'').match(/\[ML_ORDER_CODE\]([^\[]+)\[\/ML_ORDER_CODE\]/i);
      if(m&&m[1])s.order_code=m[1].trim();
    });
  }
  function renderOwnerAll(){
    recoverOrderCodes();
    if(typeof currentRole!=='undefined'&&currentRole==='owner'){
      renderOwnerMultiPicker();renderOwnerMultiVehicles();
    }
  }

  // Dashboard: không để "Đang tải..." vô thời hạn chỉ vì một request Supabase phụ/chậm.
  const oldDashboard=window.loadDashboard;
  window.loadDashboard=async function(){
    const wait=typeof oldDashboard==='function'?oldDashboard.apply(this,arguments):Promise.resolve();
    await Promise.race([wait,new Promise(resolve=>setTimeout(resolve,3500))]);
    try{
      recoverOrderCodes();
      const role=typeof currentRole!=='undefined'?(currentRole||''):'';
      if(typeof applyRoleUI==='function'&&role)applyRoleUI(role);
      if(typeof renderDashboardTable==='function')renderDashboardTable();
      if(typeof updateNotificationCount==='function')updateNotificationCount();
      if(typeof renderAutoNotifications==='function')renderAutoNotifications();
      const action=S('dashboardActionList');
      if(action&&action.textContent.trim()==='Đang tải...')action.innerHTML='<div class="muted">Chưa tải được dữ liệu quản lý. Hãy bấm <b>Làm mới</b> để thử lại.</div>';
      const dn=S('dashboardNotifications');
      if(dn&&dn.textContent.trim()==='Đang tải...')dn.innerHTML='<div class="muted">Chưa có dữ liệu thông báo hoặc dữ liệu đang chờ đồng bộ.</div>';
    }catch(e){console.warn('Dashboard final patch:',e);}
  };

  // Sau khi tải lõi xong, phục hồi mã đơn và cập nhật picker. Không chặn giao diện.
  const oldLoadAll=window.loadAllData;
  if(typeof oldLoadAll==='function'){
    window.loadAllData=async function(){
      const r=await oldLoadAll.apply(this,arguments);
      try{recoverOrderCodes();renderOwnerAll();}catch(e){}
      return r;
    };
  }

  // loadMatching có thể được gọi nhiều lần khi mở trang Tìm xe; luôn dựng lại picker mới.
  const oldMatching=window.loadMatching;
  window.loadMatching=async function(){
    const r=typeof oldMatching==='function'?await oldMatching.apply(this,arguments):undefined;
    recoverOrderCodes();
    if(typeof currentRole!=='undefined'&&currentRole==='owner'){renderOwnerMultiPicker();renderOwnerMultiVehicles();}
    return r;
  };

  function init(){
    recoverOrderCodes();
    if(typeof currentRole!=='undefined'&&currentRole==='owner'){
      if(!Array.isArray(window.ownerSelectedShipmentIds))window.ownerSelectedShipmentIds=[];
      renderOwnerMultiPicker();renderOwnerMultiVehicles();
    }
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>setTimeout(init,500),{once:true});
  else setTimeout(init,200);
  window.addEventListener('load',()=>setTimeout(init,700),{once:true});
})();