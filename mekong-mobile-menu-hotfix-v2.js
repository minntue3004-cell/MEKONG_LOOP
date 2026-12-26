(function(){
  function initMobileMenu(){
    const btn=document.getElementById('mobileMenuBtn');
    const menu=document.querySelector('.navlinks');
    if(!btn||!menu||btn.dataset.mobileHotfix==='1') return;
    btn.dataset.mobileHotfix='1';

    function closeMenu(){
      menu.classList.remove('mobileOpen');
      btn.setAttribute('aria-expanded','false');
      btn.setAttribute('aria-label','Mở menu');
      btn.textContent='☰';
    }
    function openMenu(){
      menu.classList.add('mobileOpen');
      btn.setAttribute('aria-expanded','true');
      btn.setAttribute('aria-label','Đóng menu');
      btn.textContent='×';
    }

    btn.addEventListener('click',function(e){
      e.preventDefault();
      e.stopPropagation();
      if(menu.classList.contains('mobileOpen')) closeMenu();
      else openMenu();
    },true);

    menu.addEventListener('click',function(e){
      e.stopPropagation();
      const navBtn=e.target.closest('button');
      if(navBtn){
        setTimeout(closeMenu,120);
      }
    });

    document.addEventListener('click',function(e){
      if(window.innerWidth>760) return;
      if(!menu.classList.contains('mobileOpen')) return;
      if(!menu.contains(e.target) && !btn.contains(e.target)) closeMenu();
    },true);

    window.addEventListener('resize',function(){
      if(window.innerWidth>760) closeMenu();
    },{passive:true});
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',initMobileMenu);
  else initMobileMenu();
  window.addEventListener('load',initMobileMenu);
})();