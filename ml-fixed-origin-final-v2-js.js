(function(){
  const HCM='TP. Hồ Chí Minh';
  function setFixedOrigin(id){
    const el=document.getElementById(id); if(!el)return;
    const old=el.value;
    el.innerHTML='<option value="'+HCM+'" selected>'+HCM+'</option>';
    el.value=HCM;
    el.disabled=true;
    el.removeAttribute('required');
    el.setAttribute('aria-label','Điểm xuất phát cố định TP. Hồ Chí Minh');
  }
  function cleanDestination(id){
    const el=document.getElementById(id); if(!el)return;
    // Không cho chọn lại TP. Hồ Chí Minh vì đây đã là điểm xuất phát cố định.
    Array.from(el.options).forEach(function(o){
      if(String(o.value||'').trim()===HCM){ o.disabled=true; }
    });
    if(el.value===HCM){
      el.value='';
      const wardId=id==='tDestCity'?'tDestWard':'sDestWard';
      const w=document.getElementById(wardId);
      if(w) w.innerHTML='<option value="">-- Chọn phường/xã --</option>';
    }
  }
  function refresh(){
    setFixedOrigin('tOriginCity');
    setFixedOrigin('sOriginCity');
    cleanDestination('tDestCity');
    cleanDestination('sDestCity');
    if(typeof updateWards==='function'){
      updateWards('tOriginCity','tOriginWard');
      updateWards('sOriginCity','sOriginWard');
      if(document.getElementById('tDestCity')?.value) updateWards('tDestCity','tDestWard');
      if(document.getElementById('sDestCity')?.value) updateWards('sDestCity','sDestWard');
    }
  }
  // Override các hàm đồng bộ để không script cũ nào bật lại TP.HCM ở điểm đến.
  window.syncTripDestinationCities=function(){
    cleanDestination('tDestCity');
    if(document.getElementById('tDestCity')?.value && typeof updateWards==='function') updateWards('tDestCity','tDestWard');
  };
  window.syncOwnerDestinationCities=function(){
    cleanDestination('sDestCity');
    if(document.getElementById('sDestCity')?.value && typeof updateWards==='function') updateWards('sDestCity','sDestWard');
  };
  document.addEventListener('change',function(e){
    if(e.target?.id==='tDestCity'){
      cleanDestination('tDestCity');
      if(e.target.value && typeof updateWards==='function')updateWards('tDestCity','tDestWard');
    }
    if(e.target?.id==='sDestCity'){
      cleanDestination('sDestCity');
      if(e.target.value && typeof updateWards==='function')updateWards('sDestCity','sDestWard');
    }
  },true);
  function boot(){
    refresh();
    setTimeout(refresh,200);
    setTimeout(refresh,800);
    setTimeout(refresh,1600);
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot); else boot();
  window.addEventListener('load',boot);
})();