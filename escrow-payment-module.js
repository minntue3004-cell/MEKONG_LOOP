/* ===== MEKONG LOOP - THANH TOAN BAO DAM =====
   Luong demo: Da xac nhan -> Chu hang thanh toan -> Giu tien -> Hoan tat -> Giai ngan.
   De chuyen tien that can backend + cong thanh toan + webhook.
*/
let activePaymentMatchId=null;

function paymentStatusLabel(status){
  return ({unpaid:'Chưa thanh toán',pending_admin:'Chờ Admin duyệt',held:'Đã duyệt · Giữ tiền bảo đảm',released:'Đã giải ngân',failed:'Thanh toán lỗi'})[status]||status||'Chưa thanh toán';
}
function paymentStatusClass(status){return status==='held'?'held':status==='released'?'released':status==='failed'?'failed':status==='pending_admin'?'pending':'unpaid';}
function paymentAmountForMatch(m){
  const s=shipmentsCache.find(x=>String(x.id)===String(m.shipment_id));
  const t=tripsCache.find(x=>String(x.id)===String(m.trip_id));
  const direct=Number(s?.agreed_cost||m.agreed_cost||0);
  if(direct>0)return direct;
  return Number(costBreakdownByWeight(s,t,Number(m?.weight||s?.weight||0)).total||0);
}
function paymentPartyForMatch(m){
  const s=shipmentsCache.find(x=>String(x.id)===String(m.shipment_id));
  const t=tripsCache.find(x=>String(x.id)===String(m.trip_id));
  return {s,t,ownerId:s?.user_id||null,carrierId:t?.user_id||null};
}
/* Tách số tiền Chủ Hàng đã trả thành: cước, phí nền tảng 2 phía, số tiền giải ngân cho Chủ xe.
   Giả định: bốc xếp (nếu có) chuyển nguyên cho Chủ xe; phí nền tảng 2,5% trừ vào phần cước. */
function paymentPayoutForMatch(m,amount){
  amount=Math.max(0,Number(amount||0));
  const r1000=v=>Math.round(Math.max(0,v)/1000)*1000;
  const rShip=(typeof ML_PLATFORM_FEE_RATE!=='undefined')?ML_PLATFORM_FEE_RATE:0.025;
  const rCar=(typeof ML_PLATFORM_FEE_RATE_CARRIER!=='undefined')?ML_PLATFORM_FEE_RATE_CARRIER:0.025;
  let loading=0;
  try{
    const pp=paymentPartyForMatch(m||{});
    if(pp.s&&pp.t&&typeof costBreakdownByWeight==='function'){
      loading=Number(costBreakdownByWeight(pp.s,pp.t,Number(m?.weight||pp.s?.weight||0)).loading||0)||0;
    }
  }catch(e){}
  if(loading>=amount)loading=0;
  const transport=r1000((amount-loading)/(1+rShip));
  const shipperFee=Math.max(0,amount-loading-transport);
  const carrierFee=r1000(transport*rCar);
  return {transport,loading,shipperFee,carrierFee,payout:Math.max(0,transport-carrierFee+loading),platformTotal:shipperFee+carrierFee};
}
/* Ô "Số tiền" ở bảng Admin: hiện số phải chuyển cho Chủ xe + hạn 24 giờ */
function paymentAdminPayoutHtml(p,m){
  try{
    const pay=paymentPayoutForMatch(m||{shipment_id:p.shipment_id,trip_id:p.trip_id},Number(p.amount||0));
    if(!(pay.payout>0))return '';
    const money=v=>fmtMoney(v)+' đ';
    let due='';
    if(p.status==='released'){
      const at=p.released_at?new Date(p.released_at):null;
      due=at&&!isNaN(at)?`<br>⏰ Hạn chuyển Chủ xe: <b>${new Date(at.getTime()+24*3600*1000).toLocaleString('vi-VN')}</b> (24 giờ sau khi hoàn tất)`:'<br>⏰ Chuyển Chủ xe trong vòng 24 giờ';
    }else if(p.status==='held'){
      due='<br>Chuyển Chủ xe trong 24 giờ sau khi Chủ hàng xác nhận hoàn tất';
    }
    return `<div class="small" style="margin-top:6px;line-height:1.5">Chuyển cho Chủ xe: <b style="color:#087a4d">${money(pay.payout)}</b><br><span class="muted">Web giữ ${money(pay.platformTotal)} (2,5% + 2,5%)</span>${due}</div>`;
  }catch(e){return '';}
}
async function loadPayments(){
  paymentsCache=[];
  try{
    const r=await db.from('bm_payments').select('*').order('created_at',{ascending:false});
    if(!r.error) paymentsCache=r.data||[];
    else if(!/relation .* does not exist|Could not find the table/i.test(r.error.message||'')) console.warn('bm_payments:',r.error.message);
  }catch(e){console.warn('loadPayments:',e);}
  return paymentsCache;
}
function getPaymentForMatch(matchId){return paymentsCache.find(p=>String(p.match_id)===String(matchId))||null;}

function renderPayments(){
  const box=document.getElementById('paymentList'); if(!box)return;
  const card=document.getElementById('dashboardPaymentCard');
  if(!currentUserId){if(card)card.style.display='none';return;}
  const role=currentRole;
  const mine=matchesCache.filter(m=>!['Từ chối','Đã hủy'].includes(m.status) && ((role==='owner'&&shipmentsCache.some(s=>String(s.id)===String(m.shipment_id)&&String(s.user_id)===String(currentUserId))) || (role==='carrier'&&tripsCache.some(t=>String(t.id)===String(m.trip_id)&&String(t.user_id)===String(currentUserId)))));
  if(!mine.length){box.innerHTML='<div class="muted">Chưa có kết nối/đề nghị ghép đủ điều kiện để thanh toán.</div>';return;}
  const counts={unpaid:0,held:0,pending_admin: 0,released:0};
  const rows=mine.map(m=>{
    const p=getPaymentForMatch(m.id), status=p?.status||'unpaid';
    if(counts[status]!==undefined)counts[status]++;
    const {s,t}=paymentPartyForMatch(m), amount=Number(p?.amount||paymentAmountForMatch(m)); const pay=paymentPayoutForMatch(m,amount);
    const canPay=role==='owner'&&status==='unpaid'&&amount>0;
    const isHeld=status==='held', released=status==='released', pendingAdmin=status==='pending_admin';
    const code=`TT-${String(m.id).padStart(6,'0')}`;
    const money=v=>fmtMoney(v)+' đ';
    const breakdown=!(amount>0)?'':(role==='carrier'
      ?`<div class="small" style="margin:8px 0;padding:8px 10px;background:#f8fafc;border-radius:8px;line-height:1.55">Cước báo giá <b>${money(pay.transport)}</b> · Phí nền tảng 2,5% <b>−${money(pay.carrierFee)}</b>${pay.loading?` · Bốc xếp <b>+${money(pay.loading)}</b>`:''} → <b style="color:#087a4d">Chủ xe thực nhận ${money(pay.payout)}</b><br><span class="muted">Giải ngân trong vòng 24 giờ kể từ khi Chủ hàng xác nhận hoàn tất${released&&p?.released_at?` · ghi nhận lúc ${new Date(p.released_at).toLocaleString('vi-VN')}`:''}.</span></div>`
      :`<div class="small" style="margin:8px 0;padding:8px 10px;background:#f8fafc;border-radius:8px;line-height:1.55">Cước vận chuyển <b>${money(pay.transport)}</b> · Phí nền tảng 2,5% <b>+${money(pay.shipperFee)}</b>${pay.loading?` · Bốc xếp <b>+${money(pay.loading)}</b>`:''} → <b>Tổng thanh toán ${money(amount)}</b></div>`);
    const action=canPay?`<button class="btn green" onclick="openPaymentModal('${esc(String(m.id))}')">💳 Thanh toán ${fmtMoney(amount)} đ</button>`:
      pendingAdmin?`<span class="small">📷 Đã gửi ảnh · Chờ Admin duyệt</span>`:
      status==='unpaid'?`<span class="small muted">Chưa có minh chứng thanh toán</span>`:
      isHeld?`<span class="small supportYes">🔒 Admin đã duyệt · Tiền đang được giữ</span>`:
      released?`<span class="small supportYes">✅ Tiền đã giải ngân cho nhà vận tải</span>`:'<span class="small supportNo">Cần kiểm tra giao dịch</span>';
    const proofLink=p?.transaction_ref&&String(p.transaction_ref).startsWith('http')?`<a class="btn ghost" href="${esc(String(p.transaction_ref))}" target="_blank" rel="noopener">📷 Xem minh chứng</a>`:'';
    return `<div class="paymentItem">
      <div class="paymentTop"><div><b>💳 ${esc(code)}</b><div class="small muted">${esc(s?.order_code||'Đơn')} ↔ ${esc(t?.trip_code||'Chuyến')}</div><div class="small muted">${routeText(s?.origin||t?.origin,s?.destination||t?.destination,s?.origin_ward||t?.origin_ward,s?.destination_ward||t?.destination_ward)}</div></div><div style="text-align:right"><div class="paymentAmount">${fmtMoney(role==='carrier'?pay.payout:amount)} đ</div><span class="paymentStatus ${paymentStatusClass(status)}">${paymentStatusLabel(status)}</span></div></div>
      ${breakdown}
      <div class="paymentFlow"><span class="${status!=='unpaid'?'done':''} ${status==='unpaid'?'active':''}">1. Thanh toán</span><b class="paymentArrow">→</b><span class="${isHeld||pendingAdmin?'active':released?'done':''}">2. Giữ bảo đảm</span><b class="paymentArrow">→</b><span class="${released?'done':''}">3. Hoàn tất đơn</span><b class="paymentArrow">→</b><span class="${released?'active done':''}">4. Giải ngân</span></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">${action}${proofLink}</div>
    </div>`;
  }).join('');
  box.innerHTML=rows;
  const set=(id,v)=>{const e=document.getElementById(id);if(e)e.textContent=v;};
  set('paymentUnpaidCount',counts.unpaid);set('paymentHeldCount',counts.held);set('paymentReleasedCount',counts.released);
}

async function openPaymentModal(matchId){
  if(currentRole!=='owner'){alert('Chỉ chủ hàng có thể thanh toán cho đơn của mình.');return;}
  const m=matchesCache.find(x=>String(x.id)===String(matchId));if(!m)return;
  const {s,t}=paymentPartyForMatch(m),amount=paymentAmountForMatch(m);
  if(!s||String(s.user_id)!==String(currentUserId)){alert('Bạn không có quyền thanh toán giao dịch này.');return;}
  if(!amount||amount<=0){alert('Đơn chưa có chi phí đã chốt. Hãy xác nhận chi phí trước khi thanh toán.');return;}
  const old=getPaymentForMatch(matchId);if(old?.status==='held'||old?.status==='released'){alert('Giao dịch này đã được thanh toán.');return;}
  activePaymentMatchId=String(matchId);
  document.body.classList.add('modal-open');
  document.getElementById('paymentModalCode').textContent=`TT-${String(matchId).padStart(6,'0')}`;
  document.getElementById('paymentModalRoute').textContent=routeText(s.origin,t?.destination||s.destination,s.origin_ward,t?.destination_ward||s.destination_ward);
  document.getElementById('paymentModalAmount').textContent=fmtMoney(amount)+' đ';
  updatePaymentQr(amount, `TT-${String(matchId).padStart(6,'0')}`);
  document.getElementById('paymentModalMsg').textContent='';
  const proofInput=document.getElementById('paymentProofFile'); if(proofInput)proofInput.value='';
  document.getElementById('paymentModal').classList.add('show');
  document.getElementById('paymentModal').setAttribute('aria-hidden','false');
}
function closePaymentModal(){const m=document.getElementById('paymentModal');if(m){m.classList.remove('show');m.setAttribute('aria-hidden','true');}activePaymentMatchId=null;syncModalBodyLock();}

async function confirmEscrowPayment(){
  const matchId=activePaymentMatchId;if(!matchId)return;
  const m=matchesCache.find(x=>String(x.id)===String(matchId));if(!m)return;
  const {s,t,ownerId,carrierId}=paymentPartyForMatch(m),amount=paymentAmountForMatch(m);
  if(currentRole!=='owner'||String(ownerId)!==String(currentUserId)){alert('Bạn không có quyền thanh toán giao dịch này.');return;}
  if(!amount||!carrierId){alert('Thiếu chi phí hoặc thông tin nhà vận tải.');return;}
  const file=document.getElementById('paymentProofFile')?.files?.[0];
  if(!file){alert('Bạn phải gửi ảnh minh chứng chuyển khoản.');return;}
  if(!file.type.startsWith('image/')){alert('Chỉ chấp nhận file ảnh.');return;}
  const btn=document.getElementById('paymentConfirmBtn');if(btn){btn.disabled=true;btn.textContent='⏳ Đang tải ảnh và gửi Admin...';}
  try{
    const path=`payment-proofs/${String(ownerId)}/${String(matchId)}-${Date.now()}.${(file.name.split('.').pop()||'jpg').toLowerCase()}`;
    const up=await db.storage.from('delivery-proofs').upload(path,file,{contentType:file.type||'image/jpeg',upsert:false});
    if(up.error){throw new Error('Không tải được ảnh minh chứng: '+up.error.message+'\nHãy kiểm tra Storage bucket delivery-proofs và policy Supabase.');}
    const proofUrl=db.storage.from('delivery-proofs').getPublicUrl(path).data.publicUrl;
    const payload={match_id:Number(matchId),shipment_id:Number(m.shipment_id),trip_id: m.trip_id ? Number(m.trip_id) : null,owner_id:ownerId,carrier_id:carrierId,amount,status:'pending_admin',provider:'payment_proof',transaction_ref:proofUrl,paid_at:new Date().toISOString()};
    let r=await db.from('bm_payments').insert(payload).select('*').single();
    if(r.error && /duplicate|unique/i.test(r.error.message||'')){
      r=await db.from('bm_payments').update({status:'pending_admin',amount,owner_id:ownerId,carrier_id:carrierId,paid_at:new Date().toISOString(),provider:'payment_proof',transaction_ref:proofUrl}).eq('match_id',Number(matchId)).select('*').single();
    }
    if(r.error)throw new Error(r.error.message);
    if(r.data)paymentsCache=[r.data,...paymentsCache.filter(x=>String(x.match_id)!==String(matchId))];
    closePaymentModal();renderPayments();try{window.renderAutoNotifications&&window.renderAutoNotifications();}catch(_){}
    alert('📤 Đã gửi ảnh minh chứng. Admin đã nhận ảnh để kiểm tra. Chủ hàng và nhà vận tải sẽ nhận thông báo khi trạng thái thanh toán được cập nhật.');
  }catch(e){
    alert(String(e.message||e));
    if(btn){btn.disabled=false;btn.textContent='📤 Gửi minh chứng thanh toán';}
  }
}
async function releaseEscrowPayment(matchId){
  try{
    const p=getPaymentForMatch(matchId) || (await db.from('bm_payments').select('*').eq('match_id',Number(matchId)).maybeSingle()).data;
    if(!p || p.status!=='held')return;
    const r=await db.from('bm_payments').update({status:'released',released_at:new Date().toISOString()}).eq('id',p.id).eq('status','held');
    if(r.error){console.warn('releaseEscrowPayment:',r.error.message);return;}
    paymentsCache=paymentsCache.map(x=>String(x.id)===String(p.id)?{...x,status:'released',released_at:new Date().toISOString()}:x);
    renderPayments();
  }catch(e){console.warn('releaseEscrowPayment:',e);}
}

document.addEventListener('click',e=>{if(e.target?.id==='paymentModal')closePaymentModal();});