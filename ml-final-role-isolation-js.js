(function(){
  'use strict';
  if(window.__mlFinalRoleIsolation) return;
  window.__mlFinalRoleIsolation=true;

  const roleNow=()=>{
    try{
      const r=typeof currentRole!=='undefined'?currentRole:window.currentRole;
      return String(r||'').toLowerCase();
    }catch(e){return String(window.currentRole||'').toLowerCase();}
  };

  function apply(){
    const r=roleNow();
    const body=document.body;
    if(!body)return;
    body.classList.toggle('ml-final-carrier',r==='carrier');
    body.classList.toggle('ml-final-owner',r==='owner');

    /* Hard isolation: old owner renderers may have inserted their card into
       suitableVehiclesCard. Remove it from the carrier DOM entirely. */
    if(r==='carrier'){
      ['mlOwnerOrderPicker','mlOwnerFinalWorkspace','mlFinalOwnerPicker','ownerMatchHint','mlOwnerMultiVehicleResults'].forEach(id=>document.getElementById(id)?.remove());
    }
    if(r==='owner'){
      ['mlCarrierAutoSuggestionCard','mlCarrierOrderPicker','mlCarrierFinalCard','mlCarrierModeSwitch','mlCarrierModeTabs','mlCarrierModeHint'].forEach(id=>document.getElementById(id)?.remove());
    }
  }

  /* Prevent legacy owner functions from recreating the owner workspace for a carrier. */
  function guardOwnerFunction(name){
    const fn=window[name];
    if(typeof fn!=='function'||fn.__mlFinalRoleGuard)return;
    const wrapped=function(){
      if(roleNow()!=='owner'){apply();return undefined;}
      return fn.apply(this,arguments);
    };
    wrapped.__mlFinalRoleGuard=true;
    window[name]=wrapped;
  }

  function installGuards(){
    ['renderOwnerOrders','renderOwnerMultiPicker','renderOwnerMarketplaceClean','renderOwnerMultiVehicles'].forEach(guardOwnerFunction);
    apply();
  }

  /* Re-apply only after DOM mutations that can recreate legacy cards. This
     observer does not rerender the page and does not scroll, so it is safe for
     the manual selection area. */
  const obs=new MutationObserver(()=>{
    const r=roleNow();
    if(r==='carrier'){
      const ids=['mlOwnerOrderPicker','mlOwnerFinalWorkspace','mlFinalOwnerPicker','ownerMatchHint','mlOwnerMultiVehicleResults'];
      for(const id of ids){const el=document.getElementById(id);if(el)el.remove();}
    }
  });

  const oldGo=window.go;
  if(typeof oldGo==='function'&&!window.__mlFinalRoleGoWrapped){
    window.__mlFinalRoleGoWrapped=true;
    window.go=function(page){
      const result=oldGo.apply(this,arguments);
      if(page==='matching')setTimeout(()=>{installGuards();},0);
      else setTimeout(apply,0);
      return result;
    };
  }

  function boot(){
    installGuards();
    const host=document.getElementById('matching');
    if(host&&!host.__mlRoleObserver){
      host.__mlRoleObserver=true;
      obs.observe(host,{childList:true,subtree:true});
    }
  }

  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>setTimeout(boot,120),{once:true});
  else setTimeout(boot,120);
  window.addEventListener('load',()=>setTimeout(boot,180),{once:true});
})();