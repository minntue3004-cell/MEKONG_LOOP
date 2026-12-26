(function(){
  'use strict';
  const $=id=>document.getElementById(id);
  const E=v=>typeof esc==='function'?esc(v):String(v??'');
  const F=v=>typeof fmt==='function'?fmt(v):Number(v||0).toLocaleString('vi-VN');

  function uid(){
    try{return String(typeof currentUserId!=='undefined'?(currentUserId||''):'');}catch(e){return '';}
  }
  function role(){
    try{return String(typeof currentRole!=='undefined'?(currentRole||''):'');}catch(e){return '';}
  }
  function openStatuses(){
    return !['Đã ghép','Hoàn tất','Đã hủy','Đã hết hạn'].includes(String(arguments[0]?.status||''))
      && !(typeof shipmentHasActiveMatch==='function' && shipmentHasActiveMatch(arguments[0]?.id));
  }
  function mineOpen(){
    const id=uid();
    return (typeof shipmentsCache!=='undefined'?shipmentsCache:[]).filter(s=>String(s?.user_id||'')===id && openStatuses(s));
  }

  async function directOwnerRefresh(){
    const id=uid();
    if(!id || typeof db==='undefined') return mineOpen();
    try{
      const r=await db.from('bm_shipments').select('*').eq('user_id',id).order('created_at',{ascending:false}).limit(200);
      if(!r.error && Array.isArray(r.data)){
        const mine=r.data;
        const others=(typeof shipmentsCache!=='undefined'?shipmentsCache:[]).filter(s=>String(s?.user_id||'')!==id);
        if(typeof shipmentsCache!=='undefined') shipmentsCache=[...mine,...others];
        return mine.filter(openStatuses);
      }
      console.warn('Final owner refresh:',r.error?.message||'Không tải được đơn Chủ hàng');
    }catch(e){console.warn('Final owner refresh exception:',e);}
    return mineOpen();
  }

  async function directCarrierRefresh(){
    const id=uid();
    if(!id || typeof db==='undefined') return;
    try{
      const tr=await db.from('bm_trips').select('*').eq('user_id',id).order('created_at',{ascending:false}).limit(100);
      if(!tr.error && Array.isArray(tr.data) && typeof tripsCache!=='undefined'){
        const others=tripsCache.filter(t=>String(t?.user_id||'')!==id);
        tripsCache=[...tr.data,...others];
        if(!currentTrip || String(currentTrip.user_id)!==id){
          currentTrip=tr.data[0]||null;
          currentTripId=tr.data[0]?.id||null;
        }
      }
    }catch(e){console.warn('Final carrier refresh exception:',e);}
  }

  function code(s){
    if(s?.order_code) return String(s.order_code);
    const m=String(s?.notes||'').match(/\[ML_ORDER_CODE\]([^\[]+)\[\/ML_ORDER_CODE\]/i);
    return m?.[1]?.trim() || ('DH-'+String(s?.id||'').slice(0,6).toUpperCase());
  }

  function fillNativeOwnerSelect(orders){
    const sel=$('ownerShipmentSelect');
    if(!sel) return;
    const current=String(sel.value||ownerSelectedShipmentId||'');
    sel.innerHTML='<option value="">— Chọn đơn hàng của bạn —</option>'+
      orders.map(s=>`<option value="${E(String(s.id))}">${E(code(s))} · ${E(s.origin||'—')} → ${E(s.destination||'—')} · ${F(s.weight)} tấn · ${E(s.departure_date||'')}</option>`).join('');
    if(current && orders.some(s=>String(s.id)===current)) sel.value=current;
  }

  function renderFinalOwnerPicker(orders){
    const host=$('suitableVehiclesCard');
    if(!host || role()!=='owner') return;
    let box=$('mlFinalOwnerPicker');
    if(!box){
      box=document.createElement('div');
      box.id='mlFinalOwnerPicker';
      box.className='card';
      host.parentNode.insertBefore(box,host);
    }
    const selected=new Set((Array.isArray(window.ownerSelectedShipmentIds)?window.ownerSelectedShipmentIds:[]).map(String));
    if(!selected.size && typeof ownerSelectedShipmentId!=='undefined' && ownerSelectedShipmentId) selected.add(String(ownerSelectedShipmentId));
    if(!orders.length){
      box.innerHTML='<div class="resultHead"><div><h3>📦 Chọn đơn hàng để tìm xe</h3><p class="muted">Chưa có đơn hàng đang chờ tìm xe.</p></div><button class="btn ghost" onclick="go(\'shipment\')">+ Đăng đơn</button></div>';
      return;
    }
    box.innerHTML=`
      <div class="resultHead"><div><h3>📦 Đơn hàng cần tìm xe</h3><p class="muted">Chọn <b>một hoặc nhiều đơn cần ghép</b>. Đơn nguyên chuyến sẽ được giữ riêng.</p></div><button class="btn ghost" onclick="go('shipment')">+ Đăng đơn</button></div>
      <div class="ml-final-order-grid">${orders.map(s=>{
        const id=String(s.id), full=s.order_type==='Đơn hàng nguyên chuyến'||s.allow_merge===false;
        const checked=selected.has(id);
        return `<label class="ml-final-order ${checked?'selected':''}">
          <input type="checkbox" ${checked?'checked':''} onchange="window.mlFinalToggleOwnerOrder('${E(id)}',this.checked)">
          <span><b>${E(code(s))}</b><br><span class="small muted">${E(s.origin||'—')} → ${E(s.destination||'—')}</span><br><span class="small">📅 ${E(s.departure_date||'—')} · ⚖️ ${F(s.weight)} tấn · ${full?'🚛 Nguyên chuyến':'🤝 Ghép hàng'}</span></span>
        </label>`;
      }).join('')}</div>`;
  }

  async function refreshOwnerUI(forceNetwork){
    if(role()!=='owner') return;
    let orders=mineOpen();
    if(forceNetwork || !orders.length) orders=await directOwnerRefresh();
    orders=orders.filter(openStatuses);
    fillNativeOwnerSelect(orders);
    renderFinalOwnerPicker(orders);
    try{
      if(typeof window.mlOwnerMultiRender==='function') window.mlOwnerMultiRender();
      else if(typeof window.renderSuitableVehicles==='function') window.renderSuitableVehicles();
    }catch(e){console.warn('Final owner vehicle render:',e);}
  }

  window.mlFinalToggleOwnerOrder=function(id,checked){
    id=String(id);
    const orders=mineOpen();
    let ids=Array.isArray(window.ownerSelectedShipmentIds)?window.ownerSelectedShipmentIds.map(String):[];
    if(checked){
      const s=orders.find(x=>String(x.id)===id); if(!s)return;
      const full=s.order_type==='Đơn hàng nguyên chuyến'||s.allow_merge===false;
      if(full) ids=[id];
      else ids=ids.filter(x=>{
        const q=orders.find(a=>String(a.id)===x);
        return q && q.order_type!=='Đơn hàng nguyên chuyến' && q.allow_merge!==false;
      }).concat(ids.includes(id)?[]:[id]);
    }else ids=ids.filter(x=>x!==id);
    window.ownerSelectedShipmentIds=ids;
    if(typeof ownerSelectedShipmentId!=='undefined') ownerSelectedShipmentId=ids[0]||'';
    const sel=$('ownerShipmentSelect');if(sel)sel.value=ids[0]||'';
    const first=orders.find(x=>String(x.id)===String(ids[0]||''));
    if(first){
      ['vehicleSearchOrigin','vehicleSearchDest','vehicleSearchDate'].forEach((id,i)=>{const el=$(id);if(el)el.value=[first.origin||'',first.destination||'',first.departure_date||''][i];});
      const type=$('vehicleSearchType');if(type&&typeof vehicleCategory==='function')type.value=vehicleCategory(first.vehicle_type)||'';
    }
    renderFinalOwnerPicker(orders);
    try{if(typeof window.renderSuitableVehicles==='function')window.renderSuitableVehicles();}catch(e){}
  };

  async function finalOwnerInit(){
    if(role()!=='owner') return;
    await refreshOwnerUI(false);
    setTimeout(()=>refreshOwnerUI(true),350);
    /* performance: removed duplicate 1500ms network refresh */
  }

  // Wrap loadAllData only once. Always repopulate after the core data request completes.
  if(!window.__mlFinalStabilityLoadWrapped){
    window.__mlFinalStabilityLoadWrapped=true;
    const old=window.loadAllData;
    if(typeof old==='function') window.loadAllData=async function(){
      const r=await old.apply(this,arguments);
      try{if(role()==='owner')await refreshOwnerUI(false);else if(role()==='carrier')await directCarrierRefresh();}catch(e){console.warn('Final stability post-load:',e);}
      return r;
    };
  }

  if(!window.__mlFinalStabilityMatchingWrapped){
    window.__mlFinalStabilityMatchingWrapped=true;
    const old=window.loadMatching;
    if(typeof old==='function') window.loadMatching=async function(){
      const r=await old.apply(this,arguments);
      try{if(role()==='owner')await refreshOwnerUI(true);else if(role()==='carrier'){await directCarrierRefresh(); if(typeof window.renderShipmentResults==='function')window.renderShipmentResults();}}catch(e){console.warn('Final stability matching:',e);}
      return r;
    };
  }

  document.addEventListener('change',function(ev){
    if(ev.target?.id==='ownerShipmentSelect' && role()==='owner'){
      const id=String(ev.target.value||'');
      window.ownerSelectedShipmentIds=id?[id]:[];
      if(typeof ownerSelectedShipmentId!=='undefined')ownerSelectedShipmentId=id;
      try{if(typeof window.selectOwnerShipment==='function')window.selectOwnerShipment(id);else if(typeof window.renderSuitableVehicles==='function')window.renderSuitableVehicles();}catch(e){}
      setTimeout(()=>refreshOwnerUI(false),30);
    }
  },true);

  // Realtime refresh: a newly inserted owner order appears without requiring a page reload.
  function subscribe(){
    try{
      if(typeof db==='undefined'||!db.channel)return;
      if(window.__mlFinalShipmentChannel)return;
      window.__mlFinalShipmentChannel=db.channel('ml-final-shipments')
        .on('postgres_changes',{event:'*',schema:'public',table:'bm_shipments'},()=>{
          // v34: gộp nhiều sự kiện realtime thành 1 lần; kênh core (loadAllData) đã tải xong thì không tải lại.
          clearTimeout(window.__mlFinalRtT);
          window.__mlFinalRtT=setTimeout(()=>{
            if(role()==='owner')refreshOwnerUI(true);
            if(role()==='carrier'){
              if(Date.now()-(window.__mlLastLoadAt||0)<1500)return;
              directCarrierRefresh().then(()=>{try{if(typeof window.renderShipmentResults==='function')window.renderShipmentResults();}catch(e){}});
            }
          },1300);
        }).subscribe();
    }catch(e){console.warn('Final realtime:',e);}
  }

  function init(){
    subscribe();
    setTimeout(()=>{if(role()==='owner')finalOwnerInit();else if(role()==='carrier')directCarrierRefresh();},300);
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
  window.addEventListener('load',()=>{subscribe();if(role()==='owner')refreshOwnerUI(true);},{once:true});
})();