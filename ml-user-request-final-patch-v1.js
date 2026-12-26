(function(){
  'use strict';

  function localYMD(d){const x=new Date(d);return `${x.getFullYear()}-${String(x.getMonth()+1).padStart(2,'0')}-${String(x.getDate()).padStart(2,'0')}`;}
  function isValidShipmentDateTime(dateValue,timeValue){
    if(!dateValue||!timeValue)return false;
    if(String(dateValue) < localYMD(new Date())) return false;
    const target=new Date(`${dateValue}T${timeValue}`);
    return !Number.isNaN(target.getTime()) && target.getTime()>=Date.now();
  }
  window.isValidShipmentDateTime=isValidShipmentDateTime;

  function refreshTimeLimits(){
    const now=new Date();
    const hm=`${String(now.getHours()).padStart(2,'0')}:${String(now.getMinutes()).padStart(2,'0')}`;
    const sDate=document.getElementById('sDate'),sTime=document.getElementById('sTime');
    if(sTime){ if(sDate?.value===localYMD(now)) sTime.min=hm; else sTime.removeAttribute('min'); }
    const tDate=document.getElementById('tDate'),tTime=document.getElementById('tTime');
    if(tTime){ if(tDate?.value===localYMD(now)) tTime.min=hm; else tTime.removeAttribute('min'); }
    const eDate=document.getElementById('eDate'),eTime=document.getElementById('eTime');
    if(eTime){ if(eDate?.value===localYMD(now)) eTime.min=hm; else eTime.removeAttribute('min'); }
  }
  function installDateTimeGuards(){
    const sDate=document.getElementById('sDate'),sTime=document.getElementById('sTime');
    const tDate=document.getElementById('tDate'),tTime=document.getElementById('tTime');
    [sDate,sTime,tDate,tTime].forEach(el=>el?.addEventListener('change',refreshTimeLimits));
    refreshTimeLimits();
    setInterval(refreshTimeLimits,60000);
  }

  // Tài khoản thụ hưởng: lưu riêng trong bm_private_profiles nếu schema đã có cột,
  // đồng thời có local fallback để prototype vẫn hoạt động nếu Supabase chưa migrate.
  const bankKey=uid=>'mekong_loop_beneficiary_'+String(uid);
  function readBankLocal(uid){try{return JSON.parse(localStorage.getItem(bankKey(uid))||'null')||{};}catch(e){return {};}}
  function saveBankLocal(uid,data){try{localStorage.setItem(bankKey(uid),JSON.stringify(data));}catch(e){}}

  const oldOpenProfile=window.openProfile;
  window.openProfile=async function(){
    if(typeof oldOpenProfile==='function') await oldOpenProfile.apply(this,arguments);
    try{
      const {data:{user}}=await db.auth.getUser(); if(!user)return;
      const local=readBankLocal(user.id);
      const p=typeof loadPrivateProfile==='function'?await loadPrivateProfile():{};
      document.getElementById('pBeneficiaryBank')?.setAttribute('value',p?.beneficiary_bank||local.bank||'');
      if(document.getElementById('pBeneficiaryBank'))document.getElementById('pBeneficiaryBank').value=p?.beneficiary_bank||local.bank||'';
      if(document.getElementById('pBeneficiaryAccount'))document.getElementById('pBeneficiaryAccount').value=p?.beneficiary_account_number||local.account||'';
      if(document.getElementById('pBeneficiaryName'))document.getElementById('pBeneficiaryName').value=p?.beneficiary_account_name||local.name||'';
    }catch(e){console.warn('Nạp tài khoản thụ hưởng:',e);}
  };

  const oldSaveProfile=window.saveProfile;
  window.saveProfile=async function(){
    const bank=document.getElementById('pBeneficiaryBank')?.value.trim()||'';
    const account=document.getElementById('pBeneficiaryAccount')?.value.replace(/\D/g,'').trim()||'';
    const name=document.getElementById('pBeneficiaryName')?.value.trim()||'';
    const role=typeof getCurrentRole==='function'?await getCurrentRole():currentRole;
    if(role==='carrier' && (!bank||!account||!name)){
      const n=document.getElementById('profileNotice'); if(n)n.innerHTML='<div class="notice" style="color:#b42318;background:#fff1f0;border:1px solid #fecdca">❌ Nhà vận tải cần nhập đủ ngân hàng, số tài khoản và tên chủ tài khoản thụ hưởng.</div>';
      return;
    }
    if(account && (account.length<6||account.length>20)){
      const n=document.getElementById('profileNotice'); if(n)n.innerHTML='<div class="notice" style="color:#b42318;background:#fff1f0;border:1px solid #fecdca">❌ Số tài khoản thụ hưởng phải từ 6–20 chữ số.</div>';
      return;
    }
    if(typeof oldSaveProfile==='function') await oldSaveProfile.apply(this,arguments);
    if(role!=='carrier') return;
    try{
      const {data:{user}}=await db.auth.getUser(); if(!user)return;
      const data={beneficiary_bank:bank,beneficiary_account_number:account,beneficiary_account_name:name};
      saveBankLocal(user.id,{bank,account,name});
      const r=await db.from('bm_private_profiles').upsert({user_id:user.id,...data},{onConflict:'user_id'});
      if(r.error) console.warn('Supabase chưa có cột tài khoản thụ hưởng, dùng local fallback:',r.error.message);
      const n=document.getElementById('profileNotice');
      if(n && !n.innerHTML.includes('❌')) n.innerHTML+='<div class="capacity" style="margin-top:10px">✅ Đã lưu tài khoản thụ hưởng của nhà vận tải.</div>';
    }catch(e){console.warn('Lưu tài khoản thụ hưởng:',e);}
  };

  // Xóa dữ liệu do chính chủ tài khoản tạo.
  async function deleteRelatedMatchData(matchIds){
    for(const id of matchIds){
      try{await db.from('bm_delivery_updates').delete().eq('match_id',id);}catch(e){}
      try{await db.from('bm_chat_messages').delete().eq('match_id',id);}catch(e){}
      try{await db.from('bm_payments').delete().eq('match_id',id);}catch(e){}
      try{await db.from('bm_matches').delete().eq('id',id);}catch(e){}
    }
  }
  async function deleteMyShipment(id){
    if(currentRole!=='owner'){alert('Chỉ chủ hàng mới có thể xóa đơn của mình.');return;}
    const s=shipmentsCache.find(x=>String(x.id)===String(id));
    if(!s||String(s.user_id)!==String(currentUserId)){alert('Bạn không có quyền xóa đơn này.');return;}
    if(!confirm(`Xóa đơn ${s.order_code||'này'}? Các kết nối liên quan cũng sẽ bị xóa.`))return;
    const ids=matchesCache.filter(m=>String(m.shipment_id)===String(id)).map(m=>m.id);
    try{
      await deleteRelatedMatchData(ids);
      const r=await db.from('bm_shipments').delete().eq('id',id).eq('user_id',currentUserId);
      if(r.error)throw r.error;
      shipmentsCache=shipmentsCache.filter(x=>String(x.id)!==String(id));
      matchesCache=matchesCache.filter(m=>String(m.shipment_id)!==String(id));
      renderDashboardTable();renderAutoNotifications();updateNotificationCount();
      alert('✅ Đã xóa đơn hàng.');
    }catch(e){alert('❌ Không thể xóa đơn hàng: '+(e.message||e));}
  }
  async function deleteMyTrip(id){
    if(currentRole!=='carrier'){alert('Chỉ nhà vận tải mới có thể xóa chuyến của mình.');return;}
    const t=tripsCache.find(x=>String(x.id)===String(id));
    if(!t||String(t.user_id)!==String(currentUserId)){alert('Bạn không có quyền xóa chuyến này.');return;}
    if(!confirm(`Xóa chuyến ${t.trip_code||'này'}? Các kết nối liên quan cũng sẽ bị xóa.`))return;
    const ids=matchesCache.filter(m=>String(m.trip_id)===String(id)).map(m=>m.id);
    try{
      await deleteRelatedMatchData(ids);
      const r=await db.from('bm_trips').delete().eq('id',id).eq('user_id',currentUserId);
      if(r.error)throw r.error;
      tripsCache=tripsCache.filter(x=>String(x.id)!==String(id));
      matchesCache=matchesCache.filter(m=>String(m.trip_id)!==String(id));
      renderDashboardTable();renderAutoNotifications();updateNotificationCount();
      alert('✅ Đã xóa chuyến xe.');
    }catch(e){alert('❌ Không thể xóa chuyến xe: '+(e.message||e));}
  }
  async function deleteMyMatch(id){
    const m=matchesCache.find(x=>String(x.id)===String(id)); if(!m)return;
    const s=shipmentsCache.find(x=>String(x.id)===String(m.shipment_id));
    const t=tripsCache.find(x=>String(x.id)===String(m.trip_id));
    const ownerAllowed=currentRole==='owner'&&String(s?.user_id)===String(currentUserId);
    const carrierAllowed=currentRole==='carrier'&&String(t?.user_id)===String(currentUserId);
    if(!ownerAllowed&&!carrierAllowed){alert('Bạn không có quyền xóa kết nối này.');return;}
    if(!confirm(`Xóa kết nối ${s?.order_code||'đơn'} ↔ ${t?.trip_code||'chuyến'}? Đơn và chuyến vẫn được giữ lại.`))return;
    try{
      await deleteRelatedMatchData([id]);
      matchesCache=matchesCache.filter(x=>String(x.id)!==String(id));
      renderDashboardTable();renderDeliveryTracking();renderAutoNotifications();updateNotificationCount();
      alert('✅ Đã xóa kết nối.');
    }catch(e){alert('❌ Không thể xóa kết nối: '+(e.message||e));}
  }
  window.deleteMyShipment=deleteMyShipment;window.deleteMyTrip=deleteMyTrip;window.deleteMyMatch=deleteMyMatch;

  // Tự động xóa đơn/chuyến quá hạn và thông báo trước khi xóa.
  const __expireCore=async function(){
    const today=localYMD(new Date()), nowMs=Date.now();
    // Quá ngày: giữ nguyên quy tắc cũ. Cùng ngày nhưng đã quá GIỜ lấy hàng/xuất phát: chỉ gỡ mục còn "Đang chờ" và chưa có kết nối đã xác nhận.
    const pastTime=x=>{
      if(String(x.departure_date||'')!==today||!x.departure_time)return false;
      const ts=new Date(`${x.departure_date}T${String(x.departure_time).slice(0,5)}`).getTime();
      return Number.isFinite(ts)&&ts<nowMs;
    };
    const confirmedBy=(key,id)=>(matchesCache||[]).some(m=>String(m[key])===String(id)&&m.status==='Đã xác nhận');
    const when=x=>`${x.departure_date||''}${x.departure_time?' lúc '+String(x.departure_time).slice(0,5):''}`;
    const expiredShipments=(shipmentsCache||[]).filter(s=>!['Đã giao','Hoàn tất','Đã hủy','Đã hết hạn'].includes(s.status)&&(String(s.departure_date||'')<today||(pastTime(s)&&(s.status||'Đang chờ')==='Đang chờ'&&!confirmedBy('shipment_id',s.id))));
    const expiredTrips=(tripsCache||[]).filter(t=>!['Hoàn tất','Đã hủy','Đã hết hạn'].includes(t.status)&&(String(t.departure_date||'')<today||(pastTime(t)&&(t.status||'Đang chờ')==='Đang chờ'&&!confirmedBy('trip_id',t.id)&&!Number(t.matched_weight||0))));
    if(!expiredShipments.length&&!expiredTrips.length)return;
    const expiredTripIds=new Set(expiredTrips.map(x=>String(x.id))),expiredShipmentIds=new Set(expiredShipments.map(x=>String(x.id)));
    const affected=matchesCache.filter(m=>expiredTripIds.has(String(m.trip_id))||expiredShipmentIds.has(String(m.shipment_id)));
    // Thông báo cho chủ đơn và chủ xe trước khi xóa.
    for(const s of expiredShipments){await pushExpiryNotification(s.user_id,'📦 Đơn hàng đã quá hạn và được gỡ',`${s.order_code||'Đơn hàng'} đã quá thời gian lấy hàng (${when(s)}). Hệ thống đã tự động gỡ đơn.`,`shipment-deleted:${s.id}`);}
    for(const t of expiredTrips){await pushExpiryNotification(t.user_id,'🚛 Chuyến xe đã quá hạn và được gỡ',`${t.trip_code||'Chuyến xe'} đã quá thời gian xuất phát (${when(t)}). Hệ thống đã tự động gỡ chuyến.`,`trip-deleted:${t.id}`);}
    for(const m of affected){
      const s=shipmentsCache.find(x=>String(x.id)===String(m.shipment_id)),t=tripsCache.find(x=>String(x.id)===String(m.trip_id));
      if(s?.user_id&&!expiredShipmentIds.has(String(s.id))) await pushExpiryNotification(s.user_id,'⏰ Kết nối đã đóng',`${t?.trip_code||'Chuyến xe'} đã quá hạn nên kết nối với ${s?.order_code||'đơn hàng'} đã được đóng.`,`match-deleted:${m.id}:shipment`);
      if(t?.user_id&&!expiredTripIds.has(String(t.id))) await pushExpiryNotification(t.user_id,'⏰ Kết nối đã đóng',`${s?.order_code||'Đơn hàng'} đã quá hạn nên kết nối với ${t?.trip_code||'chuyến xe'} đã được đóng.`,`match-deleted:${m.id}:trip`);
    }
    // Xóa các kết nối liên quan trước.
    for(const m of affected){
      try{await db.from('bm_delivery_updates').delete().eq('match_id',m.id);}catch(e){}
      try{await db.from('bm_chat_messages').delete().eq('match_id',m.id);}catch(e){}
      try{await db.from('bm_payments').delete().eq('match_id',m.id);}catch(e){}
      try{await db.from('bm_matches').delete().eq('id',m.id);}catch(e){console.warn('Xóa kết nối quá hạn:',e);}
    }
    for(const s of expiredShipments){
      try{const r=await db.from('bm_shipments').delete().eq('id',s.id);if(r.error)console.warn('Xóa đơn quá hạn:',r.error.message);}catch(e){console.warn(e);}
    }
    for(const t of expiredTrips){
      try{const r=await db.from('bm_trips').delete().eq('id',t.id);if(r.error)console.warn('Xóa chuyến quá hạn:',r.error.message);}catch(e){console.warn(e);}
    }
    shipmentsCache=shipmentsCache.filter(s=>!expiredShipmentIds.has(String(s.id)));
    tripsCache=tripsCache.filter(t=>!expiredTripIds.has(String(t.id)));
    matchesCache=matchesCache.filter(m=>!affected.some(x=>String(x.id)===String(m.id)));
  };
  // Chống chạy chồng + tự kiểm tra lại mỗi phút (trước đây chỉ chạy một lần lúc tải trang).
  window.expireExpiredListings=async function(){
    if(window.__mlExpiring)return; window.__mlExpiring=true;
    const before=(shipmentsCache||[]).length+(tripsCache||[]).length;
    try{ await __expireCore(); }
    finally{
      window.__mlExpiring=false;
      if((shipmentsCache||[]).length+(tripsCache||[]).length!==before){
        try{ renderDashboardTable(); renderShipmentResults(); renderAutoNotifications(); updateNotificationCount(); }catch(e){}
      }
    }
  };
  setInterval(()=>{
    if(document.visibilityState==='hidden'||typeof currentUserId==='undefined'||!currentUserId)return;
    window.expireExpiredListings().catch(e=>console.warn('expire tick',e));
  },60000);

  // Bảo đảm các ô giờ không nhận giá trị quá khứ.
  const oldCreateShipment=window.createShipment;
  window.createShipment=async function(){
    const d=document.getElementById('sDate')?.value,t=document.getElementById('sTime')?.value;
    if(!isValidShipmentDateTime(d,t)){alert('❌ Thời gian sẵn sàng lấy hàng không được trước thời gian hiện tại.');return;}
    return oldCreateShipment.apply(this,arguments);
  };
  const oldCreateTrip=window.createTrip;
  window.createTrip=async function(){
    const d=document.getElementById('tDate')?.value,t=document.getElementById('tTime')?.value;
    if(!isValidShipmentDateTime(d,t)){alert('❌ Thời gian vận chuyển không được trước thời gian hiện tại.');return;}
    return oldCreateTrip.apply(this,arguments);
  };

  function boot(){installDateTimeGuards();}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else boot();
})();