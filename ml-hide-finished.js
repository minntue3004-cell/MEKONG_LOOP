// MEKONG LOOP v15.8: đơn hoàn tất tự ẩn khỏi khu theo dõi -->
(function(){
  'use strict';
  if(window.__mlHideFinished)return; window.__mlHideFinished=true;

  /* Quy tắc "xong việc" cho từng vai trò (chỉ áp dụng cho đơn đã ở bước Hoàn tất):
     - Chủ hàng : đã đánh giá nhà vận tải  -> thẻ tự biến mất
     - Nhà vận tải: hệ thống đã giải ngân tiền (payment = released) -> thẻ tự biến mất
     Dữ liệu không bị xóa; vẫn xem được ở Lịch sử. */
  window.mlIsFinishedForMe=function(m){
    try{
      if(!m)return false;
      if(latestDeliveryUpdate(m.id)?.status!=='Hoàn tất')return false;
      if(currentRole==='owner'){
        return !!getRatings()[`${String(m.id)}_${String(currentUserId||'')}_owner_to_carrier`];
      }
      if(currentRole==='carrier'){
        const p=typeof getPaymentForMatch==='function'?getPaymentForMatch(m.id):null;
        return !!p&&String(p.status)==='released';
      }
    }catch(e){}
    return false;
  };

  /* Các màn có thể đã vẽ trước khi hàm trên tồn tại -> vẽ lại một lần */
  setTimeout(function(){
    try{renderDeliveryTracking();}catch(e){}
    try{window.renderAutoNotifications&&window.renderAutoNotifications();}catch(e){}
    try{renderReviews();}catch(e){}
  },600);
})();