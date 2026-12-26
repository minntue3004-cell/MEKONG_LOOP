(function(){
  'use strict';
  const $=id=>document.getElementById(id);
  const isCarrier=()=>String(typeof currentRole!=='undefined'?(currentRole||''):'')==='carrier';
  const mode=()=>window.__mlV21CarrierMode||'auto';
  function applyMode(next){
    if(!['auto','manual'].includes(next))next='auto';
    window.__mlV21CarrierMode=next;
    document.body.classList.toggle('ml-v21-carrier-auto',isCarrier()&&next==='auto');
    document.body.classList.toggle('ml-v21-carrier-manual',isCarrier()&&next==='manual');
    const tabs=$('mlCarrierModeTabs');
    if(tabs){
      tabs.querySelectorAll('[data-mode]').forEach(btn=>{
        const active=btn.dataset.mode===next;
        btn.setAttribute('aria-selected',active?'true':'false');
        btn.classList.toggle('active',active);
      });
    }
    const help=$('mlCarrierModeHelp');
    if(help)help.textContent=next==='auto'
      ?'Hệ thống tự phân tích tuyến, thời gian và tải trọng để đề xuất tổ hợp đơn phù hợp. Chủ xe chủ động xem và áp dụng.'
      :'Tự lọc đơn theo tuyến, ngày, tải trọng, loại đơn, xếp hàng và cước; sau đó chọn một hoặc nhiều đơn để gửi đề nghị.';
  }
  window.mlV21SetCarrierMode=applyMode;
  function mount(){
    if(!isCarrier()){
      document.body.classList.remove('ml-v21-carrier-auto','ml-v21-carrier-manual');
      return;
    }
    const panel=$('carrierMatchingPanel'),auto=$('mlCarrierAutoSuggestionCard'),manual=$('suitableOrdersCard');
    if(!panel||!auto||!manual)return;
    let tabs=$('mlCarrierModeTabs');
    if(!tabs){
      tabs=document.createElement('div');tabs.id='mlCarrierModeTabs';tabs.setAttribute('role','tablist');
      tabs.innerHTML='<button type="button" class="ml-v21-tab" role="tab" data-mode="auto" aria-selected="true" onclick="window.mlV21SetCarrierMode(\'auto\')">🤖 Tự động ghép</button><button type="button" class="ml-v21-tab" role="tab" data-mode="manual" aria-selected="false" onclick="window.mlV21SetCarrierMode(\'manual\')">🔎 Tự tìm đơn hàng</button>';
      panel.insertAdjacentElement('afterend',tabs);
    }
    let help=$('mlCarrierModeHelp');
    if(!help){help=document.createElement('p');help.id='mlCarrierModeHelp';tabs.insertAdjacentElement('afterend',help);}
    // Keep the tabs before both modes, regardless of legacy renderer reordering.
    if(tabs.nextElementSibling!==help)tabs.insertAdjacentElement('afterend',help);
    applyMode(mode());
  }
  const oldRender=window.renderCarrierFinal;
  if(!window.__mlV21RenderWrapped){
    window.__mlV21RenderWrapped=true;
    window.renderCarrierFinal=function(){const r=typeof oldRender==='function'?oldRender.apply(this,arguments):undefined;setTimeout(mount,0);return r;};
  }
  const oldSelect=window.selectMatchingTrip;
  if(!window.__mlV21SelectWrapped&&typeof oldSelect==='function'){
    window.__mlV21SelectWrapped=true;
    window.selectMatchingTrip=function(){const r=oldSelect.apply(this,arguments);setTimeout(mount,80);return r;};
  }
  const oldGo=window.go;
  if(!window.__mlV21GoWrapped&&typeof oldGo==='function'){
    window.__mlV21GoWrapped=true;
    window.go=function(page){const r=oldGo.apply(this,arguments);if(page==='matching')setTimeout(mount,80);else document.body.classList.remove('ml-v21-carrier-auto','ml-v21-carrier-manual');return r;};
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>setTimeout(mount,180),{once:true});else setTimeout(mount,180);
  window.addEventListener('load',()=>setTimeout(mount,300),{once:true});
})();
