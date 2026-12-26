(function(){
  // Quy tắc cuối: cho phép điểm xuất phát và điểm đến cùng tỉnh/thành,
  // cùng phường/xã cũng được. Địa chỉ cụ thể mới phân biệt hai điểm giao nhận.
  window.ML_ALLOW_SAME_ROUTE=true;
  window.validateOwnerRoute=function(){
    ['sOriginCity','sDestCity','sOriginWard','sDestWard'].forEach(function(id){
      var e=document.getElementById(id); if(e)e.setCustomValidity('');
    });
    return true;
  };
  window.validateTripRoute=function(){
    var h=document.getElementById('tripRouteHint');
    if(h)h.innerHTML='<span style="color:#087a4d">✓ Tuyến hợp lệ · có thể chọn cùng tỉnh/thành hoặc cùng phường/xã.</span>';
    return true;
  };
  window.validateRoutePair=function(originId,destId){
    var b=document.getElementById(destId); if(b)b.setCustomValidity('');
    return true;
  };
  window.syncEditRouteCities=function(){
    var d=document.getElementById('eDest');
    if(!d)return;
    Array.from(d.options).forEach(function(o){o.disabled=false;});
    if(d.value && typeof updateWards==='function')updateWards('eDest','eDestWard');
  };
})();