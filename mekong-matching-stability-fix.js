(function(){
  // 2 chiều: Chủ xe chọn chuyến -> hệ thống lọc đơn phù hợp.
  // Chủ hàng chọn đơn -> hệ thống lọc xe phù hợp.
  // Chuẩn hóa ID để không bị lỗi khi Supabase trả UUID/string khác kiểu.
  function normalizeCurrentTrip(){
    try{
      if(typeof currentUserId==='undefined' || !currentUserId || typeof tripsCache==='undefined') return;
      const own=(tripsCache||[]).filter(t=>String(t.user_id)===String(currentUserId) && t.status!=="Đã hết hạn");
      if(!own.length){
        if(typeof currentTrip!=='undefined') currentTrip=null;
        if(typeof currentTripId!=='undefined') currentTripId=null;
        return;
      }
      let t=null;
      if(typeof currentTripId!=='undefined' && currentTripId!=null){
        t=own.find(x=>String(x.id)===String(currentTripId))||null;
      }
      if(!t && typeof currentTrip!=='undefined' && currentTrip){
        t=own.find(x=>String(x.id)===String(currentTrip.id))||null;
      }
      if(!t) t=own.find(x=>Number(tripAvailableCapacity(x))>0) || own[0];
      if(typeof currentTrip!=='undefined') currentTrip=t;
      if(typeof currentTripId!=='undefined') currentTripId=t.id;
      const sel=document.getElementById('matchingTripSelect');
      if(sel && String(sel.value)!==String(t.id)) sel.value=String(t.id);
    }catch(e){ console.warn('matching normalize:',e); }
  }

  // Sau mỗi lần dữ liệu tải/re-render, đảm bảo chuyến của chính chủ xe được chọn.
  const oldRenderShipmentResults=window.renderShipmentResults;
  if(typeof oldRenderShipmentResults==='function'){
    window.renderShipmentResults=function(){
      normalizeCurrentTrip();
      const r=oldRenderShipmentResults.apply(this,arguments);
      normalizeCurrentTrip();
      return r;
    };
  }

  // Khi mở màn hình ghép, tự chọn chuyến đầu tiên còn tải.
  document.addEventListener('click',function(e){
    const b0=e.target.closest?.('[onclick*="matching"]');
    const b=(b0&&/go\(\s*['"]matching['"]\s*\)/.test(b0.getAttribute('onclick')||''))?b0:null;
    if(b) setTimeout(normalizeCurrentTrip,80);
  },true);

  // Chủ hàng: chọn đơn thì không cần chuyến của chính mình.
  // Luồng này dùng renderSuitableVehicles/selectVehicleForOwner có sẵn.
  window.mekongNormalizeMatching=normalizeCurrentTrip;
})();


(function(){
  'use strict';
  if(window.__mlNoJumpMatchingFinal)return;
  window.__mlNoJumpMatchingFinal=true;
  const original=Element.prototype.scrollIntoView;
  Element.prototype.scrollIntoView=function(arg){
    const active=document.querySelector('.page.active')?.id||'';
    const role=String(window.currentRole||'');
    if(role==='carrier' && active==='matching') return;
    return original.call(this,arg);
  };
  // Chặn các click render phụ trong khu vực chọn hàng để không dựng lại UI nhiều lần.
  document.addEventListener('click',function(e){
    const active=document.querySelector('.page.active')?.id||'';
    if(String(window.currentRole||'')!=='carrier' || active!=='matching')return;
    const btn=e.target?.closest?.('#mlCarrierOrderPicker .ml-v8-next, #suitableOrdersCard .ml-v8-next');
    if(btn){ e.stopPropagation(); }
  },false);
})();