(function(){
  'use strict';
  function isOwner(){return String(typeof currentRole!=='undefined'?currentRole:'')==='owner';}
  function shipmentList(){
    const cache=Array.isArray(window.shipmentsCache)?window.shipmentsCache:(typeof shipmentsCache!=='undefined'?shipmentsCache:[]);
    let ids=Array.isArray(window.ownerSelectedShipmentIds)?window.ownerSelectedShipmentIds.map(String):[];
    if(!ids.length && typeof ownerSelectedShipmentId!=='undefined' && ownerSelectedShipmentId) ids=[String(ownerSelectedShipmentId)];
    return cache.filter(s=>ids.includes(String(s.id)));
  }
  function tripById(id){
    const cache=Array.isArray(window.tripsCache)?window.tripsCache:(typeof tripsCache!=='undefined'?tripsCache:[]);
    return cache.find(t=>String(t.id)===String(id));
  }
  function chooseOwnerVehicle(id){
    if(!isOwner()){
      if(typeof selectVehicleFromList==='function') return selectVehicleFromList(id);
      if(typeof selectMatchingTrip==='function') return selectMatchingTrip(id);
      return;
    }
    const orders=shipmentList();
    const trip=tripById(id);
    if(!orders.length){
      alert('Vui lòng tick ít nhất một đơn hàng trước khi chọn xe.');
      return;
    }
    if(!trip){
      alert('Không tìm thấy chuyến xe đã chọn. Vui lòng tải lại danh sách xe.');
      return;
    }
    const total=orders.reduce((sum,s)=>sum+Number(s.weight||0),0);
    const remain=typeof tripAvailableCapacity==='function'
      ? Number(tripAvailableCapacity(trip)||0)
      : Math.max(0,Number(trip.capacity||0)-Number(trip.loaded||0)-Number(trip.matched_weight||0));
    if(total>remain+1e-9){
      alert(`Tổng ${total} tấn vượt công suất còn trống ${remain} tấn của xe.`);
      return;
    }
    const bad=orders.map(s=>({s,c:(typeof getShipmentCompatibility==='function'?getShipmentCompatibility(s,trip):{ok:true})}))
      .find(x=>!x.c?.ok);
    if(bad){
      alert(`Đơn ${bad.s.order_code||bad.s.id} chưa phù hợp với xe: ${bad.c?.reason||'Không đủ điều kiện ghép'}.`);
      return;
    }
    // Đồng bộ cả bộ nhớ chọn nhiều đơn lẫn biến chọn đơn cũ để mọi luồng legacy dùng cùng một trạng thái.
    window.ownerSelectedShipmentIds=orders.map(s=>String(s.id));
    if(typeof ownerSelectedShipmentId!=='undefined') ownerSelectedShipmentId=String(orders[0].id);
    if(typeof window.ownerSelectedShipmentId!=='undefined') window.ownerSelectedShipmentId=String(orders[0].id);
    selected={};
    orders.forEach(s=>{selected[String(s.id)]=Number(s.weight||0);});
    currentTripId=trip.id;
    currentTrip=trip;
    if(typeof showSelectedDetail==='function'){
      showSelectedDetail();
    }else if(typeof go==='function'){
      go('detail');
    }
  }
  // Các renderer cũ/v23 đang dùng tên khác nhau; tất cả được trỏ về cùng một hàm an toàn.
  window.selectVehicleForOwner=chooseOwnerVehicle;
  window.mlSelectOwnerMultiVehicle=chooseOwnerVehicle;
  window.mlSelectOwnerMultiVehicleSafe=chooseOwnerVehicle;
})();