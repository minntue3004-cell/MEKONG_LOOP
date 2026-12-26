(function(){
  'use strict';
  const normRole=()=>String(window.currentRole||'').toLowerCase().trim();
  function markRoleTarget(el){
    if(!el || el.nodeType!==1) return;
    if(el.__mlRC) return; el.__mlRC=1; /* PERF: mỗi phần tử chỉ phân loại một lần (tránh đọc innerText/reflow lặp lại) */
    const text=String(el.innerText||el.textContent||'').replace(/\s+/g,' ').trim();
    const oc=String(el.getAttribute('onclick')||'');
    const target=oc.match(/go\(['"](shipment|trip)['"]\)/i)?.[1]?.toLowerCase()||'';
    if(target==='shipment' || /\bđăng\s+đơn\b/i.test(text)) el.setAttribute('data-ml-action-role','owner');
    else if(target==='trip' || /\bđăng\s+chuyến(?:\s+xe)?\b/i.test(text)) el.setAttribute('data-ml-action-role','carrier');
  }
  function syncRoleActions(){
    const role=normRole();
    if(!role) return;
    document.querySelectorAll('button,a,[role="button"],.featureTile,.feature').forEach(markRoleTarget);
    document.querySelectorAll('[data-ml-action-role]').forEach(el=>{
      const needed=el.getAttribute('data-ml-action-role');
      const hide=(needed==='owner' && role!=='owner') || (needed==='carrier' && role!=='carrier');
      el.classList.toggle('ml-role-hidden',hide);
    });
    /* Những tile trang chủ dùng onclick chung nhưng nội dung xác định rõ vai trò */
    document.querySelectorAll('.featureTile,.feature').forEach(el=>{
      const t=el.__mlTT||(el.__mlTT=String(el.innerText||'').toLowerCase());
      if(t.includes('đăng chuyến') && role!=='carrier') el.classList.add('ml-role-hidden');
      if(t.includes('đăng đơn') && role!=='owner') el.classList.add('ml-role-hidden');
    });
  }
  function bindChatClose(){
    const c=document.querySelector('#mekongAI .aiClose');
    if(!c || c.dataset.mlV17Bound) return;
    c.dataset.mlV17Bound='1';
    const close=(e)=>{e.preventDefault();e.stopImmediatePropagation();try{window.toggleMEKONGAI?.();}catch(_){} };
    /* v16: chỉ dùng onclick="toggleMEKONGAI(false)" trên nút */
  }
  function sync(){syncRoleActions();bindChatClose();}
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',sync,{once:true}); else sync();
  window.addEventListener('load',sync,{once:true});
  /* PERF: chỉ theo dõi thêm/bớt phần tử (không theo dõi class/style vì chính sync() đổi class -> tự gọi lại vô hạn) */
  const mo=new MutationObserver(()=>{clearTimeout(window.__mlV17Timer);window.__mlV17Timer=setTimeout(sync,250)});
  mo.observe(document.body,{subtree:true,childList:true});
  window.__mlV17SyncRole=sync;
})();