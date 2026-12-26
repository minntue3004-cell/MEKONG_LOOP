(function(){
  'use strict';
  const $=id=>document.getElementById(id);
  const carrier=()=>String(typeof currentRole!=='undefined'?(currentRole||''):'')==='carrier';
  const cache=()=>typeof shipmentsCache!=='undefined'?(shipmentsCache||[]):[];
  const trips=()=>typeof tripsCache!=='undefined'?(tripsCache||[]):[];
  const escv=v=>typeof E==='function'?E(String(v??'')):String(v??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
  const numCode=v=>{const m=String(v||'').match(/(\d+)$/);return m?Number(m[1]):Number.MAX_SAFE_INTEGER;};
  const orderCode=s=>s?.order_code||('DH'+String(s?.id||'').replace(/\D/g,'').slice(-6).padStart(6,'0'));
  const tripCode=t=>t?.trip_code||('CX'+String(t?.id||'').replace(/\D/g,'').slice(-6).padStart(6,'0'));

  function sortByCodeAsc(a,b){
    const ca=numCode(a?.order_code||a?.trip_code),cb=numCode(b?.order_code||b?.trip_code);
    return ca-cb||String(a?.order_code||a?.trip_code||'').localeCompare(String(b?.order_code||b?.trip_code||''));
  }

  /* Hiển thị danh sách chuyến theo mã CX tăng dần. */
  function sortMatchingTrips(){
    const sel=$('matchingTripSelect');
    if(!sel)return;
    [...sel.options].sort((a,b)=>numCode(a.textContent)-numCode(b.textContent)||a.textContent.localeCompare(b.textContent)).forEach(o=>sel.appendChild(o));
  }

  /* Giá cước: tuyệt đối không tự tính/điền bằng thuật toán khi ô còn trống. */
  function patchTripCostInput(){
    const input=$('tBaseCost'),out=$('tEstimatedCost');
    if(!input||!out)return;
    if(!input.__mlV23Bound){
      input.__mlV23Bound=true;
      const update=()=>{
        const base=Number(input.value||0);
        if(base<=0){out.value='Nhập giá cước để xem';return;}
        const total=Math.round((base*1.05)/1000)*1000;
        out.value=(typeof fmtMoney==='function'?fmtMoney(total):total.toLocaleString('vi-VN'))+' đ';
      };
      input.addEventListener('input',update);
      input.addEventListener('change',update);
    }
    if(!Number(input.value||0))out.value='Nhập giá cước để xem';
  }

  // Ghi đè hàm cũ: không tự sinh giá từ thuật toán/cự ly/tải trọng.
  // Chỉ tính phần phí nền tảng sau khi Chủ xe thực sự nhập giá cước.
  /* [gộp v8] bỏ định nghĩa cũ của updateTripEstimatedCost (đã bị ghi đè ở lớp sau) */

  function applyModeV23(mode){
    mode=mode==='manual'?'manual':'auto';
    document.body.classList.toggle('ml-v23-manual',carrier()&&mode==='manual');
    document.body.classList.toggle('ml-v23-auto',carrier()&&mode==='auto');
    const sw=$('mlCarrierModeSwitch');
    if(sw){
      sw.style.setProperty('display','grid','important');
      sw.querySelectorAll('[data-mode]').forEach(btn=>{
        const active=btn.dataset.mode===mode;
        btn.setAttribute('aria-pressed',active?'true':'false');
        btn.setAttribute('aria-selected',active?'true':'false');
      });
    }
    window.__mlV21CarrierMode=mode;
  }

  function patchMode(){
    if(!carrier())return;
    const sw=$('mlCarrierModeSwitch');
    if(!sw)return;
    // Loại bỏ helper/mô tả thừa do các phiên bản trước tạo ra.
    $('mlCarrierModeTabs')?.style.setProperty('display','none','important');
    $('mlCarrierModeHelp')?.style.setProperty('display','none','important');
    $('mlCarrierModeHint')?.style.setProperty('display','none','important');
    const current=sw.querySelector('[data-mode][aria-pressed="true"]')?.dataset.mode || window.__mlV21CarrierMode || 'auto';
    applyModeV23(current);
    sw.querySelectorAll('[data-mode]').forEach(btn=>{
      if(btn.__mlV23Bound)return;
      btn.__mlV23Bound=true;
      btn.addEventListener('click',()=>{
        const mode=btn.dataset.mode==='manual'?'manual':'auto';
        applyModeV23(mode);
        setTimeout(()=>{renderManualV23();sortMatchingTrips();},30);
      });
    });
  }

  function manualRows(){
    if(!carrier())return [];
    const t=typeof currentTrip!=='undefined'?currentTrip:null;
    if(!t)return [];
    const remain=typeof tripAvailableCapacity==='function'?tripAvailableCapacity(t):Math.max(0,Number(t.capacity||0)-Number(t.loaded||0)-Number(t.matched_weight||0));
    return cache().filter(s=>{
      if(!s||s.__mlLocked||Number(s.weight||0)<=0)return false;
      if(String(s.user_id||'')===String(typeof currentUserId!=='undefined'?currentUserId:''))return false;
      if(['Đã ghép','Hoàn tất','Đã hủy','Đã hết hạn'].includes(String(s.status||'')))return false;
      if(Number(s.weight||0)>remain+1e-9)return false;
      try{return typeof getShipmentCompatibility==='function'&&getShipmentCompatibility(s,t).ok;}catch(e){return false;}
    }).map(s=>({s,score:typeof matchScore==='function'?Number(matchScore(s,t)||0):0}))
      .sort((a,b)=>b.score-a.score||String(a.s.departure_date||'9999-12-31').localeCompare(String(b.s.departure_date||'9999-12-31'))||String(a.s.departure_time||'99:99').localeCompare(String(b.s.departure_time||'99:99'))||sortByCodeAsc(a.s,b.s));
  }

  function renderManualV23(){
    if(!carrier())return;
    const host=$('mlCarrierOrderPicker');
    if(!host)return;
    patchMode();
    const t=typeof currentTrip!=='undefined'?currentTrip:null;
    if(!t){host.innerHTML='<div class="muted">Chọn chuyến xe ở phía trên để bắt đầu tìm hàng.</div>';return;}
    const rows=manualRows();
    const ids=new Set(Object.keys(typeof selected!=='undefined'?selected:{}));
    const remain=typeof tripAvailableCapacity==='function'?tripAvailableCapacity(t):0;
    const total=[...ids].reduce((sum,id)=>sum+Number(cache().find(s=>String(s.id)===String(id))?.weight||0),0);
    const groups=new Map();
    rows.forEach(r=>{const d=String(r.s.departure_date||'Chưa xác định');if(!groups.has(d))groups.set(d,[]);groups.get(d).push(r);});
    let html='';
    if(!rows.length){
      html+='<div class="muted" style="padding:14px 0">Chưa có đơn hàng đủ điều kiện với chuyến xe này.</div>';
    }else{
      let gi=0;
      groups.forEach((items,date)=>{
        const label=date==='Chưa xác định'?date:date.split('-').reverse().join('/');
        html+=`<div class="ml-v23-date-group"><div class="ml-v23-date-title">📅 Ngày vận chuyển: ${escv(label)}</div>`;
        items.forEach(r=>{
          const s=r.s,id=String(s.id),checked=ids.has(id),full=s.order_type==='Đơn hàng nguyên chuyến'||s.allow_merge===false;
          html+=`<label class="ml-v23-date-row ${checked?'selected':''}"><input type="checkbox" ${checked?'checked':''} onchange="window.mlCarrierToggleOrder('${escv(id)}',this.checked)"><div class="ml-v23-date-main"><div><b>${escv(orderCode(s))}</b> · ${escv(s.origin||'—')} → ${escv(s.destination||'—')}</div><div class="ml-v23-date-meta"><span>🕐 ${escv(s.departure_time||'—')}</span><span>⚖️ ${typeof F==='function'?F(s.weight):s.weight} tấn</span><span>${full?'🚛 Nguyên chuyến':'🤝 Cần ghép'}</span></div></div><span class="ml-v23-score">★ ${Math.min(100,Math.round(r.score))}%</span></label>`;
        });
        html+='</div>';gi++;
      });
    }
    html+=`<div class="ml-v8-footer"><span><b>Đã chọn:</b> ${ids.size?[...ids].map(id=>{const s=cache().find(x=>String(x.id)===String(id));return escv(orderCode(s));}).join(' + '):'Chưa chọn đơn'} · <b>Tổng:</b> ${typeof F==='function'?F(total):total} / ${typeof F==='function'?F(remain):remain} tấn</span><button class="btn primary ml-v8-next" onclick="window.mlCarrierFinishSelection()">✓ Xong – tiếp tục gửi yêu cầu →</button></div>`;
    host.innerHTML=html;
  }

  /* Sắp xếp chuyến trước khi người dùng nhìn thấy; không thay đổi ID thực tế. */
  function sortTripCache(){
    if(Array.isArray(window.tripsCache))window.tripsCache.sort(sortByCodeAsc);
    sortMatchingTrips();
  }

  function syncV23(){
    if(!carrier())return;
    patchMode();
    patchTripCostInput();
    sortTripCache();
    const mode=document.body.classList.contains('ml-v23-manual')?'manual':'auto';
    if(mode==='manual')renderManualV23();
  }

  document.addEventListener('change',e=>{
    if(e.target?.id==='matchingTripSelect'){setTimeout(syncV23,50);}
  },true);
  document.addEventListener('input',e=>{
    if(e.target?.id==='tBaseCost')patchTripCostInput();
  },true);
  document.addEventListener('DOMContentLoaded',()=>setTimeout(syncV23,250),{once:true});
  window.addEventListener('load',()=>setTimeout(syncV23,450),{once:true});
  setTimeout(syncV23,700);
})();