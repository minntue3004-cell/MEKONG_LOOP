/* Ghi nhớ hồ sơ: điền một lần, lần sau tự có sẵn (lưu theo từng tài khoản, trên máy này) */
(function(){
  var PREFIX='mekong_profile_memory_v1_';
  var FIELDS=['pName','pPhone','pEmail','pCitizenId','pHasCompany','pTaxCode','pCompanyAddress','pBeneficiaryBank','pBeneficiaryAccount','pBeneficiaryName'];
  var timer=null, uidCache=null;
  function el(id){return document.getElementById(id)}
  async function uid(){
    try{var r=await db.auth.getUser();uidCache=(r&&r.data&&r.data.user&&r.data.user.id)||null}catch(_){}
    return uidCache;
  }
  function read(u){try{return JSON.parse(localStorage.getItem(PREFIX+u)||'{}')||{}}catch(_){return {}}}
  function write(u,o){
    try{localStorage.setItem(PREFIX+u,JSON.stringify(o))}
    catch(_){ /* ảnh quá lớn: lưu lại phần chữ */
      try{var c=Object.assign({},o);delete c.front;delete c.back;localStorage.setItem(PREFIX+u,JSON.stringify(c))}catch(__){}
    }
  }
  function snapshot(u){
    var o=read(u);
    FIELDS.forEach(function(id){var e=el(id);if(!e)return;var v=String(e.value||'');if(v.trim()!==''||window.__mlProfileLoaded)o[id]=e.value});
    if(window.__citizenEvidenceFront)o.front=window.__citizenEvidenceFront;
    if(window.__citizenEvidenceBack)o.back=window.__citizenEvidenceBack;
    write(u,o);
  }
  async function remember(){var u=await uid();if(u)snapshot(u)}
  function later(){clearTimeout(timer);timer=setTimeout(remember,500)}
  /* Điền lại các ô còn trống từ bản đã ghi nhớ */
  async function restore(){
    var u=await uid(); if(!u)return;
    var o=read(u),changed=false;
    FIELDS.forEach(function(id){
      var e=el(id); if(!e||o[id]==null)return;
      if(e.readOnly&&String(e.value||'').trim()!=='')return;
      var empty=String(e.value||'').trim()===''||(id==='pHasCompany'&&e.selectedIndex===0&&o[id]!==e.value);
      if(empty){e.value=o[id];changed=true;try{e.dispatchEvent(new Event('change',{bubbles:true}))}catch(_){}}
    });
    if(!window.__citizenEvidenceFront&&o.front){window.__citizenEvidenceFront=o.front;changed=true}
    if(!window.__citizenEvidenceBack&&o.back){window.__citizenEvidenceBack=o.back;changed=true}
    if(changed){
      try{if(typeof toggleCompanyProfileFields==='function')toggleCompanyProfileFields()}catch(_){}
      try{if(typeof renderCitizenEvidencePreviews==='function')renderCitizenEvidencePreviews()}catch(_){}
    }
  }
  /* Mở hồ sơ: nạp dữ liệu máy chủ như cũ, rồi bù phần còn thiếu từ bản ghi nhớ */
  var oldOpen=window.openProfile;
  window.openProfile=async function(){
    window.__mlProfileLoaded=false;
    var r; if(typeof oldOpen==='function')r=await oldOpen.apply(this,arguments);
    try{await restore()}catch(e){console.warn('restore profile',e)}
    window.__mlProfileLoaded=true;
    try{hint()}catch(_){}
    return r;
  };
  /* Bấm Lưu hồ sơ: lưu bản ghi nhớ sau khi lưu xong */
  var oldSave=window.saveProfile;
  window.saveProfile=async function(){
    var r; if(typeof oldSave==='function')r=await oldSave.apply(this,arguments);
    try{await remember()}catch(_){}
    return r;
  };
  /* Dòng gợi ý: thông tin đã có sẵn, chỉ sửa ô cần đổi */
  function hint(){
    var sec=el('profile'); if(!sec||el('mlProfileKeepHint'))return;
    var filled=FIELDS.filter(function(id){var e=el(id);return e&&String(e.value||'').trim()!==''}).length;
    if(filled<3)return;
    var d=document.createElement('div');d.id='mlProfileKeepHint';d.className='notice';
    d.style.cssText='margin:0 0 14px;padding:10px 14px;border-radius:12px;background:#ecfdf3;border:1px solid #abefc6;color:#067647;font-size:14px';
    d.textContent='✅ Thông tin hồ sơ đã được ghi nhớ. Cần thay đổi gì, bạn chỉ cần sửa đúng ô đó rồi bấm "Lưu hồ sơ".';
    var t=sec.querySelector('.sectionTitle'); if(t&&t.parentNode)t.parentNode.insertBefore(d,t.nextSibling);
  }
  /* Tự lưu nháp khi đang nhập, để chưa kịp bấm Lưu cũng không mất */
  document.addEventListener('input',function(e){if(e.target&&e.target.closest&&e.target.closest('#profile')&&FIELDS.indexOf(e.target.id)>-1)later()},true);
  document.addEventListener('change',function(e){if(e.target&&e.target.closest&&e.target.closest('#profile'))later()},true);
  /* Điền sẵn vào form đăng đơn/đăng chuyến nếu có ô liên hệ trùng tên */
  window.mlProfileMemory={restore:restore,remember:remember,get:async function(){var u=await uid();return u?read(u):{}}};
  /* Đăng xuất không xóa bản ghi nhớ (lần đăng nhập sau vẫn có); đổi tài khoản thì tách riêng theo user id */
})();