(function(){
  const SECONDARY_IDS=[
    ['dashboardHistoryCard','🕒 Lịch sử giao dịch','Xem khi cần kiểm tra các giao dịch trước đây'],
    ['dashboardReviewsCard','⭐ Đánh giá','Xem đánh giá và phản hồi sau giao hàng'],
    ['dashboardDeliveryCard','🚚 Cập nhật trạng thái đơn hàng','Mở khi cần cập nhật trạng thái đơn hàng'],
    ['dashboardChatCard','💬 Trao đổi','Chỉ mở khi cần nhắn với đối tác'],
    ['dashboardPaymentCard','💳 Thanh toán','Mở khi cần kiểm tra minh chứng hoặc trạng thái thanh toán'],
    ['dashboardMatchesCard','🤝 Kết nối','Mở để xem các yêu cầu ghép chi tiết']
  ];

  function prepareCard(card,id,label,sub){
    if(!card || card.dataset.mlCompactReady==='1') return;
    card.dataset.mlCompactReady='1';
    card.classList.add('ml-compact-section','ml-collapsed');
    const head=card.querySelector(':scope > .resultHead');
    if(head){
      const title=head.querySelector('h3,h4,b,strong');
      if(title){
        title.innerHTML='<span class="ml-compact-label">'+label+'</span><span class="ml-compact-sub">'+sub+'</span>';
      }
      head.addEventListener('click',function(e){
        if(e.target.closest('button,a,input,select,textarea')) return;
        card.classList.toggle('ml-collapsed');
        card.classList.toggle('ml-open');
        if(card.classList.contains('ml-open')){
          // Chỉ render nội dung nặng khi người dùng thực sự mở.
          try{
            if(id==='dashboardChatCard' && typeof renderChat==='function') renderChat();
            if(id==='dashboardDeliveryCard' && typeof renderDeliveryTracking==='function') renderDeliveryTracking();
            if(id==='dashboardPaymentCard' && typeof renderPayments==='function') renderPayments();
          }catch(err){console.warn('MEKONG compact section:',err)}
        }
      });
    }else{
      const title=document.createElement('div');
      title.className='resultHead';
      title.innerHTML='<div><span class="ml-compact-label">'+label+'</span><span class="ml-compact-sub">'+sub+'</span></div>';
      title.addEventListener('click',()=>{card.classList.toggle('ml-collapsed');card.classList.toggle('ml-open')});
      card.insertBefore(title,card.firstChild);
    }
  }

  function prepare(){
    if(!document.getElementById('dashboard')) return;
    SECONDARY_IDS.forEach(([id,label,sub])=>prepareCard(document.getElementById(id),id,label,sub));
  }

  function collapseSecondary(){
    SECONDARY_IDS.forEach(([id])=>{
      const el=document.getElementById(id);
      if(el && el.dataset.mlCompactReady==='1'){
        el.classList.add('ml-collapsed');
        el.classList.remove('ml-open');
      }
    });
  }

  document.addEventListener('DOMContentLoaded',()=>{prepare();setTimeout(prepare,500)});
  window.addEventListener('load',prepare);
  window.__mlPrepareDashboardCompact=prepare;
  window.__mlCollapseDashboardSecondary=collapseSecondary;
})();

(function(){
  // Chỉ giữ một vòng polling dự phòng 60 giây; realtime là kênh chính.
  try{ if(window.__mlNotificationPolling) clearInterval(window.__mlNotificationPolling); }catch(e){}
  window.__mlNotificationPolling=setInterval(function(){
    if(!currentUserId || document.visibilityState==='hidden') return;
    const active=document.querySelector('.page.active')?.id||'';
    if(['dashboard','matching','detail','confirm'].includes(active)) loadAllData().catch(()=>{});
  },60000);
})();

(function(){
  function bindLazy(id,fn){
    const el=document.getElementById(id); if(!el || el.dataset.mlLazyBound==='1') return;
    el.dataset.mlLazyBound='1';
    el.addEventListener('click',function(e){
      if(e.target.closest('button,a,input,select,textarea')) return;
      if(!el.classList.contains('ml-open')) return;
      setTimeout(()=>{try{fn()}catch(err){console.warn('Lazy dashboard:',err)}},0);
    },true);
  }
  function bind(){
    bindLazy('dashboardHistoryCard',()=>renderHistory&&renderHistory());
    bindLazy('dashboardReviewsCard',()=>renderReviews&&renderReviews());
    bindLazy('dashboardDeliveryCard',()=>renderDeliveryTracking&&renderDeliveryTracking());
    bindLazy('dashboardChatCard',()=>renderChat&&renderChat());
    bindLazy('dashboardPaymentCard',()=>renderPayments&&renderPayments());
    bindLazy('dashboardMatchesCard',()=>renderDashboardTable&&renderDashboardTable());
  }
  document.addEventListener('DOMContentLoaded',bind); window.addEventListener('load',bind); setTimeout(bind,800);
})();