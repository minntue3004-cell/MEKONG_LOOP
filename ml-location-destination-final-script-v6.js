(function(){
  function mergedLocationData(){
    const out={};
    try{
      if(typeof VN_LOCATION_FALLBACK!=='undefined' && VN_LOCATION_FALLBACK){
        Object.keys(VN_LOCATION_FALLBACK).forEach(k=>out[k]=Array.isArray(VN_LOCATION_FALLBACK[k])?[...VN_LOCATION_FALLBACK[k]]:[]);
      }
      if(typeof VN_LOCATION_DATA!=='undefined' && VN_LOCATION_DATA){
        Object.keys(VN_LOCATION_DATA).forEach(k=>{
          if(Array.isArray(VN_LOCATION_DATA[k]) && VN_LOCATION_DATA[k].length) out[k]=[...VN_LOCATION_DATA[k]];
        });
      }
    }catch(e){}
    return out;
  }
  function escLocal(v){
    if(typeof esc==='function')return esc(v);
    return String(v??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
  }
  function fillCity(cityId, forced){
    const el=document.getElementById(cityId); if(!el)return;
    const data=mergedLocationData();
    const old=forced || el.value || '';
    el.innerHTML='<option value="">-- Chọn tỉnh/thành --</option>'+Object.keys(data).map(k=>'<option value="'+escLocal(k)+'">'+escLocal(k)+'</option>').join('');
    if(old && data[old]) el.value=old;
    el.disabled=false;
  }
  function fillWard(cityId,wardId){
    const city=document.getElementById(cityId), ward=document.getElementById(wardId);
    if(!city||!ward)return;
    const data=mergedLocationData();
    const key=city.value || 'TP. Hồ Chí Minh';
    let arr=Array.isArray(data[key])?data[key]:[];
    arr=[...new Set(arr.map(x=>String(x||'').trim()).filter(Boolean))];
    const old=ward.value;
    ward.disabled=false;
    ward.removeAttribute('disabled');
    ward.innerHTML='<option value="">-- Chọn phường/xã --</option>'+arr.map(x=>'<option value="'+escLocal(x)+'">'+escLocal(x)+'</option>').join('');
    if(old && arr.includes(old)) ward.value=old;
    ward.title=arr.length?'Chọn phường/xã':'Chưa có dữ liệu phường/xã cho tỉnh/thành này';
  }
  function apply(){
    const data=mergedLocationData();
    if(!Object.keys(data).length)return;

    // Origin is fixed to HCM for both roles.
    ['tOriginCity','sOriginCity'].forEach(id=>{
      const el=document.getElementById(id); if(!el)return;
      el.innerHTML='<option value="TP. Hồ Chí Minh" selected>TP. Hồ Chí Minh</option>';
      el.value='TP. Hồ Chí Minh'; el.disabled=true;
    });

    // Destination province/city selects must always contain real options.
    ['tDestCity','sDestCity'].forEach(id=>{
      const el=document.getElementById(id); if(!el)return;
      const old=el.value;
      const validOld=old && data[old] ? old : '';
      el.innerHTML='<option value="">-- Chọn tỉnh/thành --</option>'+Object.keys(data).map(k=>'<option value="'+escLocal(k)+'">'+escLocal(k)+'</option>').join('');
      if(validOld)el.value=validOld;
      el.disabled=false;
      el.removeAttribute('disabled');
    });

    fillWard('tOriginCity','tOriginWard');
    fillWard('sOriginCity','sOriginWard');
    fillWard('tDestCity','tDestWard');
    fillWard('sDestCity','sDestWard');
  }

  document.addEventListener('change',function(e){
    if(e.target && (e.target.id==='tDestCity'||e.target.id==='sDestCity')){
      fillWard(e.target.id,e.target.id==='tDestCity'?'tDestWard':'sDestWard');
    }
    if(e.target && (e.target.id==='tOriginCity'||e.target.id==='sOriginCity')){
      fillWard(e.target.id,e.target.id==='tOriginCity'?'tOriginWard':'sOriginWard');
    }
  },true);

  window.__mlForceDestinationWards=apply;
  document.addEventListener('DOMContentLoaded',function(){
    apply(); setTimeout(apply,200); setTimeout(apply,800); setTimeout(apply,1600);
  });
  window.addEventListener('load',function(){
    apply(); setTimeout(apply,500);
  });
})();