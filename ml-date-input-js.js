(function(){
  function pad(n){return String(n).padStart(2,'0');}
  function toDisplay(ymd){
    if(!/^\d{4}-\d{2}-\d{2}$/.test(ymd||'')) return '';
    const [y,m,d]=ymd.split('-'); return `${d}/${m}/${y}`;
  }
  function toYMD(value){
    const v=String(value||'').trim().replace(/[.\-\s]+/g,'/');
    let m=v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if(!m) return '';
    const d=Number(m[1]), mo=Number(m[2]), y=Number(m[3]);
    const dt=new Date(y,mo-1,d);
    if(dt.getFullYear()!==y || dt.getMonth()!==mo-1 || dt.getDate()!==d) return '';
    return `${y}-${pad(mo)}-${pad(d)}`;
  }
  function sync(displayId, hiddenId, fireChange){
    const display=document.getElementById(displayId), hidden=document.getElementById(hiddenId);
    if(!display||!hidden) return false;
    const ymd=toYMD(display.value);
    display.classList.toggle('ml-date-invalid', !!display.value.trim() && !ymd);
    if(ymd){
      hidden.value=ymd;
      if(fireChange) hidden.dispatchEvent(new Event('change',{bubbles:true}));
      return true;
    }
    if(!display.value.trim()) hidden.value='';
    return false;
  }
  window.openMLDatePicker=function(hiddenId){
    const hidden=document.getElementById(hiddenId), display=document.getElementById(hiddenId+'Display');
    if(!hidden) return;
    try{ if(display) sync(display.id,hiddenId,false); }catch(e){}
    try{ if(typeof hidden.showPicker==='function') hidden.showPicker(); else hidden.click(); }catch(e){ try{hidden.click();}catch(_){} }
  };
  function setup(displayId,hiddenId){
    const display=document.getElementById(displayId), hidden=document.getElementById(hiddenId);
    if(!display||!hidden||display.dataset.mlDateReady==='1') return;
    display.dataset.mlDateReady='1';
    if(hidden.value) display.value=toDisplay(hidden.value);
    display.addEventListener('input',()=>{
      const clean=display.value.replace(/[^0-9/]/g,'');
      if(clean!==display.value) display.value=clean;
      sync(displayId,hiddenId,false);
    });
    display.addEventListener('blur',()=>{
      if(sync(displayId,hiddenId,true)) display.value=toDisplay(hidden.value);
    });
    hidden.addEventListener('change',()=>{
      display.value=toDisplay(hidden.value);
      display.classList.remove('ml-date-invalid');
    });
  }
  function init(){
    setup('sDateDisplay','sDate'); setup('tDateDisplay','tDate'); setup('vehicleSearchDateDisplay','vehicleSearchDate');
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',init,{once:true}); else init();
})();

(function(){
  const ids=[['sDateDisplay','sDate'],['tDateDisplay','tDate'],['vehicleSearchDateDisplay','vehicleSearchDate']];

  function pad(n){return String(n).padStart(2,'0');}
  function parseDate(v){
    v=String(v||'').trim().replace(/[.\-\s]+/g,'/');
    const m=v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if(!m)return '';
    const d=Number(m[1]), mo=Number(m[2]), y=Number(m[3]);
    const dt=new Date(y,mo-1,d);
    if(dt.getFullYear()!==y || dt.getMonth()!==mo-1 || dt.getDate()!==d)return '';
    return y+'-'+pad(mo)+'-'+pad(d);
  }
  function displayDate(ymd){
    if(!/^\d{4}-\d{2}-\d{2}$/.test(ymd||''))return '';
    const [y,m,d]=ymd.split('-');
    return d+'/'+m+'/'+y;
  }
  function sync(display,hidden,fire){
    const ymd=parseDate(display.value);
    if(!display.value.trim()){
      hidden.value='';
      display.classList.remove('ml-date-invalid');
      return false;
    }
    if(!ymd){
      display.classList.add('ml-date-invalid');
      return false;
    }
    hidden.value=ymd;
    display.value=displayDate(ymd);
    display.classList.remove('ml-date-invalid');
    if(fire) hidden.dispatchEvent(new Event('change',{bubbles:true}));
    return true;
  }
  function initPair(displayId,hiddenId){
    const d=document.getElementById(displayId), h=document.getElementById(hiddenId);
    if(!d||!h||d.dataset.manualDateV3==='1')return;
    d.dataset.manualDateV3='1';

    if(h.value)d.value=displayDate(h.value);

    d.addEventListener('input',function(){
      // Chỉ cho phép nhập số và dấu phân cách ngày/tháng/năm.
      const cleaned=d.value.replace(/[^0-9\/.-]/g,'');
      if(cleaned!==d.value)d.value=cleaned;
      d.classList.remove('ml-date-invalid');
    });

    d.addEventListener('keydown',function(e){
      if(e.key==='Enter'){
        e.preventDefault();
        sync(d,h,true);
        d.blur();
      }
    });

    d.addEventListener('blur',function(){
      sync(d,h,true);
    });

    // Nút lịch vẫn mở lịch native; người dùng không bắt buộc phải dùng lịch.
    const wrap=d.closest('.ml-date-wrap');
    const btn=wrap?.querySelector('.ml-date-picker');
    if(btn && btn.dataset.manualDateV3!=='1'){
      btn.dataset.manualDateV3='1';
      btn.addEventListener('click',function(e){
        e.preventDefault();
        try{
          if(h.value) h.value=h.value;
          if(typeof h.showPicker==='function') h.showPicker();
          else h.click();
        }catch(_){ try{h.click();}catch(__){} }
      });
    }
  }

  function init(){
    ids.forEach(x=>initPair(x[0],x[1]));
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});
  else init();
})();

(function(){
  'use strict';
  function ymd(d){return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;}
  function apply(){
    const today=ymd(new Date());
    ['sDate','tDate','eDate'].forEach(id=>{
      const el=document.getElementById(id);
      if(el){el.min=today; el.removeAttribute('disabled');}
    });
    const now=new Date();
    const hm=`${String(now.getHours()).padStart(2,'0')}:${String(now.getMinutes()).padStart(2,'0')}`;
    [['sDate','sTime'],['tDate','tTime'],['eDate','eTime']].forEach(([did,tid])=>{
      const d=document.getElementById(did),t=document.getElementById(tid);
      if(!d||!t)return;
      if(d.value===today)t.min=hm; else t.removeAttribute('min');
    });
  }
  document.addEventListener('input',e=>{
    if(e.target?.classList?.contains('ml-date-display')){
      const v=e.target.value.replace(/[^0-9/]/g,'');
      if(v!==e.target.value)e.target.value=v;
    }
  });
  document.addEventListener('change',e=>{
    if(['sDate','tDate','eDate'].includes(e.target?.id)) apply();
  });
  document.addEventListener('DOMContentLoaded',apply);
  window.addEventListener('load',apply);
  setTimeout(apply,300);
  setTimeout(apply,1000);
})();