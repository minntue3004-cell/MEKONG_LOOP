(function(){
  'use strict';
  const $=id=>document.getElementById(id);

  function setOwnerStep2View(active){
    const card=$('suitableVehiclesCard');
    if(!card)return;
    const hint=$('ownerMatchHint');
    const select=$('ownerShipmentSelect');
    const resultCount=$('vehicleResultCount');
    const formgrid = select ? select.closest('.formgrid') : null;
    const resetBtn = card.querySelector('.resultHead button');

    if(active){
      card.classList.add('ml-owner-step2-clean');
      if(hint) hint.style.display='none';
      if(formgrid) formgrid.style.display='none';
      if(resetBtn) resetBtn.style.display='none';
      // Chỉ giữ thông báo kết quả, không lặp lại "Bước 2/3".
      if(resultCount){
        const current=String(resultCount.textContent||'');
        if(current.includes('Tìm thấy ')){
          resultCount.textContent=current.replace(/^Bước 2\/3 ·\s*/,'');
        }else if(current.includes('Chưa có xe phù hợp')){
          resultCount.textContent=current.replace(/^Bước 2\/3 ·\s*/,'');
        }else if(current.includes('Đang tải')){
          resultCount.textContent='Đang tìm xe phù hợp…';
        }
      }
    }else{
      card.classList.remove('ml-owner-step2-clean');
      if(hint) hint.style.display='';
      if(formgrid) formgrid.style.display='';
      if(resetBtn) resetBtn.style.display='';
      if(resultCount && !resultCount.textContent.trim())
        resultCount.textContent='Chọn một đơn để bắt đầu';
    }
  }

  function scrollToVehicleResults(){
    const target=$('suitableVehiclesResults');
    if(target){
      const table=target.closest('table') || target;
      setTimeout(()=>table.scrollIntoView({behavior:'smooth',block:'center'}),80);
    }
  }

  // Ghi đè bước "Xong" cuối cùng: chỉ mở kết quả xe rồi cuộn thẳng xuống bảng.
  window.mlFinalFinishOwnerSelection=async function(){
    const role=String(typeof currentRole!=='undefined'?currentRole:'');
    if(role!=='owner')return;

    const cache=Array.isArray(window.shipmentsCache)
      ? window.shipmentsCache
      : (typeof shipmentsCache!=='undefined' ? shipmentsCache : []);
    const ids=Array.isArray(window.ownerSelectedShipmentIds)
      ? window.ownerSelectedShipmentIds.map(String) : [];
    const chosen=cache.filter(s=>ids.includes(String(s.id)));

    if(!chosen.length){
      alert('Vui lòng tick ít nhất một đơn hàng trước khi sang bước tiếp theo.');
      return;
    }

    const full=chosen.some(s=>s.order_type==='Đơn hàng nguyên chuyến'||s.allow_merge===false);
    if(full&&chosen.length>1){
      alert('Đơn nguyên chuyến phải được chọn riêng, không ghép chung với đơn khác.');
      return;
    }

    const card=$('suitableVehiclesCard');
    if(card)card.classList.remove('ml-owner-hide');
    setOwnerStep2View(true);

    const count=$('vehicleResultCount');
    if(count)count.textContent='Đang tìm xe phù hợp…';

    try{
      if(typeof window.mlRenderOwnerVehiclesSafe==='function'){
        await window.mlRenderOwnerVehiclesSafe();
      }else if(typeof renderOwnerMultiVehicles==='function'){
        await renderOwnerMultiVehicles();
      }else if(typeof renderSuitableVehicles==='function'){
        await renderSuitableVehicles();
      }else{
        throw new Error('Không tìm thấy hàm tìm xe phù hợp.');
      }

      // Chuẩn hóa dòng kết quả, không hiện "Bước 2/3".
      if(count){
        const text=String(count.textContent||'');
        count.textContent=text.replace(/^Bước 2\/3 ·\s*/,'');
      }
      scrollToVehicleResults();
    }catch(err){
      console.error('Owner step 2:',err);
      if(count)count.textContent='Không thể tải danh sách xe';
      scrollToVehicleResults();
    }
  };

  // Khi reset, đưa giao diện về bước chọn đơn ban đầu.
  const oldReset=window.resetVehicleSearch;
  window.resetVehicleSearch=function(){
    setOwnerStep2View(false);
    if(typeof oldReset==='function')return oldReset.apply(this,arguments);
  };

  // Nếu hàm render xe được gọi lại sau khi đã vào bước 2, vẫn giữ giao diện gọn.
  const oldSafe=window.mlRenderOwnerVehiclesSafe;
  if(typeof oldSafe==='function'){
    window.mlRenderOwnerVehiclesSafe=async function(){
      const r=await oldSafe.apply(this,arguments);
      if(String(typeof currentRole!=='undefined'?currentRole:'')==='owner'){
        const ids=Array.isArray(window.ownerSelectedShipmentIds)?window.ownerSelectedShipmentIds:[];
        if(ids.length)setOwnerStep2View(true);
      }
      return r;
    };
  }
})();


