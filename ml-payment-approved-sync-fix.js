//*  MEKONG LOOP FIX v15.3: Admin duyệt thanh toán -> tự sang bước Giao hàng (không phải F5) *//
(function(){
  'use strict';
  if(window.__mlPaymentApprovedSyncFix)return; window.__mlPaymentApprovedSyncFix=true;
  const PAID=['held','released'];
  const isPaid=p=>!!p&&PAID.indexOf(String(p.status))>-1;
  const uidNow=()=>{try{return typeof currentUserId!=='undefined'?currentUserId:null;}catch(e){return null;}};
  const roleNow=()=>{try{return typeof currentRole!=='undefined'?currentRole:'';}catch(e){return '';}};

  function signature(){
    try{
      const pay=(typeof paymentsCache!=='undefined'&&Array.isArray(paymentsCache)?paymentsCache:[]).map(p=>[p.id,p.status]);
      const con=(window.mlContractsCache||[]).map(c=>[c.id,c.status,c.owner_confirmed_at,c.carrier_confirmed_at,c.fully_confirmed_at]);
      return JSON.stringify([pay,con]);
    }catch(e){return String(Math.random());}
  }

  function rerender(){
    try{window.renderAutoNotifications&&window.renderAutoNotifications();}catch(e){console.warn('rerender notif:',e);}
    try{typeof updateNotificationCount==='function'&&updateNotificationCount();}catch(e){}
    try{if(document.getElementById('dashboardPaymentCard')&&window.renderPayments)window.renderPayments();}catch(e){}
    try{if(document.getElementById('deliveryTrackingList')&&typeof renderDeliveryTracking==='function')renderDeliveryTracking();}catch(e){}
  }

  // Tải lại thanh toán + hợp đồng từ server; chỉ vẽ lại giao diện khi dữ liệu thật sự đổi.
  let running=null;
  function syncPaymentState(opts){
    opts=opts||{};
    if(!uidNow()||typeof db==='undefined')return Promise.resolve();
    if(running)return running;
    running=(async()=>{
      const before=signature();
      try{
        const [pr,cr]=await Promise.all([
          db.from('bm_payments').select('*').order('created_at',{ascending:false}).limit(300),
          db.from('bm_contracts').select('*').order('created_at',{ascending:false}).limit(300)
        ]);
        if(pr&&!pr.error&&Array.isArray(pr.data))paymentsCache=pr.data;
        else if(pr&&pr.error)console.warn('[sync] bm_payments:',pr.error.message);
        if(cr&&!cr.error&&Array.isArray(cr.data))window.mlContractsCache=cr.data;
        else if(cr&&cr.error)console.warn('[sync] bm_contracts:',cr.error.message);
      }catch(e){console.warn('[sync] lỗi:',e&&e.message||e);}
      if(opts.force||signature()!==before)rerender();
    })().finally(()=>{running=null;});
    return running;
  }
  window.mlSyncPaymentState=syncPaymentState;

  // Realtime riêng cho bảng thanh toán + hợp đồng (bản cũ chỉ nghe shipments/trips/matches/notifications).
  let chans=[];
  function startSyncRealtime(){
    try{chans.forEach(c=>{try{db.removeChannel(c);}catch(e){}});}catch(e){}
    chans=[];
    ['bm_payments','bm_contracts'].forEach(table=>{
      try{
        const ch=db.channel('ml-sync-'+table)
          .on('postgres_changes',{event:'*',schema:'public',table},()=>{setTimeout(()=>syncPaymentState({force:true}),250);})
          .subscribe();
        chans.push(ch);
      }catch(e){console.warn('[sync] realtime '+table+':',e&&e.message||e);}
    });
  }
  try{startSyncRealtime();}catch(e){}
  try{db.auth.onAuthStateChange(()=>setTimeout(startSyncRealtime,80));}catch(e){}

  // Dự phòng khi realtime chưa bật cho bảng: còn đơn "Đã xác nhận" chưa được bảo đảm thì kiểm tra mỗi 8 giây.
  function waitingForPayment(){
    try{
      if(roleNow()==='admin')return false;
      return (typeof matchesCache!=='undefined'?matchesCache:[]).some(m=>String(m.status)==='Đã xác nhận'&&!isPaid(getPaymentForMatch(m.id)));
    }catch(e){return false;}
  }
  setInterval(()=>{
    if(document.visibilityState==='hidden'||!uidNow())return;
    if(waitingForPayment())syncPaymentState();
  },8000);
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&uidNow())syncPaymentState();});
  window.addEventListener('focus',()=>{if(uidNow())syncPaymentState();});
  setTimeout(()=>syncPaymentState(),1500);

  // Trước khi nhà xe cập nhật bước giao hàng: lấy trạng thái thanh toán mới nhất, tránh bị chặn vì cache cũ.
  if(typeof window.saveDeliveryUpdate==='function'&&!window.saveDeliveryUpdate.__mlSync){
    const origSave=window.saveDeliveryUpdate;
    const wrapped=async function(matchId){
      try{if(!isPaid(getPaymentForMatch(matchId)))await syncPaymentState({force:true});}catch(e){}
      return origSave.apply(this,arguments);
    };
    wrapped.__mlSync=true;
    window.saveDeliveryUpdate=wrapped;
  }

  // Thẻ thông báo: khi tiền đã được giữ bảo đảm thì không còn hiện trạng thái "chờ hợp đồng / chờ thanh toán".
  function fixPaidCards(){
    try{
      const cards=[...document.querySelectorAll('#dashboardNotifications .matchCard')];
      (typeof matchesCache!=='undefined'?matchesCache:[]).filter(m=>String(m.status)==='Đã xác nhận'&&isPaid(getPaymentForMatch(m.id))).forEach(m=>{
        const s=typeof getShipment==='function'?getShipment(m.shipment_id):shipmentsCache.find(x=>String(x.id)===String(m.shipment_id));
        const t=typeof getTrip==='function'?getTrip(m.trip_id):tripsCache.find(x=>String(x.id)===String(m.trip_id));
        const card=cards.find(c=>c.textContent.includes(s?.order_code||'@@')&&c.textContent.includes(t?.trip_code||'##'));
        if(!card)return;
        [...card.querySelectorAll('.notice')].forEach(n=>{if(/Đang chờ Chủ hàng thanh toán/.test(n.textContent))n.remove();});
        const cc=card.querySelector('[data-contract-card]');
        if(cc&&cc.classList.contains('wait')){
          cc.classList.remove('wait');cc.classList.add('ok');
          const minis=cc.querySelectorAll('.ml-contract-mini');
          if(minis.length>1)minis[minis.length-1].innerHTML='<strong>Thanh toán đã được bảo đảm.</strong> Có thể tiến hành giao hàng.';
          const b=cc.querySelector('button');if(b)b.textContent='👁 Xem hợp đồng';
        }
      });
    }catch(e){console.warn('fixPaidCards:',e);}
  }
  const prevNotify=window.renderAutoNotifications;
  if(typeof prevNotify==='function'&&!prevNotify.__mlPaidFix){
    const wrappedNotify=function(){
      const r=prevNotify.apply(this,arguments);
      setTimeout(fixPaidCards,260);
      return r;
    };
    wrappedNotify.__mlPaidFix=true;
    window.renderAutoNotifications=wrappedNotify;
  }
})();