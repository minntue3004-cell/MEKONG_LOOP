(function(){
  // Sửa triệt để ô Phường/Xã: dùng trực tiếp VN_LOCATION_DATA + fallback,
  // không dùng window.VN_LOCATION_DATA vì biến let/const không tự gắn vào window.
  const PAIRS=[
    ['tOriginCity','tOriginWard'],['tDestCity','tDestWard'],
    ['sOriginCity','sOriginWard'],['sDestCity','sDestWard']
  ];
  function getData(){
    const data=(typeof VN_LOCATION_DATA!=='undefined' && VN_LOCATION_DATA) ? VN_LOCATION_DATA : {};
    const fallback=(typeof VN_LOCATION_FALLBACK!=='undefined' && VN_LOCATION_FALLBACK) ? VN_LOCATION_FALLBACK : {};
    const merged={...fallback};
    Object.keys(data).forEach(k=>{ if(Array.isArray(data[k]) && data[k].length) merged[k]=data[k]; });
    return merged;
  }
  function fill(cityId,wardId,keepValue){
    const city=document.getElementById(cityId), ward=document.getElementById(wardId);
    if(!city||!ward)return;
    const data=getData();
    const key=String(city.value||'TP. Hồ Chí Minh').trim();
    let arr=Array.isArray(data[key])?data[key]:[];
    arr=[...new Set(arr.map(x=>String(x||'').trim()).filter(Boolean))];
    const old=keepValue!==undefined ? String(keepValue||'') : String(ward.value||'');
    ward.disabled=false;
    ward.removeAttribute('disabled');
    ward.innerHTML='<option value="">-- Chọn phường/xã --</option>'+arr.map(x=>'<option value="'+esc(x)+'">'+esc(x)+'</option>').join('');
    if(old && arr.includes(old)) ward.value=old;
    ward.title=arr.length?'Chọn phường/xã':'Chưa có dữ liệu phường/xã';
  }
  function fix(){
    const data=getData();
    // TP.HCM là điểm xuất phát cố định như yêu cầu.
    ['tOriginCity','sOriginCity'].forEach(id=>{
      const el=document.getElementById(id);
      if(el){el.innerHTML='<option value="TP. Hồ Chí Minh" selected>TP. Hồ Chí Minh</option>';el.value='TP. Hồ Chí Minh';el.disabled=true;}
    });
    PAIRS.forEach(([cityId,wardId])=>fill(cityId,wardId));
    // Điểm đến vẫn được chọn bình thường.
    ['tDestCity','sDestCity'].forEach(id=>{
      const el=document.getElementById(id); if(!el)return;
      el.disabled=false;
      if(![...el.options].some(o=>o.value)){
        el.innerHTML='<option value="">-- Chọn tỉnh/thành --</option>'+Object.keys(data).map(x=>'<option value="'+esc(x)+'">'+esc(x)+'</option>').join('');
      }
    });
    // Sau khi bổ sung thành phố, nạp lại phường/xã điểm đến.
    fill('tDestCity','tDestWard');
    fill('sDestCity','sDestWard');
    if(typeof syncTripDestinationCities==='function')syncTripDestinationCities();
    if(typeof syncOwnerDestinationCities==='function')syncOwnerDestinationCities();
  }
  window.__mlRefreshWardSelects=fix;
  document.addEventListener('DOMContentLoaded',()=>{fix();setTimeout(fix,300);setTimeout(fix,1000);});
  window.addEventListener('load',()=>{fix();setTimeout(fix,500);});
})();