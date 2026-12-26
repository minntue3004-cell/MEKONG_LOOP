(function(){
  window.showMLSuccessToast=function(message){
    const old=document.getElementById('mlSuccessToast');
    if(old) old.remove();
    const el=document.createElement('div');
    el.id='mlSuccessToast'; el.className='ml-success-toast'; el.setAttribute('role','status'); el.setAttribute('aria-live','polite');
    el.innerHTML='<span class="ml-toast-icon">✓</span><span>'+esc(String(message||'Thao tác thành công'))+'</span>';
    document.body.appendChild(el);
    setTimeout(function(){
      if(!el.isConnected)return;
      el.classList.add('ml-toast-out');
      setTimeout(function(){if(el.isConnected)el.remove()},220);
    },3000);
  };
})();