/* Xóa sạch form đăng đơn / đăng chuyến sau khi đăng thành công để đăng mới */
window.mlResetPostForm=function(sectionId){
  try{
    var sec=document.getElementById(sectionId); if(!sec)return;
    sec.querySelectorAll('input,select,textarea').forEach(function(el){
      var t=(el.type||'').toLowerCase();
      if(t==='button'||t==='submit'||t==='hidden'||t==='reset')return;
      if(t==='checkbox'||t==='radio'){el.checked=false;}
      else if(t==='file'){try{el.value=''}catch(_){}}
      else if(el.tagName==='SELECT'){el.selectedIndex=0;}
      else{el.value='';}
      try{el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));}catch(_){}
    });
    sec.querySelectorAll('img[id*="review"],img[id*="Preview"],img[id*="preview"]').forEach(function(i){i.removeAttribute('src');i.style.display='none'});
    sec.querySelectorAll('.ml-error,.fieldError,.invalid').forEach(function(e){e.classList.remove('ml-error','fieldError','invalid')});
  }catch(e){console.warn('reset form',e)}
};