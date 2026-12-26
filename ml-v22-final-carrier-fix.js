(function(){
  'use strict';
  const $=id=>document.getElementById(id);
  const isCarrier=()=>String(typeof currentRole!=='undefined'?(currentRole||''):'')==='carrier';
  function sync(){
    if(!isCarrier()) return;
    // Chỉ giữ một bộ chọn chế độ ở ngay dưới phần chọn chuyến.
    $('mlCarrierModeTabs')?.style.setProperty('display','none','important');
    const sw=$('mlCarrierModeSwitch');
    if(sw){sw.style.setProperty('display','grid','important');}
    // Không cho các card legacy tự bật cùng lúc với chế độ đang chọn.
    const mode=(document.querySelector('#mlCarrierModeSwitch [data-mode][aria-pressed="true"]')||{}).dataset?.mode||'auto';
    const auto=$('mlCarrierAutoSuggestionCard'),manual=$('suitableOrdersCard');
    if(auto)auto.style.setProperty('display',mode==='auto'?'block':'none','important');
    if(manual)manual.style.setProperty('display',mode==='manual'?'block':'none','important');
  }
  document.addEventListener('click',e=>{if(e.target?.closest?.('#mlCarrierModeSwitch [data-mode]'))setTimeout(sync,20)},true);
  document.addEventListener('DOMContentLoaded',()=>setTimeout(sync,220),{once:true});
  window.addEventListener('load',()=>setTimeout(sync,350),{once:true});
  setTimeout(sync,500);
})();