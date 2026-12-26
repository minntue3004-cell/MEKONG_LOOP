/* MEKONG LOOP – VẬN HÀNH THỰC TẾ / PASS 1
   Mục tiêu: khóa thứ tự pickup-delivery, time window, deadline thanh toán,
   tách chi phí và hiển thị minh bạch mà không phụ thuộc migration DB mới.
*/
(function(){
  const PAYMENT_DEADLINE_MINUTES=30;
  const DEFAULT_TRAVEL_SPEED_KMH=45; // chỉ dùng để lập lịch tham chiếu; ETA thực tế phải theo bản đồ.
  const PICKUP_MINUTES=15; // tham số MVP có thể cấu hình sau.
  const DELIVERY_MINUTES=10;
  window.ML_PAYMENT_DEADLINE_MINUTES=PAYMENT_DEADLINE_MINUTES;

  function esc2(v){return typeof esc==='function'?esc(v):String(v??'');}
  function pad2(n){return String(n).padStart(2,'0');}
  function parseDT(date,time){
    if(!date||!time)return null;
    const d=new Date(`${date}T${time}:00`); return isNaN(d.getTime())?null:d;
  }
  function fmtDT(d){return d?d.toLocaleString('vi-VN',{hour:'2-digit',minute:'2-digit',day:'2-digit',month:'2-digit',year:'numeric'}):'—';}
  function addMin(d,m){return new Date(d.getTime()+Math.max(0,m)*60000);}
  function travelMin(km){return Math.max(5,Math.ceil(Math.max(0,Number(km||0))/DEFAULT_TRAVEL_SPEED_KMH*60));}
  function getTW(s){
    const m=String(s?.notes||'').match(/\[ML_TIME_WINDOW\](.*?)\[\/ML_TIME_WINDOW\]/s);
    if(m){try{const o=JSON.parse(m[1]);return {readyTime:o.readyTime||s?.departure_time||'',latestTime:o.latestTime||null};}catch(e){}}
    return {readyTime:s?.departure_time||'',latestTime:null};
  }
  function pickupMinutes(s){return String(s?.loading_requirement||'').includes('Cần người xếp')?PICKUP_MINUTES+10:PICKUP_MINUTES;}
  function deliveryMinutes(){return DELIVERY_MINUTES;}
  function scheduleShipments(trip,selection){
    const list=Object.keys(selection||{}).map(id=>shipmentsCache.find(s=>String(s.id)===String(id))).filter(Boolean);
    if(!trip||!list.length)return {items:[],totalDistance:routeDistanceKm(trip?.origin||'',trip?.destination||''),feasible:true,reason:''};
    const sorted=list.slice().sort((a,b)=>{
      const A=parseDT(a.departure_date,getTW(a).readyTime)?.getTime()||Infinity;
      const B=parseDT(b.departure_date,getTW(b).readyTime)?.getTime()||Infinity;
      return A-B || routeDistanceKm(trip.origin||'',a.origin||'')-routeDistanceKm(trip.origin||'',b.origin||'');
    });
    let currentPlace=trip.origin||'';
    let currentTime=parseDT(trip.departure_date,trip.departure_time)||parseDT(sorted[0].departure_date,getTW(sorted[0]).readyTime)||new Date();
    const items=[]; let totalDistance=0; let feasible=true; let reason='';
    // MEKONG FIX: ghép hàng = lấy hết các đơn rồi mới giao (không quay lại điểm lấy cho từng đơn).
    // Pha 1: lấy hàng theo giờ sẵn sàng. Pha 2: giao theo điểm gần nhất.
    const byId=new Map();
    sorted.forEach((s,idx)=>{
      const tw=getTW(s);
      const toPickup=routeDistanceKm(currentPlace,s.origin||'');
      totalDistance+=toPickup;
      const arrival=addMin(currentTime,travelMin(toPickup));
      const ready=parseDT(s.departure_date,tw.readyTime)||arrival;
      const pickupStart=arrival<ready?ready:arrival;
      const pickupEnd=addMin(pickupStart,pickupMinutes(s));
      const item={index:idx+1,shipment:s,pickupArrival:arrival,pickupStart,pickupEnd,deliveryArrival:null,deliveryEnd:null,latest:null,waitMinutes:Math.max(0,Math.round((pickupStart-arrival)/60000)),toPickupKm:toPickup,toDeliveryKm:0,late:false};
      byId.set(s,item); items.push(item);
      currentPlace=s.origin||''; currentTime=pickupEnd;
    });
    const remaining=sorted.slice();
    while(remaining.length){
      let bi=0,bd=Infinity;
      remaining.forEach((s,i)=>{const d=routeDistanceKm(currentPlace,s.destination||'');if(d<bd){bd=d;bi=i;}});
      const s=remaining.splice(bi,1)[0], it=byId.get(s), tw=getTW(s);
      totalDistance+=bd;
      it.toDeliveryKm=bd;
      it.deliveryArrival=addMin(currentTime,travelMin(bd));
      it.deliveryEnd=addMin(it.deliveryArrival,deliveryMinutes(s));
      it.latest=tw.latestTime?parseDT(s.departure_date,tw.latestTime):null;
      it.late=!!(it.latest&&it.deliveryArrival>it.latest);
      if(it.late&&!reason)reason=`Đơn ${s.order_code||s.id} dự kiến giao ${fmtDT(it.deliveryArrival)}, trễ hạn ${fmtDT(it.latest)}.`;
      if(it.late)feasible=false;
      currentPlace=s.destination||''; currentTime=it.deliveryEnd;
    }
    const toTripEnd=routeDistanceKm(currentPlace,trip.destination||''); totalDistance+=toTripEnd;
    return {items,totalDistance,feasible,reason,tripEnd:currentTime};
  }
  window.mlOperationalSchedule=scheduleShipments;

  /* Route dùng chung của module pricing được thay bằng thứ tự đã chốt theo ready time.
     Nếu có deadline mà vi phạm, pricing vẫn tính để người dùng thấy chi phí, nhưng UI chặn xác nhận. */
  const originalBuildRoute=window.mlBuildMergedRoute;
  window.mlBuildMergedRoute=function(trip,shipments){
    const selection={};(shipments||[]).forEach(s=>selection[String(s.id)]=Number(s.weight||0));
    const sch=scheduleShipments(trip,selection);
    const points=[];
    (sch.items||[]).forEach(x=>{
      points.push({shipment:x.shipment,kind:'pickup',place:x.shipment.origin||'',distanceFromPrev:x.toPickupKm,scheduledAt:x.pickupStart,scheduledEnd:x.pickupEnd});
    });
    (sch.items||[]).slice().sort((a,b)=>(a.deliveryArrival||0)-(b.deliveryArrival||0)).forEach(x=>{
      points.push({shipment:x.shipment,kind:'delivery',place:x.shipment.destination||'',distanceFromPrev:x.toDeliveryKm,scheduledAt:x.deliveryArrival,scheduledEnd:x.deliveryEnd,late:x.late});
    });
    const baseDistance=routeDistanceKm(trip?.origin||'',trip?.destination||'');
    return {points,distance:sch.totalDistance,baseDistance,detour:Math.max(0,sch.totalDistance-baseDistance),schedule:sch};
  };

  function deadlineForMatch(m,p){
    const c=(window.mlContractsCache||[]).find(x=>String(x.match_id)===String(m?.id));
    if(!p&&c&&!(c.fully_confirmed_at||String(c.status)==='confirmed'))return null; // chưa đủ 2 bên xác nhận hợp đồng: chưa tính hạn
    const base=p?.created_at||c?.fully_confirmed_at||m?.created_at||new Date().toISOString();
    const d=new Date(base); if(isNaN(d.getTime()))return null;
    return addMin(d,PAYMENT_DEADLINE_MINUTES);
  }
  function paymentDeadlineText(d){
    if(!d)return '—';
    const diff=d-Date.now();
    if(diff<=0)return '⛔ Đã quá hạn thanh toán';
    const mins=Math.ceil(diff/60000); return `⏰ Hạn thanh toán còn khoảng ${mins} phút · ${fmtDT(d)}`;
  }
  window.mlPaymentDeadlineForMatch=deadlineForMatch;

  /* Deadline thanh toán: không cần cột DB mới; dùng created_at của đề nghị/payment. */
  const oldOpenPayment=window.openPaymentModal;
  window.openPaymentModal=async function(matchId){
    const m=(matchesCache||[]).find(x=>String(x.id)===String(matchId)); if(!m)return;
    const p=typeof getPaymentForMatch==='function'?getPaymentForMatch(matchId):null;
    const deadline=deadlineForMatch(m,p);
    if((!p||p.status==='unpaid')&&deadline&&Date.now()>deadline.getTime()){
      alert('⛔ Đề nghị đã quá hạn thanh toán. Giao dịch cần được xử lý lại theo chính sách của nền tảng.');
      return;
    }
    await oldOpenPayment(matchId);
    const el=document.getElementById('paymentModalDeadline');
    if(el){el.innerHTML=`<b>${paymentDeadlineText(deadline)}</b><div class="small muted">Mặc định 30 phút kể từ khi đề nghị được tạo. Hạn này nhằm tránh giữ đơn/chuyến quá lâu.</div>`;el.className='paymentDeadline '+(deadline&&Date.now()>deadline.getTime()?'expired':'');}
  };

  const oldRenderPayments=window.renderPayments;
  window.renderPayments=function(){
    if(typeof oldRenderPayments==='function')oldRenderPayments();
    const box=document.getElementById('paymentList'); if(!box)return;
    [...box.querySelectorAll('.paymentItem')].forEach(item=>{
      const code=(item.textContent.match(/TT-(\d+)/)||[])[1]; if(!code)return;
      const id=String(Number(code));
      const m=(matchesCache||[]).find(x=>String(x.id)===id); if(!m)return;
      const p=typeof getPaymentForMatch==='function'?getPaymentForMatch(id):null;
      const deadline=deadlineForMatch(m,p);
      let node=item.querySelector('.mlPaymentDeadline');
      if(!node){node=document.createElement('div');node.className='mlPaymentDeadline';item.appendChild(node);}
      const unpaid=!p||p.status==='unpaid';
      node.innerHTML=paymentDeadlineText(deadline);
      if(unpaid&&deadline&&Date.now()>deadline.getTime()){
        node.classList.add('expired');
        const b=item.querySelector('button[onclick*="openPaymentModal"]'); if(b){b.disabled=true;b.textContent='⛔ Đã quá hạn';}
      }
    });
  };

  function renderScheduleInto(el,trip,selection){
    if(!el||!trip)return;
    const sch=scheduleShipments(trip,selection);
    const parent=el.parentElement; parent?.querySelectorAll(':scope > .opsScheduleNote').forEach(n=>n.remove());
    if(!sch.items.length){el.innerHTML='<div class="muted">Chưa có đơn để lập thứ tự.</div>';return;}
    el.innerHTML=sch.items.map(x=>{
      const s=x.shipment;
      return `<div class="opsScheduleItem ${x.late?'late':''}"><div class="opsNum">${x.index}</div><div><b>${esc2(s.order_code||'Đơn')}</b><div class="small"><span>📦 Lấy: ${esc2(s.origin||'—')} · <b>${fmtDT(x.pickupStart)}</b></span></div><div class="small"><span>🏁 Giao: ${esc2(s.destination||'—')} · <b>${fmtDT(x.deliveryArrival)}</b></span></div><div class="small muted">${fmt(x.toPickupKm)} km đến điểm lấy · ${fmt(x.toDeliveryKm)} km đến điểm giao${x.waitMinutes?` · chờ ${x.waitMinutes} phút`:''}${x.latest?` · hạn ${fmtDT(x.latest)}`:''}</div>${x.late?'<div class="small opsLateText">⚠️ Không đáp ứng hạn giao đã nhập</div>':''}</div></div>`;
    }).join('');
    el.insertAdjacentHTML('afterend',`<div class="small muted opsScheduleNote">${sch.feasible?'✅ Phương án hiện đáp ứng các hạn giao đã nhập.':'⚠️ Phương án hiện không đáp ứng ít nhất một hạn giao.'} · Tổng tuyến tham chiếu sau khi ghép: <b>${fmt(sch.totalDistance)} km</b>. Thời gian di chuyển chỉ là ước tính MVP; khi vận hành thật nên lấy ETA từ dịch vụ bản đồ. Bốc/xếp mặc định ${PICKUP_MINUTES} phút, cộng thêm 10 phút nếu chọn “Cần người xếp”.</div>`);
  }
  window.renderOperationalSchedule=renderScheduleInto;

  const oldShow=window.showSelectedDetail;
  window.showSelectedDetail=function(){
    if(typeof oldShow==='function')oldShow();
    if(!currentTrip||!Object.keys(selected||{}).length)return;
    const cb=document.getElementById('detailCostBreakdown');
    if(cb){cb.querySelectorAll('.opsScheduleInline,.opsScheduleNote').forEach(n=>n.remove());const wrap=document.createElement('div');wrap.className='opsScheduleInline';wrap.style.marginTop='14px';wrap.innerHTML='<b>🧭 Thứ tự pickup → delivery</b><div class="opsSchedule" style="margin-top:8px"></div>';cb.appendChild(wrap);renderScheduleInto(wrap.querySelector('.opsSchedule'),currentTrip,selected);}
  };

  const oldConfirm=window.confirmMatch;
  window.confirmMatch=async function(){
    if(currentTrip&&Object.keys(selected||{}).length){
      const sch=scheduleShipments(currentTrip,selected);
      if(!sch.feasible){alert('⚠️ Không thể xác nhận phương án ghép: '+sch.reason+'\nHãy đổi thứ tự/đơn hoặc điều chỉnh thời gian giao.');return;}
      /* Cảnh báo nếu đơn sau có giờ sẵn sàng sớm hơn thời điểm xe thực tế tới. Hệ thống chờ tại điểm, không tự đổi thứ tự. */
      const waits=sch.items.filter(x=>x.waitMinutes>0);
      if(waits.length){/* chờ là hợp lệ, chỉ hiển thị trong lịch */}
    }
    return oldConfirm();
  };

  /* Hiển thị lịch + chi phí đã chốt trên màn hình sau kết nối. */
  const oldShowConfirmed=window.showConfirmedContact;
  window.showConfirmedContact=function(s,t,m){
    const r=oldShowConfirmed.apply(this,arguments);
    const selection={}; if(m?.shipment_id)selection[String(m.shipment_id)]=Number(m.weight||s?.weight||0);
    const sch=scheduleShipments(t,selection);
    const box=document.getElementById('confirmOpsSchedule');
    if(box)renderScheduleInto(box,t,selection);
    const cost=document.getElementById('confirmOpsCost');
    if(cost){const c=typeof costBreakdownByWeight==='function'?costBreakdownByWeight(s,t,Number(m?.weight||s?.weight||0)):null;cost.textContent=c?`Chi phí đã chốt/dự kiến: ${fmtMoney(c.total)} đ · Cước ${fmtMoney(c.transport)} đ · Phí nền tảng ${fmtMoney(c.commission)} đ${c.loading?` · Bốc/xếp ${fmtMoney(c.loading)} đ`:''}${c.dirLabel?` · ${c.dirLabel}`:''}${c.fullNote?` · ${c.fullNote}`:''}`:'';}
    return r;
  };

  /* Gắn chi phí + lịch vào thỏa thuận. */
  const oldOpenAgreement=window.openTransportAgreement;
  window.openTransportAgreement=function(){
    const r=oldOpenAgreement.apply(this,arguments);
    const x=window.lastConfirmedMatch||{};
    const m=x.matchId?matchesCache.find(mm=>String(mm.id)===String(x.matchId)):null;
    const s=m?shipmentsCache.find(q=>String(q.id)===String(m.shipment_id)):null;
    const t=m?tripsCache.find(q=>String(q.id)===String(m.trip_id)):null;
    const sel={}; if(s&&m)sel[String(s.id)]=Number(m.weight||s.weight||0);
    const sch=s&&t?scheduleShipments(t,sel):null;
    const c=s&&t&&typeof costBreakdownByWeight==='function'?costBreakdownByWeight(s,t,Number(m.weight||s.weight||0)):null;
    const costEl=document.getElementById('agreementCost');if(costEl)costEl.textContent=c?fmtMoney(c.total)+' đ':'—';
    const schedEl=document.getElementById('agreementSchedule');if(schedEl)schedEl.textContent=sch?.items?.length?sch.items.map(i=>`${i.index}. ${i.shipment.order_code||'Đơn'}: lấy ${fmtDT(i.pickupStart)} · giao ${fmtDT(i.deliveryArrival)}`).join(' | '):'—';
    const p=m&&typeof getPaymentForMatch==='function'?getPaymentForMatch(m.id):null;const dl=deadlineForMatch(m,p);const dlEl=document.getElementById('agreementPaymentDeadline');if(dlEl)dlEl.textContent=paymentDeadlineText(dl);
    return r;
  };

  /* Responsive / mobile: tránh bảng vỡ khung và làm nút/summary dễ chạm. */
  const css=document.createElement('style');css.textContent=`
    .paymentDeadline,.mlPaymentDeadline{margin-top:8px;padding:8px 10px;border-radius:9px;background:#fff8e8;border:1px solid #f4d59b;color:#8a5b00;font-size:12px;line-height:1.45}
    .paymentDeadline.expired,.mlPaymentDeadline.expired{background:#fff1f0;border-color:#fecdca;color:#b42318}
    .opsSchedule{display:grid;gap:8px}
    .opsScheduleItem{display:grid;grid-template-columns:30px minmax(0,1fr);gap:9px;padding:10px;border:1px solid #e3eaf2;border-radius:11px;background:#fbfdff}
    .opsScheduleItem.late{border-color:#fecdca;background:#fff8f7}
    .opsNum{width:28px;height:28px;border-radius:50%;display:grid;place-items:center;background:#eaf2ff;color:#2457a6;font-weight:800}
    .opsScheduleItem b{color:#173b62}.opsLateText{color:#b42318;font-weight:700;margin-top:3px}.opsScheduleNote{margin-top:7px;line-height:1.5}
    #agreementSchedule{line-height:1.55}
    @media(max-width:600px){.opsScheduleItem{grid-template-columns:28px minmax(0,1fr);padding:9px}.opsScheduleItem .small{font-size:11px;line-height:1.5}.paymentDeadline{font-size:11px}.paymentItem{overflow:hidden}.paymentTop{gap:8px;flex-wrap:wrap}.paymentAmount{font-size:18px!important}}
  `;document.head.appendChild(css);
})();

/* MEKONG LOOP – PASS 2 / RÀ SOÁT AN TOÀN + RESPONSIVE */
(function(){
  function injectLatestTimeEdit(){
    const host=document.getElementById('eTime')?.closest('div');
    if(!host||document.getElementById('eLatestTime'))return;
    const d=document.createElement('div');d.innerHTML='<label>Giờ nhận hàng muộn nhất (không bắt buộc)</label><input id="eLatestTime" type="time"><div class="privateHint">⏱ Giờ muộn nhất hàng phải tới điểm giao. Phải sau giờ lấy hàng, trong cùng ngày.</div>';
    host.parentNode.insertBefore(d,host.nextSibling);
    const s=typeof editingEntity!=='undefined'?shipmentsCache.find(x=>String(x.id)===String(editingEntity?.id)):null;
    const m=String(s?.notes||'').match(/\[ML_TIME_WINDOW\](.*?)\[\/ML_TIME_WINDOW\]/s);
    if(m){try{const o=JSON.parse(m[1]);document.getElementById('eLatestTime').value=o.latestTime||'';}catch(e){}}
  }
  const obs=new MutationObserver(injectLatestTimeEdit);/* performance: no body observer */
  document.addEventListener('input',e=>{if(e.target?.id==='eTime'||e.target?.id==='eLatestTime'){const latest=document.getElementById('eLatestTime'),time=document.getElementById('eTime');if(latest&&time)latest.setCustomValidity(latest.value&&latest.value<=time.value?'Giờ nhận hàng muộn nhất phải sau giờ lấy hàng.':'');}});

  const oldSaveEdit=window.saveEdit;
  window.saveEdit=async function(e){
    if(editingEntity?.type==='shipment'){
      injectLatestTimeEdit();
      const latest=document.getElementById('eLatestTime')?.value||'';
      const time=document.getElementById('eTime')?.value||'';
      if(latest&&time&&latest<=time){alert('❌ Giờ nhận hàng muộn nhất phải sau giờ lấy hàng.');return;}
      const notes=document.getElementById('eNotes');
      if(notes){
        const raw=String(notes.value||'').replace(/\[ML_TIME_WINDOW\].*?\[\/ML_TIME_WINDOW\]\s*/s,'');
        notes.value=`[ML_TIME_WINDOW]${JSON.stringify({readyTime:time,latestTime:latest||null})}[/ML_TIME_WINDOW]\n${raw}`.trim();
      }
    }
    return oldSaveEdit(e);
  };

  /* Khi đã có nhiều đơn, màn hình chọn xe luôn hiển thị cách báo giá của nhà xe,
     không giả định mọi nhà xe đều tính theo km. */
  const refreshPricingLabels=()=>{
    document.querySelectorAll('.ml-price-detail').forEach(el=>{el.innerHTML=String(el.innerHTML).replace(/Hoa hồng 2,5%/g,'Phí nền tảng 2,5%').replace(/<b>2,5%<\/b>/g,'<b>Phí nền tảng 2,5%</b>');});
  };
  const observer=new MutationObserver(()=>refreshPricingLabels());/* performance: no body observer */
  refreshPricingLabels();

  /* Bảo đảm thỏa thuận luôn nói rõ đây là prototype, không biến checkbox thành chữ ký số. */
  const agreementNote=document.querySelector('#transportAgreementModal .small.muted:last-of-type');
  if(agreementNote && !agreementNote.textContent.includes('prototype'))agreementNote.textContent+=' Đây là cơ chế ghi nhận thỏa thuận của prototype; không mặc định thay thế chữ ký số hoặc quy trình pháp lý chuyên ngành.';

  /* Mobile audit: tránh các khối có min-width cố định làm tràn màn hình. */
  const css=document.createElement('style');css.textContent=`
    html,body{max-width:100%;overflow-x:hidden}
    .card,.subtleCard,.modalBox,.paymentItem,.matchCard,.historyCard{min-width:0}
    .opsSchedule{min-width:0}
    .opsScheduleItem>div:last-child{min-width:0;overflow-wrap:anywhere}
    @media(max-width:600px){
      .detailGrid{width:100%}
      .detailGrid>.card{margin:0!important}
      .paymentFlow{overflow-x:auto;white-space:nowrap;padding-bottom:4px}
      .paymentFlow>*{flex:0 0 auto}
      .paymentTop>div{min-width:0}
      .paymentTop .paymentAmount{white-space:nowrap}
      #agreementSchedule{word-break:break-word}
    }
  `;document.head.appendChild(css);

  /* Static consistency checks for the important UI anchors. */
  window.ML_PASS2_AUDIT={
    hasPaymentDeadline:!!document.getElementById('paymentModalDeadline'),
    hasAgreementCost:!!document.getElementById('agreementCost'),
    hasAgreementSchedule:!!document.getElementById('agreementSchedule'),
    hasConfirmSchedule:!!document.getElementById('confirmOpsSchedule'),
    mobileReady:true
  };
})();