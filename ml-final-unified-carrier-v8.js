(function(){
  'use strict';
  const $=id=>document.getElementById(id);
  const E=v=>typeof esc==='function'?esc(v):String(v??'');
  const F=v=>typeof fmt==='function'?fmt(v):Number(v||0).toLocaleString('vi-VN');
  const isCarrier=()=>String(typeof currentRole!=='undefined'?(currentRole||''):'')==='carrier';
  const uid=()=>String(typeof currentUserId!=='undefined'?(currentUserId||''):'');
  const locked=s=>!!s&&(!!s.__mlLocked||(typeof shipmentHasActiveMatch==='function'&&shipmentHasActiveMatch(s.id))||(typeof window.mlHeldByOther==='function'&&window.mlHeldByOther(s.id)));
  // Đơn chỉ được đề xuất/chọn khi chưa kết thúc VÀ chưa có yêu cầu ghép đang hoạt động với xe khác.
  const open=s=>!!s&&!['Đã ghép','Hoàn tất','Đã hủy','Đã hết hạn'].includes(String(s?.status||''))&&!locked(s);

  function setCarrierMode(){
    document.body.classList.toggle('ml-v8-carrier',isCarrier());
    if(!isCarrier())return;
    const panel=$('carrierMatchingPanel');
    const manual=$('suitableOrdersCard');
    const legacyAuto=$('mergeSuggestionCard');
    const vehicles=$('suitableVehiclesCard');
    const optimal=$('carrierOptimalCard');
    const autoOld=$('autoMatchCard');

    // Chủ xe có 2 tầng rõ ràng: (1) hệ thống tự đề xuất theo mức phù hợp,
    // (2) bên dưới là khu chọn thủ công. Không dùng chung một card cho hai việc.
    if(panel){
      let auto=$('mlCarrierAutoSuggestionCard');
      if(!auto){
        auto=document.createElement('div'); auto.id='mlCarrierAutoSuggestionCard'; auto.className='card ml-carrier-auto-card';
        auto.innerHTML='<div class="resultHead"><div><span class="badge">🤖 TỰ ĐỘNG</span><h3 style="margin:4px 0 0">Đơn hàng hệ thống đề xuất</h3><div class="small muted">Hệ thống xếp theo mức độ phù hợp giữa hàng và chuyến xe. Đây là gợi ý, Chủ xe vẫn có thể chọn thủ công bên dưới.</div></div></div><div id="mlCarrierAutoSuggestionBox" class="ml-auto-suggestion-box"></div>';
      }
      panel.insertAdjacentElement('afterend',auto);
      if(manual){
        manual.classList.remove('ml-owner-hide');
        auto.insertAdjacentElement('afterend',manual);
      }
      const picker=$('mlCarrierOrderPicker');
      if(picker && manual){
        picker.classList.add('ml-v8-canonical');
        manual.innerHTML='';
        manual.appendChild(picker);
      }
    }
    // Các card cũ gây lặp/lag ở vai trò chủ xe được ẩn; phương án ghép chỉ mở sau khi
    // người dùng hoàn tất lựa chọn thủ công.
    if(vehicles)vehicles.classList.add('ml-carrier-hidden');
    if(optimal)optimal.classList.add('ml-carrier-hidden');
    if(autoOld)autoOld.classList.add('ml-carrier-hidden');
    if(legacyAuto)legacyAuto.classList.add('ml-carrier-hidden');
  }

  function candidates(){
    if(!isCarrier())return [];
    const trip=typeof currentTrip!=='undefined'?currentTrip:null;
    if(!trip)return [];
    const cache=typeof shipmentsCache!=='undefined'?shipmentsCache:[];
    return cache.filter(s=>{
      if(!s||!open(s)||Number(s.weight||0)<=0)return false;
      if(String(s.user_id||'')===uid())return false;
      try{return typeof getShipmentCompatibility==='function'&&getShipmentCompatibility(s,trip).ok;}
      catch(e){return false;}
    }).map(s=>({...s,_manualScore:typeof matchScore==='function'?Number(matchScore(s,trip)||0):0}))
      .sort((a,b)=>b._manualScore-a._manualScore
        ||String(a.departure_date||'9999-12-31').localeCompare(String(b.departure_date||'9999-12-31'))
        ||String(a.departure_time||'99:99').localeCompare(String(b.departure_time||'99:99'))
        ||String(a.order_code||'').localeCompare(String(b.order_code||'')));
  }

  function renderCarrierAutoSuggestions(){
    if(!isCarrier())return;
    const box=$('mlCarrierAutoSuggestionBox'); if(!box)return;
    const trip=typeof currentTrip!=='undefined'?currentTrip:null;
    if(!trip){box.innerHTML='<div class="muted">Chọn chuyến xe ở phía trên để hệ thống tự đề xuất đơn phù hợp.</div>';return;}
    const cache=typeof shipmentsCache!=='undefined'?shipmentsCache:[];
    const remain=typeof tripAvailableCapacity==='function'?tripAvailableCapacity(trip):Math.max(0,Number(trip.capacity||0)-Number(trip.loaded||0)-Number(trip.matched_weight||0));
    const rows=cache.filter(s=>{
      if(!s||!open(s)||Number(s.weight||0)<=0)return false;
      if(String(s.user_id||'')===uid())return false;
      if(['Đã ghép','Hoàn tất','Đã hủy','Đã hết hạn'].includes(String(s.status||'')))return false;
      if(Number(s.weight||0)>remain+1e-9)return false;
      if(s.order_type==='Đơn hàng nguyên chuyến'||s.allow_merge===false){ if(Number(s.weight||0)>remain+1e-9)return false; }
      try{return typeof getShipmentCompatibility==='function'&&getShipmentCompatibility(s,trip).ok;}catch(e){return false;}
    }).map(s=>{
      const score=typeof matchScore==='function'?Number(matchScore(s,trip)||0):0;
      const rating=typeof tripRating==='function'?tripRating(trip):{avg:0,count:0};
      return {s,score,rating};
    }).sort((a,b)=>b.score-a.score||Number(b.s.weight||0)-Number(a.s.weight||0)||String(a.s.order_code||'').localeCompare(String(b.s.order_code||''))).slice(0,5);

    if(!rows.length){
      box.innerHTML='<div class="ml-auto-empty">⚠️ Chưa có đơn đạt điều kiện ghép với chuyến xe này. Hệ thống chỉ đưa vào đây các đơn đủ tuyến, ngày/giờ, tải trọng và điều kiện xếp hàng.</div>';
      return;
    }
    box.innerHTML='<div class="ml-auto-list">'+rows.map((r,i)=>{
      const s=r.s,code=s.order_code||('DH-'+String(s.id).slice(0,6).toUpperCase());
      const checked=selectedIds().includes(String(s.id));
      return `<div class="ml-auto-row ${checked?'is-selected':''}">
        <div class="ml-auto-rank">${i+1}</div>
        <div class="ml-auto-main"><b>${E(code)}</b><div class="small muted">${E(s.origin||'—')} → ${E(s.destination||'—')} · 📅 ${E(s.departure_date||'—')} ${E(s.departure_time||'')}</div><div class="small">⚖️ ${F(s.weight)} tấn · 🎯 <b>${Math.min(100,Math.round(r.score))}% phù hợp</b></div></div>
        <button class="btn ${checked?'ghost':'green'} ml-auto-use" onclick="window.mlCarrierUseAutoOrder('${E(String(s.id))}')">${checked?'✓ Đã chọn':'Chọn đề xuất'}</button>
      </div>`;
    }).join('')+'</div>'+nextBarHtml()+'<div class="small muted" style="margin-top:8px">💡 Điểm phù hợp chỉ là điểm tham khảo. Chủ xe có thể bỏ qua gợi ý và tự chọn nhiều đơn ở phần <b>Chọn thủ công</b> bên dưới.</div>';
  }

  function nextBarHtml(){
    const ids=selectedIds();
    const cache=typeof shipmentsCache!=='undefined'?shipmentsCache:[];
    const trip=typeof currentTrip!=='undefined'?currentTrip:null;
    const total=ids.reduce((sum,id)=>sum+Number(cache.find(x=>String(x.id)===id)?.weight||0),0);
    const remain=trip&&typeof tripAvailableCapacity==='function'?tripAvailableCapacity(trip):0;
    const names=ids.map(id=>{const x=cache.find(y=>String(y.id)===id);return E(x?.order_code||('DH-'+id.slice(0,6).toUpperCase()));});
    return '<div class="ml-auto-next"><span><b>Đã chọn:</b> '+(names.length?names.join(' + '):'Chưa chọn đơn')+' · <b>Tổng:</b> '+F(total)+' / '+F(remain)+' tấn</span>'+
      '<button type="button" class="btn primary ml-auto-next-btn" '+(ids.length?'':'disabled ')+'onclick="window.mlCarrierFinishSelection()">Tiếp tục gửi yêu cầu →</button></div>';
  }

  // Đồng bộ ô tick ở khu "Chọn thủ công" khi người dùng bấm từ khu "Tự động" (không render lại cả panel).
  function syncManualCheckbox(id,on){
    const host=$('mlCarrierOrderPicker'); if(!host)return;
    host.querySelectorAll('input[type="checkbox"]').forEach(cb=>{
      if((cb.getAttribute('onchange')||'').indexOf("'"+id+"'")>-1){
        cb.checked=on;
        const row=cb.closest('label,.ml-v23-date-row,.ml-cmp-item'); if(row)row.classList.toggle('selected',on);
      }
    });
  }

  // Bấm "Chọn đề xuất" / "✓ Đã chọn" = chọn hoặc bỏ chọn. Dùng chung handler với khu thủ công
  // (kiểm tra khóa đơn, điều kiện ghép, tải trọng) nên hai khu luôn cùng một trạng thái.
  window.mlCarrierUseAutoOrder=function(id){
    if(!isCarrier())return;
    id=String(id);
    const want=!selectedIds().includes(id);
    const done=()=>{syncManualCheckbox(id,selectedIds().includes(id));renderCarrierAutoSuggestions();};
    let r;
    try{r=window.mlCarrierToggleOrder(id,want);}catch(e){console.warn('auto toggle:',e);}
    Promise.resolve(r).then(done,done);
  };

  function selectedIds(){return Object.keys(typeof selected!=='undefined'?selected:{}).map(String);}

  function renderCanonical(){
    if(!isCarrier())return;
    setCarrierMode();
    const host=$('mlCarrierOrderPicker');
    if(!host){renderCarrierAutoSuggestions();return;}
    const trip=typeof currentTrip!=='undefined'?currentTrip:null;
    const list=candidates();
    const ids=new Set(selectedIds());
    const total=[...ids].reduce((sum,id)=>{const s=(typeof shipmentsCache!=='undefined'?shipmentsCache:[]).find(x=>String(x.id)===id);return sum+Number(s?.weight||0)},0);
    const remain=trip&&typeof tripAvailableCapacity==='function'?tripAvailableCapacity(trip):0;
    if(!trip){
      host.innerHTML='<h3 style="margin:0">📦 Đơn hàng phù hợp</h3><p class="muted" style="margin:6px 0 0">Chọn chuyến xe của bạn ở phía trên để hệ thống lọc đơn phù hợp.</p>';
      renderCarrierAutoSuggestions();
      return;
    }
    host.innerHTML=``+
      (list.length?`<div class="ml-cmp-grid">${list.map(s=>{
        const id=String(s.id),checked=ids.has(id),code=s.order_code||('DH-'+id.slice(0,6).toUpperCase());
        return `<label class="ml-cmp-item ${checked?'selected':''}"><input type="checkbox" ${checked?'checked':''} onchange="window.mlCarrierToggleOrder('${E(id)}',this.checked)"><div style="flex:1;min-width:0"><div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start"><b>${E(code)}</b><span class="matchTag">★ ${Math.min(100,Math.round(Number(s._manualScore||0)))}% phù hợp</span></div><div class="small muted">${E(s.origin||'—')} → ${E(s.destination||'—')}</div><div class="small muted">📅 ${E(s.departure_date||'—')} · 🕐 ${E(s.departure_time||'—')} · ⚖️ ${F(s.weight)} tấn · ${s.order_type==='Đơn hàng nguyên chuyến'||s.allow_merge===false?'🚛 Nguyên chuyến':'🤝 Ghép hàng'}</div></div></label>`;
      }).join('')}</div>`:'<div class="muted" style="padding:14px 0">Chưa có đơn hàng phù hợp với chuyến xe này.</div>')+
      `<div class="ml-v8-footer"><span><b>Đã chọn:</b> ${ids.size?([...ids].map(id=>{const s=(typeof shipmentsCache!=='undefined'?shipmentsCache:[]).find(x=>String(x.id)===id);return s?.order_code||('DH-'+id.slice(0,6).toUpperCase())}).join(' + ')):'Chưa chọn đơn'} · <b>Tổng:</b> ${F(total)} / ${F(remain)} tấn</span><button class="btn primary ml-v8-next" onclick="window.mlCarrierFinishSelection()">✓ Xong – tiếp tục gửi yêu cầu →</button></div>`;
    renderCarrierAutoSuggestions();
  }

  window.mlCarrierFinishSelection=function(){
    if(!isCarrier())return;
    const ids=selectedIds();
    if(!ids.length){alert('Vui lòng chọn ít nhất một đơn hàng trước khi sang bước tiếp theo.');return;}
    const trip=typeof currentTrip!=='undefined'?currentTrip:null;
    if(!trip){alert('Vui lòng chọn chuyến xe trước.');return;}
    const orders=(typeof shipmentsCache!=='undefined'?shipmentsCache:[]).filter(s=>ids.includes(String(s.id)));
    const total=orders.reduce((a,s)=>a+Number(s.weight||0),0);
    const remain=typeof tripAvailableCapacity==='function'?tripAvailableCapacity(trip):0;
    if(total>remain+1e-9){alert('Tổng khối lượng các đơn đã chọn vượt công suất còn trống của chuyến xe.');return;}
    // Xong = chuyển thẳng sang màn hình chi tiết để Chủ xe kiểm tra và bấm Gửi đề nghị.
    if(typeof showSelectedDetail==='function'){
      showSelectedDetail();
      return;
    }
    const plan=$('mergeSuggestionCard');
    if(plan){
      plan.classList.remove('ml-carrier-hidden');
      if(typeof renderMergeSuggestions==='function')renderMergeSuggestions(trip);
      plan.scrollIntoView({behavior:'smooth',block:'start'});
    }
  };

  // Không gọi lại liên tục: gộp nhiều request/realtime thành một lần render.
  let timer=0;
  function schedule(){clearTimeout(timer);timer=setTimeout(()=>{if(isCarrier())renderCanonical();},80);}

  // Chặn các render cũ chỉ ở phần giao diện carrier; logic chọn đơn vẫn giữ nguyên.
  const oldR=window.renderShipmentResults;
  if(!window.__mlV8CarrierRenderWrapped){
    window.__mlV8CarrierRenderWrapped=true;
    window.renderShipmentResults=function(){
      const r=typeof oldR==='function'?oldR.apply(this,arguments):undefined;
      schedule();
      return r;
    };
  }
  const oldS=window.selectMatchingTrip;
  if(!window.__mlV8CarrierSelectWrapped){
    window.__mlV8CarrierSelectWrapped=true;
    window.selectMatchingTrip=function(id){
      const r=typeof oldS==='function'?oldS.apply(this,arguments):undefined;
      schedule();
      return r;
    };
  }
  const oldL=window.loadMatching;
  if(!window.__mlV8CarrierLoadWrapped){
    window.__mlV8CarrierLoadWrapped=true;
    window.loadMatching=async function(){
      const r=typeof oldL==='function'?await oldL.apply(this,arguments):undefined;
      schedule();
      return r;
    };
  }
  document.addEventListener('change',e=>{if(isCarrier()&&e.target?.id==='matchingTripSelect')schedule();},true);
  document.addEventListener('DOMContentLoaded',()=>setTimeout(schedule,120));
  window.addEventListener('load',()=>setTimeout(schedule,250),{once:true});
  const roleObserver=null; /* performance: role changes are handled by explicit hooks */
  window.mlCarrierRenderCanonical=renderCanonical;
  window.mlCarrierRenderAuto=renderCarrierAutoSuggestions;
  setCarrierMode();schedule();
})();


