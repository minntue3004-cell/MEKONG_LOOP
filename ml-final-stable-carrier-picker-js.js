(function(){
  'use strict';
  const $=id=>document.getElementById(id);
  const carrier=()=>String(typeof currentRole!=='undefined'?(currentRole||''):'')==='carrier';
  const getSelected=()=>typeof selected!=='undefined'&&selected&&typeof selected==='object'?selected:{};
  const getCache=()=>Array.isArray(typeof shipmentsCache!=='undefined'?shipmentsCache:window.shipmentsCache)?(typeof shipmentsCache!=='undefined'?shipmentsCache:window.shipmentsCache):[];
  const getTrip=()=>typeof currentTrip!=='undefined'?currentTrip:null;
  const fmt=v=>typeof F==='function'?F(v):Number(v||0).toLocaleString('vi-VN');
  const code=s=>s?.order_code||('DH'+String(s?.id||'').replace(/\D/g,'').slice(-6).padStart(6,'0'));

  function updateStableSummary(){
    if(!carrier())return;
    const host=$('mlCarrierOrderPicker'); if(!host)return;
    const sel=getSelected(), ids=Object.keys(sel).map(String), cache=getCache();
    const total=ids.reduce((sum,id)=>sum+Number(cache.find(s=>String(s.id)===id)?.weight||0),0);
    const trip=getTrip();
    const remain=trip&&typeof tripAvailableCapacity==='function'?tripAvailableCapacity(trip):0;
    host.querySelectorAll('.ml-v23-date-row').forEach(row=>{
      const cb=row.querySelector('input[type="checkbox"]');
      if(!cb)return;
      const on=!!cb.checked;
      row.classList.toggle('selected',on);
    });
    const footer=host.querySelector('.ml-v8-footer');
    if(!footer)return;
    const span=footer.querySelector('span');
    if(span){
      const names=ids.map(id=>{const s=cache.find(x=>String(x.id)===id);return s?code(s):id;});
      span.innerHTML='<b>Đã chọn:</b> '+(names.length?names.map(n=>String(n).replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]))).join(' + '):'Chưa chọn đơn')+' · <b>Tổng:</b> '+fmt(total)+' / '+fmt(remain)+' tấn';
    }
    const btn=footer.querySelector('button');
    if(btn){btn.disabled=ids.length===0;btn.setAttribute('aria-disabled',ids.length===0?'true':'false');}
  }

  /* Ghi đè handler checkbox: chỉ cập nhật trạng thái tại chỗ, tuyệt đối không render lại panel. */
  window.mlCarrierToggleOrder=function(id,checked){
    if(!carrier())return;
    id=String(id);
    const cache=getCache(), s=cache.find(x=>String(x.id)===id), trip=getTrip();
    if(!s||!trip)return;
    const sel=getSelected();
    if(checked){
      const c=typeof getShipmentCompatibility==='function'?getShipmentCompatibility(s,trip):{ok:true};
      if(!c.ok){alert('Đơn này chưa đủ điều kiện: '+(c.reason||'Không phù hợp')+'.');
        const row=document.querySelector('#mlCarrierOrderPicker input[type="checkbox"][onchange*="'+id.replace(/'/g,"\\'")+'"]')?.closest('.ml-v23-date-row');
        if(row){const cb=row.querySelector('input');if(cb)cb.checked=false;}
        return;
      }
      if(typeof window.mlHeldByOther==='function'&&window.mlHeldByOther(id)){
        alert('⏳ Đơn này đang được chủ xe khác chọn. Vui lòng chọn đơn khác hoặc thử lại sau ít phút.');
        const cb1=[...document.querySelectorAll('#mlCarrierOrderPicker input[type="checkbox"]')].find(x=>(x.getAttribute('onchange')||'').includes("'"+id+"'"));if(cb1)cb1.checked=false;
        delete sel[id]; window.selected=sel;
        if(typeof window.mlSyncAfterLock==='function')window.mlSyncAfterLock(true);
        return;
      }
      if(typeof shipmentAvailableForMatching==='function'&&!shipmentAvailableForMatching(s)){
        alert('🔒 Đơn này đang trong quá trình ghép với xe khác nên không thể chọn. Danh sách sẽ được cập nhật.');
        const cb0=[...document.querySelectorAll('#mlCarrierOrderPicker input[type="checkbox"]')].find(x=>(x.getAttribute('onchange')||'').includes("'"+id+"'"));if(cb0)cb0.checked=false;
        delete sel[id]; window.selected=sel;
        if(typeof window.mlSyncAfterLock==='function')window.mlSyncAfterLock(true);
        return;
      }
      const before=Object.keys(sel).reduce((sum,k)=>sum+Number(cache.find(x=>String(x.id)===String(k))?.weight||0),0);
      const remain=typeof tripAvailableCapacity==='function'?tripAvailableCapacity(trip):0;
      if(before+Number(s.weight||0)>remain+1e-9){alert('Tổng khối lượng các đơn đã chọn vượt tải trọng còn trống của chuyến xe.');
        const cb=[...document.querySelectorAll('#mlCarrierOrderPicker input[type="checkbox"]')].find(x=>(x.getAttribute('onchange')||'').includes("'"+id+"'"));if(cb)cb.checked=false;
        return;
      }
      sel[id]=Number(s.weight||0);
    }else delete sel[id];
    window.selected=sel;
    updateStableSummary();
    if(typeof window.mlCarrierRenderAuto==='function')window.mlCarrierRenderAuto(); /* khu Tự động luôn khớp khu Thủ công */
    if(typeof window.mlPublishHold==='function')window.mlPublishHold(true); /* báo ngay cho chủ xe khác */
    if(checked&&typeof window.mlVerifyPicked==='function')window.mlVerifyPicked(id); /* kiểm tra lại trên server, chống 2 xe cùng chọn */
  };

  /* Khi chuyển giữa Auto/Thủ công chỉ đổi visibility; không di chuyển card và không scroll. */
  function keepModeStable(){
    if(!carrier())return;
    const auto=$('mlCarrierAutoSuggestionCard'),manual=$('suitableOrdersCard'),sw=$('mlCarrierModeSwitch');
    if(!auto||!manual)return;
    const mode=document.body.classList.contains('ml-v23-manual')?'manual':(window.__mlV21CarrierMode||'auto');
    auto.style.setProperty('display',mode==='auto'?'block':'none','important');
    manual.style.setProperty('display',mode==='manual'?'block':'none','important');
    if(sw)sw.style.setProperty('display','grid','important');
  }

  /* Chặn các lệnh scroll tự phát chỉ trong lúc click checkbox của picker. */
  let preserveY=null;
  document.addEventListener('pointerdown',e=>{
    if(e.target?.matches?.('#mlCarrierOrderPicker input[type="checkbox"]'))preserveY=window.scrollY;
  },true);
  document.addEventListener('change',e=>{
    if(e.target?.matches?.('#mlCarrierOrderPicker input[type="checkbox"]')){
      const y=preserveY;
      requestAnimationFrame(()=>{if(y!==null){window.scrollTo({top:y,left:window.scrollX,behavior:'auto'});preserveY=null;}updateStableSummary();});
    }
  },true);

  /* Không cho các wrapper cũ dựng lại picker ngay sau click. Chỉ cập nhật summary. */
  const oldRender=window.renderCarrierPicker;
  if(typeof oldRender==='function'&&!window.__mlStableRenderWrapped){
    window.__mlStableRenderWrapped=true;
    window.renderCarrierPicker=function(){
      if(window.__mlCarrierUserPicking){updateStableSummary();return;}
      return oldRender.apply(this,arguments);
    };
  }
  document.addEventListener('pointerdown',e=>{
    if(e.target?.closest?.('#mlCarrierOrderPicker input[type="checkbox"]'))window.__mlCarrierUserPicking=true;
  },true);
  document.addEventListener('change',e=>{
    if(e.target?.matches?.('#mlCarrierOrderPicker input[type="checkbox"]')){
      setTimeout(()=>{window.__mlCarrierUserPicking=false;updateStableSummary();},0);
    }
  },true);

  const oldSetMode=window.mlCarrierSetMode;
  if(typeof oldSetMode==='function'&&!window.__mlStableModeWrapped){
    window.__mlStableModeWrapped=true;
    window.mlCarrierSetMode=function(next){
      const y=window.scrollY; const r=oldSetMode.apply(this,arguments);
      requestAnimationFrame(()=>window.scrollTo({top:y,left:window.scrollX,behavior:'auto'}));
      return r;
    };
  }

  function init(){keepModeStable();updateStableSummary();}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>setTimeout(init,250),{once:true});else setTimeout(init,250);
})();