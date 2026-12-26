(function(){
  'use strict';
  if(window.__mlCanonicalMergeFlowV25) return;
  window.__mlCanonicalMergeFlowV25 = true;

  const $ = id => document.getElementById(id);
  const uid = () => String(typeof currentUserId !== 'undefined' ? (currentUserId||'') : '');
  const role = () => String(typeof currentRole !== 'undefined' ? (currentRole||'') : '');
  const safeId = v => String(v == null ? '' : v);
  const makeGroupId = () => {
    try { return 'MLG-' + crypto.randomUUID(); }
    catch(e){ return 'MLG-' + Date.now() + '-' + Math.random().toString(36).slice(2,10); }
  };
  const shipmentById = id => (typeof shipmentsCache !== 'undefined' ? shipmentsCache : []).find(s=>safeId(s.id)===safeId(id));
  const tripById2 = id => (typeof tripsCache !== 'undefined' ? tripsCache : []).find(t=>safeId(t.id)===safeId(id));

  function getMergeIds(){
    const a = Array.isArray(window.ownerSelectedShipmentIds) ? window.ownerSelectedShipmentIds : [];
    const b = (typeof selected !== 'undefined' && selected) ? Object.keys(selected) : [];
    return [...new Set([...a,...b].map(safeId).filter(Boolean))];
  }

  function syncCanonicalState(){
    const ids = getMergeIds();
    window.ownerSelectedShipmentIds = ids;
    if(ids.length){
      if(typeof ownerSelectedShipmentId !== 'undefined') ownerSelectedShipmentId = ids[0];
      window.ownerSelectedShipmentId = ids[0];
    }
    window.mlMergeFlow = window.mlMergeFlow || {};
    window.mlMergeFlow.shipmentIds = ids;
    window.mlMergeFlow.tripId = typeof currentTripId !== 'undefined' ? (currentTripId||null) : null;
    window.mlMergeFlow.vehicleId = currentTrip?.vehicle_id || currentTrip?.vehicle_id || null;
    return window.mlMergeFlow;
  }

  window.mlMergeFlow = window.mlMergeFlow || {shipmentIds:[],tripId:null,vehicleId:null,status:'idle',groupId:null};
  window.mlGetMergeState = syncCanonicalState;

  // Ensure the final selected list is also mirrored into the canonical state.
  const oldToggle = window.mlFinalToggleOwnerOrder;
  window.mlFinalToggleOwnerOrder = function(id, checked){
    if(typeof oldToggle === 'function') oldToggle.apply(this, arguments);
    const arr = Array.isArray(window.ownerSelectedShipmentIds) ? window.ownerSelectedShipmentIds.map(safeId) : [];
    const sid = safeId(id);
    const next = checked ? [...new Set([...arr,sid])] : arr.filter(x=>x!==sid);
    window.ownerSelectedShipmentIds = next;
    if(typeof selected !== 'undefined'){
      selected = {};
      next.forEach(x=>{ const sh=shipmentById(x); if(sh) selected[x]=Number(sh.weight||0); });
    }
    syncCanonicalState();
  };

  // Final owner vehicle selection: always use ALL selected orders.
  window.selectVehicleForOwner = function(id){
    const ids = getMergeIds();
    if(!ids.length){ alert('Vui lòng chọn ít nhất một đơn hàng trước khi chọn xe.'); return; }
    const trip = tripById2(id);
    if(!trip){ alert('Không tìm thấy chuyến xe đã chọn. Vui lòng tải lại danh sách.'); return; }
    const orders = ids.map(shipmentById).filter(Boolean);
    const total = orders.reduce((a,s)=>a+Number(s.weight||0),0);
    const remain = typeof tripAvailableCapacity==='function' ? Number(tripAvailableCapacity(trip)||0) : Math.max(0,Number(trip.capacity||0)-Number(trip.loaded||0)-Number(trip.matched_weight||0));
    if(total > remain + 1e-9){ alert('Tổng khối lượng đã chọn vượt công suất còn trống của chuyến xe.'); return; }
    for(const sh of orders){
      const c = typeof getShipmentCompatibility==='function' ? getShipmentCompatibility(sh,trip) : {ok:true};
      if(!c?.ok){ alert('Đơn '+(sh.order_code||sh.id)+' chưa phù hợp với chuyến xe: '+(c.reason||'Không đủ điều kiện ghép')+'.'); return; }
    }
    window.ownerSelectedShipmentIds = ids;
    if(typeof ownerSelectedShipmentId !== 'undefined') ownerSelectedShipmentId = ids[0];
    window.ownerSelectedShipmentId = ids[0];
    selected = {};
    orders.forEach(sh=>selected[safeId(sh.id)] = Number(sh.weight||0));
    currentTripId = trip.id;
    currentTrip = trip;
    window.mlMergeFlow = {shipmentIds:ids,tripId:trip.id,vehicleId:trip.vehicle_id||null,status:'trip_selected',groupId:null};
    if(typeof showSelectedDetail==='function') showSelectedDetail();
  };
  window.mlSelectOwnerMultiVehicle = window.selectVehicleForOwner;
  window.mlSelectOwnerMultiVehicleSafe = window.selectVehicleForOwner;

  // Carrier manual/auto finish: preserve the selected shipment set and open detail.
  const oldCarrierFinish = window.mlCarrierFinishSelection;
  window.mlCarrierFinishSelection = function(){
    const r = typeof oldCarrierFinish==='function' ? oldCarrierFinish.apply(this,arguments) : undefined;
    try{
      const ids = getMergeIds();
      if(ids.length && typeof currentTrip!=='undefined' && currentTrip){
        selected = {};
        ids.forEach(id=>{const sh=shipmentById(id); if(sh) selected[id]=Number(sh.weight||0);});
        syncCanonicalState();
      }
    }catch(e){ console.warn('Canonical carrier selection sync:',e); }
    return r;
  };

  // Send ONE grouped request. Each shipment still gets its own bm_matches row
  // so existing screens/payments can continue to work, but all rows share group id.
  window.confirmMatch = async function(){
    const ids = getMergeIds();
    if(!ids.length){ alert('Hãy chọn ít nhất một đơn hàng.'); return; }
    if(typeof currentTrip === 'undefined' || !currentTrip){ alert('Chưa có chuyến xe.'); return; }
    const {data:{user}} = await db.auth.getUser();
    if(!user){ alert('Phiên đăng nhập đã hết. Vui lòng đăng nhập lại.'); return; }
    const orders = ids.map(shipmentById).filter(Boolean);
    if(!orders.length){ alert('Không tìm thấy các đơn đã chọn.'); return; }
    const total = orders.reduce((a,s)=>a+Number(s.weight||0),0);
    const remain = typeof tripAvailableCapacity==='function' ? Number(tripAvailableCapacity(currentTrip)||0) : Math.max(0,Number(currentTrip.capacity||0)-Number(currentTrip.loaded||0)-Number(currentTrip.matched_weight||0));
    if(total > remain + 1e-9){ alert('Tổng khối lượng đã chọn vượt công suất còn trống của xe.'); return; }
    for(const sh of orders){
      const c = typeof getShipmentCompatibility==='function' ? getShipmentCompatibility(sh,currentTrip) : {ok:true};
      if(!c?.ok){ alert('Đơn '+(sh.order_code||sh.id)+' chưa phù hợp: '+(c.reason||'Không đủ điều kiện ghép')+'.'); return; }
    }

    const groupId = makeGroupId();
    const matchStatus = role()==='owner' ? 'Chờ nhà xe xác nhận' : 'Chờ chủ hàng xác nhận';
    const rows = orders.map(sh=>({
      shipment_id: sh.id,
      trip_id: currentTrip.id,
      weight: Number(sh.weight||0),
      matched_by: user.id,
      status: matchStatus,
      merge_group_id: groupId
    }));

    // KHÓA ĐƠN TRÊN TOÀN HỆ THỐNG: một đơn không được nhận yêu cầu từ
    // nhiều chuyến xe cùng lúc. Kiểm tra theo shipment_id, không chỉ theo trip_id.
    // Nếu một người khác vừa gửi đồng thời, bước kiểm tra sau INSERT sẽ chọn
    // yêu cầu có thời điểm tạo sớm nhất làm yêu cầu thắng; yêu cầu còn lại bị hủy.
    const {data:existing,error:existingError} = await db.from('bm_matches')
      .select('id,shipment_id,trip_id,status,merge_group_id,created_at')
      .in('shipment_id',orders.map(s=>s.id))
      .in('status',['Đề nghị','Chờ nhà xe xác nhận','Chờ chủ hàng xác nhận','Đã xác nhận']);
    if(!existingError && existing?.length){
      const lockedIds=new Set(existing.map(m=>String(m.shipment_id)));
      const lockedOrders=orders.filter(s=>lockedIds.has(String(s.id)));
      alert('Đơn '+lockedOrders.map(s=>s.order_code||s.id).join(', ')+' đang có yêu cầu/xác nhận ghép trên hệ thống nên đã tự đóng khỏi danh sách để tránh nhiều người cùng yêu cầu.');
      try{await loadAllData();}catch(e){}
      return;
    }
    if(existingError){
      console.warn('Kiểm tra khóa đơn:',existingError.message);
    }

    const {error} = await db.from('bm_matches').insert(rows);
    if(error){
      const msg=String(error.message||error);
      let hint='';
      if(String(error.code||'')==='42501' || /row-level security|permission denied|policy/i.test(msg)) hint='\n\nCần cập nhật RLS/policy của bảng bm_matches theo SQL mình đưa.';
      if(/column .*merge_group_id|schema cache/i.test(msg)) hint='\n\nCần chạy SQL thêm cột merge_group_id trước.';
      alert('Không thể gửi yêu cầu ghép: '+msg+hint);
      console.error('Canonical merge INSERT:',error,rows);
      return;
    }

    // Chốt khóa sau INSERT để xử lý cả trường hợp hai người bấm gần như đồng thời.
    // Yêu cầu tạo sớm nhất giữ đơn; yêu cầu đến sau bị hủy ngay.
    try{
      const {data:activeRows}=await db.from('bm_matches')
        .select('id,shipment_id,trip_id,status,created_at,merge_group_id')
        .in('shipment_id',orders.map(s=>s.id))
        .in('status',['Đề nghị','Chờ nhà xe xác nhận','Chờ chủ hàng xác nhận','Đã xác nhận'])
        .order('created_at',{ascending:true});
      const loserIds=[];
      for(const sid of orders.map(s=>safeId(s.id))){
        const rowsForShipment=(activeRows||[]).filter(m=>safeId(m.shipment_id)===sid);
        if(rowsForShipment.length>1){
          const winner=rowsForShipment[0];
          const ours=rowsForShipment.filter(m=>rows.some(r=>safeId(r.id)===safeId(m.id)) || safeId(m.merge_group_id)===safeId(groupId));
          ours.forEach(m=>{if(safeId(m.id)!==safeId(winner.id))loserIds.push(m.id);});
        }
      }
      if(loserIds.length){
        await db.from('bm_matches').update({status:'Đã hủy'}).in('id',loserIds);
        alert('Đơn vừa được một yêu cầu khác giữ trước. Yêu cầu trùng của bạn đã tự đóng để tránh nhiều người cùng giữ một đơn.');
        await loadAllData();
        return;
      }
    }catch(e){console.warn('Race lock reconciliation:',e);}

    window.mlMergeFlow={shipmentIds:orders.map(s=>safeId(s.id)),tripId:currentTrip.id,vehicleId:currentTrip.vehicle_id||null,status:'pending',groupId};

    // One notification per receiving user, not duplicate titles.
    try{
      const receiverIds = new Set();
      orders.forEach(sh=>{if(sh.user_id && safeId(sh.user_id)!==uid()) receiverIds.add(safeId(sh.user_id));});
      if(currentTrip.user_id && safeId(currentTrip.user_id)!==uid()) receiverIds.add(safeId(currentTrip.user_id));
      const title = role()==='owner' ? '🚛 Yêu cầu ghép đơn mới' : '📦 Đề nghị ghép đơn mới';
      const message = role()==='owner'
        ? 'Có yêu cầu ghép '+orders.length+' đơn vào chuyến '+(currentTrip.trip_code||'đã chọn')+'.'
        : 'Có đề nghị ghép '+orders.length+' đơn từ chuyến '+(currentTrip.trip_code||'đã chọn')+'.';
      const noti=[...receiverIds].map(user_id=>({user_id,title,message,type:'match',notification_key:'merge-request:'+groupId,created_at:new Date().toISOString()}));
      if(noti.length) await db.from('bm_notifications').insert(noti);
    }catch(e){console.warn('Notification merge request:',e);}

    try{ showProposalSent(orders,currentTrip,total); }
    catch(e){ console.warn('showProposalSent:',e); alert('Đã gửi yêu cầu ghép thành công.'); }
    setTimeout(()=>{if(typeof loadAllData==='function')loadAllData().catch(()=>{});},80);
  };

  // Accept/reject an entire grouped request, not one row at a time.
  window.respondToMatch = async function(matchId, action){
    const all = typeof matchesCache!=='undefined' ? matchesCache : [];
    const clicked = all.find(m=>safeId(m.id)===safeId(matchId));
    if(!clicked){ alert('Không tìm thấy yêu cầu ghép.'); return; }
    const groupId = clicked.merge_group_id || null;
    const group = groupId
      ? all.filter(m=>safeId(m.merge_group_id)===safeId(groupId))
      : [clicked];
    const {data:{user}} = await db.auth.getUser();
    if(!user)return;
    const s0=shipmentById(clicked.shipment_id), t0=tripById2(clicked.trip_id);
    const isOwner=!!s0 && safeId(s0.user_id)===uid();
    const isCarrier=!!t0 && safeId(t0.user_id)===uid();
    if(!isOwner && !isCarrier){alert('Bạn không có quyền xử lý yêu cầu này.');return;}

    if(action==='reject'){
      const reason=String(prompt('Lý do từ chối (nếu có):','')||'').trim();
      const ids=group.map(m=>m.id);
      const upd=await db.from('bm_matches').update({status:'Từ chối'}).in('id',ids);
      if(upd.error){alert('Không thể từ chối: '+upd.error.message);return;}
      if(reason){
        try{await db.from('bm_matches').update({rejection_reason:reason,rejected_at:new Date().toISOString(),rejected_by:user.id,rejected_by_role:isCarrier?'carrier':'owner'}).in('id',ids);}catch(e){console.warn('rejection_reason:',e);}
      }
      await loadAllData();
      if(typeof loadDashboard==='function')await loadDashboard().catch(()=>{});
      return;
    }

    if(action!=='accept')return;
    if(group.some(m=>['Đã xác nhận','Từ chối','Đã hủy'].includes(String(m.status)))){
      // Allow already-confirmed rows, but never partially reconfirm a group.
      const active=group.filter(m=>!['Đã xác nhận'].includes(String(m.status)));
      if(!active.length){alert('Yêu cầu ghép này đã được xác nhận.');return;}
    }

    // IMPORTANT: acceptance happens before payment. Payment follows after both sides agree,
    // avoiding the old circular gate: accept -> pay -> hold.
    const ids=group.map(m=>m.id);
    const upd=await db.from('bm_matches').update({status:'Đã xác nhận'}).in('id',ids);
    if(upd.error){alert('Không thể xác nhận yêu cầu ghép: '+upd.error.message);return;}

    const total=group.reduce((a,m)=>a+Number(m.weight||0),0);
    const trip=tripById2(clicked.trip_id);
    if(trip && safeId(trip.user_id)===uid()){
      // Group rows were pending before the update, so add the group total exactly once.
      const oldMatched=Number(trip.matched_weight||0);
      const newMatched=oldMatched+total;
      const remain=Math.max(0,Number(trip.capacity||0)-Number(trip.loaded||0)-newMatched);
      const tr=await db.from('bm_trips').update({matched_weight:newMatched,status:remain>0?'Đang chờ':'Đã ghép'}).eq('id',trip.id).eq('user_id',uid());
      if(tr.error)console.warn('Cập nhật matched_weight:',tr.error.message);
    }

    // MEKONG FIX: khi CHỦ HÀNG là bên xác nhận thì tải ghép của chuyến vẫn phải được cộng vào,
    // nếu không xe sẽ hiện còn trống nguyên tải. (Nếu RLS chặn thì chỉ cảnh báo, không làm hỏng luồng.)
    if(trip && safeId(trip.user_id)!==uid()){
      try{
        const newMatched=Number(trip.matched_weight||0)+total;
        const remain=Math.max(0,Number(trip.capacity||0)-Number(trip.loaded||0)-newMatched);
        const tr2=await db.from('bm_trips').update({matched_weight:newMatched,status:remain>0?'Đang chờ':'Đã ghép'}).eq('id',trip.id);
        if(tr2.error)console.warn('Chủ hàng không cập nhật được tải chuyến (RLS?):',tr2.error.message);
      }catch(e){console.warn('matched_weight owner:',e);}
    }
    // Thông báo cho bên còn lại.
    try{
      const other=isOwner?(trip&&trip.user_id):(s0&&s0.user_id);
      if(other) await db.from('bm_notifications').insert({user_id:other,title:isOwner?'🎉 Chủ hàng đã đồng ý ghép':'🎉 Nhà vận tải đã xác nhận',message:(isOwner?'Chủ hàng':'Nhà vận tải')+' đã xác nhận yêu cầu ghép '+(s0&&s0.order_code||'đơn hàng')+' ↔ '+(t0&&t0.trip_code||'chuyến xe')+'. Bước tiếp theo: thanh toán ký quỹ.',type:'match',notification_key:'match-confirmed:'+clicked.id+':'+String(other),created_at:new Date().toISOString()});
    }catch(e){console.warn('Notification confirm:',e);}

    // Mark every shipment in the grouped request as agreed, but payment is still pending.
    for(const m of group){
      const sh=shipmentById(m.shipment_id), tr=tripById2(m.trip_id);
      if(!sh)continue;
      const agreed=typeof costBreakdownByWeight==='function' ? Number(costBreakdownByWeight(sh,tr,Number(m.weight||sh.weight||0)).total||0) : 0;
      const payload={status:'Đã ghép'};
      if(agreed>0)payload.agreed_cost=agreed;
      let su={error:null};
      // Only the shipment owner should mutate the shipment row. The carrier
      // confirms the match; the owner-side session then reflects the agreement.
      if(safeId(sh.user_id)===uid()){
        su=await db.from('bm_shipments').update(payload).eq('id',sh.id).eq('user_id',uid());
      }
      if(su.error && payload.agreed_cost){
        su=await db.from('bm_shipments').update({status:'Đã ghép',notes:[sh.notes||'', 'Chi phí đã chốt: '+agreed+' đ'].filter(Boolean).join('\n')}).eq('id',sh.id);
      }
      if(su.error)console.warn('Cập nhật đơn '+sh.id+':',su.error.message);
    }

    await loadAllData();
    const fresh=(typeof matchesCache!=='undefined'?matchesCache:[]).find(m=>safeId(m.id)===safeId(clicked.id))||clicked;
    const fs=shipmentById(fresh.shipment_id), ft=tripById2(fresh.trip_id);
    if(typeof showConfirmedContact==='function')showConfirmedContact(fs,ft,fresh);
    if(typeof loadDashboard==='function')setTimeout(()=>loadDashboard().catch(()=>{}),100);
  };

  // Keep the detail button usable even if an older wrapper cached the old handler.
  window.mlCanonicalValidateMerge = function(){
    const ids=getMergeIds();
    return {ok:ids.length>0 && !!(typeof currentTrip!=='undefined'&&currentTrip),shipmentIds:ids,tripId:typeof currentTripId!=='undefined'?currentTripId:null};
  };

  console.log('[MEKONG LOOP] Canonical merge flow v25 loaded');
})();