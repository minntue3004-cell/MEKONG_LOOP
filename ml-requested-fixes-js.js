(function(){
  const EVIDENCE_KEY='mekong_loop_citizen_evidence_v1';

  function readLocalEvidence(){
    try{return JSON.parse(localStorage.getItem(EVIDENCE_KEY)||'{}')||{};}catch(e){return {};}
  }
  function writeLocalEvidence(userId,data){
    try{
      const all=readLocalEvidence(); all[String(userId)]=data;
      localStorage.setItem(EVIDENCE_KEY,JSON.stringify(all));
    }catch(e){}
  }
  function getLocalEvidence(userId){
    const all=readLocalEvidence(); return all[String(userId)]||{};
  }

  window.__citizenEvidenceFront='';
  window.__citizenEvidenceBack='';

  function setPreview(previewId,msgId,data,label){
    const img=document.getElementById(previewId),msg=document.getElementById(msgId);
    if(img){
      if(data){img.src=data;img.classList.remove('empty');img.alt=label||'Ảnh minh chứng';}
      else {img.removeAttribute('src');img.classList.add('empty');}
    }
    if(msg)msg.textContent=data?'✓ Đã có ảnh minh chứng.':'Chưa chọn ảnh.';
  }

  window.renderCitizenEvidencePreviews=function(){
    setPreview('pCitizenFrontPreview','pCitizenFrontMsg',window.__citizenEvidenceFront,'Mặt trước CCCD');
    setPreview('pCitizenBackPreview','pCitizenBackMsg',window.__citizenEvidenceBack,'Mặt sau CCCD');
  };

  function compressImage(file){
    return new Promise((resolve,reject)=>{
      if(!file || !String(file.type||'').startsWith('image/')){reject(new Error('Chỉ nhận file hình ảnh.'));return;}
      if(file.size>10*1024*1024){reject(new Error('Ảnh tối đa 10MB trước khi nén.'));return;}
      const reader=new FileReader();
      reader.onerror=()=>reject(new Error('Không đọc được ảnh.'));
      reader.onload=()=>{
        const img=new Image();
        img.onerror=()=>reject(new Error('Ảnh không hợp lệ.'));
        img.onload=()=>{
          const max=1200,scale=Math.min(1,max/Math.max(img.width,img.height));
          const canvas=document.createElement('canvas');
          canvas.width=Math.max(1,Math.round(img.width*scale));
          canvas.height=Math.max(1,Math.round(img.height*scale));
          const ctx=canvas.getContext('2d');
          ctx.drawImage(img,0,0,canvas.width,canvas.height);
          resolve(canvas.toDataURL('image/jpeg',.78));
        };
        img.src=reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  async function handleEvidenceInput(inputId,which,previewId,msgId){
    const input=document.getElementById(inputId),file=input?.files?.[0];
    if(!file)return;
    const msg=document.getElementById(msgId);
    if(msg)msg.textContent='⏳ Đang xử lý ảnh...';
    try{
      const data=await compressImage(file);
      if(which==='front')window.__citizenEvidenceFront=data;
      else window.__citizenEvidenceBack=data;
      setPreview(previewId,msgId,data,which==='front'?'Mặt trước CCCD':'Mặt sau CCCD');
      const {data:{user}}=await db.auth.getUser();
      if(user)writeLocalEvidence(user.id,{
        front:window.__citizenEvidenceFront,
        back:window.__citizenEvidenceBack
      });
    }catch(err){
      if(msg)msg.textContent='❌ '+String(err.message||'Không thể xử lý ảnh.');
      input.value='';
    }
  }

  function bindEvidence(){
    const front=document.getElementById('pCitizenFront'),back=document.getElementById('pCitizenBack');
    if(front&&!front.dataset.bound){
      front.dataset.bound='1';
      front.addEventListener('change',()=>handleEvidenceInput('pCitizenFront','front','pCitizenFrontPreview','pCitizenFrontMsg'));
    }
    if(back&&!back.dataset.bound){
      back.dataset.bound='1';
      back.addEventListener('change',()=>handleEvidenceInput('pCitizenBack','back','pCitizenBackPreview','pCitizenBackMsg'));
    }
  }

  // Bọc openProfile để nạp bản local nếu backend chưa có 2 cột ảnh.
  const oldOpenProfile=window.openProfile;
  if(typeof oldOpenProfile==='function' && !window.__mlOpenProfileWrapped){
    window.__mlOpenProfileWrapped=true;
    window.openProfile=async function(){
      const r=await oldOpenProfile.apply(this,arguments);
      bindEvidence();
      const {data:{user}}=await db.auth.getUser();
      if(user){
        const local=getLocalEvidence(user.id);
        if(!window.__citizenEvidenceFront)window.__citizenEvidenceFront=local.front||'';
        if(!window.__citizenEvidenceBack)window.__citizenEvidenceBack=local.back||'';
      }
      renderCitizenEvidencePreviews();
      return r;
    };
  }

  // Nếu người dùng mở trang hồ sơ bằng go(), bind lại sau khi DOM đã có form.
  document.addEventListener('click',()=>setTimeout(bindEvidence,0),{passive:true});
  document.addEventListener('DOMContentLoaded',()=>{bindEvidence();renderCitizenEvidencePreviews();});
  window.addEventListener('load',()=>{bindEvidence();renderCitizenEvidencePreviews();});

  // Calendar native: click ô hiển thị cũng mở lịch, còn nút lịch vẫn hoạt động.
  document.addEventListener('click',function(e){
    const display=e.target.closest('.ml-date-display');
    if(display){
      const hidden=document.getElementById(display.id.replace('Display',''));
      if(hidden){
        try{if(typeof hidden.showPicker==='function'){hidden.showPicker();return;}}catch(_){}
        try{hidden.click();}catch(_){}
      }
    }
  });

  // Luôn đảm bảo thành phố có option ngay cả khi API hành chính lỗi.
  function ensureCities(){
    if(typeof VN_LOCATION_DATA==='undefined'||typeof VN_LOCATION_FALLBACK==='undefined')return;
    const ids=['tOriginCity','tDestCity','sOriginCity','sDestCity'];
    ids.forEach(id=>{
      const el=document.getElementById(id);
      if(!el)return;
      const hasOptions=[...el.options].some(o=>o.value);
      if(!hasOptions){
        el.innerHTML='<option value="">-- Chọn tỉnh/thành --</option>'+Object.keys(VN_LOCATION_FALLBACK).map(x=>`<option value="${esc(x)}">${esc(x)}</option>`).join('');
      }
      el.disabled=false;
    });
  }
  document.addEventListener('DOMContentLoaded',()=>setTimeout(ensureCities,250));
  window.addEventListener('load',()=>setTimeout(ensureCities,250));
})();