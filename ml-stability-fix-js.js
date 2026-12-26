(function(){
  'use strict';
  /* Bỏ qua lần render lại nếu HTML mới giống hệt DOM hiện tại; nếu có đổi thì giữ nguyên chiều cao để layout không co/giãn. */
  const IDS={mlCarrierOrderPicker:1,mlCarrierAutoSuggestionBox:1,mlCarrierAutoSuggestionCard:1};
  const d=Object.getOwnPropertyDescriptor(Element.prototype,'innerHTML');
  if(!d||!d.set||Element.prototype.__mlStableHTML)return;
  Element.prototype.__mlStableHTML=true;
  const tmp=document.createElement('div');
  function sameChecks(el,t){
    const a=el.querySelectorAll('input[type="checkbox"]'),b=t.querySelectorAll('input[type="checkbox"]');
    if(a.length!==b.length)return false;
    for(let i=0;i<a.length;i++){if(a[i].checked!==b[i].hasAttribute('checked'))return false;}
    return true;
  }
  Object.defineProperty(Element.prototype,'innerHTML',{
    configurable:true,enumerable:d.enumerable,get:d.get,
    set(v){
      if(!this.id||!IDS[this.id])return d.set.call(this,v);
      try{
        d.set.call(tmp,v);
        if(this.childNodes.length&&d.get.call(this)===d.get.call(tmp)&&sameChecks(this,tmp))return;
      }catch(e){}
      const h=this.offsetHeight;
      if(h>0){this.style.minHeight=h+'px';clearTimeout(this.__mlMH);this.__mlMH=setTimeout(()=>{this.style.minHeight='';},500);}
      return d.set.call(this,v);
    }
  });
})();