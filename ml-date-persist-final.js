(function(){
  'use strict';
  const PAIRS=[
    {base:'sDate', key:'ml_keep_sDate'},
    {base:'tDate', key:'ml_keep_tDate'},
    {base:'vehicleSearchDate', key:'ml_keep_vehicleSearchDate'}
  ];
  function valid(v){ return /^\d{4}-\d{2}-\d{2}$/.test(String(v||'')); }
  function save(pair, value){
    if(!valid(value)) return;
    try{ sessionStorage.setItem(pair.key,value); }catch(e){}
  }
  function restore(pair){
    const input=document.getElementById(pair.base+'Native');
    const hidden=document.getElementById(pair.base);
    if(!input) return;
    let v=input.value;
    if(!valid(v)){
      try{ v=sessionStorage.getItem(pair.key)||''; }catch(e){ v=''; }
      if(valid(v)) input.value=v;
    }
    if(valid(input.value)){
      if(hidden && hidden.value!==input.value) hidden.value=input.value;
      const display=document.getElementById(pair.base+'Display');
      if(display && display.value!==input.value) display.value=input.value;
      save(pair,input.value);
    }
  }
  function bind(pair){
    const input=document.getElementById(pair.base+'Native');
    if(!input || input.dataset.persistBound==='1') return;
    input.dataset.persistBound='1';
    input.addEventListener('input',()=>{
      if(valid(input.value)) save(pair,input.value);
    },true);
    input.addEventListener('change',()=>{
      if(valid(input.value)){
        save(pair,input.value);
        const hidden=document.getElementById(pair.base);
        if(hidden) hidden.value=input.value;
        const display=document.getElementById(pair.base+'Display');
        if(display) display.value=input.value;
      }
    },true);
    restore(pair);
  }
  function init(){ PAIRS.forEach(bind); }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',init,{once:true}); else init();
  window.addEventListener('load',init);
  window.addEventListener('load',init,{once:true});
})();