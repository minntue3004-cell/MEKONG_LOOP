(function(){
  // Thanh tiến trình cuộn trang
  const progress=document.createElement('div');
  progress.id='mlScrollProgress';
  document.body.prepend(progress);

  const updateScroll=()=>{
    const doc=document.documentElement;
    const max=doc.scrollHeight-doc.clientHeight;
    progress.style.width=(max>0?(doc.scrollTop/max)*100:0)+'%';
    const nav=document.querySelector('.nav');
    if(nav) nav.classList.toggle('scrolled',doc.scrollTop>16);
  };
  window.addEventListener('scroll',updateScroll,{passive:true});
  updateScroll();

  // Ripple nhẹ cho button
  document.addEventListener('pointerdown',function(e){
    if(window.matchMedia && window.matchMedia('(hover:none)').matches) return;
    const btn=e.target.closest('.btn,.accountBtn,.navlinks button,.sideItem');
    if(!btn) return;
    const old=btn.querySelector('.mlRipple');
    if(old) old.remove();
    const r=document.createElement('span');
    r.className='mlRipple';
    const rect=btn.getBoundingClientRect();
    const size=Math.max(rect.width,rect.height)*1.15;
    r.style.cssText=`position:absolute;width:${size}px;height:${size}px;left:${e.clientX-rect.left-size/2}px;top:${e.clientY-rect.top-size/2}px;border-radius:50%;background:rgba(255,255,255,.22);transform:scale(0);pointer-events:none;z-index:0;`;
    btn.appendChild(r);
    requestAnimationFrame(()=>r.style.transition='transform .45s ease,opacity .55s ease');
    requestAnimationFrame(()=>r.style.transform='scale(1)');
    setTimeout(()=>{r.style.opacity='0';},170);
    setTimeout(()=>r.remove(),650);
  },{passive:true});

  // Tắt hiệu ứng theo dõi chuột trên card để giảm tải CPU và tránh cảm giác lag.
})();