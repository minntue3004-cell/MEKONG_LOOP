(function(){
  function refresh(cityId,wardId){
    if(typeof updateWards==='function')updateWards(cityId,wardId);
    const w=document.getElementById(wardId); if(w){w.disabled=false;w.removeAttribute('disabled');}
  }
  function boot(){
    if(typeof initLocationSelects==='function')initLocationSelects();
    setTimeout(function(){
      ['tOriginCity','sOriginCity'].forEach(function(id){const e=document.getElementById(id);if(e){e.value='TP. Hồ Chí Minh';e.disabled=true;}});
      refresh('tOriginCity','tOriginWard'); refresh('sOriginCity','sOriginWard');
      refresh('tDestCity','tDestWard'); refresh('sDestCity','sDestWard');
    },50);
    setTimeout(function(){refresh('tDestCity','tDestWard');refresh('sDestCity','sDestWard');},500);
    setTimeout(function(){refresh('tDestCity','tDestWard');refresh('sDestCity','sDestWard');},1500);
  }
  document.addEventListener('change',function(e){
    if(!e.target)return;
    if(e.target.id==='tDestCity')refresh('tDestCity','tDestWard');
    if(e.target.id==='sDestCity')refresh('sDestCity','sDestWard');
    if(e.target.id==='tOriginCity')refresh('tOriginCity','tOriginWard');
    if(e.target.id==='sOriginCity')refresh('sOriginCity','sOriginWard');
  },true);
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else boot();
})();