(function(){
  const oldUpdate=window.updateNotificationCount;
  function mlNow(){ return Date.now(); }
  function mlFresh(n){
    if(!n) return false;
    const ts=Date.parse(n.created_at||n.updated_at||'');
    if(!ts) return true;
    return ts <= mlNow()+60000;
  }
  function mlDeletedSet(){
    try{return typeof readDeleted==='function'?readDeleted():new Set();}catch(e){return new Set();}
  }
  function mlVisible(){
    const uid=String(window.currentUserId||'');
    const deleted=mlDeletedSet();
    const out=[]; const seen=new Set();
    const all=[...(window.notificationsCache||[])];
    try{all.push(...(typeof readExpiryNotifications==='function'?readExpiryNotifications():[]));}catch(e){}
    for(const n of all){
      if(!n || (n.user_id!=null && String(n.user_id)!==uid)) continue;
      const key=String(n.notification_key||n.id||'');
      if(!key || deleted.has(key) || !mlFresh(n)) continue;
      // Same request may exist from realtime + local cache: count only once.
      const dedupe=(n.type==='vehicle'||n.type==='order'||n.type==='match'||/match-request/i.test(key))
        ? String(n.match_id||n.request_id||key).replace(/:\d{10,}$/,'') : key;
      if(seen.has(dedupe)) continue;
      seen.add(dedupe); out.push(n);
    }
    return out;
  }
  function finalBadge(){
    const count=mlVisible().length;
    ['notificationCount','homeNotifCount'].forEach(id=>{
      const el=document.getElementById(id); if(!el)return;
      el.textContent=String(count);
      el.style.display=count>0?'inline-grid':'none';
      el.setAttribute('aria-label',count?`Có ${count} thông báo mới`:'Không có thông báo mới');
      el.title=count?`Có ${count} thông báo mới`:'Không có thông báo mới';
    });
    try{ if(typeof window.mlOnNotifications==='function') window.mlOnNotifications(mlVisible()); }catch(e){}
    return count;
  }
  window.__mlFinalNotificationBadge=finalBadge;
  window.updateNotificationCount=function(){
    try{ if(typeof oldUpdate==='function') oldUpdate(); }catch(e){}
    setTimeout(finalBadge,0);
    return finalBadge();
  };
  const oldRender=window.renderAutoNotifications;
  if(typeof oldRender==='function'){
    window.renderAutoNotifications=function(){
      const r=oldRender.apply(this,arguments);
      setTimeout(finalBadge,0); return r;
    };
  }
  // Keep the badge correct after deleting one/all notifications, without reloading the app.
  const oldDel=window.deleteDashboardNotification;
  if(typeof oldDel==='function'){
    window.deleteDashboardNotification=async function(){
      const r=await oldDel.apply(this,arguments); setTimeout(finalBadge,0); return r;
    };
  }
  const oldDelAll=window.deleteAllDashboardNotifications;
  if(typeof oldDelAll==='function'){
    window.deleteAllDashboardNotifications=async function(){
      const r=await oldDelAll.apply(this,arguments); setTimeout(finalBadge,0); return r;
    };
  }
  document.addEventListener('DOMContentLoaded',()=>setTimeout(finalBadge,300));
  window.addEventListener('load',()=>setTimeout(finalBadge,300));
  setInterval(()=>{ if(document.visibilityState!=='hidden') finalBadge(); },15000);
})();