(function(){
  'use strict';
  const $=id=>document.getElementById(id);
  const isCarrier=()=>{try{return String(typeof currentRole!=='undefined'?(currentRole||''):(window.currentRole||'')).toLowerCase()==='carrier';}catch(e){return false;}};
  const SEL='input[type="checkbox"][onchange*="mlFinalCarrierToggle"],input[type="checkbox"][onchange*="mlCarrierToggleOrder"]';
  const idOf=cb=>{const m=(cb.getAttribute('onchange')||'').match(/(?:mlFinalCarrierToggle|mlCarrierToggleOrder)\(\s*['"]([^'"]+)['"]/);return m?m[1]:null;};
  const cache=()=>{try{return Array.isArray(shipmentsCache)?shipmentsCache:(window.shipmentsCache||[]);}catch(e){return window.shipmentsCache||[];}};
  const trip=()=>{try{return typeof currentTrip!=='undefined'?currentTrip:null;}catch(e){return null;}};
  const selMap=()=>{try{return (typeof selected!=='undefined'&&selected)?selected:(window.selected||{});}catch(e){return window.selected||{};}};

  function evaluate(id){
    const s=cache().find(x=>String(x.id)===String(id)),t=trip();
    if(!s||!t)return {ok:true};
    try{
      if(typeof getShipmentCompatibility==='function'){
        const c=getShipmentCompatibility(s,t);
        if(c&&!c.ok)return {ok:false,reason:c.reason||'Không đủ điều kiện'};
      }
      if(typeof tripAvailableCapacity==='function'){
        const remain=tripAvailableCapacity(t),sel=selMap();
        const others=Object.keys(sel).filter(k=>k!==String(id)).reduce((sum,k)=>sum+Number(cache().find(x=>String(x.id)===k)?.weight||0),0);
        if(others+Number(s.weight||0)>remain+1e-9)return {ok:false,reason:'Vượt tải trọng còn trống của chuyến'};
      }
    }catch(e){}
    return {ok:true};
  }

  let busy=false,obs=null;
  function decorate(){
    if(!isCarrier()||busy)return;
    busy=true; obs&&obs.disconnect();
    try{
      // Chỉ còn chế độ tự động: gỡ thanh chọn chế độ nếu code cũ tạo lại
      ['mlCarrierModeSwitch','mlCarrierModeTabs','mlCarrierModeHint','mlCarrierModeHelp'].forEach(i=>$(i)?.remove());
      window.__mlV21CarrierMode='auto';
      document.querySelectorAll('#matching '+SEL).forEach(cb=>{
        const id=idOf(cb); if(!id)return;
        const label=cb.closest('label')||cb.parentElement;
        const r=evaluate(id);
        const block=!r.ok&&!cb.checked;
        cb.disabled=block;
        label?.classList.toggle('ml-incompatible',block);
        let note=label?.querySelector(':scope .ml-incompat-note');
        if(block){
          if(!note&&label){note=document.createElement('div');note.className='ml-incompat-note';(label.querySelector('.ml-carrier-final-main,.ml-v23-date-main,div')||label).appendChild(note);}
          if(note)note.textContent='⛔ Không phù hợp: '+r.reason;
        }else note?.remove();
      });
    }finally{
      busy=false; start();
    }
  }
  let raf=0;
  const schedule=()=>{cancelAnimationFrame(raf);raf=requestAnimationFrame(decorate);};
  function start(){
    const host=$('matching'); if(!host)return;
    if(!obs)obs=new MutationObserver(schedule);
    obs.observe(host,{childList:true,subtree:true});
  }

  // Chặn tick đơn không phù hợp (kể cả khi bị bật bằng script/nhãn)
  document.addEventListener('change',e=>{
    const cb=e.target;
    if(!isCarrier()||!cb?.matches?.(SEL)||!cb.checked)return;
    const id=idOf(cb); if(!id)return;
    const r=evaluate(id);
    if(!r.ok){
      cb.checked=false; e.stopImmediatePropagation(); e.preventDefault();
      alert('Đơn này không phù hợp: '+r.reason+'.');
      schedule();
    }
  },true);
  document.addEventListener('change',e=>{if(e.target?.matches?.(SEL))setTimeout(schedule,30);},false);

  // Vô hiệu hóa việc đổi sang chế độ thủ công
  window.mlCarrierSetMode=function(){window.__mlV21CarrierMode='auto';schedule();};
  window.mlV21SetCarrierMode=function(){window.__mlV21CarrierMode='auto';schedule();};

  function boot(){start();schedule();}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>setTimeout(boot,300),{once:true});else setTimeout(boot,300);
  window.addEventListener('load',()=>setTimeout(boot,500),{once:true});
})();