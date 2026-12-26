(function(){
  'use strict';
  const $=id=>document.getElementById(id);
  const carrier=()=>String(typeof currentRole!=='undefined'?(currentRole||''):'')==='carrier';

  function cleanCarrierUI(){
    if(!carrier()){
      document.body.classList.remove('ml-v10-carrier-clean','ml-v10-show-plan');
      return;
    }
    document.body.classList.add('ml-v10-carrier-clean');

    /* Xóa các dấu vết trực quan của luồng Chủ hàng nếu còn được legacy code tạo ra. */
    ['mlOwnerOrderPicker','ownerMatchHint'].forEach(id=>{
      const el=$(id);
      if(el && el.closest('#matching')) el.style.display='none';
    });

    /* Không để bảng cũ tự hiện lại. */
    const oldTable=$('shipmentResults');
    if(oldTable){
      const card=oldTable.closest('#suitableOrdersCard');
      if(card) oldTable.closest('table')?.style.setProperty('display','none','important');
    }

    /* Tiêu đề đúng vai trò Chủ xe. */
    const title=$('matchingTitle'), sub=$('matchingSubtitle');
    if(title) title.textContent='📦 Tìm hàng phù hợp';
    if(sub) sub.textContent='Chọn chuyến xe của bạn, xem hàng hệ thống đề xuất rồi chọn thủ công nếu cần.';

    /* Chỉ giữ nút Đăng chuyến xe ở panel đầu; không thêm nút Đăng đơn của Chủ hàng. */
    const panel=$('carrierMatchingPanel');
    if(panel){
      panel.style.display='block';
      const btn=panel.querySelector('button[onclick*="go(\'trip\')"]');
      if(btn) btn.style.display='';
    }

    /* Ẩn các nút/label lọc xe thuộc Chủ hàng nếu legacy render sinh ra. */
    document.querySelectorAll('#matching label[for="vehicleSort"], #matching #vehicleSort').forEach(el=>el.style.display='none');
  }

  function resetPlan(){ document.body.classList.remove('ml-v10-show-plan'); }

  /* Sau khi chọn chuyến: quay về 2 tầng Đề xuất -> Thủ công. */
  const oldSelect=window.selectMatchingTrip;
  if(!window.__mlV10SelectWrapped){
    window.__mlV10SelectWrapped=true;
    window.selectMatchingTrip=function(id){
      resetPlan();
      const r=typeof oldSelect==='function'?oldSelect.apply(this,arguments):undefined;
      setTimeout(cleanCarrierUI,60);
      return r;
    };
  }

  /* Khi chủ xe hoàn tất chọn thủ công mới mở phương án ghép. */
  const oldFinish=window.mlCarrierFinishSelection;
  if(!window.__mlV10FinishWrapped){
    window.__mlV10FinishWrapped=true;
    window.mlCarrierFinishSelection=function(){
      if(!carrier()) return typeof oldFinish==='function'?oldFinish.apply(this,arguments):undefined;
      const before=document.body.classList.contains('ml-v10-show-plan');
      const r=typeof oldFinish==='function'?oldFinish.apply(this,arguments):undefined;
      setTimeout(()=>{
        const plan=$('mergeSuggestionCard');
        if(plan && plan.style.display!=='none') document.body.classList.add('ml-v10-show-plan');
        else if(!before) document.body.classList.remove('ml-v10-show-plan');
        cleanCarrierUI();
      },80);
      return r;
    };
  }

  function init(){setTimeout(cleanCarrierUI,80);}
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',init,{once:true}); else init();
  window.addEventListener('load',()=>setTimeout(cleanCarrierUI,180),{once:true});
  const obs=null; /* performance: carrier cleanup uses explicit hooks */
})();