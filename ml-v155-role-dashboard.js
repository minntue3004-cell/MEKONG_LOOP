(function(){
  /* Chữ từng thẻ theo vai trò. [tiêu đề, mô tả] */
  var T={
    owner:{
      dashboardActionCard:['Việc cần xử lý','Các việc cần bạn làm tiếp với đơn hàng của mình.'],
      dashboardMatchesCard:['🤝 Chuyến xe đã kết nối','Các chuyến xe đã được ghép với đơn hàng của bạn.'],
      dashboardHistoryCard:['🕒 Lịch sử đơn hàng','Theo dõi từ lúc đăng đơn đến khi nhận hàng xong.'],
      dashboardReviewsCard:['⭐ Đánh giá nhà vận tải','Đánh giá chuyến xe sau khi giao hàng.'],
      dashboardDeliveryCard:['🚚 Theo dõi hàng của tôi','Xem tiến độ vận chuyển và ảnh xác nhận nhận hàng.'],
      dashboardChatCard:['💬 Trao đổi với nhà vận tải','Nhắn tin sau khi hai bên đã xác nhận ghép.']
    },
    carrier:{
      dashboardActionCard:['Việc cần xử lý','Các việc cần bạn làm tiếp với chuyến xe của mình.'],
      dashboardMatchesCard:['🤝 Đơn hàng đã kết nối','Các đơn hàng đã được ghép vào chuyến xe của bạn.'],
      dashboardHistoryCard:['🕒 Lịch sử chuyến xe','Theo dõi từ lúc đăng chuyến đến khi hoàn tất.'],
      dashboardReviewsCard:['⭐ Đánh giá chủ hàng','Đánh giá chủ hàng sau khi giao hàng.'],
      dashboardDeliveryCard:['🚚 Cập nhật hành trình chuyến xe','Cập nhật từng bước nhận – giao hàng và gửi ảnh làm bằng chứng.'],
      dashboardChatCard:['💬 Trao đổi với chủ hàng','Nhắn tin sau khi hai bên đã xác nhận ghép.']
    }
  };
  var SUB={owner:{dashboardMatchesCard:'Xem chuyến xe đã ghép',dashboardHistoryCard:'Xem lịch sử các đơn hàng',dashboardReviewsCard:'Đánh giá nhà vận tải',dashboardDeliveryCard:'Theo dõi hàng đang vận chuyển',dashboardChatCard:'Nhắn với nhà vận tải'},
           carrier:{dashboardMatchesCard:'Xem đơn hàng đã ghép',dashboardHistoryCard:'Xem lịch sử các chuyến xe',dashboardReviewsCard:'Đánh giá chủ hàng',dashboardDeliveryCard:'Cập nhật hành trình giao nhận',dashboardChatCard:'Nhắn với chủ hàng'}};
  function role(){try{return (0,eval)('currentRole')}catch(_){return ''}}
  function apply(){
    var r=role(); if(r!=='owner'&&r!=='carrier')return;
    var t=T[r];
    Object.keys(t).forEach(function(id){
      var card=document.getElementById(id); if(!card)return;
      var head=card.querySelector(':scope > .resultHead'); if(!head)return;
      var lab=head.querySelector('.ml-compact-label'), sub=head.querySelector('.ml-compact-sub');
      if(lab){ /* thẻ đã thu gọn: nhãn + mô tả ngắn */
        lab.textContent=t[id][0]; if(sub)sub.textContent=(SUB[r]&&SUB[r][id])||t[id][1];
      }else{
        var h=head.querySelector('h3'),p=head.querySelector('p');
        if(h&&h.id!=='dashboardActionTitle')h.textContent=t[id][0];
        if(p&&p.id!=='dashboardActionText')p.textContent=t[id][1];
      }
    });
    /* Bảng "Kết nối": đổi tiêu đề cột cho đúng vai trò */
    var th=document.querySelectorAll('#dashboardMatchesCard thead th');
    if(th.length>=2){ th[0].textContent=(r==='owner')?'Đơn của tôi':'Đơn hàng'; th[1].textContent=(r==='owner')?'Chuyến xe':'Chuyến của tôi'; }
    /* Nút hành động chính theo vai trò */
    var btn=document.getElementById('dashboardActionBtn');
    if(btn){ btn.textContent=(r==='owner')?'+ Đăng đơn':'+ Đăng chuyến'; btn.setAttribute('onclick',"go('"+(r==='owner'?'shipment':'trip')+"')"); }
    /* Nút cập nhật vị trí xe chỉ dành cho nhà vận tải */
    document.querySelectorAll('#dashboardDeliveryCard .resultHead button').forEach(function(bt){
      if(/vị trí xe/i.test(bt.textContent||''))bt.style.display=(r==='carrier')?'':'none';
    });
    /* Thẻ thống kê */
    var lab=document.getElementById('dashTripsLabel'); if(lab&&r==='carrier')lab.textContent='Chuyến xe của tôi';
  }
  var oldApply=window.applyRoleUI;
  if(typeof oldApply==='function'){
    window.applyRoleUI=function(){var x=oldApply.apply(this,arguments);setTimeout(apply,0);return x};
  }
  var oldRender=window.renderDashboardTable;
  if(typeof oldRender==='function'){
    window.renderDashboardTable=function(){var x=oldRender.apply(this,arguments);setTimeout(apply,0);return x};
  }
  var oldGo=window.go;
  if(typeof oldGo==='function'){
    window.go=async function(id){var x=await oldGo.apply(this,arguments);if(id==='dashboard'){setTimeout(apply,100);setTimeout(apply,900)}return x};
  }
  setInterval(function(){if(document.visibilityState==='hidden')return;var d=document.getElementById('dashboard');if(d&&d.classList.contains('active'))apply()},10000);
  window.mlRoleDashboard={apply:apply};
})();