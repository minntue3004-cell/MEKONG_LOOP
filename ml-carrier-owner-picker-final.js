(function(){
  'use strict';
  if(window.__mlCarrierOwnerPickerFinal) return;
  window.__mlCarrierOwnerPickerFinal=true;
  const $=id=>document.getElementById(id);
  const escv=v=>typeof esc==='function'?esc(String(v??'')):String(v??'').replace(/[&<>'"]/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[m]));
  const fmtv=v=>typeof fmt==='function'?fmt(v):Number(v||0).toLocaleString('vi-VN',{maximumFractionDigits:2});
  const moneyv=v=>typeof fmtMoney==='function'?fmtMoney(Number(v||0))+' đ':Number(v||0).toLocaleString('vi-VN')+' đ';
  const activeStatuses=['Đề nghị','Chờ nhà xe xác nhận','Chờ chủ hàng xác nhận','Đã xác nhận'];
  const arr=()=>Array.isArray(window.shipmentsCache)?window.shipmentsCache:[];
  const current=()=>window.currentTrip||null;
  const uid=()=>String(window.currentUserId||'');
  const isCarrier=()=>String(window.currentRole||'')==='carrier';
  const selectedIds=()=>Object.keys(window.selected||{}).map(String);
  const remain=t=>{try{return Number(window.tripAvailableCapacity(t)||0);}catch(e){return Math.max(0,Number(t?.capacity||0)-Number(t?.loaded||0)-Number(t?.matched_weight||0));}};
  const activeMatchShipmentIds=()=>{
    const rows=Array.isArray(window.matchesCache)?window.matchesCache:[];
    return new Set(rows.filter(m=>activeStatuses.includes(String(m?.status||''))).map(m=>String(m.shipment_id)));
  };
  function availableOrders(){
    const locked=activeMatchShipmentIds();
    return arr().filter(s=>s&&Number(s.weight||0)>0&&String(s.user_id||'')!==uid()
      && !['Đã ghép','Hoàn tất','Đã hủy','Đã hết hạn','Đã giao hàng'].includes(String(s.status||''))
      && !locked.has(String(s.id)));
  }
  function compat(s,t){try{return typeof window.getShipmentCompatibility==='function'?window.getShipmentCompatibility(s,t):{ok:false,reason:'Chưa đủ dữ liệu ghép'};}catch(e){return {ok:false,reason:'Chưa đủ dữ liệu ghép'};}}
  function quote(s,t){try{return typeof window.costBreakdownByWeight==='function'?window.costBreakdownByWeight(s,t,Number(s.weight||0)):{total:0,transport:0,commission:0,loading:0};}catch(e){return {total:0,transport:0,commission:0,loading:0};}}
  function score(s,t){try{return typeof window.matchScore==='function'?Number(window.matchScore(s,t)||0):0;}catch(e){return 0;}}
  function normalizeSelection(){
    const t=current(); if(!t) return [];
    const valid=new Set(availableOrders().map(s=>String(s.id)));
    const next={};
    selectedIds().forEach(id=>{if(valid.has(id))next[id]=Number(arr().find(s=>String(s.id)===id)?.weight||0);});
    window.selected=next;
    return Object.keys(next);
  }
  function toggle(id,checked){
    if(!isCarrier())return;
    const t=current(); if(!t){alert('Vui lòng chọn chuyến xe trước.');return;}
    const s=availableOrders().find(x=>String(x.id)===String(id));
    if(!s){alert('Đơn này đang được người khác xử lý hoặc không còn khả dụng. Danh sách sẽ được cập nhật lại.');render();return;}
    const currentTotal=selectedIds().reduce((sum,k)=>sum+Number(arr().find(x=>String(x.id)===k)?.weight||0),0);
    if(checked){
      const c=compat(s,t);
      if(!c?.ok){alert('Đơn này chưa đủ điều kiện: '+(c.reason||'Không phù hợp với chuyến xe')+'.');render();return;}
      const isFull=s.order_type==='Đơn hàng nguyên chuyến'||s.allow_merge===false;
      const existing=selectedIds().map(id=>arr().find(x=>String(x.id)===id)).filter(Boolean);
      if(isFull&&existing.length){alert('Đơn nguyên chuyến phải được chọn riêng.');render();return;}
      if(!isFull&&existing.some(x=>x.order_type==='Đơn hàng nguyên chuyến'||x.allow_merge===false)){alert('Đang có đơn nguyên chuyến được chọn. Hãy bỏ đơn đó trước khi chọn thêm đơn ghép.');render();return;}
      if(currentTotal+Number(s.weight||0)>remain(t)+1e-9){alert('Tổng khối lượng đã chọn vượt công suất còn trống của chuyến xe.');render();return;}
      window.selected=window.selected||{};window.selected[String(s.id)]=Number(s.weight||0);
    }else if(window.selected){delete window.selected[String(id)];}
    try{if(typeof window.updateSelectedUI==='function')window.updateSelectedUI();}catch(e){}
    render();
  }
  function render(){
    if(!isCarrier())return;
    const card=$('mlCarrierFinalCard'); if(!card)return;
    const t=current();
    if(!t){
      card.innerHTML='<div class="resultHead"><div><h3>📦 Chọn chuyến xe để tìm hàng</h3><p class="muted">Chọn chuyến xe của bạn trước, sau đó chọn một hoặc nhiều đơn hàng theo đúng cách chọn của Chủ hàng.</p></div></div>';
      return;
    }
    normalizeSelection();
    const orders=availableOrders().map(s=>{const c=compat(s,t);return {...s,_c:c,_score:score(s,t),_q:quote(s,t)}})
      .filter(s=>s._c?.ok && Number(s.weight||0)<=remain(t)+1e-9)
      .sort((a,b)=>b._score-a._score || String(a.departure_date||'').localeCompare(String(b.departure_date||'')));
    const ids=new Set(selectedIds());
    const selected=orders.filter(s=>ids.has(String(s.id)));
    const total=selected.reduce((a,s)=>a+Number(s.weight||0),0);
    const hasFull=selected.some(s=>s.order_type==='Đơn hàng nguyên chuyến'||s.allow_merge===false);
    const selectedText=selected.length?selected.map(s=>s.order_code||('DH-'+String(s.id).slice(0,6).toUpperCase())).join(' + '):'Chưa chọn đơn';
    const lockedCount=Math.max(0,arr().filter(s=>s&&String(s.user_id||'')!==uid()&&!['Đã ghép','Hoàn tất','Đã hủy','Đã hết hạn','Đã giao hàng'].includes(String(s.status||''))).length-orders.length);
    card.innerHTML=`
      <div class="resultHead"><div><h3>📦 Chọn đơn hàng để ghép vào chuyến xe</h3><p class="muted">Chọn <b>một hoặc nhiều đơn</b> giống cách Chủ hàng chọn đơn. Hệ thống vẫn kiểm tra tuyến, ngày/giờ, tải trọng và điều kiện ghép.</p></div></div>
      <div class="small muted" style="margin-top:6px"><b>${escv(t.trip_code||'Chuyến xe')}</b> · ${escv(t.origin||'—')} → ${escv(t.destination||'—')} · Còn <b>${fmtv(remain(t))} tấn</b></div>
      ${orders.length?`<div class="ml-multi-grid">${orders.map(s=>{
        const id=String(s.id),checked=ids.has(id),full=s.order_type==='Đơn hàng nguyên chuyến'||s.allow_merge===false;
        return `<label class="ml-multi-order ${checked?'selected':''}">
          <input type="checkbox" ${checked?'checked':''} onchange="window.mlCarrierOwnerToggle('${escv(id)}',this.checked)">
          <div class="ml-multi-main"><div class="ml-multi-top"><div><b>${escv(s.order_code||('DH-'+id.slice(0,6).toUpperCase()))}</b><div class="small muted">${escv(s.origin||'—')} → ${escv(s.destination||'—')}</div></div><span class="matchTag ${full?'full':'merge'}">${full?'🚛 Nguyên chuyến':'🤝 Cần ghép'}</span></div>
          <div class="ml-order-meta" style="margin-top:7px"><span class="ml-chip">📅 ${escv(s.departure_date||'—')}</span> <span class="ml-chip">🕐 ${escv(s.departure_time||'—')}</span> <span class="ml-chip">⚖️ ${fmtv(s.weight)} tấn</span> <span class="ml-chip">★ ${Math.min(100,Math.round(s._score||0))}% phù hợp</span></div></div>
        </label>`;
      }).join('')}</div>`:'<div class="muted" style="padding:18px 0">🔎 Không có đơn hàng nào còn khả dụng và phù hợp với chuyến xe này.</div>'}
      ${lockedCount?`<div class="ml-carrier-locked">🔒 Một số đơn không hiển thị vì đang có người khác xác nhận/ghép. Hệ thống tự loại khỏi danh sách để tránh nhiều người cùng yêu cầu một đơn.</div>`:''}
      <div class="ml-multi-summary"><b>Đã chọn:</b> ${escv(selectedText)} · <b>Tổng khối lượng:</b> ${fmtv(total)} / ${fmtv(remain(t))} tấn${selected.length>1?' · <b>'+selected.length+' đơn</b>':''}</div>
      ${hasFull&&selected.length>1?'<div class="ml-multi-warning">⚠️ Đơn nguyên chuyến phải được chọn riêng, không ghép chung với đơn khác.</div>':''}
      <div class="ml-selection-footer"><span class="small muted">${selected.length?'Đã chọn '+selected.length+' đơn. Kiểm tra lại rồi bấm tiếp theo.':'Chưa chọn đơn hàng.'}</span><button type="button" class="btn primary ml-selection-next" onclick="window.mlCarrierOwnerFinish()">✓ Xong – tiếp tục gửi yêu cầu →</button></div>`;
  }
  window.mlCarrierOwnerToggle=toggle;
  window.mlCarrierOwnerFinish=function(){
    if(!isCarrier())return;
    const t=current(); if(!t){alert('Vui lòng chọn chuyến xe trước.');return;}
    const ids=normalizeSelection();
    if(!ids.length){alert('Vui lòng chọn ít nhất một đơn hàng trước khi sang bước tiếp theo.');return;}
    const orders=ids.map(id=>arr().find(s=>String(s.id)===id)).filter(Boolean);
    const total=orders.reduce((a,s)=>a+Number(s.weight||0),0);
    if(total>remain(t)+1e-9){alert('Tổng khối lượng đã chọn vượt công suất còn trống của chuyến xe.');return;}
    const full=orders.some(s=>s.order_type==='Đơn hàng nguyên chuyến'||s.allow_merge===false);
    if(full&&orders.length>1){alert('Đơn nguyên chuyến phải được chọn riêng.');return;}
    for(const s of orders){const c=compat(s,t);if(!c?.ok){alert('Đơn '+(s.order_code||s.id)+' chưa đủ điều kiện: '+(c.reason||'Không phù hợp')+'.');render();return;}}
    window.mlMergeFlow={...(window.mlMergeFlow||{}),shipmentIds:ids,tripId:t.id,vehicleId:t.vehicle_id||null,status:'orders_selected'};
    window.selected={};orders.forEach(s=>window.selected[String(s.id)]=Number(s.weight||0));
    try{if(typeof window.updateSelectedUI==='function')window.updateSelectedUI();}catch(e){}
    try{
      if(typeof window.showSelectedDetail==='function')window.showSelectedDetail();
      else if(typeof window.mlFinalCarrierFinish==='function')window.mlFinalCarrierFinish();
    }catch(e){console.error('Carrier next step:',e);alert('Không thể mở bước tiếp theo. Vui lòng thử lại.');}
  };
  // Make the existing carrier button use the new identical picker flow.
  window.mlFinalCarrierToggle=toggle;
  window.mlFinalCarrierFinish=window.mlCarrierOwnerFinish;
  const oldApply=window.applyRoleUI;
  window.applyRoleUI=function(role){const r=typeof oldApply==='function'?oldApply.apply(this,arguments):undefined;setTimeout(()=>{if(isCarrier())render();},0);return r;};
  const oldTrip=window.selectMatchingTrip;
  if(typeof oldTrip==='function'&&!window.__mlCarrierOwnerTripHook){window.__mlCarrierOwnerTripHook=true;window.selectMatchingTrip=function(id){const r=oldTrip.apply(this,arguments);setTimeout(()=>{if(isCarrier()){window.selected={};render();}},0);return r;};}
  const oldLoad=window.loadAllData;
  if(typeof oldLoad==='function'&&!window.__mlCarrierOwnerLoadHook){window.__mlCarrierOwnerLoadHook=true;window.loadAllData=async function(){const r=await oldLoad.apply(this,arguments);if(isCarrier())setTimeout(render,0);return r;};}
  function boot(){if(isCarrier())setTimeout(render,100);}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
  window.addEventListener('load',boot,{once:true});
})();