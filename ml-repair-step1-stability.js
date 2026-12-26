(function(){
'use strict';
if(window.__ML_REPAIR_STEP1)return; window.__ML_REPAIR_STEP1=true;
// BƯỚC 1: ổn định giao diện ghép, không đổi HTML/CSS giao diện hiện có.
const originalScroll=Element.prototype.scrollIntoView;
Element.prototype.scrollIntoView=function(arg){
  const page=document.querySelector('.page.active')?.id||'';
  const role=String(window.currentRole||'');
  if(role==='carrier' && page==='matching') return;
  return originalScroll.call(this,arg);
};
// Gom các lần refresh liên tiếp thành một lần, tránh dựng lại toàn bộ DOM liên tục.
const oldLoad=window.loadAllData;
if(typeof oldLoad==='function'&&!window.__ML_REPAIR_LOAD_WRAPPED){
  window.__ML_REPAIR_LOAD_WRAPPED=true;
  let timer=null, pending=null, running=false;
  window.loadAllData=function(){
    const args=arguments;
    if(running) return pending||Promise.resolve();
    if(timer) return pending||Promise.resolve();
    pending=new Promise(resolve=>{
      timer=setTimeout(async()=>{
        timer=null; running=true;
        try{ await oldLoad.apply(this,args); resolve(); }
        catch(e){ resolve(); console.warn('[ML step1] loadAllData:',e); }
        finally{running=false; pending=null;}
      },120);
    });
    return pending;
  };
}
})();