(function(){
  function setPattern(id,pattern,msg){
    const e=document.getElementById(id); if(!e)return;
    e.setAttribute('pattern',pattern); e.setCustomValidity('');
    e.addEventListener('input',()=>e.setCustomValidity(''));
    e.addEventListener('invalid',()=>{if(e.value)e.setCustomValidity(msg);});
  }
  function install(){
    ['regPhone','loginPhone','sPhone','tPhone','ePhone','pPhone','forgotPhone'].forEach(id=>setPattern(id,'0[0-9]{9}','Số điện thoại phải gồm đúng 10 chữ số và bắt đầu bằng 0.'));
    ['regName','pName'].forEach(id=>setPattern(id,"[A-Za-zÀ-ỹĐđĂăÂâÊêÔôƠơƯưÁáÀàẢảÃãẠạẤấẦầẨẩẪẫẬậẮắẰằẲẳẴẵẶặÉéÈèẺẻẼẽẸẹẾếỀềỂểỄễỆệÍíÌìỈỉĨĩỊịÓóÒòỎỏÕõỌọỐốỒồỔổỖỗỘộỚớỜờỞởỠỡỢợÚúÙùỦủŨũỤụỨứỪừỬửỮữỰựÝýỲỳỶỷỸỹỴỵ0-9 .'-]{2,100}",'Họ tên phải nhập bằng chữ, không nhập chỉ toàn số.'));
    ['pCitizenId'].forEach(id=>setPattern(id,'[0-9]{12}','CCCD phải gồm đúng 12 chữ số.'));
    ['sWeight','sPackages','tLoaded','tCapacity','tBaseCost','eCapacity','eLoaded','eBaseCost'].forEach(id=>{const e=document.getElementById(id);if(e){e.type='number';e.inputMode='decimal';}});
    ['pTaxCode','pCitizenId','tDriverLicense'].forEach(id=>{const e=document.getElementById(id);if(e)e.inputMode='numeric';});
    // Các trường chỉ nhận số: tự loại bỏ chữ/ký tự không phải số ngay khi nhập.
    ['regPhone','loginPhone','sPhone','tPhone','pPhone','pCitizenId','pTaxCode','tDriverLicense','forgotPhone','forgotCitizenId'].forEach(id=>{
      const e=document.getElementById(id); if(!e)return;
      e.inputMode='numeric';
      e.addEventListener('input',()=>{ e.value=e.value.replace(/\D/g,''); });
      e.addEventListener('paste',()=>setTimeout(()=>{e.value=e.value.replace(/\D/g,'');},0));
    });
    ['sCargo'].forEach(id=>{const e=document.getElementById(id);if(e){e.setAttribute('minlength','2');}});
  }
  document.addEventListener('DOMContentLoaded',install); setTimeout(install,500); setTimeout(install,1500);
})();