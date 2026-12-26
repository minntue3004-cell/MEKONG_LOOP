(function(){
  function addHomeMenu(){
    const side=document.querySelector('.homeSide');
    if(!side || side.dataset.mobileMenuReady==='1') return;
    side.dataset.mobileMenuReady='1';
    const title=side.querySelector('.sideTitle');
    if(title) title.addEventListener('click',()=>side.classList.toggle('mobile-menu-open'));
    side.querySelectorAll('.sideItem').forEach(btn=>btn.addEventListener('click',()=>{
      if(window.innerWidth<=760) side.classList.remove('mobile-menu-open');
    }));
  }
  function addHomeRight(){
    document.querySelectorAll('.homeRight > div').forEach(panel=>{
      if(panel.dataset.mobileReady==='1') return;
      const title=panel.querySelector('.homePanelTitle');
      if(!title) return;
      panel.dataset.mobileReady='1'; panel.classList.add('homePanel','mobile-collapsed');
      title.onclick=function(){
        panel.classList.toggle('mobile-collapsed');
        panel.classList.toggle('mobile-open');
      };
    });
  }
  function addDashboard(){
    document.querySelectorAll('#dashboard > .card').forEach(card=>{
      if(card.dataset.mobileReady==='1') return;
      const head=card.querySelector(':scope > .resultHead');
      if(!head) return;
      card.dataset.mobileReady='1'; card.classList.add('mobileAccordionCard','mobile-collapsed');
      head.addEventListener('click',function(e){
        if(e.target.closest('button,a,input,select')) return;
        card.classList.toggle('mobile-collapsed'); card.classList.toggle('mobile-open');
      });
    });
  }
  function addForms(){
    [['#shipment','.card','📦 Nội dung đăng nhu cầu vận chuyển'],['#trip','.card','🚛 Nội dung đăng chuyến xe'],['#profile','.card','👤 Thông tin hồ sơ']].forEach(([secSel,cardSel,label])=>{
      const sec=document.querySelector(secSel); const card=sec?.querySelector(':scope > .card');
      if(!card || card.dataset.mobileFormReady==='1') return;
      card.dataset.mobileFormReady='1'; card.classList.add('mobileFormCard','mobile-collapsed');
      const title=document.createElement('div'); title.className='mobileFormTitle'; title.textContent=label;
      card.insertBefore(title,card.firstChild);
      title.addEventListener('click',()=>{card.classList.toggle('mobile-collapsed');card.classList.toggle('mobile-open')});
    });
  }
  function addMatching(){
    const ids=['.carrierMatchingPanel','.suitableOrdersCard','.suitableVehiclesCard','.carrierOptimalCard','.autoMatchCard'];
    ids.forEach(sel=>document.querySelectorAll('#matching '+sel).forEach(card=>{
      if(card.dataset.mobileMatchReady==='1') return;
      card.dataset.mobileMatchReady='1'; card.classList.add('mobileMatchCard','mobile-collapsed');
      const title=document.createElement('div'); title.className='mobileSectionTitle';
      const src=card.querySelector('h3,h4,.resultHead b,.resultHead strong');
      title.textContent=(src?.textContent||'Nội dung phù hợp').trim();
      card.insertBefore(title,card.firstChild);
      title.addEventListener('click',()=>{card.classList.toggle('mobile-collapsed');card.classList.toggle('mobile-open')});
    }));
  }
  function sync(){
    addHomeMenu(); addHomeRight(); addDashboard(); addForms(); addMatching();
    // Khi chuyển sang desktop, mở lại toàn bộ để không ảnh hưởng giao diện lớn.
    if(window.innerWidth>760){
      document.querySelectorAll('.mobileAccordionCard,.mobileFormCard,.mobileMatchCard').forEach(x=>{x.classList.remove('mobile-collapsed');x.classList.add('mobile-open')});
      document.querySelectorAll('.homePanel').forEach(x=>{x.classList.remove('mobile-collapsed');x.classList.add('mobile-open')});
    }
  }
  document.addEventListener('DOMContentLoaded',sync);
  window.addEventListener('resize',sync);
  window.addEventListener('load',sync);
  window.__mlMobileAccordionSync=sync;
})();
