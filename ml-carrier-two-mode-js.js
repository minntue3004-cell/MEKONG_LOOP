(function(){
  'use strict';
  const $=id=>document.getElementById(id);
  let mode='auto';
  const isCarrier=()=>String(typeof currentRole!=='undefined'?(currentRole||''):'')==='carrier';
  function ensureSwitch(){
    const panel=$('carrierMatchingPanel');
    if(!panel||!isCarrier()){
      $('mlCarrierModeSwitch')?.remove();$('mlCarrierModeHint')?.remove();
      return;
    }
    let bar=$('mlCarrierModeSwitch');
    if(!bar){
      bar=document.createElement('div');bar.id='mlCarrierModeSwitch';bar.setAttribute('role','group');bar.setAttribute('aria-label','Chọn cách tìm đơn hàng');
      bar.innerHTML='<button type="button" class="ml-carrier-mode-btn" data-mode="auto" aria-pressed="true">🤖 Tự động ghép</button><button type="button" class="ml-carrier-mode-btn" data-mode="manual" aria-pressed="false">🔎 Tự tìm đơn hàng</button>';
      panel.insertAdjacentElement('afterend',bar);
      bar.querySelectorAll('[data-mode]').forEach(btn=>btn.addEventListener('click',()=>setMode(btn.dataset.mode)));
    } else if(bar.previousElementSibling!==panel){panel.insertAdjacentElement('afterend',bar);}
    let hint=$('mlCarrierModeHint');
    if(!hint){hint=document.createElement('div');hint.id='mlCarrierModeHint';bar.insertAdjacentElement('afterend',hint);}
    const auto=$('mlCarrierAutoSuggestionCard');
    const manual=$('suitableOrdersCard');
    if(auto&&auto.parentElement!==bar.parentElement)bar.insertAdjacentElement('afterend',auto);
    if(manual&&auto&&manual.previousElementSibling!==auto)auto.insertAdjacentElement('afterend',manual);
    applyMode();
  }
  function setMode(next){
    mode=next==='manual'?'manual':'auto';
    ensureSwitch();applyMode();
    if(mode==='auto'&&typeof window.mlCarrierRefreshAuto==='function')window.mlCarrierRefreshAuto();
    if(mode==='manual'&&typeof window.mlCarrierRefreshManual==='function')window.mlCarrierRefreshManual();
  }
  function applyMode(){
    const bar=$('mlCarrierModeSwitch'),hint=$('mlCarrierModeHint');
    const auto=$('mlCarrierAutoSuggestionCard'),manual=$('suitableOrdersCard');
    if(!isCarrier()||!bar)return;
    bar.style.display='grid';
    bar.querySelectorAll('[data-mode]').forEach(btn=>btn.setAttribute('aria-pressed',String(btn.dataset.mode===mode)));
    if(hint){hint.style.display='block';hint.textContent=mode==='auto'?'Hệ thống đề xuất các đơn đáp ứng điều kiện chuyến xe. Bạn xem gợi ý rồi tự quyết định có chọn hay không.':'Tự lọc và chọn từng đơn hàng. Hệ thống vẫn kiểm tra tuyến, ngày/giờ, tải trọng và điều kiện ghép trước khi cho tiếp tục.';}
    if(auto)auto.style.setProperty('display',mode==='auto'?'block':'none','important');
    if(manual)manual.style.setProperty('display',mode==='manual'?'block':'none','important');
  }
  function refresh(){
    if(!isCarrier())return;
    ensureSwitch();
    // The carrier list may be rebuilt when a trip is changed; re-apply the active mode.
    applyMode();
  }
  const oldSelect=window.selectMatchingTrip;
  if(typeof oldSelect==='function'&&!window.__mlCarrierTwoModeSelectWrapped){
    window.__mlCarrierTwoModeSelectWrapped=true;
    window.selectMatchingTrip=function(){const r=oldSelect.apply(this,arguments);setTimeout(refresh,80);return r;};
  }
  const oldLoad=window.loadMatching;
  if(typeof oldLoad==='function'&&!window.__mlCarrierTwoModeLoadWrapped){
    window.__mlCarrierTwoModeLoadWrapped=true;
    window.loadMatching=async function(){const r=await oldLoad.apply(this,arguments);setTimeout(refresh,80);return r;};
  }
  window.mlCarrierSetMode=setMode;
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>setTimeout(refresh,250),{once:true});
  else setTimeout(refresh,250);
  window.addEventListener('load',()=>setTimeout(refresh,350),{once:true});
  const matching=$('matching');
  if(matching&&typeof MutationObserver!=='undefined'){
    const observer=new MutationObserver(()=>{if(isCarrier()&&!$('mlCarrierModeSwitch'))setTimeout(refresh,0);});
    observer.observe(matching,{childList:true,subtree:false});
  }
})();