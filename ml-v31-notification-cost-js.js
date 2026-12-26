(function(){
  'use strict';
  const READ_KEY='mekong_loop_read_notifications_v31';
  const $=id=>document.getElementById(id);
  const n=v=>Number(v||0);
  const money=v=>typeof window.fmtMoney==='function'?window.fmtMoney(n(v)):n(v).toLocaleString('vi-VN');
  const escv=v=>typeof window.esc==='function'?window.esc(String(v??'')):String(v??'').replace(/[&<>\'"]/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','\'':'&#39;','"':'&quot;'}[m]));

  function readSet(){try{return new Set(JSON.parse(localStorage.getItem(READ_KEY)||'[]').map(String));}catch(e){return new Set();}}
  function saveSet(set){try{localStorage.setItem(READ_KEY,JSON.stringify([...set].slice(-500)));}catch(e){}}
  function textKey(el,i){
    const explicit=el.getAttribute('data-notification-key');
    if(explicit)return String(explicit);
    const txt=(el.textContent||'').replace(/\s+/g,' ').trim().slice(0,500);
    let h=2166136261; for(let j=0;j<txt.length;j++){h^=txt.charCodeAt(j);h=Math.imul(h,16777619)}
    return 'dom:'+Math.abs(h>>>0)+':'+i;
  }

  function decorateNotifications(){
    const box=$('dashboardNotifications'); if(!box)return 0;
    const cards=[...box.querySelectorAll('.matchCard')];
    const read=readSet();
    cards.forEach((card,i)=>{
      const key=textKey(card,i);
      card.dataset.mlNotifKey=key;
      const isRead=read.has(key);
      card.classList.toggle('ml-unread-notification',!isRead);
      card.classList.toggle('ml-read-notification',isRead);
      card.setAttribute('data-ml-read',isRead?'1':'0');
      if(!card.querySelector('.ml-read-marker')){
        const marker=document.createElement('span');
        marker.className='ml-read-marker';
        marker.style.cssText='display:none';
        card.appendChild(marker);
      }
    });
    return cards.filter(c=>c.dataset.mlRead!=='1' && !read.has(c.dataset.mlNotifKey)).length;
  }

  function updateUnreadBadge(){
    const box=$('dashboardNotifications');
    if(!box){
      ['notificationCount','homeNotifCount'].forEach(id=>{const el=$(id);if(el){el.style.display='none';el.textContent='0'}});
      return 0;
    }
    const unread=decorateNotifications();
    ['notificationCount','homeNotifCount'].forEach(id=>{
      const el=$(id); if(!el)return;
      el.textContent=String(unread);
      el.style.display=unread>0?'inline-grid':'none';
      el.title=unread>0?`Có ${unread} thông báo chưa đọc`:'Không có thông báo chưa đọc';
      el.setAttribute('aria-label',unread>0?`Có ${unread} thông báo chưa đọc`:'Không có thông báo chưa đọc');
    });
    return unread;
  }

  function markRead(card){
    if(!card)return;
    const key=card.dataset.mlNotifKey; if(!key)return;
    const set=readSet(); set.add(key); saveSet(set);
    card.dataset.mlRead='1';
    card.classList.remove('ml-unread-notification');
    card.classList.add('ml-read-notification');
    updateUnreadBadge();
  }

  function bindReadClicks(){
    const box=$('dashboardNotifications'); if(!box||box.dataset.mlV31ReadBound==='1')return;
    box.dataset.mlV31ReadBound='1';
    box.addEventListener('click',e=>{
      const card=e.target.closest('.matchCard');
      if(card) markRead(card);
    },true);
  }

  function markAllRead(){
    const box=$('dashboardNotifications'); if(!box)return;
    const set=readSet();
    box.querySelectorAll('.matchCard').forEach((card,i)=>set.add(textKey(card,i)));
    saveSet(set); updateUnreadBadge();
  }

  /* Sau khi renderer hiện thông báo, bọc thêm thanh cuộn + số chưa đọc. */
  const oldRender=window.renderAutoNotifications;
  window.renderAutoNotifications=function(){
    const result=typeof oldRender==='function'?oldRender.apply(this,arguments):undefined;
    setTimeout(()=>{bindReadClicks();updateUnreadBadge();},0);
    return result;
  };

  const oldDelete=window.deleteDashboardNotification;
  if(typeof oldDelete==='function'){
    window.deleteDashboardNotification=async function(){
      const result=await oldDelete.apply(this,arguments);
      setTimeout(updateUnreadBadge,0); return result;
    };
  }
  const oldDeleteAll=window.deleteAllDashboardNotifications;
  if(typeof oldDeleteAll==='function'){
    window.deleteAllDashboardNotifications=async function(){
      const result=await oldDeleteAll.apply(this,arguments);
      try{localStorage.removeItem(READ_KEY);}catch(e){}
      setTimeout(updateUnreadBadge,0); return result;
    };
  }

  /* Khi mở thẻ Thông báo, coi là người dùng đã xem danh sách hiện tại. */
  function bindCardOpen(){
    const card=$('dashboardNotificationsCard'); if(!card||card.dataset.mlV31OpenBound==='1')return;
    card.dataset.mlV31OpenBound='1';
    card.addEventListener('click',e=>{
      if(e.target.closest('button,a,input,select,textarea'))return;
      if(card.classList.contains('ml-open')){
        setTimeout(()=>{ /* Chỉ đánh dấu sau khi nội dung đã được render */
          if($('dashboardNotifications'))markAllRead();
        },120);
      }
    },true);
  }

  /* ===== Sửa chi phí ước tính đang có thể trả về 0 ===== */
  function selectedOrders(){
    const ids=Array.isArray(window.ownerSelectedShipmentIds)?window.ownerSelectedShipmentIds.map(String):[];
    const cache=Array.isArray(window.shipmentsCache)?window.shipmentsCache:(typeof shipmentsCache!=='undefined'?shipmentsCache:[]);
    if(ids.length)return ids.map(id=>cache.find(s=>String(s.id)===id)).filter(Boolean);
    const one=window.ownerSelectedShipmentId ?? (typeof ownerSelectedShipmentId!=='undefined'?ownerSelectedShipmentId:null);
    if(one!=null){const s=cache.find(x=>String(x.id)===String(one));return s?[s]:[];}
    const sel=window.selected||((typeof selected!=='undefined')?selected:{});
    return Object.keys(sel||{}).map(id=>cache.find(s=>String(s.id)===String(id))).filter(Boolean);
  }

  function fallbackEstimate(sh,trip,weight){
    if(!sh||!trip)return null;
    const w=Math.max(0,n(weight||sh.weight));
    if(!w)return null;
    let distance=0;
    try{distance=Number(window.routeDistanceKm?.(trip.origin||sh.origin,trip.destination||sh.destination)||0)}catch(e){}
    let p=null; try{p=typeof window.mlPricing==='function'?window.mlPricing(trip):null}catch(e){}
    const method=String(p?.method||'per_km');
    const rate=n(p?.value);
    let transport=0;

    /* Ưu tiên đúng mức cước Nhà vận tải đã nhập. */
    if(rate>0){
      if(method==='per_ton') transport=rate*w;
      else if(method==='per_m3'){
        let vol=0;
        try{vol=n(window.volumeOfDims?.(window.readCargoDims?.(sh)))}catch(e){}
        if(vol<=0)vol=w*3;
        transport=rate*vol;
      }else if(method==='fixed') transport=rate;
      else transport=rate*Math.max(0,distance);
    }

    /* Nếu chuyến chưa có cước, dùng mức tham chiếu nội bộ thay vì hiển thị 0 đ. */
    if(transport<=0){
      try{
        const cap=Math.max(.5,n(trip.capacity||w));
        if(typeof window.mlPlatformSharedFare==='function'){
          transport=n(window.mlPlatformSharedFare(trip.origin||sh.origin,trip.destination||sh.destination,trip.vehicle_type||sh.vehicle_type||'Xe tải',w,cap));
        }
      }catch(e){}
    }
    if(transport<=0){
      try{
        const cap=Math.max(.5,n(trip.capacity||w));
        const full=n(window.fullTruckBaseCost?.(distance,cap));
        transport=full*Math.min(1,w/cap);
      }catch(e){}
    }
    if(transport<=0)return null;
    const commission=Math.round(transport*0.025/1000)*1000;
    let loading=0; try{loading=n(window.handlingFeeForShipment?.(sh));}catch(e){}
    transport=Math.round(transport/1000)*1000;
    return {distance,rate,method,transport,commission,loading,total:transport+commission+loading,reference:rate<=0};
  }

  function renderOwnerTripCostV31(){
    if(String(window.currentRole||'')!=='owner')return;
    const box=$('detailCostBreakdown'); if(!box)return;
    const trip=window.currentTrip||null, orders=selectedOrders();
    if(!trip||!orders.length)return;
    const rows=[];
    orders.forEach(sh=>{
      let c=null;
      try{c=typeof window.costBreakdownByWeight==='function'?window.costBreakdownByWeight(sh,trip,n(sh.weight)):null}catch(e){}
      if(!c||n(c.total)<=0)c=fallbackEstimate(sh,trip,n(sh.weight));
      if(c&&n(c.total)>0)rows.push({sh,c});
    });
    if(!rows.length){
      box.innerHTML='<div class="ml-v30-cost-head">💰 Chi phí ước tính đơn hàng</div><div class="ml-v30-cost-note">⚠️ Chưa đủ dữ liệu cước hoặc tuyến để tính thành tiền. Hệ thống không hiển thị 0 đ để tránh gây hiểu nhầm.</div>';
      box.classList.add('ml-v30-owner-cost');
      return;
    }
    const total=rows.reduce((sum,x)=>sum+n(x.c.total),0);
    const reference=rows.some(x=>x.c.reference);
    let html='<div class="ml-v30-cost-head">💰 Chi phí ước tính cho đơn hàng đã chọn</div>';
    if(rows.length>1)html+=`<div style="margin-bottom:8px">🤝 Đang tính <b>${rows.length} đơn</b> trên cùng chuyến xe.</div>`;
    html+='<div style="overflow:auto"><table class="ml-contract-cost-table"><thead><tr><th>Đơn hàng</th><th>Khối lượng</th><th>Cước vận chuyển</th><th>Phí nền tảng 2,5%</th><th>Xếp dỡ</th><th>Tổng</th></tr></thead><tbody>';
    rows.forEach(({sh,c})=>{
      html+=`<tr><td>${escv(sh.order_code||sh.id)}</td><td>${escv(sh.weight||0)} tấn</td><td>${money(c.transport)} đ</td><td>${money(c.commission)} đ</td><td>${money(c.loading)} đ</td><td><b>${money(c.total)} đ</b></td></tr>`;
    });
    html+='</tbody></table></div>';
    html+=`<div class="ml-contract-cost-total">🧾 Tổng dự kiến Chủ hàng trả: ${money(total)} đ</div>`;
    html+=`<div class="ml-v31-cost-ref">Công thức: cước vận chuyển + phí nền tảng 2,5% + xếp dỡ (nếu có).${reference?' Mức cước của chuyến chưa được nhập nên hệ thống đang dùng mức tham chiếu nội bộ để demo, không phải giá chốt cuối cùng.':' Giá lấy theo cước của chuyến xe đã đăng.'}</div>`;
    box.innerHTML=html; box.classList.add('ml-v30-owner-cost');
  }
  window.renderOwnerTripCost=renderOwnerTripCostV31;

  const oldDetail=window.showSelectedDetail;
  if(typeof oldDetail==='function' && !window.__mlV31DetailWrapped){
    window.__mlV31DetailWrapped=true;
    window.showSelectedDetail=function(){
      const result=oldDetail.apply(this,arguments);
      setTimeout(renderOwnerTripCostV31,0);setTimeout(renderOwnerTripCostV31,120);
      return result;
    };
  }
  document.addEventListener('change',e=>{
    if(e.target?.matches?.('input[type="checkbox"],select,input[type="number"]'))setTimeout(renderOwnerTripCostV31,100);
  },true);
  document.addEventListener('click',()=>setTimeout(renderOwnerTripCostV31,120),true);
  document.addEventListener('DOMContentLoaded',()=>{bindCardOpen();setTimeout(updateUnreadBadge,500);setTimeout(renderOwnerTripCostV31,700);});
  window.addEventListener('load',()=>{bindCardOpen();setTimeout(updateUnreadBadge,500);setTimeout(renderOwnerTripCostV31,700);});
  window.__mlV31UpdateUnread=updateUnreadBadge;
})();