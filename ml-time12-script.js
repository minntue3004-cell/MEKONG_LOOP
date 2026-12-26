(function(){
  'use strict';
  if(window.__mlTime12Installed) return;
  window.__mlTime12Installed=true;

  // Các ô giờ của đăng đơn (sTime, sLatestTime), đăng chuyến (tTime) và form sửa (eTime).
  // Giá trị thật vẫn là chuỗi 24 giờ "HH:MM" nằm trong input ẩn cùng id,
  // nên toàn bộ code kiểm tra giờ/ghép xe cũ đọc .value như trước.
  var IDS=['sTime','sLatestTime','tTime','eTime'];
  var valueDesc=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value');

  function pad(n){return (n<10?'0':'')+n;}

  // Nhận "14:30", "14:30:00", "2:30 PM", "02:30pm" -> {H,M} (24 giờ)
  function parseAny(v){
    var m=/^\s*(\d{1,2}):(\d{2})(?::\d{2}(?:\.\d+)?)?\s*([AaPp][Mm])?\s*$/.exec(String(v==null?'':v));
    if(!m) return null;
    var H=+m[1], M=+m[2], s=m[3];
    if(M>59) return null;
    if(s){
      if(H<1||H>12) return null;
      H=H%12; if(s.toUpperCase()==='PM') H+=12;
    }else if(H>23) return null;
    return {H:H,M:M};
  }
  function to24(h12,m,ap){
    var H=(+h12)%12; if(ap==='PM') H+=12;
    return pad(H)+':'+pad(+m);
  }
  function caption(h12,m,ap){
    var s='= '+to24(h12,m,ap)+' (24 giờ)';
    if(+h12===12) s+= ap==='AM' ? ' · nửa đêm' : ' · giữa trưa';
    return s;
  }
  function opt(v,t){var o=document.createElement('option');o.value=v;o.textContent=t;return o;}
  function sel(label,cls){var s=document.createElement('select');s.className=cls;s.setAttribute('aria-label',label);return s;}
  function fire(el,type){el.dispatchEvent(new Event(type,{bubbles:true}));}

  function paint(w){
    var hv=w.h.value, mv=w.m.value, av=w.ap.value;
    var any=!!(hv||mv!==''||av), all=!!(hv&&mv!==''&&av);
    [w.h,w.m,w.ap].forEach(function(s){s.classList.toggle('ml-time12-miss',any&&!all&&s.value==='');});
    w.note.textContent= all ? caption(hv,mv,av) : (any ? 'Chọn đủ giờ, phút và AM/PM.' : '');
    w.el.classList.remove('ml-time12-bad');
  }
  function refreshFromValue(inp){
    var w=inp.__mlT12; if(!w) return;
    var p=parseAny(valueDesc.get.call(inp));
    if(p){
      w.h.value=String((p.H%12)||12); w.m.value=String(p.M); w.ap.value=p.H>=12?'PM':'AM';
    }else{
      w.h.value=''; w.m.value=''; w.ap.value='';
    }
    paint(w);
    markOrder();
  }
  // Giờ giao dự kiến phải sau giờ lấy hàng (cùng ngày) - giữ đúng quy tắc cũ
  function markOrder(){
    [['sTime','sLatestTime'],['eTime','eLatestTime']].forEach(function(pair){
      var a=document.getElementById(pair[0]), b=document.getElementById(pair[1]);
      if(!b||!b.__mlT12) return;
      var av=a?a.value:'', bv=b.value, w=b.__mlT12;
      if(av&&bv&&bv<=av){
        w.el.classList.add('ml-time12-bad');
        var ph=w.h.value, pa=w.ap.value;
        w.note.textContent=(+ph===12&&pa==='AM')
          ? '12:00 AM là 0 giờ sáng (nửa đêm) nên sớm hơn giờ lấy hàng. Muốn chọn 12 giờ trưa, hãy chọn PM.'
          : 'Giờ nhận hàng muộn nhất phải sau giờ lấy hàng (cùng ngày).';
      }else if(w.el.classList.contains('ml-time12-bad')){
        paint(w);
      }
    });
  }
  // Gợi ý AM/PM hợp lý: ô "muộn nhất" chọn buổi nào cho giờ SAU giờ lấy hàng; ô khác theo giờ làm việc thông thường.
  function guessAp(inp,h12,mm){
    var pair={sLatestTime:'sTime',eLatestTime:'eTime'}[inp.id];
    if(pair){
      var a=document.getElementById(pair), av=a?a.value:'';
      if(av){
        var order=(h12===12)?['PM','AM']:['AM','PM'];
        for(var k=0;k<order.length;k++){ if(to24(h12,mm,order[k])>av) return order[k]; }
        return 'PM';
      }
    }
    return (h12===12||h12<=6)?'PM':'AM';
  }
  function onUser(inp){
    var w=inp.__mlT12;
    if(w.h.value===''){ w.m.value=''; w.ap.value=''; }          // chọn lại "Giờ" = xoá ô (dùng cho ô không bắt buộc)
    else if(w.m.value===''){ w.m.value='0'; }                    // chọn giờ xong tự điền :00
    if(w.h.value!==''&&w.ap.value===''){ w.ap.value=guessAp(inp,+w.h.value,+w.m.value); }
    var hv=w.h.value, mv=w.m.value, av=w.ap.value;
    var v=(hv&&mv!==''&&av)?to24(hv,mv,av):'';
    var old=valueDesc.get.call(inp);
    valueDesc.set.call(inp,v);
    paint(w);
    if(old!==v){ fire(inp,'input'); fire(inp,'change'); }
    markOrder();
  }

  function enhance(inp){
    if(!inp||inp.__mlT12||inp.tagName!=='INPUT') return;
    var t=(inp.getAttribute('type')||'').toLowerCase();
    if(t!=='time'&&t!=='text') return;                           // time gốc, hoặc text do lớp "24h" cũ tạo ra
    var p=parseAny(valueDesc.get.call(inp));
    ['required','min','max','step','pattern','placeholder','maxlength','inputmode'].forEach(function(a){inp.removeAttribute(a);});
    inp.type='hidden';
    inp.setAttribute('data-ml-time12','1');
    inp.dataset.ml24='1';                                        // để lớp cũ không biến lại thành ô gõ 24h
    valueDesc.set.call(inp,p?pad(p.H)+':'+pad(p.M):'');

    var el=document.createElement('div');
    el.className='ml-time12'; el.setAttribute('role','group'); el.setAttribute('data-for',inp.id);
    var h=sel('Giờ','ml-time12-h'), m=sel('Phút','ml-time12-m'), ap=sel('Buổi: AM hoặc PM','ml-time12-ap');
    h.appendChild(opt('','Giờ'));  [12,1,2,3,4,5,6,7,8,9,10,11].forEach(function(i){h.appendChild(opt(String(i),pad(i)));});
    m.appendChild(opt('','Phút')); for(var j=0;j<60;j++) m.appendChild(opt(String(j),pad(j)));
    ap.appendChild(opt('','AM/PM')); ap.appendChild(opt('AM','AM')); ap.appendChild(opt('PM','PM'));
    var sep=document.createElement('span'); sep.className='ml-time12-sep'; sep.textContent=':'; sep.setAttribute('aria-hidden','true');
    var note=document.createElement('div'); note.className='ml-time12-note'; note.setAttribute('aria-live','polite');
    el.appendChild(h); el.appendChild(sep); el.appendChild(m); el.appendChild(ap); el.appendChild(note);
    inp.parentNode.insertBefore(el,inp.nextSibling);

    inp.__mlT12={el:el,h:h,m:m,ap:ap,note:note};
    // Code khác gán .value (reset form, nạp dữ liệu khi sửa) vẫn cập nhật được ô chọn
    Object.defineProperty(inp,'value',{configurable:true,
      get:function(){return valueDesc.get.call(this);},
      set:function(v){var q=parseAny(v);valueDesc.set.call(this,q?pad(q.H)+':'+pad(q.M):'');refreshFromValue(this);}
    });
    [h,m,ap].forEach(function(s){s.addEventListener('change',function(){onUser(inp);});});
    refreshFromValue(inp);
  }
  function enhanceAll(){IDS.forEach(function(id){try{enhance(document.getElementById(id));}catch(e){console.warn('ml-time12',id,e);}});}

  enhanceAll();
  document.addEventListener('DOMContentLoaded',enhanceAll);
  window.addEventListener('load',enhanceAll);
  // Form sửa đơn/chuyến được dựng lại mỗi lần mở -> chỉ theo dõi riêng khung #editModal (không theo dõi cả body)
  function watchModal(){
    var modal=document.getElementById('editModal');
    if(!modal||modal.__mlT12Watch) return;
    modal.__mlT12Watch=true;
    new MutationObserver(enhanceAll).observe(modal,{childList:true,subtree:true});
  }
  watchModal();
  document.addEventListener('DOMContentLoaded',watchModal);
})();