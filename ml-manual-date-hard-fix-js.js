(function(){
  'use strict';
  const PAIRS=[['sDateDisplay','sDate'],['tDateDisplay','tDate'],['vehicleSearchDateDisplay','vehicleSearchDate']];

  function pad(n){ return String(n).padStart(2,'0'); }
  function formatTyping(raw){
    let digits=String(raw||'').replace(/\D/g,'').slice(0,8);
    if(digits.length>4) return digits.slice(0,2)+'/'+digits.slice(2,4)+'/'+digits.slice(4);
    if(digits.length>2) return digits.slice(0,2)+'/'+digits.slice(2);
    return digits;
  }
  function parseDMY(raw){
    const v=String(raw||'').trim();
    const m=v.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    if(!m) return '';
    const d=Number(m[1]), mo=Number(m[2]), y=Number(m[3]);
    const dt=new Date(y,mo-1,d);
    if(dt.getFullYear()!==y || dt.getMonth()!==mo-1 || dt.getDate()!==d) return '';
    return y+'-'+pad(mo)+'-'+pad(d);
  }
  function setValidity(display,ymd){
    const has=display.value.trim()!=='';
    display.classList.toggle('ml-date-invalid',has && !ymd);
    display.setCustomValidity(has && !ymd ? 'Ngày phải nhập đúng dạng dd/mm/yyyy.' : '');
  }
  function sync(display,hidden,force){
    const ymd=parseDMY(display.value);
    if(ymd){
      hidden.value=ymd;
      display.classList.remove('ml-date-invalid');
      display.setCustomValidity('');
      if(force) hidden.dispatchEvent(new Event('change',{bubbles:true}));
      return true;
    }
    hidden.value='';
    setValidity(display,'');
    return false;
  }
  function bind(displayId,hiddenId){
    const d=document.getElementById(displayId), h=document.getElementById(hiddenId);
    if(!d||!h||d.dataset.hardManualDate==='1') return;
    d.dataset.hardManualDate='1';
    // The hidden field is a storage value only; never let it receive focus/clicks.
    h.type='hidden'; h.removeAttribute('required'); h.tabIndex=-1;
    d.type='text'; d.inputMode='numeric'; d.autocomplete='off';

    if(h.value && /^\d{4}-\d{2}-\d{2}$/.test(h.value)){
      const [y,m,day]=h.value.split('-'); d.value=day+'/'+m+'/'+y;
    } else if(d.value){ d.value=formatTyping(d.value); sync(d,h,false); }

    d.addEventListener('input',function(){
      const before=d.value;
      const formatted=formatTyping(before);
      if(before!==formatted) d.value=formatted;
      // While typing, keep the field editable; only flag invalid after 10 chars.
      if(d.value.length===10) sync(d,h,false);
      else { h.value=''; d.classList.remove('ml-date-invalid'); d.setCustomValidity(''); }
    },true);

    d.addEventListener('blur',function(){
      sync(d,h,true);
    },true);

    d.addEventListener('keydown',function(e){
      if(e.key==='Enter'){
        e.preventDefault();
        sync(d,h,true);
        d.blur();
      }
    },true);
  }
  function syncPairByIds(displayId,hiddenId){
    const d=document.getElementById(displayId),h=document.getElementById(hiddenId);
    if(!d||!h)return false;
    const ymd=parseDMY(d.value);
    if(ymd){h.value=ymd;d.classList.remove('ml-date-invalid');d.setCustomValidity('');return true;}
    h.value='';
    if(d.value.trim()) d.classList.add('ml-date-invalid');
    return false;
  }
  window.__mlSyncManualDate=syncPairByIds;
  function bindEditDate(){
    const d=document.getElementById('eDate');
    if(!d||d.dataset.hardManualEditDate==='1')return;
    d.dataset.hardManualEditDate='1';
    d.type='text'; d.inputMode='numeric'; d.autocomplete='off'; d.placeholder='dd/mm/yyyy';
    if(/^\d{4}-\d{2}-\d{2}$/.test(d.value)){const [y,m,day]=d.value.split('-');d.value=day+'/'+m+'/'+y;}
    d.addEventListener('input',function(){d.value=formatTyping(d.value);if(d.value.length===10){d.setCustomValidity(parseDMY(d.value)?'':'Ngày phải nhập đúng dạng dd/mm/yyyy.');}else d.setCustomValidity('');},true);
    d.addEventListener('blur',function(){const ymd=parseDMY(d.value);if(ymd){d.dataset.ymd=ymd;d.setCustomValidity('');d.value=displayDate(ymd);}else if(d.value.trim()){d.setCustomValidity('Ngày phải nhập đúng dạng dd/mm/yyyy.');}},true);
  }
  function init(){ PAIRS.forEach(p=>bind(p[0],p[1])); bindEditDate(); }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',init,{once:true});
  else init();
  window.addEventListener('load',init);
  /* performance: removed broad body observer; date init/load hooks handle updates */
  // Prevent legacy delegated code from trying to open a calendar on this text field.
  document.addEventListener('click',function(e){
    if(e.target && e.target.closest && e.target.closest('.ml-date-display')){
      // Intentionally do nothing: manual keyboard input only.
    }
  },true);
})();



(function(){
  'use strict';
  const groups=[
    {base:'sDate',d:'sDateDay',m:'sDateMonth',y:'sDateYear',display:'sDateDisplay',required:true},
    {base:'tDate',d:'tDateDay',m:'tDateMonth',y:'tDateYear',display:'tDateDisplay',required:true},
    {base:'vehicleSearchDate',d:'vehicleSearchDateDay',m:'vehicleSearchDateMonth',y:'vehicleSearchDateYear',display:'vehicleSearchDateDisplay',required:false}
  ];
  const pad=n=>String(n).padStart(2,'0');
  function valid(d,m,y){
    if(!/^\d{2}$/.test(d)||!/^\d{2}$/.test(m)||!/^\d{4}$/.test(y)) return '';
    const day=+d,mon=+m,yr=+y,dt=new Date(yr,mon-1,day);
    if(day<1||mon<1||mon>12||dt.getFullYear()!==yr||dt.getMonth()!==mon-1||dt.getDate()!==day) return '';
    return yr+'-'+pad(mon)+'-'+pad(day);
  }
  function sync(g,force=false){
    const d=document.getElementById(g.d),m=document.getElementById(g.m),y=document.getElementById(g.y),h=document.getElementById(g.base),disp=document.getElementById(g.display);
    if(!d||!m||!y||!h)return false;
    d.value=d.value.replace(/\D/g,'').slice(0,2);m.value=m.value.replace(/\D/g,'').slice(0,2);y.value=y.value.replace(/\D/g,'').slice(0,4);
    const ymd=valid(d.value,m.value,y.value);
    h.value=ymd; if(disp)disp.value=ymd?d.value+'/'+m.value+'/'+y.value:'';
    [d,m,y].forEach(x=>x.classList.toggle('ml-date-part-invalid',!!(x.value)&&!ymd&&((x===y&&x.value.length===4)||(x!==y&&x.value.length===2))));
    if(ymd && force) h.dispatchEvent(new Event('change',{bubbles:true}));
    return !!ymd;
  }
  function fillFromHidden(g){
    const h=document.getElementById(g.base); if(!h||!/^(\d{4})-(\d{2})-(\d{2})$/.test(h.value))return;
    const [,yy,mm,dd]=h.value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    document.getElementById(g.d).value=dd;document.getElementById(g.m).value=mm;document.getElementById(g.y).value=yy;sync(g,false);
  }
  function bind(g){
    const els=[g.d,g.m,g.y].map(id=>document.getElementById(id)); if(els.some(x=>!x))return;
    if(els[0].dataset.splitBound==='1')return;
    els.forEach((el,i)=>{
      el.dataset.splitBound='1';
      el.addEventListener('input',()=>{el.value=el.value.replace(/\D/g,'').slice(0,i===2?4:2); sync(g,false); if(el.value.length===(i===2?4:2) && i<2) els[i+1].focus();},true);
      el.addEventListener('blur',()=>sync(g,true),true);
      el.addEventListener('keydown',e=>{if(e.key==='/'||e.key==='-'||e.key==='.') {e.preventDefault(); if(i<2)els[i+1].focus();}});
    });
    fillFromHidden(g);
  }
  function init(){groups.forEach(bind);}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
  window.addEventListener('load',init);
  /* performance: removed broad body observer; explicit init hooks handle updates */
  window.__mlSyncManualDate=function(displayId,hiddenId){
    const g=groups.find(x=>x.display===displayId||x.base===hiddenId); if(g)return sync(g,true);
    return false;
  };
})();


(function(){
  'use strict';
  const pairs=[
    {base:'sDate', group:'sDate', label:'Chọn ngày vận chuyển'},
    {base:'tDate', group:'tDate', label:'Chọn ngày vận chuyển'},
    {base:'vehicleSearchDate', group:'vehicleSearchDate', label:'Chọn ngày (không bắt buộc)'}
  ];
  const pad=n=>String(n).padStart(2,'0');
  function today(){
    const d=new Date();
    return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
  }
  function make(pair){
    const hidden=document.getElementById(pair.base);
    if(!hidden || document.getElementById(pair.base+'Native')) return;
    hidden.type='hidden'; hidden.required=false; hidden.removeAttribute('min');
    const oldGroup=document.querySelector('[data-date-group="'+pair.group+'"]');
    if(!oldGroup) return;
    const wrap=document.createElement('div');
    wrap.className='ml-native-date-wrap';
    const input=document.createElement('input');
    input.type='date'; input.id=pair.base+'Native'; input.className='ml-native-date-input';
    input.setAttribute('aria-label',pair.label); input.autocomplete='off';
    input.required=pair.base!=='vehicleSearchDate';
    input.min=today();
    if(hidden.value && /^\d{4}-\d{2}-\d{2}$/.test(hidden.value)) input.value=hidden.value;
    wrap.appendChild(input);
    oldGroup.parentNode.insertBefore(wrap,oldGroup);
    oldGroup.style.display='none';
    const display=document.getElementById(pair.base+'Display');
    if(display){display.type='hidden';display.required=false;display.value=input.value||'';}
    function sync(){
      hidden.value=input.value||'';
      if(display) display.value=input.value||'';
      hidden.dispatchEvent(new Event('change',{bubbles:true}));
      input.classList.toggle('ml-date-invalid',!!input.value && input.value<today());
    }
    input.addEventListener('input',sync);
    input.addEventListener('change',sync);
    sync();
  }
  function refreshMin(){
    const min=today();
    pairs.forEach(p=>{const el=document.getElementById(p.base+'Native');if(el)el.min=min;});
  }
  function init(){pairs.forEach(make);refreshMin();}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
  window.addEventListener('load',init);
  window.addEventListener('load',init,{once:true});
  setInterval(refreshMin,60000);
})();