/* Luồng hủy giao dịch theo Điều 35: chọn lý do, tự tính mốc giờ và phí, hiện cho người dùng trước khi xác nhận. */
(function(){
  const REASONS=[
    {v:'plan',t:'Thay đổi kế hoạch của tôi',review:false},
    {v:'other_fault',t:'Bên kia vi phạm / không liên lạc được',review:true,nofee:true},
    {v:'force',t:'Bất khả kháng (thiên tai, cấm đường...)',review:true},
    {v:'system',t:'Lỗi hệ thống nền tảng',review:true,nofee:true}
  ];
  const mid=x=>String(x);
  function parseDT(d,t){
    if(!d)return null; let y,mo,da; d=String(d).trim();
    let m=d.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/); if(m){y=+m[1];mo=+m[2];da=+m[3];}
    else if((m=d.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/))){da=+m[1];mo=+m[2];y=+m[3];} else return null;
    let hh=0,mm=0; if(t){const p=String(t).split(':').map(Number);hh=p[0]||0;mm=p[1]||0;}
    return new Date(y,mo-1,da,hh,mm,0);
  }
  function ctx(id){
    const m=matchesCache.find(x=>mid(x.id)===mid(id)); if(!m)return null;
    const s=shipmentsCache.find(x=>mid(x.id)===mid(m.shipment_id)), t=tripsCache.find(x=>mid(x.id)===mid(m.trip_id));
    const isOwner=currentRole==='owner'&&mid(s?.user_id)===mid(currentUserId);
    const isCarrier=currentRole==='carrier'&&mid(t?.user_id)===mid(currentUserId);
    const st=(latestDeliveryUpdate(m.id)||{}).status||'Đã xác nhận';
    return {m,s,t,isOwner,isCarrier,st,idx:deliveryStepIndex(st)};
  }
  function contractFull(m){const c=(window.mlContractsCache||[]).find(c=>mid(c.match_id)===mid(m.id));return !!c&&(!!c.fully_confirmed_at||String(c.status)==='confirmed');}
  function freight(c){
    try{const b=window.costBreakdownByWeight(c.s,c.t,Number(c.m.weight||c.s?.weight||0)); if(b&&Number(b.transport)>0)return Number(b.transport);}catch(e){}
    const a=Number(c.s?.agreed_cost||c.m.agreed_cost||0); return a>0?a/1.05:0;
  }
  function compute(c,reason){
    const pk=parseDT(c.s?.departure_date,c.s?.departure_time)||parseDT(c.t?.departure_date,c.t?.departure_time);
    const h=pk?(pk.getTime()-Date.now())/3600000:null;
    let T;
    if(!contractFull(c.m)) T={k:'nocontract',pct:0,label:'Hợp đồng chưa được hai bên xác nhận',note:'Không phát sinh phí hủy.'};
    else if(h===null) T={k:'unknown',pct:null,label:'Chưa xác định được giờ nhận hàng',note:'Phí hủy sẽ do Admin xác định theo Điều 35.'};
    else if(c.idx>=1||h<0) T={k:'late',pct:null,label:'Sau giờ nhận hàng hoặc xe đã đến điểm nhận',note:'Bên hủy chịu 100% chi phí thực tế, hợp lý đã phát sinh (Admin xác nhận).'};
    else if(h<3) T={k:'lt3',pct:.5,label:'Dưới 3 giờ trước giờ nhận',note:'Phí hủy 50% cước và chi phí thực tế đã phát sinh.'};
    else if(h<12) T={k:'3to12',pct:.3,label:'Từ 3 đến dưới 12 giờ',note:'Phí hủy 30% cước và chi phí thực tế đã phát sinh.'};
    else if(h<24) T={k:'12to24',pct:.1,label:'Từ 12 đến dưới 24 giờ',note:'Phí hủy 10% cước, tối thiểu bằng chi phí thực tế đã phát sinh.'};
    else T={k:'ge24',pct:0,label:'Từ 24 giờ trở lên',note:'Được hủy không chịu phí hủy (trừ chi phí thực tế đã được xác nhận).'};
    const base=freight(c), amt=T.pct==null?null:Math.round(base*T.pct/1000)*1000;
    return {T,h,base,amt,review:!!reason?.review,pk};
  }
  function renderFee(c){
    const r=REASONS.find(x=>x.v===document.getElementById('mlCxReason').value), R=compute(c,r), box=document.getElementById('mlCxFee');
    const money=v=>fmtMoney(v)+' đ';
    let cls='mlCxFee', html=`<b>${esc(R.T.label)}</b><br>`;
    if(R.pk)html+=`Giờ nhận hàng: ${R.pk.toLocaleString('vi-VN')}${R.h!==null&&R.h>=0?` (còn ${R.h<1?Math.round(R.h*60)+' phút':R.h.toFixed(1)+' giờ'})`:''}<br>`;
    html+=esc(R.T.note)+'<br>';
    if(R.amt!=null&&R.T.pct>0){html+=`Cước vận chuyển: ${money(R.base)} → <b>phí hủy tạm tính: ${money(R.amt)}</b>`;cls+=' bad';}
    else if(R.T.pct===0)cls+=' ok';
    if(r&&r.review)html+=`<br><i>Lý do này cần bằng chứng; Admin sẽ xem xét ${r.nofee?'miễn phí hủy cho bạn':'miễn hoặc giảm phí'} trước khi thu.</i>`;
    box.className=cls; box.innerHTML=html; box._R=R;
  }
  window.mlCancelBtnHtml=function(m){
    const c=ctx(m.id); if(!c||!(c.isOwner||c.isCarrier))return '';
    if(c.st==='Hoàn tất'||c.st==='Đã giao hàng')return '';
    if(c.idx>=2)return '<div class="subtleCard" style="margin-top:10px">🔒 Hàng đã lên xe nên không hủy thông thường. Nếu có vấn đề, hãy liên hệ Admin để khiếu nại (Điều 40).</div>';
    return `<div style="margin-top:10px"><button class="btn danger" type="button" onclick="openCancelDeal('${esc(String(m.id))}')">🚫 Hủy giao dịch</button></div>`;
  };
  window.openCancelDeal=function(id){
    const c=ctx(id); if(!c){alert('Không tìm thấy kết nối.');return;}
    if(!c.isOwner&&!c.isCarrier){alert('Bạn không có quyền hủy kết nối này.');return;}
    if(c.idx>=2){alert('Hàng đã lên xe, không thể hủy thông thường. Vui lòng liên hệ Admin để khiếu nại.');return;}
    document.getElementById('mlCxOv')?.remove();
    const ov=document.createElement('div'); ov.className='mlCxOv'; ov.id='mlCxOv';
    ov.innerHTML=`<div class="mlCxBox"><h3>🚫 Hủy giao dịch</h3><div class="muted small">${esc(c.s?.order_code||'Đơn')} ↔ ${esc(c.t?.trip_code||'Chuyến')} · ${fmt(c.m.weight)} tấn</div>
      <label>Lý do hủy *</label><select id="mlCxReason">${REASONS.map(r=>`<option value="${r.v}">${esc(r.t)}</option>`).join('')}</select>
      <label>Ghi chú / bằng chứng <span class="muted" style="font-weight:400">(bắt buộc nếu không phải "thay đổi kế hoạch")</span></label><textarea id="mlCxNote" rows="3" placeholder="Mô tả ngắn, nêu rõ sự việc..."></textarea>
      <div id="mlCxFee" class="mlCxFee"></div>
      <div class="mlCxAct"><button class="btn ghost" type="button" id="mlCxClose">Không hủy</button><button class="btn danger" type="button" id="mlCxOk">Xác nhận hủy</button></div></div>`;
    document.body.appendChild(ov);
    const upd=()=>renderFee(c); document.getElementById('mlCxReason').onchange=upd; upd();
    document.getElementById('mlCxClose').onclick=()=>ov.remove();
    ov.addEventListener('click',e=>{if(e.target===ov)ov.remove();});
    document.getElementById('mlCxOk').onclick=()=>confirmCancel(c,ov);
  };
  async function confirmCancel(c,ov){
    const rv=document.getElementById('mlCxReason').value, r=REASONS.find(x=>x.v===rv), note=document.getElementById('mlCxNote').value.trim();
    if(rv!=='plan'&&note.length<10){alert('Vui lòng mô tả sự việc (ít nhất 10 ký tự) để Admin xem xét.');return;}
    const R=document.getElementById('mlCxFee')._R||compute(c,r);
    const ok=document.getElementById('mlCxOk'); ok.disabled=true; ok.textContent='Đang xử lý...';
    const feeStatus=(r.review||R.amt==null)?'under_review':(R.amt>0?'calculated':'none');
    const full={status:'Đã hủy',cancel_reason:rv,cancel_note:note||null,cancelled_by:currentUserId,cancelled_at:new Date().toISOString(),cancel_tier:R.T.k,cancel_fee:R.amt,cancel_fee_status:feeStatus};
    let up=await db.from('bm_matches').update(full).eq('id',c.m.id);
    if(up.error&&/cancel_|column|schema cache/i.test(up.error.message||''))up=await db.from('bm_matches').update({status:'Đã hủy'}).eq('id',c.m.id);
    if(up.error){ok.disabled=false;ok.textContent='Xác nhận hủy';alert('❌ Không thể hủy: '+up.error.message+'\nNếu lỗi nói về ràng buộc trạng thái (check constraint), hãy chạy file fix_bm_matches_status_cancel.sql trên Supabase (SQL Editor).');return;}
    try{const w=Number(c.m.weight||0),nm=Math.max(0,Number(c.t?.matched_weight||0)-w),rem=Math.max(0,Number(c.t?.capacity||0)-Number(c.t?.loaded||0)-nm);
      await db.from('bm_trips').update({matched_weight:nm,status:rem>0?'Đang chờ':'Đã ghép'}).eq('id',c.t.id);}catch(e){console.warn('trip restore',e);}
    try{const other=matchesCache.some(x=>mid(x.id)!==mid(c.m.id)&&mid(x.shipment_id)===mid(c.s.id)&&x.status==='Đã xác nhận');
      if(!other){let su=await db.from('bm_shipments').update({status:'Đang chờ',agreed_cost:null}).eq('id',c.s.id); if(su.error)await db.from('bm_shipments').update({status:'Đang chờ'}).eq('id',c.s.id);}}catch(e){console.warn('shipment restore',e);}
    const other=c.isOwner?c.t?.user_id:c.s?.user_id, who=c.isOwner?'Chủ hàng':'Nhà vận tải';
    const msg=`${who} đã hủy giao dịch ${c.s?.order_code||''} ↔ ${c.t?.trip_code||''}. Lý do: ${r.t}.${note?' '+note:''} ${R.amt>0?'Phí hủy tạm tính '+fmtMoney(R.amt)+' đ.':''}`;
    try{await pushExpiryNotification(other,'Giao dịch đã bị hủy',msg,'cancel-'+c.m.id+'-'+Date.now());}catch(e){}
    try{const a=await db.from('bm_profiles').select('id').eq('role','admin'); for(const x of (a.data||[]))await pushExpiryNotification(x.id,'Giao dịch bị hủy cần đối soát',msg+(getPaymentForMatch(c.m.id)?' (Đã có thanh toán: cần đối soát/hoàn tiền)':''),'cancel-adm-'+c.m.id+'-'+Date.now());}catch(e){}
    ov.remove();
    try{if(typeof loadAllData==='function')await loadAllData();}catch(e){}
    try{renderDashboardTable();renderDeliveryTracking();renderAutoNotifications();updateNotificationCount();}catch(e){}
    alert('✅ Đã hủy giao dịch.'+(getPaymentForMatch(c.m.id)?'\nKhoản thanh toán đã ghi nhận sẽ được Admin đối soát và hoàn theo quy định.':'')+(R.amt>0?`\nPhí hủy tạm tính: ${fmtMoney(R.amt)} đ.`:''));
  }
  const origDel=window.deleteMyMatch;
  window.deleteMyMatch=function(id){
    const m=matchesCache.find(x=>mid(x.id)===mid(id));
    if(m&&m.status==='Đã xác nhận')return window.openCancelDeal(id);
    const p=getPaymentForMatch(id);
    if(p&&['held','pending_admin','released'].includes(p.status)){alert('Kết nối này đã có thanh toán nên không thể xóa. Hãy liên hệ Admin để đối soát.');return;}
    return origDel&&origDel(id);
  };
})();