(function(){
  'use strict';
  const escx=v=>typeof esc==='function'?esc(String(v??'')):String(v??'').replace(/[&<>'"]/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[m]));
  const roleMine=(m,role,uid)=>{
    const s=shipmentsCache.find(x=>String(x.id)===String(m.shipment_id));
    const t=tripsCache.find(x=>String(x.id)===String(m.trip_id));
    return role==='owner'?String(s?.user_id||'')===String(uid):role==='carrier'?String(t?.user_id||'')===String(uid):false;
  };
  const pendingCarrier=m=>String(m?.status||'')==='Chờ nhà xe xác nhận';
  const pendingOwner=m=>String(m?.status||'')==='Chờ chủ hàng xác nhận';
  const rejected=m=>['Từ chối','Đã hủy'].includes(String(m?.status||''));

  // Nguồn sự thật của yêu cầu ghép là bm_matches. bm_notifications chỉ là lớp thông báo phụ.
  // Vì vậy nếu notification INSERT bị RLS chặn, nhà vận tải vẫn nhìn thấy yêu cầu và thao tác được.
  window.renderAutoNotifications=function(){
    const box=document.getElementById('dashboardNotifications');
    if(!box)return;
    const role=currentRole, uid=String(currentUserId||'');
    if(!uid || !['owner','carrier'].includes(role)){
      box.innerHTML='<div class="muted">Vui lòng đăng nhập để xem thông báo của bạn.</div>'; return;
    }
    const mine=(matchesCache||[]).filter(m=>roleMine(m,role,uid));
    const html=[];

    // Yêu cầu đến: CHỦ XE phải thấy ngay nút Đồng ý / Từ chối.
    if(role==='carrier'){
      mine.filter(pendingCarrier).slice(0,20).forEach(m=>{
        const s=shipmentsCache.find(x=>String(x.id)===String(m.shipment_id));
        const t=tripsCache.find(x=>String(x.id)===String(m.trip_id));
        const key='match-pending-carrier:'+String(m.id);
        html.push(`<div class="matchCard ml-incoming-request" data-notification-key="${escx(key)}">
          <div class="mlNoticeTop"><b>🔔 YÊU CẦU GHÉP ĐƠN MỚI</b>
            <span class="badge" style="background:#fff7e6;color:#b54708">Chờ bạn xác nhận</span>
          </div>
          <p><strong>${escx(s?.order_code||'Đơn hàng')}</strong> ↔ <strong>${escx(t?.trip_code||'Chuyến xe')}</strong> · ${fmt(m.weight)} tấn</p>
          <p class="muted">📍 ${escx(routeText(s?.origin||t?.origin,s?.destination||t?.destination,s?.origin_ward||t?.origin_ward,s?.destination_ward||t?.destination_ward))}</p>
          <p class="muted">🚛 ${escx(t?.vehicle_type||'Xe')} · còn khoảng ${fmt(tripAvailableCapacity(t))} tấn trước khi xác nhận</p>
          <div class="ml-status-flow">
            <span class="ml-flow-step active">1. Chủ hàng gửi yêu cầu</span><span class="ml-arrow">→</span><span class="ml-flow-step active">2. Bạn xác nhận</span><span class="ml-arrow">→</span><span class="ml-flow-step">3. Thanh toán</span><span class="ml-arrow">→</span><span class="ml-flow-step">4. Giao hàng</span>
          </div>
          <div class="ml-request-actions">
            <button class="btn green" type="button" onclick="respondToMatch('${escx(String(m.id))}','accept')">✓ Xác nhận nhận đơn</button>
            <button class="btn ghost" type="button" onclick="respondToMatch('${escx(String(m.id))}','reject')">Từ chối</button>
          </div>
        </div>`);
      });
    }

    // MEKONG FIX: nhà xe gửi yêu cầu (trạng thái 'Chờ chủ hàng xác nhận') thì CHỦ HÀNG phải thấy nút Đồng ý / Từ chối,
    // còn NHÀ XE thấy trạng thái đang chờ chủ hàng.
    if(role==='owner'){
      mine.filter(pendingOwner).slice(0,20).forEach(m=>{
        const s=shipmentsCache.find(x=>String(x.id)===String(m.shipment_id));
        const t=tripsCache.find(x=>String(x.id)===String(m.trip_id));
        const key='match-pending-owner:'+String(m.id);
        html.push(`<div class="matchCard ml-incoming-request" data-notification-key="${escx(key)}">
          <div class="mlNoticeTop"><b>🔔 NHÀ VẬN TẢI ĐỀ NGHỊ GHÉP ĐƠN</b>
            <span class="badge" style="background:#fff7e6;color:#b54708">Chờ bạn xác nhận</span>
          </div>
          <p><strong>${escx(s?.order_code||'Đơn hàng')}</strong> ↔ <strong>${escx(t?.trip_code||'Chuyến xe')}</strong> · ${fmt(m.weight)} tấn</p>
          <p class="muted">📍 ${escx(routeText(s?.origin||t?.origin,s?.destination||t?.destination,s?.origin_ward||t?.origin_ward,s?.destination_ward||t?.destination_ward))}</p>
          <p class="muted">🚛 ${escx(t?.vehicle_type||'Xe')} · biển số ${escx(t?.vehicle_plate||'—')}</p>
          <div class="ml-request-actions">
            <button class="btn green" type="button" onclick="respondToMatch('${escx(String(m.id))}','accept')">✓ Đồng ý ghép</button>
            <button class="btn ghost" type="button" onclick="respondToMatch('${escx(String(m.id))}','reject')">Từ chối</button>
          </div>
        </div>`);
      });
    }
    if(role==='carrier'){
      mine.filter(pendingOwner).slice(0,20).forEach(m=>{
        const s=shipmentsCache.find(x=>String(x.id)===String(m.shipment_id));
        const t=tripsCache.find(x=>String(x.id)===String(m.trip_id));
        html.push(`<div class="matchCard" style="border:1px solid #d0d5dd;background:#f8fafc">
          <div class="mlNoticeTop"><b>📨 Đề nghị đã gửi đến chủ hàng</b><span class="badge">Đang chờ xác nhận</span></div>
          <p><strong>${escx(s?.order_code||'Đơn hàng')}</strong> ↔ <strong>${escx(t?.trip_code||'Chuyến xe')}</strong> · ${fmt(m.weight)} tấn</p>
          <p class="muted">Chủ hàng cần xác nhận trước khi sang bước thanh toán và giao hàng.</p>
        </div>`);
      });
    }

    // Yêu cầu đã gửi: CHỦ HÀNG thấy trạng thái chờ nhà xe.
    if(role==='owner'){
      mine.filter(pendingCarrier).slice(0,20).forEach(m=>{
        const s=shipmentsCache.find(x=>String(x.id)===String(m.shipment_id));
        const t=tripsCache.find(x=>String(x.id)===String(m.trip_id));
        html.push(`<div class="matchCard" style="border:1px solid #d0d5dd;background:#f8fafc">
          <div class="mlNoticeTop"><b>📨 Yêu cầu đã gửi đến nhà vận tải</b><span class="badge">Đang chờ xác nhận</span></div>
          <p><strong>${escx(s?.order_code||'Đơn hàng')}</strong> ↔ <strong>${escx(t?.trip_code||'Chuyến xe')}</strong> · ${fmt(m.weight)} tấn</p>
          <p class="muted">Nhà vận tải cần xác nhận trước khi bước sang thanh toán và giao hàng.</p>
          <div class="ml-status-flow"><span class="ml-flow-step active">1. Đã gửi</span><span class="ml-arrow">→</span><span class="ml-flow-step active">2. Chờ nhà xe</span><span class="ml-arrow">→</span><span class="ml-flow-step">3. Thanh toán</span><span class="ml-arrow">→</span><span class="ml-flow-step">4. Giao hàng</span></div>
        </div>`);
      });
    }

    // Đã xác nhận: cả hai bên đều thấy cùng một trạng thái.
    mine.filter(m=>String(m.status)==='Đã xác nhận'&&!(typeof window.mlIsFinishedForMe==='function'&&window.mlIsFinishedForMe(m))).slice(0,20).forEach(m=>{
      const s=shipmentsCache.find(x=>String(x.id)===String(m.shipment_id));
      const t=tripsCache.find(x=>String(x.id)===String(m.trip_id));
      const contact=role==='owner'?(t?.driver_phone||'Chưa có SĐT'):(s?.contact_phone||'Chưa có SĐT');
      const who=role==='owner'?'Nhà vận tải':'Chủ hàng';
      const payment=typeof getPaymentForMatch==='function'?getPaymentForMatch(m.id):null;
      const payText=payment?.status==='pending_admin' ? 'Đã gửi minh chứng · Chờ Admin xác nhận' : role==='owner' ? (payment?.status==='held'||payment?.status==='released'?'Đã thanh toán/đang bảo đảm':'Chờ chủ hàng thanh toán') : (payment?.status==='held'||payment?.status==='released'?'Đã nhận bảo đảm':'Chờ chủ hàng thanh toán');
      const payOk=!!payment&&['held','released'].includes(payment.status);
      const lastDel=(typeof latestDeliveryUpdate==='function')?latestDeliveryUpdate(m.id):null;
      const deliveryStarted=!!lastDel&&lastDel.status&&lastDel.status!=='Đã xác nhận';
      const delStatus=(typeof deliveryDisplayStatus==='function'&&lastDel)?deliveryDisplayStatus(lastDel):(lastDel?.status||'');
      const deliveryText=deliveryStarted?('Giao hàng: '+(delStatus||lastDel.status)):'Giao hàng';
      html.push(`<div class="matchCard" style="border:2px solid #12b76a;background:#f0fdf4">
        <div class="mlNoticeTop"><b>🎉 Hai bên đã xác nhận ghép</b><span class="badge" style="background:#ecfbf4;color:#087a4d">Đã xác nhận</span></div>
        <p><strong>${escx(s?.order_code||'Đơn')}</strong> ↔ <strong>${escx(t?.trip_code||'Chuyến')}</strong> · ${fmt(m.weight)} tấn</p>
        <p class="muted">📍 ${escx(routeText(s?.origin||t?.origin,s?.destination||t?.destination,s?.origin_ward||t?.origin_ward,s?.destination_ward||t?.destination_ward))}</p>
        <div class="ml-status-flow"><span class="ml-flow-step active">✓ 1. Ghép</span><span class="ml-arrow">→</span><span class="ml-flow-step active">✓ 2. Nhà xe xác nhận</span><span class="ml-arrow">→</span><span class="ml-flow-step ${payment?'active':''}">3. ${escx(payText)}</span><span class="ml-arrow">→</span><span class="ml-flow-step ${deliveryStarted?'active':''}">4. ${escx(deliveryText)}</span></div>
        <p class="muted">🔓 ${escx(who)}: <strong>${escx(contact)}</strong></p>
        ${payment?.status==='pending_admin' ? `<p class="small" style="color:#b45309;font-weight:700">📷 Đã gửi minh chứng thanh toán · Đang chờ Admin xác nhận</p>` : (role==='owner' && (!payment || !['held','released'].includes(payment.status)) ? `<button class="btn green" type="button" onclick="openPaymentModal('${escx(String(m.id))}')">💳 Tiếp tục thanh toán</button>`:'')}
        ${payOk?`<div style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap;align-items:center"><button class="btn green" type="button" onclick="mlOpenDeliveryTracking('${escx(String(m.id))}')">🚚 ${role==='carrier'?'Cập nhật & theo dõi đơn hàng':'Theo dõi đơn hàng'}</button>${deliveryStarted?`<span class="small" style="color:#087a4d;font-weight:700">Hiện tại: ${escx(delStatus||lastDel.status)}</span>`:`<span class="small muted">${role==='carrier'?'Thanh toán đã được bảo đảm · bạn có thể bắt đầu giao hàng':'Thanh toán đã được bảo đảm · chờ nhà vận tải bắt đầu giao hàng'}</span>`}</div>`:''}
        ${role==='carrier' && (!payment || !['held','released'].includes(payment.status)) ? `<div class="notice" style="margin-top:10px">⏳ Đang chờ Chủ hàng thanh toán. Sau khi hệ thống ghi nhận thanh toán bảo đảm, nhà vận tải mới bắt đầu giao hàng.</div>`:''}
      </div>`);
    });

    // Từ chối/hủy: vẫn cho hai bên biết trạng thái cuối.
    mine.filter(rejected).slice(0,10).forEach(m=>{
      const s=shipmentsCache.find(x=>String(x.id)===String(m.shipment_id));
      const t=tripsCache.find(x=>String(x.id)===String(m.trip_id));
      html.push(`<div class="matchCard"><div class="mlNoticeTop"><b>⚠️ Yêu cầu ghép đã kết thúc</b><span class="badge" style="background:#fff1f0;color:#b42318">${escx(m.status)}</span></div><p>${escx(s?.order_code||'Đơn')} ↔ ${escx(t?.trip_code||'Chuyến')}</p></div>`);
    });

    if(!html.length) html.push('<div class="notice">✅ Chưa có yêu cầu hoặc cập nhật giao dịch mới.</div>');
    box.innerHTML=html.join('');
  };

  // Luồng xác nhận chuẩn: ghép → nhà xe xác nhận → thanh toán → giao hàng.
  // KHÔNG bắt nhà xe thanh toán trước khi xác nhận yêu cầu.
  window.respondToMatch=async function(matchId,action){
    const match=(matchesCache||[]).find(m=>String(m.id)===String(matchId));
    if(!match){alert('Không tìm thấy yêu cầu ghép.');return;}
    const {data:{user}}=await db.auth.getUser();
    if(!user){alert('Phiên đăng nhập đã hết.');return;}
    const s=shipmentsCache.find(x=>String(x.id)===String(match.shipment_id));
    const t=tripsCache.find(x=>String(x.id)===String(match.trip_id));
    const isOwner=!!s&&String(s.user_id)===String(currentUserId);
    const isCarrier=!!t&&String(t.user_id)===String(currentUserId);
    if(!isOwner&&!isCarrier){alert('Bạn không có quyền xử lý yêu cầu này.');return;}
    if(action==='accept'){
      if(!isCarrier && String(match.status)==='Chờ nhà xe xác nhận'){
        alert('Chỉ nhà vận tải của chuyến xe mới có quyền xác nhận yêu cầu này.');return;
      }
      if(!isOwner && String(match.status)==='Chờ chủ hàng xác nhận'){
        alert('Chỉ chủ hàng của đơn mới có quyền xác nhận yêu cầu này.');return;
      }
      if(!['Chờ nhà xe xác nhận','Chờ chủ hàng xác nhận'].includes(String(match.status||''))){
        alert('Yêu cầu này không còn ở trạng thái chờ xác nhận.');return;
      }
      // Bản demo hiện tại: chủ hàng gửi yêu cầu, nhà xe xác nhận. Không thu tiền ở bước này.
      // MEKONG FIX: chấp nhận cả hai chiều - chủ hàng gửi -> nhà xe xác nhận, hoặc nhà xe gửi -> chủ hàng xác nhận.
      const acceptedByCarrier=String(match.status)==='Chờ nhà xe xác nhận' && isCarrier;
      const acceptedByOwner=String(match.status)==='Chờ chủ hàng xác nhận' && isOwner;
      if(acceptedByCarrier || acceptedByOwner){
        const {error}=await db.from('bm_matches').update({status:'Đã xác nhận'}).eq('id',match.id);
        if(error){alert('Không thể xác nhận yêu cầu: '+error.message);return;}
        if(s){
          const agreed=typeof costBreakdownByWeight==='function'?costBreakdownByWeight(s,t,Number(match.weight||s.weight||0)).total:0;
          let su=await db.from('bm_shipments').update({status:'Đã ghép',agreed_cost:agreed}).eq('id',s.id).eq('user_id',s.user_id);
          if(su.error && /agreed_cost|column .* does not exist|schema cache/i.test(String(su.error.message||''))){
            su=await db.from('bm_shipments').update({status:'Đã ghép'}).eq('id',s.id).eq('user_id',s.user_id);
          }
          if(su.error)console.warn('Không cập nhật trạng thái đơn:',su.error.message);
        }
        if(t){
          const newMatched=Number(t.matched_weight||0)+Number(match.weight||0);
          const newRemain=Math.max(0,Number(t.capacity||0)-Number(t.loaded||0)-newMatched);
          const tu=await db.from('bm_trips').update({matched_weight:newMatched,status:newRemain>0?'Đang chờ':'Đã ghép'}).eq('id',t.id).eq('user_id',t.user_id);
          if(tu.error)console.warn('Không cập nhật tải ghép:',tu.error.message);
        }
        // Thông báo trực tiếp cho chủ hàng; bm_matches vẫn là nguồn sự thật.
        try{
          if(acceptedByOwner){
            await db.from('bm_notifications').insert({user_id:t?.user_id,title:'🎉 Chủ hàng đã xác nhận',message:`Chủ hàng đã xác nhận ${s?.order_code||'đơn hàng'} trên ${t?.trip_code||'chuyến xe'}. Chờ chủ hàng thanh toán để bắt đầu giao hàng.`,type:'match',notification_key:`match-confirmed:${match.id}:carrier`,created_at:new Date().toISOString()});
          }else{
            await db.from('bm_notifications').insert({user_id:s.user_id,title:'🎉 Nhà vận tải đã xác nhận',message:`${t?.trip_code||'Chuyến xe'} đã xác nhận nhận ${s?.order_code||'đơn hàng'}. Vui lòng tiếp tục thanh toán theo giao dịch.`,type:'match',notification_key:`match-confirmed:${match.id}:owner`,created_at:new Date().toISOString()});
          }
        }catch(e){console.warn('Notification owner:',e);}
        await loadAllData();
        if(typeof loadDashboard==='function') await loadDashboard();
        showConfirmedContact(s,t,{...match,status:'Đã xác nhận'});
        return;
      }
      // Nhánh chủ hàng xác nhận chỉ dùng nếu sau này mô hình có yêu cầu hai bước.
      const {error}=await db.from('bm_matches').update({status:'Đã xác nhận'}).eq('id',match.id);
      if(error){alert('Không thể xác nhận: '+error.message);return;}
      await loadAllData(); if(typeof loadDashboard==='function') await loadDashboard();
      return;
    }
    if(action==='reject'){
      if(!['Chờ nhà xe xác nhận','Chờ chủ hàng xác nhận'].includes(String(match.status||''))){alert('Yêu cầu này không còn ở trạng thái chờ.');return;}
      const reason=prompt('Lý do từ chối (không bắt buộc):','');
      const rejectionReason=String(reason==null?'':reason).trim();
      const {error}=await db.from('bm_matches').update({status:'Từ chối'}).eq('id',match.id);
      if(error){alert('Không thể từ chối: '+error.message);return;}
      // Thông báo bên còn lại.
      try{
        const receiver=isCarrier?s?.user_id:t?.user_id;
        if(receiver) await db.from('bm_notifications').insert({user_id:receiver,title:'⚠️ Yêu cầu ghép bị từ chối',message:`${isCarrier?'Nhà vận tải':'Chủ hàng'} đã từ chối yêu cầu ${s?.order_code||'đơn hàng'} ↔ ${t?.trip_code||'chuyến xe'}${rejectionReason?' · Lý do: '+rejectionReason:''}.`,type:'match',notification_key:`match-rejected:${match.id}:${receiver}`,created_at:new Date().toISOString()});
      }catch(e){console.warn('Notification reject:',e);}
      await loadAllData(); if(typeof loadDashboard==='function') await loadDashboard();
      return;
    }
  };

  // Đếm thông báo dựa trên bm_matches để hai tài khoản luôn đồng bộ ngay cả khi bảng notification lỗi RLS.
  window.updateNotificationCount=function(){
    const uid=String(currentUserId||'');
    const count=(matchesCache||[]).filter(m=>isPendingMatchStatus(m.status)&&roleMine(m,currentRole,uid)).length;
    ['notificationCount','homeNotifCount'].forEach(id=>{
      const el=document.getElementById(id); if(!el)return;
      el.textContent=String(count); el.style.display=count?'inline-grid':'none';
    });
  };
   // Không polling 5 giây: realtime + polling dự phòng 60 giây đã xử lý cập nhật.
   if(window.__mlV28Poll) clearInterval(window.__mlV28Poll);
   window.__mlV28Poll=null;
})();