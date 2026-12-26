(function(){
  'use strict';
  if(window.__mlV26SelectionSyncFix) return;
  window.__mlV26SelectionSyncFix=true;

  const $=id=>document.getElementById(id); // MEKONG FIX: thiếu định nghĩa $
  const E=v=>typeof esc==='function'?esc(v):String(v??'');
  const F=v=>typeof fmt==='function'?fmt(v):Number(v||0).toLocaleString('vi-VN',{maximumFractionDigits:2});
  const carrier=()=>String(typeof currentRole!=='undefined'?(currentRole||''):'')==='carrier';
  const cache=()=>Array.isArray(typeof shipmentsCache!=='undefined'?shipmentsCache:window.shipmentsCache)?(typeof shipmentsCache!=='undefined'?shipmentsCache:window.shipmentsCache):[];
  const trip=()=>typeof currentTrip!=='undefined'?currentTrip:null;

  function ensureSelected(){
    if(typeof selected!=='object'||selected===null) selected={};
    return selected;
  }
  function ids(){ return Object.keys(ensureSelected()).map(String); }
  function selectedOrders(){
    const set=new Set(ids());
    return cache().filter(s=>set.has(String(s.id)));
  }
  function selectedTotal(){ return selectedOrders().reduce((a,s)=>a+Number(s.weight||0),0); }
  function remain(){
    const t=trip();
    if(!t)return 0;
    try{return typeof tripAvailableCapacity==='function'?Number(tripAvailableCapacity(t)||0):Math.max(0,Number(t.capacity||0)-Number(t.loaded||0)-Number(t.matched_weight||0));}
    catch(e){return 0;}
  }
  function syncLegacySelectionUI(){
    try{ if(typeof updateSelectedUI==='function') updateSelectedUI(); }catch(e){console.warn('updateSelectedUI:',e); }
    try{ if(typeof window.mlMergeFlow==='object'&&window.mlMergeFlow){
      window.mlMergeFlow.shipmentIds=ids();
      window.mlMergeFlow.tripId=t()?.id||null;
      window.mlMergeFlow.vehicleId=t()?.vehicle_id||null;
    }}catch(e){}
  }

  function renderCarrierSelectionSummary(){
    if(!carrier())return;
    const total=selectedTotal(), r=remain(), list=selectedOrders();
    const text=list.length
      ? list.map(s=>E(s.order_code||('DH-'+String(s.id).slice(0,6).toUpperCase()))).join(' + ')
      : 'Chưa chọn đơn';

    // The automatic card gets a live summary so selecting a recommendation
    // immediately changes the displayed tonnage.
    const auto=null; /* v34: thanh 'Đã chọn / Tiếp tục' nằm sẵn trong card tự động */
    if(auto){
      let sum=auto.querySelector('.ml-v26-live-summary');
      if(!sum){
        sum=document.createElement('div');
        sum.className='ml-v26-live-summary';
        auto.appendChild(sum);
      }
      sum.innerHTML=`<b>📦 Đang chọn:</b> ${text} · <b>Tổng:</b> ${F(total)} / ${F(r)} tấn`;
    }

    const picker=$('mlCarrierOrderPicker');
    if(picker){
      let sum=picker.querySelector('.ml-v26-live-summary');
      if(!sum){
        sum=document.createElement('div');
        sum.className='ml-v26-live-summary';
        picker.appendChild(sum);
      }
      sum.innerHTML=`<b>📦 Đang chọn:</b> ${text} · <b>Tổng:</b> ${F(total)} / ${F(r)} tấn`;
    }
  }

  function add(id){
    if(!carrier())return false;
    const t=trip(), s=cache().find(x=>String(x.id)===String(id));
    if(!t||!s)return false;
    const c=typeof getShipmentCompatibility==='function'?getShipmentCompatibility(s,t):{ok:true};
    if(!c?.ok){alert('Đơn này chưa đủ điều kiện: '+(c.reason||'Không phù hợp với chuyến xe')+'.');return false;}
    const current=selectedTotal();
    const capacity=remain();
    if(current+Number(s.weight||0)>capacity+1e-9){
      alert(`Không đủ tải trống. Đã chọn ${F(current)} tấn, còn ${F(capacity)} tấn.`);
      return false;
    }
    if(typeof window.mlHeldByOther==='function'&&window.mlHeldByOther(s.id)){alert('⏳ Đơn này đang được chủ xe khác chọn. Vui lòng chọn đơn khác hoặc thử lại sau ít phút.');return false;}
    if(typeof shipmentAvailableForMatching==='function'&&!shipmentAvailableForMatching(s)){alert('🔒 Đơn này đang trong quá trình ghép với xe khác nên không thể chọn.');return false;}
    ensureSelected()[String(s.id)]=Number(s.weight||0);
    syncLegacySelectionUI();
    return true;
  }
  function remove(id){ delete ensureSelected()[String(id)]; syncLegacySelectionUI(); }

  // One canonical click handler for automatic suggestions.
  window.mlCarrierApplyAutoOrder=function(id){
    if(!add(id))return;
    renderCarrierFinalSafe();
  };

  // One canonical handler for the manual picker.
  window.mlCarrierToggleOrder=function(id,checked){
    if(!carrier())return;
    if(checked){
      if(!add(id)){ renderCarrierFinalSafe(); return; }
    }else remove(id);
    renderCarrierFinalSafe();
  };

  // Applying the automatically calculated plan uses exactly the same state.
  window.mlCarrierApplyAutoPlan=function(){
    if(!carrier())return;
    const t=trip();
    if(!t){alert('Vui lòng chọn chuyến xe trước.');return;}
    let rows=[];
    try{
      const f=window.__mlV12CarrierEngineBestCombination;
      if(typeof f==='function'){
        const best=f(t);
        rows=best?.arr||[];
      }
    }catch(e){console.warn('auto plan:',e);}
    // Fallback: use the currently rendered recommendation buttons as candidates.
    if(!rows.length){
      const box=document.getElementById('mlCarrierAutoSuggestionBox');
      const btns=box?.querySelectorAll('[onclick*="mlCarrierApplyAutoOrder"]')||[];
      for(const b of btns){
        const m=String(b.getAttribute('onclick')||'').match(/mlCarrierApplyAutoOrder\(['"]([^'"]+)/);
        if(m){const s=cache().find(x=>String(x.id)===m[1]);if(s)rows.push({s});}
      }
    }
    if(!rows.length){alert('Chưa có phương án tự động đủ điều kiện.');return;}
    selected={};
    let total=0;
    for(const x of rows){
      const s=x.s||x;
      const w=Number(s.weight||0);
      if(total+w>remain()+1e-9)continue;
      selected[String(s.id)]=w; total+=w;
    }
    if(!Object.keys(selected).length){alert('Phương án tự động không còn đủ tải trống.');return;}
    syncLegacySelectionUI();
    renderCarrierFinalSafe();
    setTimeout(()=>document.getElementById('mlCarrierOrderPicker')?.scrollIntoView({behavior:'smooth',block:'start'}),80);
  };

  function renderCarrierFinalSafe(){
    try{
      if(typeof window.renderCarrierFinal==='function' && window.renderCarrierFinal!==renderCarrierFinalSafe){
        window.renderCarrierFinal();
      }
    }catch(e){console.warn('renderCarrierFinal:',e);}
    setTimeout(renderCarrierSelectionSummary,0);
  }

  // Wrap the existing renderer once, without creating another renderer chain.
  const oldRender=window.renderCarrierFinal;
  if(typeof oldRender==='function'&&!window.__mlV26RenderWrapped){
    window.__mlV26RenderWrapped=true;
    window.renderCarrierFinal=function(){
      const r=oldRender.apply(this,arguments);
      setTimeout(renderCarrierSelectionSummary,0);
      return r;
    };
  }

  // After a trip is selected, clear stale shipment selections and render a fresh state.
  const oldSelect=window.selectMatchingTrip;
  if(typeof oldSelect==='function'&&!window.__mlV26SelectWrapped){
    window.__mlV26SelectWrapped=true;
    window.selectMatchingTrip=function(id){
      const previousTrip=typeof currentTripId!=='undefined'?String(currentTripId||''):'';
      const r=oldSelect.apply(this,arguments);
      setTimeout(()=>{
        const nowTrip=typeof currentTripId!=='undefined'?String(currentTripId||''):'';
        if(previousTrip!==nowTrip){
          selected={};
          syncLegacySelectionUI();
        }
        renderCarrierFinalSafe();
      },80);
      return r;
    };
  }

  function boot(){if(carrier())setTimeout(renderCarrierSelectionSummary,120);}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
  window.addEventListener('load',boot,{once:true});

  const css=document.createElement('style');
  css.id='ml-v26-selection-sync-css';
  css.textContent=`
    .ml-v26-live-summary{margin-top:10px;padding:10px 12px;border:1px solid #b7e4ce;border-radius:10px;background:#f1fbf5;color:#14532d;font-size:13px;line-height:1.45}
  `;
  document.head.appendChild(css);
})();