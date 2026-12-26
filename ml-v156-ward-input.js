/* Phường/Xã: khách tự nhập hoặc chọn từ gợi ý; gợi ý xếp theo bảng chữ cái tiếng Việt */
(function(){
  var PAIRS=[['sOriginCity','sOriginWard'],['sDestCity','sDestWard'],['tOriginCity','tOriginWard'],['tDestCity','tDestWard'],['eOrigin','eOriginWard'],['eDest','eDestWard']];
  function data(){
    var d={},f={};
    try{if(typeof VN_LOCATION_FALLBACK!=='undefined'&&VN_LOCATION_FALLBACK)f=VN_LOCATION_FALLBACK}catch(_){}
    try{if(typeof VN_LOCATION_DATA!=='undefined'&&VN_LOCATION_DATA)d=VN_LOCATION_DATA}catch(_){}
    var m=Object.assign({},f);Object.keys(d).forEach(function(k){if(Array.isArray(d[k])&&d[k].length)m[k]=d[k]});
    return m;
  }
  function sorted(arr){
    var u=Array.from(new Set((arr||[]).map(function(x){return String(x||'').trim()}).filter(Boolean)));
    var col;try{col=new Intl.Collator('vi',{numeric:true,sensitivity:'base'})}catch(_){col=null}
    return u.sort(function(a,b){return col?col.compare(a,b):a.localeCompare(b,'vi',{numeric:true})});
  }
  function ensureInput(w){ /* phòng khi còn sót ô chọn cũ */
    if(!w||w.tagName!=='SELECT')return w;
    var i=document.createElement('input');
    i.id=w.id;i.type='text';i.setAttribute('list','wardList_'+w.id);i.autocomplete='off';i.maxLength=80;i.placeholder='Nhập hoặc chọn phường/xã';i.required=w.required;
    var oc=w.getAttribute('onchange');if(oc)i.setAttribute('onchange',oc);
    i.value=w.value||'';w.parentNode.replaceChild(i,w);return i;
  }
  function fill(cityId,wardId,selected,force){
    var city=document.getElementById(cityId),ward=document.getElementById(wardId);
    if(!city||!ward)return;
    ward=ensureInput(ward);
    var dl=document.getElementById('wardList_'+wardId);
    if(!dl){dl=document.createElement('datalist');dl.id='wardList_'+wardId;ward.parentNode.appendChild(dl)}
    ward.setAttribute('list',dl.id);
    var key=String(city.value||'').trim();
    var changed=ward.dataset.city!==undefined&&ward.dataset.city!==key;
    if(force||changed||dl.dataset.city!==key||!dl.options.length){
      var arr=sorted(data()[key]);
      dl.innerHTML=arr.map(function(x){return '<option value="'+String(x).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;')+'">'}).join('');
      dl.dataset.city=key;
    }
    ward.disabled=false;ward.removeAttribute('disabled');
    if(selected!==undefined&&selected!==null&&String(selected)!=='')ward.value=String(selected);
    else if(changed)ward.value=''; /* đổi tỉnh/thành thì xóa phường cũ */
    ward.dataset.city=key;
    ward.title=key?('Nhập hoặc chọn phường/xã tại '+key):'Chọn tỉnh/thành trước';
  }
  window.updateWards=function(cityId,wardId,selected){fill(cityId,wardId,selected,false)};
  function syncAll(){PAIRS.forEach(function(p){fill(p[0],p[1])})}
  document.addEventListener('change',function(e){
    var id=e.target&&e.target.id;
    PAIRS.forEach(function(p){if(p[0]===id)setTimeout(function(){fill(p[0],p[1])},0)});
  },true);
  /* Gọn gàng khi rời ô: bỏ khoảng trắng thừa */
  document.addEventListener('blur',function(e){
    var t=e.target;if(t&&t.id&&/Ward$/.test(t.id)&&t.tagName==='INPUT')t.value=t.value.replace(/\s+/g,' ').trim();
  },true);
  document.addEventListener('DOMContentLoaded',function(){setTimeout(syncAll,300)});
  window.addEventListener('load',function(){setTimeout(syncAll,300);setTimeout(syncAll,1500)});
  setInterval(function(){if(document.visibilityState!=='hidden')syncAll()},8000);
  window.mlWardInput={syncAll:syncAll};
})();