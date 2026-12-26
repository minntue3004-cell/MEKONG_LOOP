async function toggleMEKONGAI(){
  const box=document.getElementById('mekongAI'); if(!box)return;
  box.classList.toggle('show');
  box.setAttribute('aria-hidden',box.classList.contains('show')?'false':'true');
  if(box.classList.contains('show')) setTimeout(()=>document.getElementById('aiInput')?.focus(),80);
}
function addAIMessage(text,type){
  const b=document.getElementById('aiBody'); if(!b)return;
  const d=document.createElement('div'); d.className='aiMsg '+type; d.textContent=String(text||'');
  b.appendChild(d); b.scrollTop=b.scrollHeight;
}
function aiAnswer(q){
  const x=String(q||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim();
  if(/^(xin chao|chao|hello|hi|alo|hey)\b/.test(x))
    return 'Xin chào 👋 Mình là trợ lý MEKONG LOOP. Bạn có thể hỏi về đăng đơn, đăng chuyến, tìm xe, ghép đơn, chi phí, thanh toán, hồ sơ hoặc theo dõi giao hàng. Nếu câu hỏi chưa có trong dữ liệu, bạn vui lòng liên hệ hỗ trợ qua số 0799 255 796.';
  if(/mekong|la gi|gioi thieu|nen tang/.test(x))
    return 'MEKONG LOOP là nền tảng kết nối chủ hàng với nhà vận tải. Bạn có thể đăng nhu cầu vận chuyển hoặc đăng chuyến xe còn tải, sau đó hệ thống hỗ trợ tìm kết nối phù hợp.';
  if(/tim chuyen|xem chuyen|chuyen xe|di dau|di den|tuyen|diem di|diem den|hanh trinh/.test(x))
    return 'Bạn vào mục Khám phá hoặc Tìm phù hợp để xem chuyến xe. Có thể lọc theo điểm đi, điểm đến, ngày vận chuyển, loại xe và các điều kiện phù hợp.';
  if(/co hang|dang hang|dang don|chu hang|gui hang|tim xe|can tim xe/.test(x))
    return 'Bạn có hàng cần vận chuyển: đăng nhập → chọn Đăng đơn → chọn tỉnh/thành điểm đi và điểm đến → chọn phường/xã → nhập địa chỉ, ngày lấy hàng, giờ lấy hàng, khối lượng và thông tin hàng. Sau đó hệ thống sẽ gợi ý xe phù hợp.';
  if(/co xe|dang xe|dang chuyen|nha van tai|chu xe|con cho|tai trong con/.test(x))
    return 'Bạn có xe còn tải: đăng nhập → chọn Đăng chuyến → chọn điểm xuất phát, điểm đến, ngày giờ, loại xe, tải trọng và giá cước. Hệ thống dùng các thông tin này để tìm đơn phù hợp.';
  if(/thanh toan|chuyen tien|gui minh chung|minh chung thanh toan|qr thanh toan|anh thanh toan|han thanh toan|tra tien|da thanh toan|thanh toan bao nhieu/.test(x))
    return `💳 Thanh toán bảo đảm trên MEKONG LOOP:

1️⃣ Sau khi hai bên đã kết nối và chi phí đã chốt, Chủ hàng vào Quản lý → Thanh toán.
2️⃣ Kiểm tra đúng mã giao dịch, tuyến và số tiền.
3️⃣ Quét QR/thực hiện chuyển khoản theo thông tin hiển thị.
4️⃣ Tải ảnh minh chứng giao dịch thành công. Ảnh phải nhìn rõ số tiền và thời gian; không dùng ảnh QR thay cho ảnh giao dịch.
5️⃣ Giao dịch ở trạng thái Chờ Admin duyệt. Chỉ sau khi được duyệt, hệ thống mới ghi nhận tiền ở trạng thái giữ bảo đảm và cho phép tiếp tục quy trình giao hàng.

⚠️ Bản HTML hiện tại là prototype: chưa tự động nhận/chuyển tiền thật qua ngân hàng, VNPay hoặc MoMo.`;
  if(/chi phi|gia cuoc|cuoc van chuyen|tinh tien|bao nhieu tien|phi/.test(x))
    return 'Chi phí vận chuyển là khoản tiền đã chốt cho đơn/chuyến; thanh toán là bước chuyển khoản và gửi minh chứng. Số tiền cuối cùng cần xem ở giao dịch đã kết nối, không nên lấy con số dự toán ban đầu làm số tiền phải trả.';
  if(/ho so|cccd|can cuoc|xac minh|anh cccd|mat truoc|mat sau/.test(x))
    return 'Khi hoàn tất hồ sơ, bạn cần nhập CCCD hợp lệ và tải đủ 2 ảnh minh chứng CCCD: mặt trước và mặt sau. Hai ảnh này là bắt buộc để hoàn tất hồ sơ trước khi đăng đơn hoặc đăng chuyến.';
  if(/ket noi|ghep don|ghep hang|match|phu hop/.test(x))
    return 'Khi tìm được đơn hoặc chuyến phù hợp, bạn có thể gửi đề nghị kết nối. Hệ thống đối chiếu tuyến, thời gian, loại xe, tải trọng còn lại và điều kiện ghép.';
  if(/dang nhap|tai khoan|co can dang nhap|can dang nhap/.test(x))
    return 'Bạn có thể xem một số nội dung công khai mà chưa cần đăng nhập. Để đăng đơn, đăng chuyến, gửi đề nghị kết nối và quản lý giao dịch, bạn cần đăng nhập.';
  if(/loai hang|hang hoa|xe tai|xe lanh|container|bao quan/.test(x))
    return 'Khi đăng đơn, hãy ghi rõ loại hàng, khối lượng, số kiện, kích thước và yêu cầu bảo quản nếu có. Chọn loại xe phù hợp với đặc điểm hàng hóa.';
  if(/trang thai|giao hang|theo doi|dang o dau|vi tri xe/.test(x))
    return 'Sau khi kết nối, bạn có thể theo dõi tiến độ trong mục Quản lý. Nhà vận tải cập nhật từng bước giao hàng; các bước cần ảnh bằng chứng sẽ yêu cầu tải ảnh trước khi xác nhận.';
  if(/chinh sach|bao mat|dieu khoan|ho tro|lien he|admin/.test(x))
    return 'Bạn có thể xem Điều khoản, Bảo mật, Thanh toán và Hỗ trợ ở cuối trang. Nếu cần hỗ trợ riêng hoặc câu hỏi chưa có trong dữ liệu, vui lòng liên hệ bộ phận hỗ trợ qua số 0799 255 796.';
  return null;
}
async function sendUnknownQuestionToAdmin(question){
  try{
    const {data:{user}}=await db.auth.getUser();
    const r=await db.from('bm_ai_questions').insert({
      user_id:user?.id||null,
      question:String(question).slice(0,1000),
      status:'new',
      page:'customerCare'
    }).select('id').single();
    if(r.error) throw r.error;
    return true;
  }catch(err){
    console.warn('Không gửi được câu hỏi lạ về Admin:',err);
    return false;
  }
}
async function askMEKONGAI(q){
  if(!q)return;
  addAIMessage(q,'user');
  const answer=aiAnswer(q);
  setTimeout(()=>{
    if(answer){
      addAIMessage(answer,'bot');
    }else{
      addAIMessage('Mình chưa có câu trả lời cho câu hỏi này trong dữ liệu hiện có. Bạn vui lòng liên hệ bộ phận hỗ trợ qua số 0799 255 796 để được tư vấn trực tiếp nhé.','bot');
    }
  },180);
}
function sendMEKONGAI(){
  const i=document.getElementById('aiInput'); const q=i?.value.trim(); if(!q)return;
  i.value=''; askMEKONGAI(q);
}

(function(){
  function stopChatEvent(e){ e.stopPropagation(); }
  function bindChatControls(){
    const box=document.getElementById('mekongAI'); if(!box)return false;
    /* v16: bỏ chặn sự kiện trên nút chat (làm nút Gửi/gợi ý không bấm được) */
    const inp=box.querySelector('#aiInput');
    if(inp){
      inp.addEventListener('keydown',e=>{
        e.stopPropagation();
        if(e.key==='Enter'){e.preventDefault();window.sendMEKONGAI?.();}
      },false);
    }
    return true;
  }
  window.addEventListener('DOMContentLoaded',bindChatControls);
  setTimeout(bindChatControls,0);

  function aiOrderBox(){
    const box=document.getElementById('mekongAI'); if(!box)return null;
    let el=document.getElementById('mlAIOrderSuggestions');
    if(!el){
      el=document.createElement('div'); el.id='mlAIOrderSuggestions'; el.className='ml-ai-order-suggestions';
      const input=box.querySelector('.aiInput');
      if(input) input.parentNode.insertBefore(el,input);
      else box.appendChild(el);
    }
    return el;
  }
  function fmtAI(v){try{return typeof fmtMoney==='function'?fmtMoney(v):Number(v||0).toLocaleString('vi-VN')}catch(_){return Number(v||0).toLocaleString('vi-VN')}}
  function escAI(v){try{return esc(String(v??''))}catch(_){return String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}}

  window.hideAIOrderSuggestions=function(){const el=document.getElementById('mlAIOrderSuggestions');if(el)el.innerHTML='';};
  window.selectAIShipment=function(id){
    const cacheNow=(typeof shipmentsCache!=='undefined'&&Array.isArray(shipmentsCache))
      ? shipmentsCache : (window.shipmentsCache||[]);
    const s=cacheNow.find(x=>String(x.id)===String(id));
    if(!s)return;
    if(typeof currentRole!=='undefined' && currentRole==='carrier'){
      window.activeChatMatchId=null;
      try{
        selected=selected||{};
        selected[String(s.id)]=Number(s.weight||0);
      }catch(_){}
      try{
        if(typeof updateSelectedUI==='function')updateSelectedUI();
        if(typeof renderCarrierFinal==='function')renderCarrierFinal();
      }catch(_){}
      const target=document.getElementById('mlCarrierOrderPicker')
        ||document.getElementById('mlCarrierAutoSuggestionBox');
      target?.scrollIntoView({behavior:'smooth',block:'start'});
      addAIMessage('✅ Đã chọn '+(s.order_code||('DH-'+s.id))+'. Đơn đã được đưa vào phần chọn hàng để bạn kiểm tra và tiếp tục ghép.', 'bot');
    }else{
      try{go('matching');}catch(_){}
    }
  };

  window.showAICompatibleOrders=function(question){
    const el=aiOrderBox(); if(!el)return;
    const role=typeof currentRole!=='undefined'?currentRole:'';
    if(role!=='carrier'){
      el.innerHTML='<div class="muted" style="font-size:11px">Chức năng gợi ý đơn phù hợp dành cho Nhà vận tải. Hãy đăng nhập bằng vai trò Nhà vận tải.</div>';
      return;
    }
    let trip=typeof currentTrip!=='undefined'&&currentTrip?currentTrip:null;
    if(!trip){
      const mine=(window.tripsCache||[]).filter(t=>String(t.user_id||'')===String(currentUserId||'') && !['Hoàn tất','Đã hủy'].includes(t.status));
      trip=mine[0]||null;
    }
    if(!trip){
      el.innerHTML='<div class="muted" style="font-size:11px">🚚 Hãy chọn một chuyến xe trước để hệ thống tìm đơn hàng phù hợp.</div>';
      return;
    }
    const mineId=String(currentUserId||'');
    const rows=(window.shipmentsCache||[]).filter(s=>String(s.user_id||'')!==mineId && !['Đã ghép','Hoàn tất','Đã hủy','Đã giao hàng'].includes(String(s.status||'')))
      .map(s=>{let c={ok:false,reason:'Không đủ điều kiện'},score=0;try{c=getShipmentCompatibility(s,trip)||c;score=typeof matchScore==='function'?Number(matchScore(s,trip)||0):0}catch(_){} return {...s,_c:c,_score:score};})
      .filter(s=>s._c.ok && s._score>=60)
      .sort((a,b)=>b._score-a._score || Number(a.weight||0)-Number(b.weight||0))
      .slice(0,5);
    if(!rows.length){el.innerHTML='<div class="muted" style="font-size:11px">🔎 Hiện chưa có đơn đủ điều kiện cho chuyến <b>'+escAI(trip.trip_code||'đang chọn')+'</b>.</div>';return;}
    el.innerHTML='<div class="ml-ai-order-title">📦 Đơn hàng phù hợp với '+escAI(trip.trip_code||'chuyến xe')+'</div>'+rows.map(s=>`<div class="ml-ai-order-card"><div class="ml-ai-order-info"><b>${escAI(s.order_code||'Đơn hàng')}</b> · ${fmtAI(s.weight||0)} tấn · <b>${s._score}%</b><br><span class="muted">${escAI(s.origin||'')} → ${escAI(s.destination||'')} · ${escAI(s.departure_date||'')}${s.departure_time?' · '+escAI(s.departure_time):''}</span></div><button type="button" class="btn green" onclick="selectAIShipment('${escAI(s.id)}')">Chọn</button></div>`).join('');
    bindChatControls();
  };

  const oldSend=window.sendMEKONGAI;
  window.sendMEKONGAI=function(){
    const i=document.getElementById('aiInput'); const q=i?.value.trim(); if(!q)return;
    i.value='';
    if(typeof oldSend==='function')oldSend(q);
    else if(typeof askMEKONGAI==='function')askMEKONGAI(q);
    if(/tim hang|tim don|hang phu hop|don phu hop|co hang|tim hang phu hop|de xuat hang/i.test(q.normalize('NFD').replace(/[\u0300-\u036f]/g,''))){
      setTimeout(()=>showAICompatibleOrders(q),220);
    }else if(!/chao|hello|chi phi|thanh toan/i.test(q.normalize('NFD').replace(/[\u0300-\u036f]/g,''))){
      setTimeout(()=>hideAIOrderSuggestions(),250);
    }
  };
})();