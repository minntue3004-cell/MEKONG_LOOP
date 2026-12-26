const SUPABASE_URL = "https://iyjdphsdzsihoiikokxt.supabase.co";
const SUPABASE_KEY = "sb_publishable_qTiecFpDdWnwweLSXWrshQ_nZpRyUA0";
const db = (window.supabase&&window.supabase.createClient)?window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY):(function(){
  /* Thư viện Supabase không tải được (mạng yếu/bị chặn): không để cả web chết */
  console.warn('Supabase CDN không tải được');
  var q={};['select','insert','update','delete','eq','neq','order','limit','single','maybeSingle','in','or','upsert','gte','lte','ilike'].forEach(function(k){q[k]=function(){return q}});
  q.then=function(r){return Promise.resolve({data:null,error:{message:'Không kết nối được máy chủ. Vui lòng kiểm tra mạng và tải lại trang.'}}).then(r)};
  var fail=async function(){return {data:null,error:{message:'Không kết nối được máy chủ. Vui lòng kiểm tra mạng và tải lại trang.'}}};
  return {from:function(){return q},rpc:function(){return q},auth:{getSession:async function(){return {data:{session:null}}},getUser:async function(){return {data:{user:null}}},onAuthStateChange:function(){return {data:{subscription:{unsubscribe:function(){}}}}},signUp:fail,signInWithPassword:fail,signOut:async function(){return {}}},storage:{from:function(){return {upload:fail,getPublicUrl:function(){return {data:{publicUrl:''}}}}}},channel:function(){var c={on:function(){return c},subscribe:function(){return c}};return c},removeChannel:function(){}};
})();

const pages = ["home","explore","shipment","trip","matching","detail","confirm","profile","dashboard","policy","admin"];
let shipmentsCache = [];
let tripsCache = [];
let selected = {};
let currentTrip = null;
let currentTripId = null;
let ownerSelectedShipmentId = "";
let currentUserId = null;
let autoSuggestions = [];
let currentRole = "";
let profilesCache = [];
let matchesCache = [];
let deliveryUpdatesCache = [];
let notificationsCache = [];
let chatMessagesCache = [];
var paymentsCache = [];
let notificationAudioContext = null;
let soundInitialized = false;
let knownChatMessageIds = new Set();
let knownPendingMatchIds = new Set();
let knownNotificationIds = new Set();
let matchWatcher = null;
let previousConfirmedMatchIds = new Set();
let realtimeChannels = [];
let editingEntity = null;
let activeChatMatchId = null;
let ratingTarget = null;

/* MEKONG FIX: biến khai báo bằng let không tự thành thuộc tính của window.
   Nhiều script vá phía sau đọc window.shipmentsCache / window.currentRole ... nên luôn nhận undefined.
   Cầu nối này cho window.X trỏ thẳng vào biến thật (đọc + ghi cùng một nơi). */
(function(){
  const map={
    shipmentsCache:[()=>shipmentsCache,v=>{shipmentsCache=v;}],
    tripsCache:[()=>tripsCache,v=>{tripsCache=v;}],
    matchesCache:[()=>matchesCache,v=>{matchesCache=v;}],
    profilesCache:[()=>profilesCache,v=>{profilesCache=v;}],
    currentUserId:[()=>currentUserId,v=>{currentUserId=v;}],
    currentRole:[()=>currentRole,v=>{currentRole=v;}],
    selected:[()=>selected,v=>{selected=v;}],
    currentTrip:[()=>currentTrip,v=>{currentTrip=v;}],
    currentTripId:[()=>currentTripId,v=>{currentTripId=v;}],
    ownerSelectedShipmentId:[()=>ownerSelectedShipmentId,v=>{ownerSelectedShipmentId=v;}],
    autoSuggestions:[()=>autoSuggestions,v=>{autoSuggestions=v;}]
  };
  Object.keys(map).forEach(k=>{
    try{ Object.defineProperty(window,k,{configurable:true,enumerable:true,get:map[k][0],set:map[k][1]}); }catch(e){ console.warn('bridge fail',k,e); }
  });
})();

function fmt(n){ return Number(n||0).toLocaleString("vi-VN",{maximumFractionDigits:1}); }
function esc(v){ return String(v??"").replace(/[&<>"']/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[m])); }

function normalizeRole(role){
  const r=String(role||"").toLowerCase().trim();
  if(r.includes("admin") || r.includes("quản trị") || r.includes("quan tri")) return "admin";
  if(r.includes("vận") || r.includes("van") || r.includes("carrier")) return "carrier";
  if(r.includes("chủ") || r.includes("chu") || r.includes("owner")) return "owner";
  return "";
}
function roleLabel(role){
  const r=normalizeRole(role);
  return r==="admin"?"Admin":r==="owner"?"Chủ hàng":r==="carrier"?"Chủ xe / Nhà vận tải":"Chưa xác định";
}

async function getCurrentRole(){
  const profile=await getProfile();
  const {data:{user}}=await db.auth.getUser();
  return normalizeRole(profile?.role || user?.user_metadata?.role || "");
}

function applyRoleUI(role){
  currentRole=normalizeRole(role);
  document.body.classList.toggle("ml-role-owner", currentRole==="owner");
  document.body.classList.toggle("ml-role-carrier", currentRole==="carrier");
  document.body.classList.toggle("ml-role-admin", currentRole==="admin");
  const guestExploreNav=document.querySelector('.guestExploreNav');
  const loggedExploreSide=document.querySelector('.loggedExploreSide');
  const loggedMatchingNav=document.querySelector('.loggedMatchingNav');
  if(guestExploreNav) guestExploreNav.style.display=currentRole?'none':'';
  if(loggedExploreSide) loggedExploreSide.style.display=currentRole?'':'none';
  if(loggedMatchingNav) loggedMatchingNav.style.display=currentRole?'':'none';
  document.querySelectorAll("[data-role]").forEach(el=>{
    const r=el.dataset.role;
    el.style.display=(r===currentRole)?"":"none";
  });
  document.querySelectorAll(".adminOnly").forEach(el=>{el.style.display=currentRole==="admin"?"":"none";});
  const owner=currentRole==="owner", carrier=currentRole==="carrier", admin=currentRole==="admin";
  const title=document.getElementById("matchingTitle"), sub=document.getElementById("matchingSubtitle");
  if(title) title.textContent=owner?"🔎 Tìm xe phù hợp":carrier?"🔎 Tìm đơn hàng phù hợp":"🔎 Tìm kiếm phù hợp";
  if(sub) sub.textContent=owner?"Xem các chuyến xe còn tải trống phù hợp với đơn hàng của bạn.":carrier?"Xem các đơn hàng phù hợp với chuyến xe bạn đã đăng.":admin?"Admin có thể theo dõi dữ liệu hệ thống tại Quản trị MEKONG LOOP.":"Đăng nhập và chọn loại tài khoản để bắt đầu tìm kiếm.";
  const carrierPanel=document.getElementById("carrierMatchingPanel");
  const orders=document.getElementById("suitableOrdersCard");
  const vehicles=document.getElementById("suitableVehiclesCard");
  const optimal=document.getElementById("carrierOptimalCard");
  const auto=document.getElementById("autoMatchCard");
  const merge=document.getElementById("mergeSuggestionCard");
  if(carrierPanel) carrierPanel.style.display=carrier?"":"none";
  if(orders) orders.style.display=carrier?"":"none";
  if(vehicles) vehicles.style.display=owner?"":"none";
  if(optimal) optimal.style.display=carrier?"":"none";
  if(auto) auto.style.display=carrier?"":"none";
  if(merge) merge.style.display=carrier?"":"none";

  // Chủ hàng chỉ thấy Tìm xe; nhà vận tải chỉ thấy Tìm hàng.
  const matchingNav=document.getElementById("loggedMatchingNav");
  const matchingSide=document.getElementById("homeMatchingSide");
  const matchingFeature=document.getElementById("homeMatchingFeature");
  if(matchingNav) matchingNav.textContent=owner?"🔎 Tìm xe":carrier?"📦 Tìm hàng":"🔎 Tìm kiếm phù hợp";
  if(matchingSide) matchingSide.innerHTML=owner?'<span class="sideIcon">🔎</span>Tìm xe':'<span class="sideIcon">📦</span>Tìm hàng';
  if(matchingFeature) matchingFeature.innerHTML=owner
    ? '<div class="ficon">🔎</div><div><h4>Tìm xe</h4><p>Tìm chuyến xe phù hợp với đơn hàng của bạn</p></div><b>›</b>'
    : '<div class="ficon">📦</div><div><h4>Tìm hàng</h4><p>Tìm đơn hàng phù hợp với chuyến xe của bạn</p></div><b>›</b>';

  if(owner && document.getElementById("ownerShipmentSelect")) renderOwnerShipmentOptions();
  const dashShipment=document.querySelector('#dashboard .card:nth-of-type(1)');
  const dashTrips=document.querySelector('#dashboard .card:nth-of-type(2)');
  if(dashShipment) dashShipment.style.display=owner?"":"none";
  if(dashTrips) dashTrips.style.display=carrier?"":"none";
  const dashManage=document.querySelector('#dashboard .card:nth-of-type(3)');
  if(dashManage){
    /* Không đổi tiêu đề thẻ này nữa: đây là thẻ Thông báo. */
  }
  const adminPage=document.getElementById("admin");
  if(adminPage && currentRole!=="admin" && adminPage.classList.contains("active")){
    adminPage.classList.remove("active"); document.getElementById("home")?.classList.add("active");
  }
}

function getLocalPrivateProfile(userId){
  try{return JSON.parse(localStorage.getItem("bm_private_profile_"+userId)||"null")}catch(e){return null;}
}
function profileIsComplete(p){
  return !!(
    p &&
    String(p.citizen_id||"").trim() &&
    String(p.email||"").trim() &&
    String(p.citizen_front_image||"").trim() &&
    String(p.citizen_back_image||"").trim()
  );
}
async function loadPrivateProfile(){
  const {data:{user}}=await db.auth.getUser(); if(!user)return null;
  let profile=null;
  try{
    // Dùng * để tương thích cả schema cũ và schema đã có 2 cột ảnh minh chứng.
    const r=await db.from("bm_private_profiles").select("*").eq("user_id",user.id).maybeSingle();
    if(!r.error) profile=r.data;
  }catch(e){}
  const local=getLocalPrivateProfile(user.id)||{};
  const localEvidence=(()=>{
    try{
      const all=JSON.parse(localStorage.getItem('mekong_loop_citizen_evidence_v1')||'{}');
      return all[String(user.id)]||{};
    }catch(e){return {};}
  })();
  if(!profile && !Object.keys(local).length && !localEvidence.front && !localEvidence.back) return null;
  return {
    ...(local||{}),
    ...(profile||{}),
    citizen_front_image:profile?.citizen_front_image||local?.citizen_front_image||localEvidence.front||'',
    citizen_back_image:profile?.citizen_back_image||local?.citizen_back_image||localEvidence.back||''
  };
}
function toggleCompanyProfileFields(){
  const has=document.getElementById("pHasCompany")?.value==="Có";
  const addr=document.getElementById("pCompanyAddress"),tax=document.getElementById("pTaxCode");
  if(addr)addr.required=has; if(tax)tax.required=has;
  const l=document.getElementById("companyAddressLabel"),tl=document.getElementById("taxOptionalLabel");
  if(l)l.textContent=has?"*":"(nếu có)"; if(tl)tl.textContent=has?"*":"(nếu có)";
}
async function openProfile(){
  if(!(await requireLogin()))return;
  const {data:{user}}=await db.auth.getUser(); const publicProfile=await getProfile(); const p=await loadPrivateProfile();
  document.getElementById("pName").value=publicProfile?.name||user?.user_metadata?.name||"";
  document.getElementById("pPhone").value=publicProfile?.phone||user?.user_metadata?.phone||"";
  document.getElementById("pEmail").value=p?.email||"";
  document.getElementById("pCitizenId").value=p?.citizen_id||"";
  document.getElementById("pHasCompany").value=p?.has_company?"Có":"Không";
  document.getElementById("pCompanyAddress").value=p?.company_address||"";
  document.getElementById("pTaxCode").value=p?.tax_code||"";
  toggleCompanyProfileFields();
  window.__citizenEvidenceFront=p?.citizen_front_image||'';
  window.__citizenEvidenceBack=p?.citizen_back_image||'';
  if(typeof renderCitizenEvidencePreviews==='function') renderCitizenEvidencePreviews();
}
async function saveProfile(){
  const {data:{user}}=await db.auth.getUser(); if(!user){openAccount("register");return;}
  const name=document.getElementById("pName").value.trim(),email=document.getElementById("pEmail").value.trim(),citizen=document.getElementById("pCitizenId").value.trim();
  const hasCompany=document.getElementById("pHasCompany").value==="Có",companyAddress=document.getElementById("pCompanyAddress").value.trim(),taxCode=document.getElementById("pTaxCode").value.trim();
  const notice=document.getElementById("profileNotice");
  const front=String(window.__citizenEvidenceFront||'').trim();
  const back=String(window.__citizenEvidenceBack||'').trim();

  if(!isValidName(name)||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||!isValidCitizenId(citizen)){
    notice.innerHTML='<div class="notice" style="color:#b42318;background:#fff1f0;border:1px solid #fecdca">❌ Họ tên, email hợp lệ và CCCD đúng 12 số là bắt buộc.</div>';return;
  }
  if(!front||!back){
    notice.innerHTML='<div class="notice" style="color:#b42318;background:#fffaf0;border:1px solid #f0c36a">❌ Hồ sơ chưa hoàn tất. Bạn bắt buộc phải tải đủ <b>2 ảnh minh chứng CCCD: mặt trước và mặt sau</b>.</div>';
    document.querySelector('.citizenEvidenceBox')?.scrollIntoView({behavior:'smooth',block:'center'});
    return;
  }
  if(!isValidTaxCode(taxCode)){
    notice.innerHTML='<div class="notice" style="color:#b42318;background:#fff1f0;border:1px solid #fecdca">❌ Mã số thuế phải gồm 10 hoặc 13 chữ số.</div>';return;
  }
  if(hasCompany && (!companyAddress||!taxCode)){
    notice.innerHTML='<div class="notice" style="color:#b42318;background:#fff1f0;border:1px solid #fecdca">❌ Khi có thông tin công ty, cần nhập địa chỉ công ty và mã số thuế.</div>';return;
  }
  try{
    const dup=await db.from("bm_private_profiles").select("user_id").eq("citizen_id",citizen).neq("user_id",user.id).maybeSingle();
    if(dup.error) throw dup.error;
    if(dup.data){notice.innerHTML='<div class="notice" style="color:#b42318;background:#fff1f0;border:1px solid #fecdca">❌ CCCD này đã được sử dụng cho một tài khoản khác.</div>';return;}
  }catch(e){ console.warn("Không kiểm tra được CCCD trùng:",e.message); }

  const privateData={
    user_id:user.id,email,citizen_id:citizen,has_company:hasCompany,
    company_address:companyAddress,tax_code:taxCode,
    citizen_front_image:front,citizen_back_image:back
  };
  let saved=false;
  try{
    const r=await db.from("bm_private_profiles").upsert(privateData,{onConflict:"user_id"});
    saved=!r.error;
    if(r.error) console.warn("Không lưu được ảnh vào Supabase; dùng lưu cục bộ cho prototype:",r.error.message);
  }catch(e){ console.warn("Lỗi lưu hồ sơ:",e); }
  if(!saved){
    try{
      localStorage.setItem("bm_private_profile_"+user.id,JSON.stringify(privateData));
      saved=true;
    }catch(e){
      notice.innerHTML='<div class="notice" style="color:#b42318;background:#fff1f0;border:1px solid #fecdca">❌ Ảnh minh chứng quá lớn hoặc bộ nhớ trình duyệt không đủ. Hãy chọn ảnh rõ nhưng dung lượng nhỏ hơn.</div>';
      return;
    }
  }
  try{await db.from("bm_profiles").update({name,phone:document.getElementById("pPhone").value.trim()}).eq("id",user.id);}catch(e){}
  notice.innerHTML='<div class="capacity">✅ Hồ sơ đã hoàn tất. Đã ghi nhận CCCD và đủ 2 ảnh minh chứng mặt trước + mặt sau. Bạn có thể đăng đơn/đăng chuyến.</div>';
  await updateAccountUI();
  if(typeof showMLSuccessToast==='function') showMLSuccessToast('Cập nhật hồ sơ thành công');
}
async function changeMyPassword(){
  const msg=document.getElementById('changePasswordMsg');
  const current=document.getElementById('currentPassword')?.value||'';
  const next=document.getElementById('newPassword')?.value||'';
  const confirm=document.getElementById('confirmNewPassword')?.value||'';
  if(!current){msg.innerHTML='<span style="color:#dc2626">❌ Nhập mật khẩu hiện tại.</span>';return;}
  if(!validStrongPassword(next)){msg.innerHTML='<span style="color:#dc2626">❌ Mật khẩu mới phải có ít nhất 8 ký tự và không chứa khoảng trắng.</span>';return;}
  if(next!==confirm){msg.innerHTML='<span style="color:#dc2626">❌ Hai mật khẩu mới không giống nhau.</span>';return;}
  if(next===current){msg.innerHTML='<span style="color:#dc2626">❌ Mật khẩu mới phải khác mật khẩu hiện tại.</span>';return;}
  try{
    const {data:{user}}=await db.auth.getUser(); if(!user){msg.innerHTML='<span style="color:#dc2626">❌ Phiên đăng nhập đã hết. Vui lòng đăng nhập lại.</span>';return;}
    const phone=(user.user_metadata?.phone||user.email?.split('@')[0]||'').replace(/\D/g,'');
    const email=user.email||phoneLoginEmail(phone);
    const reauth=await db.auth.signInWithPassword({email,password:current});
    if(reauth.error){msg.innerHTML='<span style="color:#dc2626">❌ Mật khẩu hiện tại không đúng.</span>';return;}
    const upd=await db.auth.updateUser({password:next});
    if(upd.error) throw upd.error;
    document.getElementById('currentPassword').value='';document.getElementById('newPassword').value='';document.getElementById('confirmNewPassword').value='';
    msg.innerHTML='<span style="color:#087a4d">✅ Đổi mật khẩu thành công. Mật khẩu mới đã được cập nhật trong Supabase Auth.</span>';
  }catch(err){msg.innerHTML='<span style="color:#dc2626">❌ '+esc(String(err?.message||'Không thể đổi mật khẩu.'))+'</span>';}
}

async function renderAdminPasswordResets(){
  const body=document.getElementById('adminPasswordResetsTable'); if(!body||currentRole!=='admin')return;
  const r=await db.from('bm_password_reset_requests').select('*').order('created_at',{ascending:false}).limit(100);
  if(r.error){body.innerHTML='<tr><td colspan="6" class="muted">Không đọc được yêu cầu. Hãy chạy SQL và kiểm tra RLS.</td></tr>';return;}
  const list=r.data||[];
  body.innerHTML=list.length?list.map(x=>{
    const mask=String(x.citizen_id||'').replace(/^(\d{8})(\d{4})$/,'••••••••$2');
    const action=x.status==='pending'?`<button class="btn green" onclick="adminApprovePasswordReset('${esc(String(x.id))}')">✓ Duyệt & tạo mã</button> <button class="btn danger" onclick="adminRejectPasswordReset('${esc(String(x.id))}')">✕ Từ chối</button>`:(x.status==='approved'?'<span class="small">Đã duyệt · chờ người dùng đặt mật khẩu</span>':'<span class="small">'+esc(x.status)+'</span>');
    return `<tr><td>${x.created_at?new Date(x.created_at).toLocaleString('vi-VN'):'—'}</td><td>${esc(x.phone||'—')}</td><td>${esc(mask)}</td><td>${esc(x.status||'—')}</td><td>${esc(x.admin_note||'—')}</td><td>${action}</td></tr>`;
  }).join(''):'<tr><td colspan="6" class="muted">Chưa có yêu cầu.</td></tr>';
}
async function adminApprovePasswordReset(id){
  if(!(await requireAdmin()))return;
  try{
    const data=await callPasswordRecovery({action:'approve_reset',request_id:id});
    await renderAdminPasswordResets();
    alert('✅ Đã duyệt. Mã cấp lại dùng một lần: '+(data.verification_code||data.code||'—')+'\n\nGửi mã này cho đúng chủ tài khoản. Không lưu mã trong ghi chú công khai.');
  }catch(err){alert('❌ Không thể duyệt: '+String(err?.message||err));}
}
async function adminRejectPasswordReset(id){
  if(!(await requireAdmin()))return;
  const note=prompt('Lý do từ chối (không bắt buộc):','Thông tin xác minh chưa phù hợp');
  const r=await db.from('bm_password_reset_requests').update({status:'rejected',admin_note:note||null,processed_at:new Date().toISOString()}).eq('id',id).eq('status','pending');
  if(r.error){alert('❌ Không thể từ chối: '+r.error.message);return;}
  await renderAdminPasswordResets(); alert('Đã từ chối yêu cầu.');
}

async function ensureProfileComplete(target){
  const p=await loadPrivateProfile();
  if(profileIsComplete(p))return true;
  alert("Bạn cần hoàn tất Hồ sơ tài khoản (CCCD và email) trước khi đăng.");
  await go("profile"); await openProfile();
  return false;
}

async function getProfile(){
  const {data:{user}} = await db.auth.getUser();
  if(!user) return null;
  const {data,error} = await db.from("bm_profiles").select("*").eq("id",user.id).single();
  if(error){ console.warn("Không lấy được profile:",error.message); return null; }
  return {...data,email:user.email};
}

/* v16: tên hiển thị – không lộ email nội bộ @backhaulmatch.local */
function mlFormatPhone(d){
  d=String(d||"").replace(/\D/g,"");
  if(d.startsWith("84")&&d.length>=11) d="0"+d.slice(2);
  if(/^0\d{9}$/.test(d)) return d.replace(/^(\d{4})(\d{3})(\d{3})$/,"$1 $2 $3");
  return "";
}
function mlAccountDisplay(profile,user){
  const email=String((user&&user.email)||"");
  const internal=/@backhaulmatch\.local$/i.test(email);
  const phone=mlFormatPhone((profile&&profile.phone)||(internal?email.split("@")[0]:"")||(user&&user.phone)||"");
  let name=String((profile&&profile.name)||(user&&user.user_metadata&&user.user_metadata.name)||"").trim();
  if(!name||name.includes("@")) name=phone||(user&&user.is_anonymous?"Tài khoản demo":"Tài khoản");
  let sub=name===phone?"":phone;
  if(!sub&&!phone&&email&&!internal&&email!==name) sub=email;
  return {name,sub};
}
async function updateAccountUI(){
  const btn=document.getElementById("accountBtn");
  const {data:{session}}=await db.auth.getSession();
  if(session){
    const profileLink=document.getElementById("profileLink");
    if(profileLink) profileLink.classList.add("show");
    const profile=await getProfile();
    const acc=mlAccountDisplay(profile,session.user); const name=acc.name;
    const role=profile?.role || session.user.user_metadata?.role || "";
    applyRoleUI(role);
    btn.innerHTML='👤 '+esc(name)+' <span class="roleBadge '+(normalizeRole(role)==="admin"?"admin":"")+'">'+esc(roleLabel(role))+'</span> ▾';
    document.getElementById("profileName").textContent=name;
    document.getElementById("profileEmail").textContent=[acc.sub, role?roleLabel(role):""].filter(Boolean).join(" · ");
    if(normalizeRole(role)==="carrier") startMatchWatcher();
  }else{
    const profileLink=document.getElementById("profileLink");
    if(profileLink) profileLink.classList.remove("show");
    clearInterval(matchWatcher); matchWatcher=null; previousConfirmedMatchIds=new Set();
    btn.textContent="👤 Đăng ký / Đăng nhập";
    document.getElementById("profileMenu").classList.remove("show");
  }
}

function toggleAccount(){
  db.auth.getSession().then(({data:{session}})=>{
    if(session) document.getElementById("profileMenu").classList.toggle("show");
    else openAccount("register");
  });
}
function closeProfileMenu(){document.getElementById("profileMenu").classList.remove("show");}
function openAccount(mode="register"){document.getElementById("accountModal").classList.add("show");document.body.classList.add("modal-open");switchAccountTab(mode);}
function closeAccount(){document.getElementById("accountModal").classList.remove("show");syncModalBodyLock();}
function syncModalBodyLock(){document.body.classList.toggle("modal-open",!!document.querySelector(".modal.show"));}
function closeModalByBackdrop(event,id,closeFn){if(event.target===event.currentTarget){closeFn();}}

function switchAccountTab(mode){
  const reg=mode==="register";
  document.getElementById("registerTab").classList.toggle("active",reg);
  document.getElementById("loginTab").classList.toggle("active",!reg);
  document.getElementById("registerForm").classList.toggle("active",reg);
  document.getElementById("loginForm").classList.toggle("active",!reg);
  document.getElementById("accountTitle").textContent=reg?"Tạo tài khoản":"Đăng nhập";
  document.getElementById("registerMsg").textContent="";
  document.getElementById("loginMsg").textContent="";
  const accept=document.getElementById("loginPolicyAccept"); if(accept) accept.checked=false;
}

function normalizeVNPhone(phone){
  let digits=String(phone||"").replace(/\D/g,"");
  if(digits.startsWith("84")) return "+"+digits;
  if(digits.startsWith("0")) return "+84"+digits.slice(1);
  return digits ? "+"+digits : "";
}

const PASSWORD_RESET_FUNCTION_URL = `${SUPABASE_URL}/functions/v1/hyper-action`;
async function callPasswordRecovery(payload){
  const r=await fetch(PASSWORD_RESET_FUNCTION_URL,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
  let data={}; try{data=await r.json();}catch(e){}
  if(!r.ok) throw new Error(data.error||data.message||`HTTP ${r.status}`);
  return data;
}
function validStrongPassword(v){return typeof v==='string' && v.length>=8 && !/\s/.test(v);}

function phoneLoginEmail(phone){
  // Supabase Email/Password is used internally so the website does not depend on Phone Auth/SMS.
  const normalized=normalizeVNPhone(phone).replace(/\D/g,"");
  return normalized ? normalized+"@backhaulmatch.local" : "";
}

function isValidVNPhone(phone){
  const d=String(phone||'').replace(/\D/g,'');
  return /^0(3|5|7|8|9)\d{8}$/.test(d);
}
function isValidCitizenId(id){
  const d=String(id||'').replace(/\D/g,'');
  return /^0\d{11}$/.test(d);
}
function isValidName(name){
  const v=String(name||'').trim();
  return v.length>=2 && /[A-Za-zÀ-ỹĐđ]/.test(v) && !/^\d+$/.test(v);
}
function isValidTaxCode(tax){
  const d=String(tax||'').replace(/\D/g,'');
  return d==='' || /^\d{10}(\d{3})?$/.test(d);
}
function openForgotPassword(){
  const m=document.getElementById('forgotPasswordModal');
  if(m){m.classList.add('show');m.setAttribute('aria-hidden','false');document.body.classList.add('modal-open');}
  const msg=document.getElementById('forgotPasswordMsg'); if(msg)msg.textContent='';
  const stage=document.getElementById('forgotResetStage'); if(stage)stage.style.display='none';
  ['forgotResetCode','forgotNewPassword','forgotConfirmPassword'].forEach(id=>{const e=document.getElementById(id);if(e)e.value='';});
}
function closeForgotPassword(){
  const m=document.getElementById('forgotPasswordModal');
  if(m){m.classList.remove('show');m.setAttribute('aria-hidden','true');syncModalBodyLock();}
}
async function requestPasswordReset(){
  const phone=(document.getElementById('forgotPhone')?.value||'').replace(/\D/g,'');
  const citizen=(document.getElementById('forgotCitizenId')?.value||'').replace(/\D/g,'');
  const msg=document.getElementById('forgotPasswordMsg');
  if(!isValidVNPhone(phone)){msg.innerHTML='<span style="color:#dc2626">❌ Số điện thoại phải là số di động Việt Nam hợp lệ, đủ 10 chữ số.</span>';return;}
  if(!isValidCitizenId(citizen)){msg.innerHTML='<span style="color:#dc2626">❌ CCCD phải gồm đúng 12 chữ số và bắt đầu bằng 0.</span>';return;}
  msg.textContent='⏳ Đang gửi yêu cầu xác minh...';
  try{
    const data=await callPasswordRecovery({action:'request_reset',phone,citizen_id:citizen});
    msg.innerHTML='<span style="color:#087a4d">✅ '+esc(data.message||'Đã tiếp nhận yêu cầu. Admin sẽ xác minh trước khi cho phép bạn đặt mật khẩu mới.')+'</span>';
    const stage=document.getElementById('forgotResetStage'); if(stage)stage.style.display='block';
  }catch(err){
    const text=String(err?.message||'');
    if(/function|fetch|404|Failed to fetch/i.test(text)) msg.innerHTML='<span style="color:#dc2626">⚠️ Chức năng đổi mật khẩu chưa được triển khai trên Supabase Edge Function. Hãy triển khai Edge Function hyper-action trước.</span>';
    else msg.innerHTML='<span style="color:#dc2626">❌ '+esc(text)+'</span>';
  }
}
async function completeForgotPassword(){
  const phone=(document.getElementById('forgotPhone')?.value||'').replace(/\D/g,'');
  const citizen=(document.getElementById('forgotCitizenId')?.value||'').replace(/\D/g,'');
  const code=(document.getElementById('forgotResetCode')?.value||'').trim().toUpperCase();
  const password=document.getElementById('forgotNewPassword')?.value||'';
  const confirm=document.getElementById('forgotConfirmPassword')?.value||'';
  const msg=document.getElementById('forgotPasswordMsg');
  if(!isValidVNPhone(phone)||!isValidCitizenId(citizen)){msg.innerHTML='<span style="color:#dc2626">❌ Kiểm tra lại số điện thoại và CCCD.</span>';return;}
  if(!code){msg.innerHTML='<span style="color:#dc2626">❌ Vui lòng nhập mã cấp lại.</span>';return;}
  if(!validStrongPassword(password)){msg.innerHTML='<span style="color:#dc2626">❌ Mật khẩu mới phải có ít nhất 8 ký tự và không chứa khoảng trắng.</span>';return;}
  if(password!==confirm){msg.innerHTML='<span style="color:#dc2626">❌ Hai mật khẩu mới không giống nhau.</span>';return;}
  msg.textContent='⏳ Đang đặt mật khẩu mới...';
  try{
    const data=await callPasswordRecovery({action:'reset_password',phone,code,new_password:password});
    msg.innerHTML='<span style="color:#087a4d">✅ '+esc(data.message||'Đã đổi mật khẩu thành công. Bạn có thể đăng nhập bằng mật khẩu mới.')+'</span>';
    setTimeout(()=>{closeForgotPassword();switchAccountTab('login');document.getElementById('loginPhone').value=phone;document.getElementById('loginPassword').value='';},900);
  }catch(err){msg.innerHTML='<span style="color:#dc2626">❌ '+esc(String(err?.message||'Không thể đổi mật khẩu.'))+'</span>';}
}


async function registerAccount(e){
  e.preventDefault();
  const msg=document.getElementById("registerMsg");
  const name=document.getElementById("regName").value.trim();
  const phone=document.getElementById("regPhone").value.replace(/\D/g,"").trim();
  const password=document.getElementById("regPassword").value;
  const role=document.getElementById("regRole").value;
  if(normalizeRole(role)==="admin"){ msg.innerHTML='<span style="color:#dc2626">❌ Không thể tự đăng ký tài khoản Admin.</span>'; return; }
  if(!isValidName(name)){
    msg.innerHTML='<span style="color:#dc2626">❌ Họ tên phải là họ tên thực của bạn, không được chỉ nhập số.</span>';return;
  }
  if(!isValidVNPhone(phone)){
    msg.innerHTML='<span style="color:#dc2626">❌ Số điện thoại phải là số di động Việt Nam hợp lệ, đủ 10 chữ số.</span>';return;
  }
  if(password.length<8){
    msg.innerHTML='<span style="color:#dc2626">❌ Mật khẩu phải có ít nhất 8 ký tự.</span>';return;
  }
  msg.textContent="⏳ Đang tạo tài khoản...";
  const loginEmail=phoneLoginEmail(phone);
  // IMPORTANT: do not use db.auth.signUp({phone: ...}). That requires Supabase Phone Auth + SMS OTP.
  // Instead, use Supabase Email/Password with a private synthetic email derived from the phone number.
  // Một số project Supabase có trigger tạo bm_profiles dựa trên các khóa
  // full_name/name/phone/role trong raw_user_meta_data. Gửi đủ alias để không
  // bị lỗi "Database error saving new user" khi trigger đang yêu cầu full_name.
  const signupMeta={name,full_name:name,display_name:name,phone,role,user_role:role};
  let {data,error}=await db.auth.signUp({
    email:loginEmail,
    password,
    options:{data:signupMeta}
  });
  if(error){
    const text=String(error.message||"");
    if(/already registered|already been registered|user already exists/i.test(text)){
      msg.innerHTML='<span style="color:#dc2626">❌ Số điện thoại này đã được đăng ký. Hãy chuyển sang tab Đăng nhập.</span>';
      return;
    }
    // Retry một lần với bộ metadata tối giản nhưng vẫn giữ full_name.
    // Trường hợp trigger cũ chỉ đọc full_name sẽ được xử lý ở lần này.
    if(/database error saving new user|error saving new user|trigger/i.test(text)){
      const retry=await db.auth.signUp({
        email:loginEmail,
        password,
        options:{data:{full_name:name,name,phone,role}}
      });
      data=retry.data; error=retry.error;
    }
    if(error){
      const finalText=String(error.message||text||"Không thể tạo tài khoản.");
      if(/already registered|already been registered|user already exists/i.test(finalText)){
        msg.innerHTML='<span style="color:#dc2626">❌ Số điện thoại này đã được đăng ký. Hãy chuyển sang tab Đăng nhập.</span>';
      }else{
        msg.innerHTML='<span style="color:#dc2626">❌ Không thể tạo tài khoản: '+esc(finalText)+'<br><small>Hãy thử lại sau vài giây.</small></span>';
      }
      return;
    }
  }
  if(data?.session){
    // Bảo đảm hồ sơ ứng dụng luôn tồn tại ngay sau khi Auth tạo user.
    // Nếu project đã có trigger thì upsert này chỉ cập nhật lại cùng user_id.
    try{
      const u=data.session.user;
      const pr=await db.from('bm_profiles').upsert({id:u.id,name,phone,email:loginEmail,role},{onConflict:'id'});
      if(pr.error) console.warn('Không upsert bm_profiles sau đăng ký:',pr.error.message);
    }catch(profileErr){ console.warn('Lỗi đồng bộ hồ sơ sau đăng ký:',profileErr); }
    msg.innerHTML='<span style="color:#087a4d">✅ Tạo tài khoản thành công! Bạn đã được đăng nhập.</span>';
    await updateAccountUI();
    await loadAllData();
    setTimeout(closeAccount,5000);
  }else{
    msg.innerHTML='<span style="color:#dc2626">⚠️ Tài khoản đã tạo nhưng Supabase đang yêu cầu xác nhận email. Hãy tắt <b>Confirm email</b> trong Authentication → Providers → Email để đăng ký bằng SĐT + mật khẩu không cần OTP/email.</span>';
  }
}
async function loginAccount(e){
  e.preventDefault();
  const msg=document.getElementById("loginMsg");
  msg.textContent="⏳ Đang đăng nhập...";
  const phone=document.getElementById("loginPhone").value.replace(/\D/g,"").trim();
  const password=document.getElementById("loginPassword").value;
  const policyAccepted=document.getElementById("loginPolicyAccept")?.checked;
  if(!policyAccepted){
    msg.innerHTML='<span style="color:#dc2626">❌ Bạn phải đọc và chấp nhận Quy chế hoạt động & Chính sách giao dịch trước khi đăng nhập.</span>';
    return;
  }
  const loginEmail=phoneLoginEmail(phone);
  if(!isValidVNPhone(phone)||!password){
    msg.innerHTML='<span style="color:#dc2626">❌ Vui lòng nhập đúng số điện thoại 10 chữ số và mật khẩu.</span>';return;
  }
  // Same internal mapping as registration: phone -> synthetic email.
  const {error}=await db.auth.signInWithPassword({email:loginEmail,password});
  if(error){
    msg.innerHTML='<span style="color:#dc2626">❌ Số điện thoại hoặc mật khẩu không đúng.</span>';return;
  }
  try{localStorage.setItem("mekong_policy_acceptance_v01_2026",JSON.stringify({accepted:true,acceptedAt:new Date().toISOString()}));}catch(e){}
  msg.innerHTML='<span style="color:#087a4d">✅ Đăng nhập thành công! Đã ghi nhận chấp nhận chính sách.</span>';
  await updateAccountUI();
  if(typeof showMLSuccessToast==='function') showMLSuccessToast('Đăng nhập thành công');
  closeAccount();
  await loadAllData();
}

async function logout(){
  await db.auth.signOut();
  applyRoleUI(""); updateAccountUI(); closeProfileMenu(); loadAllData();
}

async function requireLogin(){
  const {data:{session}}=await db.auth.getSession();
  if(!session){openAccount("register");return false;}
  return true;
}

async function go(id){
  const protectedPage=["shipment","trip","matching","dashboard","admin","profile"].includes(id);
  if(protectedPage && !(await requireLogin())) return;

  // Điều hướng phải phản hồi ngay: không chờ Supabase trước khi đổi trang.
  // currentRole đã được cập nhật khi đăng nhập; chỉ gọi mạng khi thật sự chưa có role.
  let role=currentRole || normalizeRole((profilesCache||[]).find(x=>String(x.id)===String(currentUserId))?.role || "");
  if(!role && protectedPage) role=await getCurrentRole();
  if(role) applyRoleUI(role);

  if(id==="shipment" && role!=="owner"){ alert("Chức năng này dành cho Chủ hàng."); return; }
  if(id==="trip" && role!=="carrier"){ alert("Chức năng này dành cho Chủ xe / Nhà vận tải."); return; }
  if(id==="matching" && !role){ alert("Vui lòng chọn loại tài khoản trước khi tìm kiếm."); return; }
  if(id==="admin" && role!=="admin"){ alert("Chỉ tài khoản Admin mới được truy cập Quản trị MEKONG LOOP."); return; }

  // Đổi trang trước để nút bấm có phản hồi tức thì.
  pages.forEach(p=>{const el=document.getElementById(p);if(el)el.classList.toggle("active",p===id);});
  document.querySelectorAll(".navlinks button").forEach(b=>b.classList.toggle("active",b.dataset.page===id));
  window.scrollTo({top:0,behavior:"auto"});

  // Các tác vụ nặng chạy nền, không khóa thao tác chuyển trang.
  if(id==="profile") { Promise.resolve(openProfile()).catch(e=>console.warn("openProfile:",e)); return; }
  if(id==="shipment" || id==="trip"){
    loadPrivateProfile().then(privateProfile=>{
      if(!profileIsComplete(privateProfile)){
        alert("Bạn cần hoàn tất Hồ sơ tài khoản (CCCD và email) trước khi đăng.");
        go("profile");
      }
    }).catch(e=>console.warn("loadPrivateProfile:",e));
  }
  if(id==="matching") Promise.resolve(loadMatching()).catch(e=>console.warn("loadMatching:",e));
  if(id==="dashboard") Promise.resolve(loadDashboard()).catch(e=>console.warn("loadDashboard:",e));
  if(id==="admin") Promise.resolve(loadAdminDashboard()).catch(e=>console.warn("loadAdminDashboard:",e));
}
document.querySelectorAll(".navlinks button").forEach(b=>b.addEventListener("click",()=>go(b.dataset.page)));


function vehicleCategory(v){
  const s=normPlace(v);
  if(s.includes("container") && (s.includes("lanh") || s.includes("donglanh"))) return "Container lạnh";
  if(s.includes("container")) return "Container khô";
  if(s.includes("lanh")) return "Xe tải lạnh";
  return "Xe tải";
}
function vehicleTruckCapacity(v){
  const m=String(v||"").match(/(\d+(?:[.,]\d+)?)\s*t[aấ]n/i);
  return m ? Number(m[1].replace(",",".")) : 0;
}
function vehicleContainerSize(v){
  const m=String(v||"").match(/(20|40)\s*feet/i);
  return m ? Number(m[1]) : 0;
}
function buildVehicleSpec(type,truckCapacity,containerSize){
  const cat=type||"Xe tải";
  if(cat==="Container khô" || cat==="Container lạnh") return `${cat} ${containerSize||20} feet`;
  return `${cat} ${truckCapacity||5} tấn`;
}
function syncShipmentVehicleFields(){
  const type=document.getElementById("sVehicle")?.value||"Xe tải";
  const truckWrap=document.getElementById("sTruckCapacityWrap"),contWrap=document.getElementById("sContainerSizeWrap");
  const truck=document.getElementById("sTruckCapacity"),cont=document.getElementById("sContainerSize");
  const isCont=type.startsWith("Container");
  if(truckWrap)truckWrap.style.display="none";
  if(contWrap)contWrap.style.display=isCont?"block":"none";
  if(truck){truck.required=false;syncShipmentWeightToCapacity();}
  if(cont)cont.required=isCont;
}
function syncShipmentWeightToCapacity(){
  const weight=document.getElementById("sWeight")?.value||"";
  const cap=document.getElementById("sTruckCapacity");
  if(cap && weight) cap.value=weight;
}
function getShipmentVehicleSpec(){
  syncShipmentWeightToCapacity();
  return buildVehicleSpec(
    document.getElementById("sVehicle")?.value||"Xe tải",
    document.getElementById("sWeight")?.value||"5",
    document.getElementById("sContainerSize")?.value||"20"
  );
}
function syncTripVehicleFields(){
  const type=document.getElementById("tType")?.value||"Xe tải";
  const truckWrap=document.getElementById("tTruckCapacityWrap"),contWrap=document.getElementById("tContainerSizeWrap");
  const truck=document.getElementById("tTruckCapacity"),cont=document.getElementById("tContainerSize");
  const cap=document.getElementById("tCapacity");
  const isCont=type.startsWith("Container");
  if(truckWrap)truckWrap.style.display=isCont?"none":"block";
  if(contWrap)contWrap.style.display=isCont?"block":"none";
  if(truck)truck.required=!isCont;
  if(cont)cont.required=isCont;
  if(cap){
    if(isCont) cap.value=(cont?.value==="40" ? "25" : "20");
    else cap.value=truck?.value||"5";
  }
}
function getTripVehicleSpec(){
  return buildVehicleSpec(
    document.getElementById("tType")?.value||"Xe tải",
    document.getElementById("tTruckCapacity")?.value||"5",
    document.getElementById("tContainerSize")?.value||"20"
  );
}
function calcCapacity(){
  const cap=parseFloat(document.getElementById("tCapacity").value)||0;
  const loaded=parseFloat(document.getElementById("tLoaded").value)||0;
  const remain=Math.max(0,cap-loaded);
  document.getElementById("remaining").textContent=fmt(remain)+" tấn";
}

function validateRoutePair(originId,destId){
  const b=document.getElementById(destId);
  // Cho phép tuyến nội tỉnh/nội thành, kể cả cùng phường/xã.
  // Điểm đi và điểm đến thực tế vẫn được phân biệt bằng địa chỉ cụ thể.
  if(b)b.setCustomValidity('');
  return true;
}
function syncOwnerDestinationCities(){
  const origin=document.getElementById("sOriginCity"),dest=document.getElementById("sDestCity");
  if(!origin||!dest)return;
  // TP.HCM là điểm xuất phát cố định nhưng vẫn cho phép giao trong TP.HCM.
  [...dest.options].forEach(o=>{o.disabled=false;});
  updateWards("sDestCity","sDestWard");
}
function validateOwnerRoute(){
  const oc=document.getElementById("sOriginCity"),dc=document.getElementById("sDestCity"),ow=document.getElementById("sOriginWard"),dw=document.getElementById("sDestWard");
  if(dc)dc.setCustomValidity('');
  if(dw)dw.setCustomValidity('');
  // Cho phép HCM → HCM, cùng tỉnh và cả cùng phường/xã.
  // Hai địa chỉ cụ thể (origin_address/destination_address) mới xác định điểm thực tế.
  return true;
}


/* ===== FIX ĐĂNG ĐƠN / ĐĂNG CHUYẾN: địa chỉ không được làm kẹt việc lưu ===== */
async function geocodeRoutePoint(city, ward, address){
  // Tọa độ chỉ là dữ liệu bổ sung; không được chặn việc đăng nếu dịch vụ bản đồ
  // hoặc mạng ngoài không phản hồi.
  const full=[address,ward,city].filter(Boolean).join(", ");
  if(!full) return null;
  try{
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),2500);
    const url='https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=vn&q='+encodeURIComponent(full);
    const r=await fetch(url,{signal:controller.signal,headers:{'Accept':'application/json'}});
    clearTimeout(timer);
    if(!r.ok) return null;
    const data=await r.json();
    if(Array.isArray(data)&&data[0]){
      return {lat:Number(data[0].lat),lng:Number(data[0].lon)};
    }
  }catch(e){}
  return null;
}

function validateAddressField(type,which){
  const prefix=type==='trip'?'t':'s';
  const id=prefix+(which==='origin'?'OriginAddress':'DestAddress');
  const statusId=prefix+(which==='origin'?'OriginAddressStatus':'DestAddressStatus');
  const el=document.getElementById(id), status=document.getElementById(statusId);
  if(!el) return true;
  const value=String(el.value||'').trim();
  if(value.length<3){
    el.setCustomValidity('Vui lòng nhập địa chỉ cụ thể.');
    if(status) status.innerHTML='📍 Nhập địa chỉ cụ thể (ít nhất 3 ký tự).';
    return false;
  }
  el.setCustomValidity('');
  if(status) status.innerHTML='✓ Địa chỉ đã nhập. Tọa độ bản đồ sẽ được bổ sung nếu dịch vụ bản đồ phản hồi.';
  return true;
}

async function validateAllRequiredAddresses(type){
  const prefix=type==='trip'?'t':'s';
  const pairs=[
    [prefix+'OriginAddress',prefix+'OriginAddressStatus','Địa chỉ xuất phát/lấy hàng'],
    [prefix+'DestAddress',prefix+'DestAddressStatus','Địa chỉ đến/giao hàng']
  ];
  let ok=true;
  for(const [id,statusId,label] of pairs){
    const el=document.getElementById(id), status=document.getElementById(statusId);
    const value=String(el?.value||'').trim();
    if(!el || value.length<3){
      ok=false;
      if(el) el.setCustomValidity(label+' chưa hợp lệ.');
      if(status) status.innerHTML='❌ '+label+' phải được nhập rõ ràng.';
    }else{
      if(el) el.setCustomValidity('');
      if(status) status.innerHTML='✓ Địa chỉ hợp lệ để đăng. Không bắt buộc phải chờ bản đồ.';
    }
  }
  return ok;
}

function isValidShipmentReadyWindow(dateValue,timeValue){
  if(!dateValue||!timeValue) return false;
  const target=new Date(`${dateValue}T${timeValue}`);
  if(Number.isNaN(target.getTime())) return false;
  const now=new Date();
  const today=localDateYMD(now);
  // Nếu đăng cho hôm nay, phải cách hiện tại tối thiểu 2 giờ.
  if(String(dateValue)===today) return target.getTime() >= now.getTime()+2*60*60*1000;
  return String(dateValue)>today;
}

function getShipmentDateValue(){
  const native=document.getElementById('sDateNative')?.value||'';
  if(native){
    const h=document.getElementById('sDate'); if(h) h.value=native;
    const d=document.getElementById('sDateDisplay'); if(d) d.value=native;
    return native;
  }
  return document.getElementById('sDate')?.value||document.getElementById('sDateDisplay')?.value||'';
}


function generateOrderCode(){
  // Mã đơn tăng dần: DH000001, DH000002, ...
  const used=(shipmentsCache||[]).map(x=>String(x.order_code||'').trim()).filter(Boolean);
  const max=used.reduce((m,c)=>{const n=Number((c.match(/(\d+)$/)||[])[1]||0);return Math.max(m,n);},0);
  let n=max+1;
  const set=new Set(used);
  while(set.has(`DH${String(n).padStart(6,'0')}`))n++;
  return `DH${String(n).padStart(6,'0')}`;
}

function generateTripCode(){
  // Mã chuyến tăng dần: CX000001, CX000002, ...
  const used=(tripsCache||[]).map(x=>String(x.trip_code||'').trim()).filter(Boolean);
  const max=used.reduce((m,c)=>{const n=Number((c.match(/(\d+)$/)||[])[1]||0);return Math.max(m,n);},0);
  let n=max+1;
  const set=new Set(used);
  while(set.has(`CX${String(n).padStart(6,'0')}`))n++;
  return `CX${String(n).padStart(6,'0')}`;
}

async function createShipment(){
  const notice=document.getElementById("shipmentNotice");
  try{
    if(!(await requireLogin())) return;
    if(!(await ensureProfileComplete("shipment"))) return;

    const role=await getCurrentRole();
    if(role!=="owner"){
      alert("Chỉ Chủ hàng mới có thể đăng đơn.");
      return;
    }

    const {data:{user}}=await db.auth.getUser();
    if(!user){ openAccount("register"); return; }

    const origin=document.getElementById("sOriginCity")?.value||"";
    const originWard=document.getElementById("sOriginWard")?.value||"";
    const destination=document.getElementById("sDestCity")?.value||"";
    const destinationWard=document.getElementById("sDestWard")?.value||"";
    const originAddress=document.getElementById("sOriginAddress")?.value.trim()||"";
    const destinationAddress=document.getElementById("sDestAddress")?.value.trim()||"";

    if(!origin||!originWard||!destination||!destinationWard||!originAddress||!destinationAddress){
      notice.innerHTML='<div class="notice" style="color:#b42318;background:#fff1f0;border:1px solid #fecdca">❌ Vui lòng chọn đầy đủ tỉnh/thành, phường/xã và địa chỉ lấy/giao hàng.</div>';
      return;
    }
    if(!validateOwnerRoute()){
      notice.innerHTML='<div class="notice" style="color:#b42318;background:#fff1f0;border:1px solid #fecdca">❌ Tuyến vận chuyển chưa hợp lệ.</div>';
      return;
    }

    // Ngày vận chuyển dùng ô date chuẩn. Không để bộ đồng bộ ngày cũ xóa ngày đã chọn.
    const nativeDate=document.getElementById('sDateNative')?.value||'';
    const manualDate=document.getElementById('sDateDisplay')?.value||'';
    let date=nativeDate||document.getElementById('sDate')?.value||manualDate||'';
    if(nativeDate){
      const hiddenDate=document.getElementById('sDate');
      const displayDate=document.getElementById('sDateDisplay');
      if(hiddenDate) hiddenDate.value=nativeDate;
      if(displayDate) displayDate.value=nativeDate;
    } else if(typeof window.__mlSyncManualDate==='function') {
      window.__mlSyncManualDate('sDateDisplay','sDate');
      date=document.getElementById('sDate')?.value||manualDate||'';
    }
    const time=document.getElementById("sTime")?.value||"";
    const latestTime=document.getElementById("sLatestTime")?.value||"";
    const weight=parseFloat(document.getElementById("sWeight")?.value)||0;
    const vehicle=getShipmentVehicleSpec();
    const packages=parseInt(document.getElementById("sPackages")?.value||"1")||1;
    let phone=document.getElementById("sPhone")?.value.trim()||"";
    const loadingRequirement=document.getElementById("sLoadingRequirement")?.value||"Tự xếp hàng";
    const orderType=document.getElementById("sOrderType")?.value||"Đơn hàng cần ghép";
    const allowMerge=orderType==="Đơn hàng cần ghép"?"Có":"Không";
    const cargo=document.getElementById("sCargo")?.value.trim()||"";
    const notesBase=document.getElementById("sNotes")?.value.trim()||"";
    const cargoDims=readCargoDimsFromForm();

    // Tự điền số điện thoại từ hồ sơ nếu ô form đang trống.
    if(!phone){
      try{
        const p=await getProfile();
        phone=String(p?.phone||user.user_metadata?.phone||"").replace(/\D/g,"");
        if(phone && document.getElementById("sPhone")) document.getElementById("sPhone").value=phone;
      }catch(e){}
    }

    if(!date||!time||weight<=0||!cargo||!cargoDims.length||!cargoDims.width||!cargoDims.height){
      notice.innerHTML='<div class="notice" style="color:#b42318;background:#fff1f0;border:1px solid #fecdca">❌ Vui lòng nhập đầy đủ ngày, giờ, loại hàng, khối lượng và kích thước Dài × Rộng × Cao.</div>';
      return;
    }
    if(latestTime && latestTime<=time){
      notice.innerHTML='<div class="notice" style="color:#b42318;background:#fff1f0;border:1px solid #fecdca">❌ Giờ nhận hàng muộn nhất phải sau giờ lấy hàng.</div>';
      return;
    }
    if(!isValidShipmentReadyWindow(date,time)){
      notice.innerHTML='<div class="notice" style="color:#b42318;background:#fff1f0;border:1px solid #fecdca">❌ Nếu đăng cho hôm nay, giờ lấy hàng phải cách thời điểm hiện tại ít nhất 2 giờ. Nếu chọn ngày khác, ngày đó phải từ ngày mai trở đi.</div>';
      return;
    }
    if(phone && !isValidVNPhone(phone)){
      notice.innerHTML='<div class="notice" style="color:#b42318;background:#fff1f0;border:1px solid #fecdca">❌ Số điện thoại liên hệ phải gồm đúng 10 chữ số và bắt đầu bằng 0.</div>';
      return;
    }

    // Không bắt buộc geocoding thành công. Nếu có tọa độ thì lưu, nếu không vẫn đăng được.
    notice.innerHTML='<div class="notice">⏳ Đang lưu đơn hàng...</div>';
    const [sOriginPoint,sDestPoint]=await Promise.all([
      geocodeRoutePoint(origin,originWard,originAddress),
      geocodeRoutePoint(destination,destinationWard,destinationAddress)
    ]);

    // Sinh mã đơn TRƯỚC khi tạo notes. Bản trước dùng orderCode trước khi khai báo
    // nên trình duyệt ném ReferenceError và dừng toàn bộ thao tác đăng đơn.
    const orderCode=generateOrderCode();

    const notes=[
      `[ML_ORDER_CODE]${orderCode}[/ML_ORDER_CODE]`,
      `Phân loại đơn: ${orderType}`,
      `Phân loại ghép: ${allowMerge}`,
      `Phường lấy hàng: ${originWard}`,
      `Phường giao hàng: ${destinationWard}`,
      `[ML_CARGO_DIMS]${JSON.stringify(cargoDims)}[/ML_CARGO_DIMS]`,
      `[ML_TIME_WINDOW]${JSON.stringify({readyTime:time,latestTime:latestTime||null})}[/ML_TIME_WINDOW]`,
      notesBase
    ].filter(Boolean).join("\n");

    const payload={
      user_id:user.id,order_code:orderCode,origin,origin_ward:originWard,origin_address:originAddress,
      destination,destination_ward:destinationWard,destination_address:destinationAddress,
      origin_lat:sOriginPoint?.lat||Number(document.getElementById("sOriginAddress")?.dataset.geocodedLat)||null,
      origin_lng:sOriginPoint?.lng||Number(document.getElementById("sOriginAddress")?.dataset.geocodedLng)||null,
      destination_lat:sDestPoint?.lat||Number(document.getElementById("sDestAddress")?.dataset.geocodedLat)||null,
      destination_lng:sDestPoint?.lng||Number(document.getElementById("sDestAddress")?.dataset.geocodedLng)||null,
      departure_date:date,departure_time:time,weight,packages,contact_phone:phone,
      cargo_type:cargo,vehicle_type:vehicle,loading_requirement:loadingRequirement,
      order_type:orderType,allow_merge:allowMerge==="Có",estimated_cost:0,notes,status:"Đang chờ"
    };

    // INSERT không dùng SELECT/SINGLE để tránh RLS chặn RETURNING.
    let result=await db.from("bm_shipments").insert(payload);
    let error=result?.error;

    if(error && /origin_ward|destination_ward|origin_lat|origin_lng|destination_lat|destination_lng|order_type|allow_merge|loading_requirement|estimated_cost|column .* does not exist|schema cache/i.test(String(error.message||""))){
      const fallback={...payload};
      ["origin_ward","destination_ward","origin_lat","origin_lng","destination_lat","destination_lng","order_type","allow_merge","loading_requirement","estimated_cost"].forEach(k=>delete fallback[k]);
      // Chỉ bỏ mã đơn nếu Supabase xác nhận CHÍNH CỘT order_code không tồn tại.
      // Không được xoá order_code chỉ vì một cột mới khác đang thiếu, nếu không mã đơn vừa tạo sẽ biến mất.
      if(/order_code.*(?:does not exist|schema cache)|Could not find the ['"]order_code['"] column/i.test(String(error.message||""))) delete fallback.order_code;
      fallback.notes=[notes,`Phường lấy hàng: ${originWard}`,`Phường giao hàng: ${destinationWard}`,`Phân loại đơn: ${orderType}`,`Ghép hàng: ${allowMerge}`].filter(Boolean).join("\n");
      result=await db.from("bm_shipments").insert(fallback);
      error=result?.error;
    }

    if(error) throw error;

    notice.innerHTML='<div class="capacity">✅ <strong>Đã đăng đơn thành công.</strong><br>Mã đơn: <strong>'+esc(orderCode)+'</strong><br>Đơn hàng đã được lưu và sẵn sàng để tìm xe.</div>';
    try{ window.mlResetPostForm('shipment'); }catch(_){}
    try{ await Promise.race([loadAllData(),new Promise((_,rej)=>setTimeout(()=>rej(new Error("refresh-timeout")),8000))]); }catch(e){ console.warn("Đã đăng đơn nhưng refresh chậm:",e); }
    setTimeout(()=>go("matching"),700);
  }catch(error){
    console.error("createShipment error:",error);
    notice.innerHTML='<div class="notice" style="color:#b42318;background:#fff1f0;border:1px solid #fecdca">❌ Không thể đăng đơn: '+esc(error?.message||String(error))+'</div>';
  }
}

let VN_LOCATION_DATA={};
const LOCATION_API_URL='https://provinces.open-api.vn/api/v2/p/?depth=2';
const LOCATION_PROVINCES={
  'TP. Hồ Chí Minh':['Thành phố Hồ Chí Minh','Hồ Chí Minh'],
  'Cần Thơ':['Thành phố Cần Thơ','Cần Thơ'],
  'Đồng Tháp':['Tỉnh Đồng Tháp','Đồng Tháp'],
  'Vĩnh Long':['Tỉnh Vĩnh Long','Vĩnh Long'],
  'An Giang':['Tỉnh An Giang','An Giang'],
  'Cà Mau':['Tỉnh Cà Mau','Cà Mau']
};
// Fallback tối thiểu để file vẫn chạy nếu máy không có Internet/API tạm lỗi.
const VN_LOCATION_FALLBACK={
  'TP. Hồ Chí Minh':['Phường Sài Gòn','Phường Tân Định','Phường Bến Thành','Phường Cầu Ông Lãnh','Phường Bàn Cờ','Phường Xuân Hòa','Phường Nhiêu Lộc','Phường Xóm Chiếu','Phường Khánh Hội','Phường Vĩnh Hội','Phường Chợ Quán','Phường An Đông','Phường Chợ Lớn','Phường Bình Tây','Phường Bình Tiên','Phường Bình Phú','Phường Phú Lâm','Phường Tân Thuận','Phường Phú Thuận','Phường Tân Mỹ','Phường Tân Hưng','Phường Chánh Hưng','Phường Phú Định','Phường Bình Đông','Phường Diên Hồng','Phường Vườn Lài','Phường Hòa Hưng','Phường Minh Phụng','Phường Bình Thới','Phường Hòa Bình','Phường Phú Thọ','Phường Đông Hưng Thuận','Phường Trung Mỹ Tây','Phường Tân Thới Hiệp','Phường Thới An','Phường An Phú Đông','Phường An Lạc','Phường Bình Tân','Phường Tân Tạo','Phường Bình Lợi Trung','Phường Thạnh Mỹ Tây','Phường Bình Quới','Phường Hạnh Thông','Phường An Nhơn','Phường Gò Vấp','Phường Phú Nhuận','Phường Tân Sơn Hòa','Phường Tân Sơn Nhất','Phường Tân Hòa','Phường Bảy Hiền','Phường Phú Thọ Hòa','Phường Tân Phú','Phường Phú Thạnh','Phường Hiệp Bình','Phường Thủ Đức','Phường Tam Bình','Phường Long Trường','Phường Cát Lái','Phường Bình Trưng','Phường Phước Long','Phường An Khánh','Phường Đông Hòa','Phường Dĩ An','Phường Tân Đông Hiệp','Phường An Phú','Phường Bình Hòa','Phường Lái Thiêu','Phường Thuận An','Phường Thuận Giao','Phường Bến Cát','Phường Chánh Phú Hòa','Phường Vĩnh Tân','Phường Bình Cơ','Phường Tân Uyên','Phường Rạch Dừa','Phường Phước Thắng','Phường Long Hương','Phường Bà Rịa','Phường Tam Long','Phường Tân Hải','Phường Phú Mỹ','Xã Bình Hưng','Xã Bình Khánh','Xã An Thới Đông','Xã Cần Giờ','Xã Củ Chi','Xã Tân An Hội','Xã Thái Mỹ','Xã An Nhơn Tây','Xã Nhuận Đức','Xã Phú Hòa Đông','Xã Bình Mỹ','Phường Thới Hòa','Xã Long Sơn','Xã Hòa Hiệp','Xã Bình Châu','Xã Thạnh An','Đặc khu Côn Đảo'],
  'Cần Thơ':['Phường Ninh Kiều','Phường Cái Khế','Phường Tân An','Phường An Bình','Phường Thới An Đông','Phường Bình Thủy','Phường Long Tuyền','Phường Cái Răng','Phường Hưng Phú','Phường Ô Môn','Phường Phước Thới','Phường Thới Long','Phường Trung Nhứt','Phường Thuận Hưng','Phường Thốt Nốt','Phường Vị Thanh','Phường Vị Tân','Phường Long Bình','Phường Long Mỹ','Phường Long Phú 1','Phường Đại Thành','Phường Ngã Bảy','Phường Phú Lợi','Phường Sóc Trăng','Phường Mỹ Xuyên','Phường Vĩnh Phước','Phường Vĩnh Châu','Phường Khánh Hòa','Phường Ngã Năm','Phường Mỹ Quới','Xã Phong Điền','Xã Nhơn Ái','Xã Thới Lai','Xã Đông Thuận','Xã Trường Xuân','Xã Trường Thành','Xã Cờ Đỏ','Xã Đông Hiệp','Xã Trung Hưng','Xã Vĩnh Thạnh','Xã Vĩnh Trinh','Xã Xà Phiên','Xã Lương Tâm','Xã Thạnh Xuân','Xã Tân Hòa','Xã Trường Long Tây','Xã Châu Thành','Xã Đông Phước','Xã Phú Hữu','Xã Tân Bình','Xã Tân Thạnh','Xã Long Phú','Xã Nhơn Mỹ','Xã An Lạc Thôn','Xã Kế Sách','Xã Thới An Hội','Xã Thạnh Thới An','Xã Tài Văn','Xã Liêu Tú','Xã Lịch Hội Thượng','Xã Trần Đề','Xã An Thạnh','Xã Cù Lao Dung'],
  'Đồng Tháp':['Xã Tân Hồng','Xã Tân Thành','Xã Tân Hộ Cơ','Xã An Phước','Xã Thường Phước','Xã Long Khánh','Xã Long Phú Thuận','Xã An Hòa','Xã Tam Nông','Xã Phú Thọ','Xã Tràm Chim','Xã Phú Cường','Xã An Long','Xã Thanh Bình','Xã Tân Thạnh','Xã Bình Thành','Xã Tân Long','Xã Tháp Mười','Xã Thanh Mỹ','Xã Mỹ Quí','Xã Đốc Binh Kiều','Xã Trường Xuân','Xã Phương Thịnh','Xã Phong Mỹ','Xã Ba Sao','Xã Mỹ Thọ','Xã Bình Hàng Trung','Xã Mỹ Hiệp','Xã Mỹ An Hưng','Xã Tân Khánh Trung','Xã Lấp Vò','Xã Lai Vung','Xã Hòa Long','Xã Phong Hòa','Xã Tân Dương','Xã Phú Hựu','Xã Tân Nhuận Đông','Xã Tân Phú Trung','Xã Tân Phú','Xã Thanh Hưng','Xã An Hữu','Xã Mỹ Lợi','Xã Mỹ Đức Tây','Xã Mỹ Thiện','Xã Hậu Mỹ','Xã Hội Cư','Xã Cái Bè','Xã Mỹ Thành','Xã Thạnh Phú','Xã Bình Phú','Xã Hiệp Đức','Xã Long Tiên','Xã Ngũ Hiệp','Xã Tân Phước 1','Xã Tân Phước 2','Xã Tân Phước 3','Xã Hưng Thạnh','Xã Tân Hương','Xã Châu Thành','Xã Long Hưng','Xã Long Định','Xã Bình Trưng','Xã Vĩnh Kim','Xã Kim Sơn','Xã Mỹ Tịnh An','Xã Lương Hòa Lạc','Xã Tân Thuận Bình','Xã Chợ Gạo','Xã An Thạnh Thủy','Xã Bình Ninh','Xã Vĩnh Bình','Xã Đồng Sơn','Xã Phú Thành','Xã Long Bình','Xã Vĩnh Hựu','Xã Gò Công Đông','Xã Tân Điền','Xã Tân Hòa','Xã Tân Đông','Xã Gia Thuận','Xã Tân Thới','Xã Tân Phú Đông','Phường Mỹ Tho','Phường Đạo Thạnh','Phường Mỹ Phong','Phường Thới Sơn','Phường Trung An','Phường Gò Công','Phường Long Thuận','Phường Bình Xuân','Phường Sơn Qui','Phường An Bình','Phường Hồng Ngự','Phường Thường Lạc','Phường Cao Lãnh','Phường Mỹ Ngãi','Phường Mỹ Trà','Phường Sa Đéc','Phường Mỹ Phước Tây','Phường Thanh Hòa','Phường Cai Lậy','Phường Nhị Quý'],
  'Vĩnh Long':['Xã Cái Nhum','Xã Tân Long Hội','Xã Nhơn Phú','Xã Bình Phước','Xã An Bình','Xã Long Hồ','Xã Phú Quới','Xã Quới Thiện','Xã Trung Thành','Xã Trung Ngãi','Xã Quới An','Xã Trung Hiệp','Xã Hiếu Phụng','Xã Hiếu Thành','Xã Lục Sĩ Thành','Xã Trà Ôn','Xã Trà Côn','Xã Vĩnh Xuân','Xã Hòa Bình','Xã Hòa Hiệp','Xã Tam Bình','Xã Ngãi Tứ','Xã Song Phú','Xã Nguyệt Hóa','Xã Phú Cường','Xã Long Hiệp','Xã Tập Sơn','Xã Long Thành','Xã Đôn Châu','Xã Ngũ Lạc','Xã Phú Túc','Xã Giao Long','Xã Tiên Thủy','Xã Tân Phú','Xã Phú Phụng','Xã Chợ Lách','Xã Vĩnh Thành','Xã Hưng Khánh Trung','Xã Phước Mỹ Trung','Xã Tân Thành Bình','Xã Nhuận Phú Tân','Xã Thạnh Phước','Xã Bình Đại','Xã Thạnh Trị','Xã Lộc Thuận','Xã Châu Hưng','Xã Phú Thuận','Phường Thanh Đức','Phường Long Châu','Phường Phước Hậu','Phường Tân Hạnh','Phường Tân Ngãi','Phường Bình Minh','Phường Cái Vồn','Phường Đông Thành','Phường An Hội','Phường Phú Khương','Phường Bến Tre','Phường Sơn Đông','Phường Phú Tân'],
  'An Giang':['Xã An Phú','Xã Vĩnh Hậu','Xã Nhơn Hội','Xã Khánh Bình','Xã Phú Hữu','Xã Tân An','Xã Châu Phong','Xã Vĩnh Xương','Xã Phú Tân','Xã Phú An','Xã Bình Thạnh Đông','Xã Chợ Vàm','Xã Hòa Lạc','Xã Phú Lâm','Xã Châu Phú','Xã Mỹ Đức','Xã Vĩnh Thạnh Trung','Xã Bình Mỹ','Xã Thạnh Mỹ Tây','Xã An Cư','Xã Núi Cấm','Xã Ba Chúc','Xã Tri Tôn','Xã Ô Lâm','Xã Cô Tô','Xã Vĩnh Gia','Xã An Châu','Xã Bình Hòa','Xã Cần Đăng','Xã Vĩnh Hanh','Xã Vĩnh An','Xã Chợ Mới','Xã Mỹ Luông','Xã Nhơn Mỹ','Xã Long Điền','Xã Long Kiến','Xã Hội An','Xã Châu Thành','Xã Vĩnh Lợi','Xã Tân Phú','Xã Thạnh Mỹ Tây','Xã Vĩnh Thuận','Xã Vĩnh Phong','Xã Vĩnh Hòa','Xã U Minh Thượng','Xã Đông Hòa','Xã Vĩnh Bình','Xã Giồng Riềng','Xã Thạnh Hưng','Xã Gò Quao','Xã Vĩnh Hòa Hưng','Xã Vĩnh Tuy','Xã Kiên Lương','Xã Giang Thành','Xã Vĩnh Điều','Phường Long Xuyên','Phường Bình Đức','Phường Mỹ Thới','Phường Châu Đốc','Phường Vĩnh Tế','Phường Tân Châu','Phường Long Phú','Phường Tịnh Biên','Phường Thới Sơn','Phường Chi Lăng','Phường Vĩnh Thông','Phường Rạch Giá','Phường Hà Tiên','Phường Tô Châu','Đặc khu Kiên Hải','Đặc khu Phú Quốc','Đặc khu Thổ Châu','Xã Mỹ Hòa Hưng','Xã Bình Giang','Xã Bình Sơn','Xã Hòn Nghệ','Xã Sơn Hải','Xã Tiên Hải'],
  'Cà Mau':['Xã Tân Thuận','Xã Tân Tiến','Xã Tạ An Khương','Xã Trần Phán','Xã Thanh Tùng','Xã Đầm Dơi','Xã Quách Phẩm','Xã U Minh','Xã Nguyễn Phích','Xã Khánh Lâm','Xã Khánh An','Xã Phan Ngọc Hiển','Xã Đất Mũi','Xã Tân Ân','Xã Khánh Bình','Xã Đá Bạc','Xã Khánh Hưng','Xã Sông Đốc','Xã Trần Văn Thời','Xã Thới Bình','Xã Trí Phải','Xã Tân Lộc','Xã Biển Bạch','Xã Đất Mới','Xã Năm Căn','Xã Tam Giang','Xã Cái Đôi Vàm','Xã Nguyễn Việt Khái','Xã Phú Tân','Xã Cái Nước','Xã Hưng Mỹ','Xã Hòa Mỹ','Xã Đông Hải','Xã Gành Hào','Xã Vĩnh Hậu','Xã Long Điền','Xã Phong Thạnh','Xã Phong Hiệp','Xã Vĩnh Thanh','Xã Vĩnh Lợi','Xã Hưng Hội','Xã Châu Thới','Xã Hồ Thị Kỷ','Phường Bạc Liêu','Phường Vĩnh Trạch','Phường Hiệp Thành','Phường Giá Rai','Phường Láng Tròn','Phường An Xuyên','Phường Lý Văn Lâm','Phường Tân Thành','Phường Hòa Thành']
};

function normalizeProvinceApiName(name){return String(name||'').replace(/^Tỉnh |^Thành phố /,'').trim();}
async function loadCurrentLocationData(){
  try{
    const r=await fetch(LOCATION_API_URL,{cache:'no-store'});
    if(!r.ok) throw new Error('HTTP '+r.status);
    const provinces=await r.json();
    const out={};
    for(const [key,aliases] of Object.entries(LOCATION_PROVINCES)){
      const p=provinces.find(x=>aliases.some(a=>String(x.name||'').trim()===a));
      if(!p) continue;
      let wards=Array.isArray(p.wards)?p.wards:[];
      if(!wards.length && Array.isArray(p.districts)) wards=p.districts.flatMap(d=>Array.isArray(d.wards)?d.wards:[]);
      out[key]=wards.map(w=>String(w.name||'').trim()).filter(Boolean);
    }
    if(Object.keys(out).length>=5) VN_LOCATION_DATA=out;
  }catch(e){console.warn('Không tải được dữ liệu hành chính mới 2025, dùng dữ liệu dự phòng.',e);}
  for(const [k,v] of Object.entries(VN_LOCATION_FALLBACK)) if(!VN_LOCATION_DATA[k]?.length) VN_LOCATION_DATA[k]=v;
}

async function initLocationSelects(){
  const getMerged=()=>{
    const out={};
    if(typeof VN_LOCATION_FALLBACK!=='undefined')Object.keys(VN_LOCATION_FALLBACK).forEach(k=>out[k]=[...(VN_LOCATION_FALLBACK[k]||[])]);
    if(typeof VN_LOCATION_DATA!=='undefined')Object.keys(VN_LOCATION_DATA).forEach(k=>{if(Array.isArray(VN_LOCATION_DATA[k])&&VN_LOCATION_DATA[k].length)out[k]=[...VN_LOCATION_DATA[k]];});
    return out;
  };
  const fillCities=()=>{
    const data=getMerged();
    ['tDestCity','sDestCity'].forEach(id=>{
      const el=document.getElementById(id); if(!el)return;
      const old=el.value;
      el.disabled=false; el.removeAttribute('disabled');
      el.innerHTML='<option value="">-- Chọn tỉnh/thành --</option>'+Object.keys(data).map(x=>`<option value="${esc(x)}">${esc(x)}</option>`).join('');
      if(old&&data[old])el.value=old;
    });
    ['tOriginCity','sOriginCity'].forEach(id=>{
      const el=document.getElementById(id); if(!el)return;
      el.innerHTML='<option value="TP. Hồ Chí Minh" selected>TP. Hồ Chí Minh</option>';
      el.value='TP. Hồ Chí Minh'; el.disabled=true; el.removeAttribute('required');
    });
    updateWards('tOriginCity','tOriginWard'); updateWards('sOriginCity','sOriginWard');
    updateWards('tDestCity','tDestWard'); updateWards('sDestCity','sDestWard');
  };
  fillCities();
  try{await loadCurrentLocationData();}catch(e){console.warn('Location API:',e);}
  fillCities();
}

function syncTripDestinationCities(){
  const origin=document.getElementById("tOriginCity");
  const dest=document.getElementById("tDestCity");
  if(!origin||!dest)return;
  // Cho phép tuyến nội tỉnh/nội thành; chỉ chặn khi phường/xã xuất phát và đến giống hệt nhau.
  [...dest.options].forEach(opt=>{opt.disabled=false;});
  updateWards("tDestCity","tDestWard");
}
function updateWards(cityId,wardId,selected=""){
  const city=document.getElementById(cityId), ward=document.getElementById(wardId);
  if(!city||!ward)return;
  const data=(typeof VN_LOCATION_DATA!=='undefined'&&VN_LOCATION_DATA)?VN_LOCATION_DATA:{};
  const fallback=(typeof VN_LOCATION_FALLBACK!=='undefined'&&VN_LOCATION_FALLBACK)?VN_LOCATION_FALLBACK:{};
  const key=String(city.value||'').trim();
  let arr=Array.isArray(data[key])&&data[key].length?data[key]:fallback[key];
  arr=Array.isArray(arr)?arr:[];
  arr=[...new Set(arr.map(x=>String(x||'').trim()).filter(Boolean))];
  const keep=selected!==undefined&&selected!==null&&String(selected)?String(selected):String(ward.value||'');
  ward.disabled=false; ward.removeAttribute('disabled'); ward.style.pointerEvents='auto'; ward.style.opacity='1';
  ward.innerHTML='<option value="">-- Chọn phường/xã --</option>'+arr.map(x=>`<option value="${esc(x)}">${esc(x)}</option>`).join('');
  if(keep&&arr.includes(keep))ward.value=keep;
  ward.dataset.city=key;
  ward.title=arr.length?`Chọn phường/xã tại ${key}`:'Chưa có dữ liệu phường/xã cho tỉnh/thành này';
}
function validateTripRoute(){
  const hint=document.getElementById("tripRouteHint");
  if(hint) hint.innerHTML='<span style="color:#087a4d">✓ Tuyến hợp lệ · hỗ trợ cả tuyến nội tỉnh/nội thành.</span>';
  return true;
}
const ROUTE_CITY_COORDS={
  "TP. Hồ Chí Minh":[10.7769,106.7009],
  "Tây Ninh":[11.3100,106.0983],
  "Đồng Tháp":[10.4676,105.6340],
  "Vĩnh Long":[10.2537,105.9722],
  "Cần Thơ":[10.0452,105.7469],
  "An Giang":[10.3864,105.4352],
  "Cà Mau":[9.1769,105.1524]
};
function haversineKm(a,b){const R=6371,la1=a[0]*Math.PI/180,la2=b[0]*Math.PI/180,dla=(b[0]-a[0])*Math.PI/180,dlo=(b[1]-a[1])*Math.PI/180;const h=Math.sin(dla/2)**2+Math.cos(la1)*Math.cos(la2)*Math.sin(dlo/2)**2;return R*2*Math.atan2(Math.sqrt(h),Math.sqrt(1-h));}
// Cự ly đường bộ tham chiếu HCM → trung tâm tỉnh/thành mới.
// Dùng để dự toán khi chưa có địa chỉ cụ thể; khi cần chỉ đường thực tế, hệ thống mở Google Maps.
const ROAD_DISTANCE_FROM_HCM={"Tây Ninh":100,"Đồng Tháp":150,"Vĩnh Long":125,"Cần Thơ":165,"An Giang":195,"Cà Mau":290};
function routeDistanceKm(origin,dest){
  if(!origin||!dest||origin===dest)return 0;
  if(origin==="TP. Hồ Chí Minh" && ROAD_DISTANCE_FROM_HCM[dest])return ROAD_DISTANCE_FROM_HCM[dest];
  if(dest==="TP. Hồ Chí Minh" && ROAD_DISTANCE_FROM_HCM[origin])return ROAD_DISTANCE_FROM_HCM[origin];
  const direct=(ROUTE_CITY_COORDS[origin]&&ROUTE_CITY_COORDS[dest])?haversineKm(ROUTE_CITY_COORDS[origin],ROUTE_CITY_COORDS[dest]):150;
  return Math.round(direct*1.22);
}
function regionalSharedRate(destination,vehicleType="Xe tải",weight=1,origin="TP. Hồ Chí Minh"){
  // Cước tham khảo hàng ghép theo tỉnh. Với đơn đi vào TP.HCM, dùng tỉnh xuất phát;
  // với đơn đi các tỉnh ĐBSCL, dùng tỉnh đến.
  // Chọn mức theo trọng lượng: lô càng lớn thì đơn giá/kg giảm.
  const w=Number(weight||0);
  const provinceKey=(destination==="TP. Hồ Chí Minh" && origin && origin!=="TP. Hồ Chí Minh")?origin:destination;
  const baseByProvince={
    "Tây Ninh":[1900,1500,1150,900,750],
    "Đồng Tháp":[2000,1700,1200,950,800],
    "Vĩnh Long":[1900,1500,1100,850,750],
    "Cần Thơ":[1900,1500,1050,700,550],
    "An Giang":[2100,1700,1250,950,800],
    "Cà Mau":[2300,1900,1450,1100,900]
  };
  const r=baseByProvince[provinceKey]||baseByProvince["Cần Thơ"];
  let rate=w<=0.1?r[0]:w<=1?r[1]:w<=3?r[2]:w<=5?r[3]:r[4];
  if(/lạnh/i.test(String(vehicleType||"")))rate+=500;
  if(/container/i.test(String(vehicleType||"")))rate+=250;
  return rate;
}

function fullTruckBaseCost(distanceKm,capacity){
  const d=Math.max(0,Number(distanceKm||0));
  const cap=Math.max(0.5,Number(capacity||0));
  const keys=Object.keys(TRUCK_RATE_TABLE).map(Number).sort((a,b)=>a-b);
  const key=keys.find(k=>k>=cap)||keys[keys.length-1];
  const row=TRUCK_RATE_TABLE[String(key)];
  const rate=d<=100?row.rates[0]:d<=200?row.rates[1]:row.rates[2];
  // Một công thức duy nhất cho cả Nhà vận tải và Chủ hàng:
  // cước chuyến = giá mở cửa theo tải trọng + cước/km theo cự ly.
  return Math.max(0,Math.round((row.open+d*rate)/10000)*10000);
}
/* [gộp v8] bỏ định nghĩa cũ của canonicalShipmentEstimate (đã bị ghi đè ở lớp sau) */

function updateTripEstimatedCost(){
  const el=document.getElementById("tEstimatedCost");
  const input=document.getElementById("tBaseCost");
  if(!el)return;
  const origin="TP. Hồ Chí Minh";
  const destination=document.getElementById("tDestCity")?.value||"";
  const capacity=parseFloat(document.getElementById("tCapacity")?.value)||0;
  const vehicle=document.getElementById("tType")?.value||"Xe tải";
  let base=parseFloat(input?.value)||0;
  if(base<=0 && origin && destination && origin!==destination && capacity>0){
    base=fullTruckBaseCost(routeDistanceKm(origin,destination),vehicleCapacityHint(vehicle,capacity));
    if(input) input.value=Math.round(base/10000)*10000;
  }
  if(base<=0){ el.value="0 đ"; return; }
  // Chi phí thực (Chủ hàng trả) = giá cước + phí nền tảng 2,5%. Làm tròn đến 1.000 đồng.
  const total=Math.round((base*1.05)/1000)*1000;
  el.value=fmtMoney(total)+" đ";
}
function tripLocationPayload(){
  return {origin:document.getElementById("tOriginCity")?.value||"",origin_ward:document.getElementById("tOriginWard")?.value||"",destination:document.getElementById("tDestCity")?.value||"",destination_ward:document.getElementById("tDestWard")?.value||""};
}

async function createTrip(){
  const notice=document.getElementById("tripNotice");
  const submitBtn=document.querySelector('#trip .formActions .btn.primary');
  try{
    if(!(await requireLogin())) return;
    if(!(await ensureProfileComplete("trip"))) return;
    const role=await getCurrentRole();
    if(role!=="carrier"){
      alert("Chỉ Chủ xe / Nhà vận tải mới có thể đăng chuyến xe.");
      return;
    }

    const {data:{user}}=await db.auth.getUser();
    if(!user){ openAccount("register"); return; }

    const capacity=parseFloat(document.getElementById("tCapacity")?.value)||0;
    const loaded=parseFloat(document.getElementById("tLoaded")?.value)||0;
    const remaining=Math.max(0,capacity-loaded);
    const loc=tripLocationPayload();
    const origin=loc.origin, originWard=loc.origin_ward, destination=loc.destination, destinationWard=loc.destination_ward;
    const originAddress=document.getElementById("tOriginAddress")?.value.trim()||"";
    const destinationAddress=document.getElementById("tDestAddress")?.value.trim()||"";
    // Ngày chuyến: ưu tiên ô date chuẩn để không bị script ngày cũ xóa giá trị.
    const nativeTripDate=document.getElementById('tDateNative')?.value||'';
    const manualTripDate=document.getElementById('tDateDisplay')?.value||'';
    let date=nativeTripDate||document.getElementById('tDate')?.value||manualTripDate||'';
    if(nativeTripDate){
      const hiddenTripDate=document.getElementById('tDate');
      const displayTripDate=document.getElementById('tDateDisplay');
      if(hiddenTripDate) hiddenTripDate.value=nativeTripDate;
      if(displayTripDate) displayTripDate.value=nativeTripDate;
    } else if(typeof window.__mlSyncManualDate==='function') {
      window.__mlSyncManualDate('tDateDisplay','tDate');
      date=document.getElementById('tDate')?.value||manualTripDate||'';
    }
    const plate=document.getElementById("tPlate")?.value.trim()||"";
    let phone=document.getElementById("tPhone")?.value.replace(/\D/g,"").trim()||"";
    const time=document.getElementById("tTime")?.value||"";
    const loadingSupport=document.getElementById("tLoadingSupport")?.value||"Không";
    const allowMerge=document.getElementById("tAllowMerge")?.value||"Có";
    const driverLicense=document.getElementById("tDriverLicense")?.value.trim()||"";
    const baseCost=parseFloat(document.getElementById("tBaseCost")?.value)||0;

    if(!origin||!originWard||!destination||!destinationWard||!originAddress||!destinationAddress||!date||!time||!plate||!driverLicense){
      notice.innerHTML='<div class="notice" style="color:#b42318;background:#fff1f0;border:1px solid #fecdca">❌ Vui lòng nhập đầy đủ tuyến, địa chỉ, ngày giờ, biển số, bằng lái và thông tin bắt buộc.</div>';
      return;
    }
    if(!capacity||capacity<=0||loaded<0||loaded>capacity||remaining<=0){
      notice.innerHTML='<div class="notice" style="color:#b42318;background:#fff1f0;border:1px solid #fecdca">❌ Tải trọng còn trống phải lớn hơn 0 và hàng đang chở không được vượt tải trọng xe.</div>';
      return;
    }
    if(!/^\d{12}$/.test(driverLicense)){
      notice.innerHTML='<div class="notice" style="color:#b42318;background:#fff1f0;border:1px solid #fecdca">❌ Bằng lái xe phải gồm đúng 12 số.</div>';
      return;
    }

    if(!phone){
      try{
        const p=await getProfile();
        phone=String(p?.phone||user.user_metadata?.phone||"").replace(/\D/g,"");
        if(phone&&document.getElementById("tPhone"))document.getElementById("tPhone").value=phone;
      }catch(e){}
    }
    if(!phone || !isValidVNPhone(phone)){
      notice.innerHTML='<div class="notice" style="color:#b42318;background:#fff1f0;border:1px solid #fecdca">❌ Số điện thoại tài xế/nhà xe phải gồm đúng 10 chữ số và bắt đầu bằng 0.</div>';
      return;
    }
    if(baseCost<=0){
      // Nếu người dùng chưa nhập, lấy mức dự toán đã tính theo tải trọng/cự ly.
      updateTripEstimatedCost();
    }
    const finalBaseCost=parseFloat(document.getElementById("tBaseCost")?.value)||baseCost;
    if(finalBaseCost<=0){
      notice.innerHTML='<div class="notice" style="color:#b42318;background:#fff1f0;border:1px solid #fecdca">❌ Vui lòng nhập giá cước vận chuyển.</div>';
      return;
    }

    if(!isValidTripDepartureWindow(date,time)){
      notice.innerHTML='<div class="notice" style="color:#b42318;background:#fff1f0;border:1px solid #fecdca">❌ Thời gian khởi hành không hợp lệ. Nếu chọn hôm nay, giờ phải từ thời điểm hiện tại trở đi.</div>';
      return;
    }

    // Địa chỉ chỉ cần đủ rõ để đăng; bản đồ không được chặn việc lưu.
    if(!(await validateAllRequiredAddresses('trip'))){
      notice.innerHTML='<div class="notice" style="color:#b42318;background:#fff1f0;border:1px solid #fecdca">❌ Vui lòng nhập rõ địa chỉ xuất phát và địa chỉ đến (ít nhất 3 ký tự).</div>';
      return;
    }

    const vehicleDims=readVehicleDimsFromForm();
    const tripCode=generateTripCode();
    if(!vehicleDims.length||!vehicleDims.width||!vehicleDims.height){
      notice.innerHTML='<div class="notice" style="color:#b42318;background:#fff1f0;border:1px solid #fecdca">❌ Vui lòng nhập đầy đủ kích thước lọt lòng của thùng xe/container.</div>';
      return;
    }

    if(submitBtn){submitBtn.disabled=true;submitBtn.textContent='Đang lưu...';}
    notice.innerHTML='<div class="notice">⏳ Đang lưu chuyến xe...</div>';

    const [tOriginPoint,tDestPoint]=await Promise.all([
      geocodeRoutePoint(origin,originWard,originAddress),
      geocodeRoutePoint(destination,destinationWard,destinationAddress)
    ]);
    const estimatedCost=document.getElementById("tEstimatedCost")?.value||"0 đ";
    const notesBase=document.getElementById("tNotes")?.value.trim()||"";
    const notes=[
      `Hỗ trợ xếp hàng: ${loadingSupport}`,
      `Giá cước: ${fmtMoney(finalBaseCost)} ${mlPricingUnit(mlPricingForm())}`,
      `[ML_PRICING]${JSON.stringify(mlPricingForm())}[/ML_PRICING]`,
      `[ML_VEHICLE_DIMS]${JSON.stringify(vehicleDims)}[/ML_VEHICLE_DIMS]`,
      notesBase
    ].filter(Boolean).join("\n");

    const payload={
      user_id:user.id,trip_code:tripCode,vehicle_type:getTripVehicleSpec(),capacity,loaded,matched_weight:0,
      departure_date:date,departure_time:time,vehicle_plate:plate,driver_phone:phone,
      base_cost:finalBaseCost,origin,origin_ward:originWard,origin_address:originAddress,
      destination,destination_ward:destinationWard,destination_address:destinationAddress,
      origin_lat:tOriginPoint?.lat||Number(document.getElementById("tOriginAddress")?.dataset.geocodedLat)||null,
      origin_lng:tOriginPoint?.lng||Number(document.getElementById("tOriginAddress")?.dataset.geocodedLng)||null,
      destination_lat:tDestPoint?.lat||Number(document.getElementById("tDestAddress")?.dataset.geocodedLat)||null,
      destination_lng:tDestPoint?.lng||Number(document.getElementById("tDestAddress")?.dataset.geocodedLng)||null,
      allow_merge:allowMerge==="Có",driver_license:driverLicense,estimated_cost:estimatedCost,notes,status:"Đang chờ"
    };

    let result=await db.from("bm_trips").insert(payload);
    let error=result?.error;
    if(error && /origin_ward|destination_ward|origin_lat|origin_lng|destination_lat|destination_lng|allow_merge|driver_license|estimated_cost|base_cost|column .* does not exist|schema cache/i.test(String(error.message||""))){
      const fallback={...payload};
      ["trip_code","origin_ward","destination_ward","origin_lat","origin_lng","destination_lat","destination_lng","allow_merge","driver_license","estimated_cost","base_cost"].forEach(k=>delete fallback[k]);
      fallback.notes=[notes,`Phường xuất phát: ${originWard}`,`Phường đến: ${destinationWard}`,`Ghép hàng: ${allowMerge}`,`Giá cước: ${fmtMoney(finalBaseCost)}`,`Bằng lái: ${driverLicense}`].filter(Boolean).join("\n");
      result=await db.from("bm_trips").insert(fallback);
      error=result?.error;
    }
    if(error) throw error;

    try{ window.mlResetPostForm('trip'); }catch(_){}
    currentTripId=null; currentTrip=null;
    try{
      await Promise.race([loadAllData(),new Promise((_,rej)=>setTimeout(()=>rej(new Error("refresh-timeout")),8000))]);
    }catch(e){console.warn("Đã lưu chuyến nhưng refresh chậm:",e);}

    const myTrips=(tripsCache||[]).filter(t=>String(t.user_id)===String(user.id));
    if(myTrips.length){
      currentTrip=myTrips[0];
      currentTripId=myTrips[0].id;
    }
    let tripSuggestions=[];
    if(currentTrip){
      try{
        const found=getAutoMatchesForCarrier().find(x=>String(x.trip.id)===String(currentTrip.id));
        tripSuggestions=found?.candidates||[];
      }catch(e){}
    }
    notice.innerHTML='<div class="capacity">✅ <strong>Đã đăng chuyến xe thành công.</strong> Công suất còn trống: <strong>'+fmt(remaining)+' tấn</strong>.'+(tripSuggestions.length?' 🤖 Hệ thống tìm thấy <strong>'+tripSuggestions.length+'</strong> đơn phù hợp.':'')+' <button class="btn primary" style="margin-left:10px" onclick="go(\'matching\')">Xem gợi ý ghép</button></div>';
  }catch(error){
    console.error("createTrip error:",error);
    notice.innerHTML='<div class="notice" style="color:#b42318;background:#fff1f0;border:1px solid #fecdca">❌ Không thể lưu chuyến xe: '+esc(error?.message||String(error))+'</div>';
  }finally{
    if(submitBtn){submitBtn.disabled=false;submitBtn.textContent='Đăng chuyến xe';}
  }
}

function profileRoleFromUser(user){
  return normalizeRole(user?.user_metadata?.role || currentRole || "");
}

/* ===== THỜI HẠN ĐƠN / CHUYẾN ===== */
function localDateYMD(d=new Date()){
  const x=new Date(d); const y=x.getFullYear(),m=String(x.getMonth()+1).padStart(2,'0'),day=String(x.getDate()).padStart(2,'0');
  return `${y}-${m}-${day}`;
}
function tomorrowYMD(){ const d=new Date(); d.setDate(d.getDate()+1); return localDateYMD(d); }
// Ngày vận chuyển: cho phép hôm nay nếu giờ vận chuyển còn ở tương lai, và tất cả các ngày sau.
function isFuturePostingDate(value){ return !!value && String(value) >= localDateYMD(); }
function setFutureDateLimits(){
  const min=localDateYMD();
  ['sDate','eDate'].forEach(id=>{const el=document.getElementById(id);if(el)el.min=min;});
  if(typeof updatePostingTimeLimits==='function')updatePostingTimeLimits();
}
function setTripDateLimits(){
  const min=localDateYMD();
  ['tDate','eDate'].forEach(id=>{const el=document.getElementById(id);if(el)el.min=min;});
  updateTripDepartureTimeLimit();
}
function isValidTripDepartureWindow(dateValue,timeValue){
  if(!dateValue||!timeValue)return false;
  const now=new Date();
  const target=new Date(`${dateValue}T${timeValue}`);
  if(Number.isNaN(target.getTime()))return false;
  return target.getTime() >= now.getTime();
}
function updateTripDepartureTimeLimit(){
  const dateEl=document.getElementById('tDate'); const timeEl=document.getElementById('tTime'); if(!dateEl||!timeEl)return;
  const today=localDateYMD();
  if(dateEl.value===today){ const d=new Date(Date.now()); timeEl.min=`${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`; }
  else { timeEl.removeAttribute('min'); }
}
function validateTripDepartureWindow(){
  updateTripDepartureTimeLimit();
  const date=document.getElementById('tDate')?.value||''; const time=document.getElementById('tTime')?.value||''; const hint=document.getElementById('tDateHint');
  if(!date||!time)return true;
  const ok=isValidTripDepartureWindow(date,time);
  if(hint)hint.innerHTML=ok?'<span style="color:#087a4d">✓ Thời gian khởi hành hợp lệ.</span>':'<span style="color:#b42318">❌ Nếu chọn hôm nay, giờ khởi hành không được trước thời điểm hiện tại.</span>';
  return ok;
}
function isPastListingDate(value){ return !!value && String(value) < localDateYMD(); }
function expiryStorageKey(){ return 'mekong_loop_expiry_notifications_v1'; }
function readExpiryNotifications(){ try{return JSON.parse(localStorage.getItem(expiryStorageKey())||'[]')||[];}catch(e){return [];} }
function saveExpiryNotifications(list){ try{localStorage.setItem(expiryStorageKey(),JSON.stringify(list.slice(-80)));}catch(e){} }
async function pushExpiryNotification(userId,title,message,key){
  if(!userId)return;
  const uid=String(userId), uniqueKey=String(key);
  const list=readExpiryNotifications();
  if(!list.some(n=>String(n.user_id)===uid&&String(n.notification_key)===uniqueKey)){
    list.push({id:'exp-'+uniqueKey+'-'+Date.now(),user_id:uid,notification_key:uniqueKey,title,message,created_at:new Date().toISOString(),type:'expiry'});
    saveExpiryNotifications(list);
  }
  // Nếu đã tạo bảng bm_notifications trong Supabase thì lưu thêm để thông báo dùng được trên thiết bị khác.
  try{
    await db.from('bm_notifications').insert({user_id:userId,notification_key:uniqueKey,title,message,type:'expiry',created_at:new Date().toISOString()});
  }catch(e){ /* bảng chưa có hoặc RLS chưa cho phép: localStorage vẫn hoạt động */ }
}
async function expireExpiredListings(){
  const expiredShipments=(shipmentsCache||[]).filter(s=>isPastListingDate(s.departure_date)&&!['Đã giao','Hoàn tất','Đã hủy','Đã hết hạn'].includes(s.status));
  const expiredTrips=(tripsCache||[]).filter(t=>isPastListingDate(t.departure_date)&&!['Hoàn tất','Đã hủy','Đã hết hạn'].includes(t.status));
  if(!expiredShipments.length&&!expiredTrips.length)return;
  const affectedMatches=[];
  for(const s of expiredShipments){
    s.status='Đã hết hạn';
    await pushExpiryNotification(s.user_id,'📦 Đơn hàng đã hết hạn',`${s.order_code||'Đơn hàng'} có ngày vận chuyển ${s.departure_date} đã qua nên hệ thống tự động đóng đơn.`, `shipment:${s.id}`);
    (matchesCache||[]).filter(m=>String(m.shipment_id)===String(s.id)&&!['Đã xác nhận','Hoàn tất','Từ chối','Đã hết hạn'].includes(m.status)).forEach(m=>affectedMatches.push(m));
    try{ await db.from('bm_shipments').update({status:'Đã hết hạn'}).eq('id',s.id); }catch(e){console.warn('expire shipment',e);}
  }
  for(const t of expiredTrips){
    t.status='Đã hết hạn';
    await pushExpiryNotification(t.user_id,'🚛 Chuyến xe đã hết hạn',`${t.trip_code||'Chuyến xe'} có ngày vận chuyển ${t.departure_date} đã qua nên hệ thống tự động đóng chuyến.`, `trip:${t.id}`);
    (matchesCache||[]).filter(m=>String(m.trip_id)===String(t.id)&&!['Đã xác nhận','Hoàn tất','Từ chối','Đã hết hạn'].includes(m.status)).forEach(m=>affectedMatches.push(m));
    try{ await db.from('bm_trips').update({status:'Đã hết hạn'}).eq('id',t.id); }catch(e){console.warn('expire trip',e);}
  }
  for(const m of affectedMatches){
    m.status='Đã hết hạn';
    const s=(shipmentsCache||[]).find(x=>String(x.id)===String(m.shipment_id));
    const t=(tripsCache||[]).find(x=>String(x.id)===String(m.trip_id));
    if(s?.user_id) await pushExpiryNotification(s.user_id,'⏰ Kết nối đã đóng',`${t?.trip_code||'Chuyến xe'} đã hết hạn nên đề nghị ghép với ${s?.order_code||'đơn hàng'} đã được đóng.`, `match:${m.id}:shipment`);
    if(t?.user_id) await pushExpiryNotification(t.user_id,'⏰ Kết nối đã đóng',`${s?.order_code||'Đơn hàng'} đã hết hạn nên đề nghị ghép với ${t?.trip_code||'chuyến xe'} đã được đóng.`, `match:${m.id}:trip`);
    try{await db.from('bm_matches').update({status:'Đã hết hạn'}).eq('id',m.id);}catch(e){console.warn('expire match',e);}
  }
}

let dataRefreshTimer=null;
let dataLoadingPromise=null;
let dataOptionalLoadingPromise=null;

// Chống tình trạng toàn bộ Dashboard bị treo "Đang tải..." chỉ vì một bảng phụ,
// realtime hoặc request Supabase chậm. Đơn/chuyến là dữ liệu lõi nên luôn render trước.
function mlWithTimeout(promise, ms=8000, label='request'){
  return Promise.race([
    promise,
    new Promise(resolve=>setTimeout(()=>resolve({data:null,error:{message:`${label} timeout`}}),ms))
  ]);
}

async function loadOptionalData(user, loadedRole){
  if(dataOptionalLoadingPromise)return dataOptionalLoadingPromise;
  dataOptionalLoadingPromise=(async()=>{
    const isAdminSession=loadedRole==='admin';
    const LIM={profile:isAdminSession?180:80,delivery:isAdminSession?300:100,chat:isAdminSession?300:100,pay:isAdminSession?300:100,notif:isAdminSession?100:50};
    const [p,d,c,pay,n]=await Promise.all([
      mlWithTimeout(db.from('bm_profiles').select('*').order('created_at',{ascending:false}).limit(LIM.profile),7000,'profiles'),
      mlWithTimeout(db.from('bm_delivery_updates').select('*').order('created_at',{ascending:false}).limit(LIM.delivery),7000,'delivery'),
      mlWithTimeout(db.from('bm_chat_messages').select('*').order('created_at',{ascending:true}).limit(LIM.chat),7000,'chat'),
      mlWithTimeout(db.from('bm_payments').select('*').order('created_at',{ascending:false}).limit(LIM.pay),7000,'payments'),
      mlWithTimeout(db.from('bm_notifications').select('*').order('created_at',{ascending:false}).limit(LIM.notif),7000,'notifications')
    ]);
    if(!p.error && p.data) profilesCache=p.data;
    if(!d.error && d.data) deliveryUpdatesCache=d.data;
    if(!c.error && c.data) chatMessagesCache=c.data;
    if(pay && !pay.error && pay.data) paymentsCache=pay.data;
    if(n && !n.error && n.data) notificationsCache=n.data;
    renderAutoNotifications(); updateNotificationCount(); renderChat();
  })().catch(e=>console.warn('Dữ liệu phụ:',e)).finally(()=>{dataOptionalLoadingPromise=null;});
  return dataOptionalLoadingPromise;
}

async function loadAllData(){
  if(dataLoadingPromise)return dataLoadingPromise;
  dataLoadingPromise=(async()=>{
    // Lấy session từ local trước; không bắt Dashboard phải chờ auth network nếu session đã có.
    let user=null;
    try{
      const sess=await mlWithTimeout(db.auth.getSession(),5000,'auth session');
      user=sess?.data?.session?.user||null;
    }catch(e){ console.warn('auth session',e); }
    currentUserId=user?.id||currentUserId||null;
    if(!currentUserId){
      renderShipmentResults(); renderDashboardTable(); updateHomeStats();
      return;
    }

    // Xác định role từ cache trước; profiles sẽ được tải nền. Nếu chưa có role,
    // dùng user metadata để tránh chờ thêm một request trước khi hiển thị dữ liệu.
    let loadedRole=currentRole||normalizeRole(profileRoleFromUser(user));
    if(!loadedRole){
      const cachedProfile=(profilesCache||[]).find(x=>String(x.id)===String(currentUserId));
      loadedRole=normalizeRole(cachedProfile?.role||'');
    }

    const isAdminSession=loadedRole==='admin';
    const LIM={ship:isAdminSession?220:100,trip:isAdminSession?220:100,match:isAdminSession?350:160};
    const shipQ=(()=>{let q=db.from('bm_shipments').select('*').order('created_at',{ascending:false}).limit(LIM.ship); if(loadedRole==='owner')q=q.eq('user_id',currentUserId); return q;})();
    const tripQ=(()=>{let q=db.from('bm_trips').select('*').order('created_at',{ascending:false}).limit(LIM.trip); if(loadedRole==='carrier')q=q.eq('user_id',currentUserId); return q;})();
    const matchQ=db.from('bm_matches').select('*').order('created_at',{ascending:false}).limit(LIM.match);

    // Chỉ 3 request lõi quyết định việc hiện đơn/chuyến. Mỗi request có timeout riêng.
    const [s,t,m]=await Promise.all([
      mlWithTimeout(shipQ,9000,'shipments'),
      mlWithTimeout(tripQ,9000,'trips'),
      mlWithTimeout(matchQ,9000,'matches')
    ]);
    if(!s.error && s.data) shipmentsCache=s.data;
    else console.warn('bm_shipments:',s.error?.message||'Không tải được');
    if(!t.error && t.data) tripsCache=t.data;
    else console.warn('bm_trips:',t.error?.message||'Không tải được');
    if(!m.error && m.data) matchesCache=m.data;
    else console.warn('bm_matches:',m.error?.message||'Không tải được');

    const mlCoreSignature=JSON.stringify([
      (shipmentsCache||[]).map(x=>[x.id,x.updated_at,x.status,x.user_id,x.order_code,x.weight,x.volume]),
      (tripsCache||[]).map(x=>[x.id,x.updated_at,x.status,x.user_id,x.trip_code,x.capacity_ton,x.available_ton]),
      (matchesCache||[]).map(x=>[x.id,x.updated_at,x.status,x.shipment_id,x.trip_id,x.group_id])
    ]);
    const mlRoleBefore=currentRole||'';
    const mlCoreChanged=window.__mlCoreSignature!==mlCoreSignature;
    window.__mlCoreSignature=mlCoreSignature;

    // Nếu role vẫn chưa xác định, lấy profile nền nhưng KHÔNG chặn render lần đầu.
    const cachedMine=(profilesCache||[]).find(x=>String(x.id)===String(currentUserId));
    if(cachedMine?.role) loadedRole=normalizeRole(cachedMine.role);
    currentRole=loadedRole||currentRole||'';
    applyRoleUI(currentRole);

    // Render ngay sau dữ liệu lõi nhưng giữ nguyên vị trí cuộn/focus của người dùng.
    // Realtime/polling không được phép làm trang tự nhảy khi người dùng đang chọn đơn.
    const mlActiveId=document.activeElement?.id||'';
    if(mlCoreChanged){
      renderShipmentResults();
      renderDashboardTable();
      updateHomeStats();
      renderHistory(); renderReviews();
    }
    if(mlActiveId){
      requestAnimationFrame(()=>{
        const el=document.getElementById(mlActiveId);
        if(el&&document.activeElement!==el){try{el.focus({preventScroll:true});}catch(e){}}
      });
    }
    if(document.getElementById('detail')?.classList.contains('active') && currentTrip) setTimeout(()=>renderDetailMap(currentTrip),30);

    // Các bảng phụ chạy nền; lỗi/timeout của chúng không làm mất đơn/chuyến.
    loadOptionalData(user,currentRole);

    // Xử lý hết hạn sau khi giao diện đã hiện, và chỉ lên lịch một lần.
    setTimeout(async()=>{
      try{
        await expireExpiredListings();
        renderDashboardTable(); renderShipmentResults(); renderAutoNotifications(); updateNotificationCount();
      }catch(e){console.warn('expire listings',e);}
    },120);
  })().catch(e=>{
    console.error('loadAllData:',e);
    renderShipmentResults(); renderDashboardTable(); updateHomeStats();
  });
  try{return await dataLoadingPromise;}finally{dataLoadingPromise=null;}
}

function scheduleDataRefresh(delay=900){
  clearTimeout(dataRefreshTimer);
  dataRefreshTimer=setTimeout(()=>loadAllData().catch(console.warn),delay);
}
// Làm mới nền ở mức vừa phải để giảm tải mạng/CPU trên điện thoại. Realtime vẫn xử lý thay đổi tức thời.
if(!window.__mlNotificationPolling){
  window.__mlNotificationPolling=setInterval(()=>{
    if(!currentUserId || document.visibilityState==='hidden') return;
    const active=document.querySelector('.page.active')?.id||'';
    if(['dashboard','matching','detail','confirm'].includes(active)) loadAllData().catch(()=>{});
  },60000);
}

function routeText(a,b,aw,dw){return esc(a)+(aw?" · "+esc(aw):"")+" → "+esc(b)+(dw?" · "+esc(dw):"");}
function isPendingMatchStatus(status){
  return ['Đề nghị','Chờ nhà xe xác nhận','Chờ chủ hàng xác nhận'].includes(String(status||''));
}

// Một đơn chỉ được phép có 1 yêu cầu ghép đang hoạt động tại một thời điểm.
// Khi đã có đề nghị hoặc đã xác nhận, đơn được khóa khỏi marketplace cho tới
// khi đề nghị bị từ chối/hủy/hết hạn. Điều này không làm mất lịch sử giao dịch.
function isActiveShipmentMatchStatus(status){
  return isPendingMatchStatus(status) || String(status||'')==='Đã xác nhận';
}
function shipmentHasActiveMatch(shipmentId){
  const sid=String(shipmentId||'');
  if(!sid) return false;
  return (matchesCache||[]).some(m=>String(m.shipment_id)===sid && isActiveShipmentMatchStatus(m.status));
}
function shipmentAvailableForMatching(shipment){
  return !!shipment && shipment.status!=='Đã ghép' && shipment.status!=='Hoàn tất' && shipment.status!=='Đã hủy' && shipment.status!=='Đã hết hạn' && !shipmentHasActiveMatch(shipment.id);
}
// Chuyến xe công khai cho marketplace: còn tải và chưa kết thúc.
// Một chuyến có thể tiếp tục hiện nếu đã có match nhưng vẫn còn tải trống.
function tripAvailableForMatching(trip){
  if(!trip) return false;
  const st=String(trip.status||'');
  if(['Hoàn tất','Đã hủy','Đã hết hạn'].includes(st)) return false;
  try{return tripAvailableCapacity(trip)>1e-9;}catch(e){}
  return Math.max(0,Number(trip.capacity||0)-Number(trip.loaded||0)-Number(trip.matched_weight||0))>1e-9;
}
function pendingReservedWeight(tripId){return matchesCache.filter(m=>String(m.trip_id)===String(tripId)&&isPendingMatchStatus(m.status)).reduce((a,m)=>a+Number(m.weight||0),0);}
function tripAvailableCapacity(trip){return Math.max(0,Number(trip?.capacity||0)-Number(trip?.loaded||0)-Number(trip?.matched_weight||0)-pendingReservedWeight(trip?.id));}
function tripAllowsMerge(trip){
  if(typeof trip?.allow_merge === "boolean") return trip.allow_merge;
  const text=String(trip?.notes||"");
  const m=text.match(/Ghép hàng\s*:\s*(Có|Không)/i);
  return m ? m[1].toLowerCase()==="có" : true;
}
function tripLoadingSupport(trip){
  if(trip?.loading_support) return String(trip.loading_support);
  const text=String(trip?.notes||"");
  const m=text.match(/Hỗ trợ xếp hàng\s*:\s*(Có|Không)/i);
  return m ? (m[1].toLowerCase()==="có" ? "Có" : "Không") : "Không";
}
function loadingCompatible(shipment,trip){
  return shipmentLoadingLabel(shipment)!=="Cần người xếp" || tripLoadingSupport(trip)==="Có";
}
function normPlace(v){
  return String(v||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/đ/g,"d").replace(/[^a-z0-9]/g,"");
}
function samePlace(a,b){
  const x=normPlace(a),y=normPlace(b);
  if(!x||!y)return false;
  const aliases={
    tphochiminh:["tphochiminh","hcm","hochiminh","thanhphohcm"],
    cantho:["cantho"],
    vinhlong:["vinhlong"],
    dongthap:["dongthap"],
    angiang:["angiang"],
    camau:["camau"],
    bentre:["bentre"],
    tiengiang:["tiengiang"],
    travinh:["travinh"],
    haugiang:["haugiang"],
    kiengiang:["kiengiang"],
    baclieu:["baclieu"]
  };
  const keyOf=z=>Object.keys(aliases).find(k=>aliases[k].includes(z))||z;
  return keyOf(x)===keyOf(y);
}
function vehicleCompatible(shipment,trip){
  const a=vehicleCategory(shipment?.vehicle_type),b=vehicleCategory(trip?.vehicle_type);
  if(a!==b)return false;
  if(a==="Container khô" || a==="Container lạnh"){
    const requested=vehicleContainerSize(shipment?.vehicle_type),available=vehicleContainerSize(trip?.vehicle_type);
    if(requested && available)return requested===available;
    return true;
  }
  const requested=vehicleTruckCapacity(shipment?.vehicle_type),available=vehicleTruckCapacity(trip?.vehicle_type);
  if(requested && available)return available+1e-9>=requested;
  return true;
}
// Ngưỡng ghép hàng của MEKONG LOOP
// Có thể thay đổi sau khi có dữ liệu vận hành thực tế.
const MATCH_RULES={pickupRadiusKm:20,maxPickupTimeDiffMin:120,preferredPickupRadiusKm:10,preferredPickupTimeDiffMin:60};
function coordOf(x){
  if(!x)return null;
  const lat=Number(x.origin_lat ?? x.pickup_lat ?? x.lat);
  const lng=Number(x.origin_lng ?? x.pickup_lng ?? x.lng);
  return Number.isFinite(lat)&&Number.isFinite(lng)&&Math.abs(lat)>0.0001&&Math.abs(lng)>0.0001?[lat,lng]:null;
}
function pickupDistanceKm(a,b){
  const ca=coordOf(a),cb=coordOf(b);
  if(ca&&cb)return Math.round(haversineKm(ca,cb)*10)/10;
  // Dữ liệu hiện tại chủ yếu lưu tỉnh/thành. Nếu cùng điểm đi theo dữ liệu tỉnh/thành,
  // xem như 0 km cho mục đích lọc MVP; khi có tọa độ địa chỉ thực tế sẽ tính chính xác.
  if(samePlace(a?.origin,b?.origin))return 0;
  return routeDistanceKm(a?.origin,b?.origin);
}
function pickupTimeDiffMin(a,b){
  if(!a?.departure_time||!b?.departure_time)return 0;
  const A=a.departure_time.split(':').map(Number),B=b.departure_time.split(':').map(Number);
  return Math.abs((A[0]*60+A[1])-(B[0]*60+B[1]));
}
function getShipmentCompatibility(shipment,trip){
  if(!shipment||!trip)return {ok:false,reason:"Chưa chọn chuyến xe",direction:""};
  const remain=tripAvailableCapacity(trip);
  const existingLoad=Number(trip.loaded||0)+Number(trip.matched_weight||0);
  const sameRoute=samePlace(shipment.origin,trip.origin)&&samePlace(shipment.destination,trip.destination);
  const reverseRoute=samePlace(shipment.origin,trip.destination)&&samePlace(shipment.destination,trip.origin);
  if(!sameRoute&&!reverseRoute)return {ok:false,reason:"Không đúng tuyến/chiều về",direction:""};
  const direction=reverseRoute&&!sameRoute?"Chiều về":"Cùng chiều";

  // Giới hạn điểm lấy hàng: tối đa 20 km giữa các điểm lấy hàng.
  // Ưu tiên các đơn trong 10 km. Nếu dữ liệu chưa có tọa độ địa chỉ, cùng tỉnh/thành
  // được xem là cùng cụm để không làm mất khả năng ghép trong MVP.
  const pickupKm=pickupDistanceKm(shipment,trip);
  if(pickupKm> MATCH_RULES.pickupRadiusKm) return {ok:false,reason:`Điểm lấy hàng cách nhau ${fmt(pickupKm)} km, vượt bán kính ${MATCH_RULES.pickupRadiusKm} km`,direction,pickupKm};

  // Phường/xã chỉ dùng để tăng điểm, không chặn ghép khi khác phường trong cùng tỉnh.
  // BẮT BUỘC CÙNG NGÀY: đơn và chuyến khác ngày thì không đề xuất, không cho chọn ghép (cả chiều đi lẫn chiều về).
  if(!shipment.departure_date||!trip.departure_date||String(shipment.departure_date).slice(0,10)!==String(trip.departure_date).slice(0,10))return {ok:false,reason:"Khác ngày",direction};
  if(Number(shipment.weight||0)>remain+1e-9)return {ok:false,reason:"Vượt công suất còn trống",direction};
  if(!vehicleCompatible(shipment,trip))return {ok:false,reason:"Không tương thích loại xe",direction};

  const isFullTruck=shipment.order_type==="Đơn hàng nguyên chuyến"||shipment.allow_merge===false;
  const shipmentAllowsMerge=shipment.allow_merge!==false&&!/Đồng ý ghép hàng\s*:\s*Không/i.test(String(shipment.notes||""));
  const carrierAllowsMerge=tripAllowsMerge(trip);
  if(isFullTruck&&existingLoad>1e-9)return {ok:false,reason:"Đơn nguyên chuyến cần xe trống",direction};
  if(!isFullTruck&&!shipmentAllowsMerge)return {ok:false,reason:"Đơn không đồng ý ghép hàng",direction};
  if(!isFullTruck&&!carrierAllowsMerge)return {ok:false,reason:"Nhà vận tải không đồng ý ghép hàng",direction};

  // Chỉ so giờ khi cùng chiều. Hàng chiều về được lấy sau khi xe đến nơi.
  if(shipment.departure_time&&trip.departure_time&&sameRoute){
    const a=shipment.departure_time.split(":").map(Number),b=trip.departure_time.split(":").map(Number);
    const diff=Math.abs((a[0]*60+a[1])-(b[0]*60+b[1]));
    if(diff> MATCH_RULES.maxPickupTimeDiffMin)return {ok:false,reason:`Lệch giờ lấy hàng quá ${MATCH_RULES.maxPickupTimeDiffMin/60} giờ`,direction,pickupKm};
  }
  if(!loadingCompatible(shipment,trip))return {ok:false,reason:"Xe không hỗ trợ xếp hàng",direction};
  return {ok:true,reason:isFullTruck?"Phù hợp xe nguyên chuyến":`Phù hợp ${direction.toLowerCase()}`,direction};
}

// Mức tham chiếu dùng để dự toán, bám theo bảng cước xe tải đường bộ 2026
// theo tải trọng và cự ly. Đây là giá tham khảo, không phải báo giá bắt buộc.
const TRUCK_RATE_TABLE={
  // Đơn giá dự toán 2026: dùng làm nền khi chưa có báo giá trực tiếp.
  // Mức nền được hiệu chỉnh theo bảng cước công khai tuyến HCM–Cần Thơ
  // và hệ số chiều về ĐBSCL→HCM (thường thấp hơn chiều đi).
  "0.5":{open:1300000,rates:[16000,14000,10500]},
  "1.25":{open:1800000,rates:[18000,15500,11500]},
  "1.9":{open:2200000,rates:[19000,16500,12000]},
  "2.4":{open:2600000,rates:[21000,18000,13500]},
  "3.5":{open:3300000,rates:[24000,20000,14500]},
  "5":{open:4000000,rates:[26000,22000,15500]},
  "7":{open:4800000,rates:[28000,23500,16500]},
  "10":{open:6000000,rates:[30000,25000,17500]},
  "15":{open:7200000,rates:[32000,27000,18500]},
  "20":{open:8500000,rates:[34000,29000,19500]}
};
function vehicleCapacityHint(vehicleType,capacity){
  if(/container/i.test(String(vehicleType||""))) return Math.max(10,Number(capacity||0));
  return Number(capacity||0);
}
const HANDLING_FEE_PER_ORDER=100000;
/* [gộp v8] bỏ moneyNumber (không còn nơi nào gọi sau khi dọn) */
/* [gộp v8] bỏ định nghĩa cũ của carrierPostedTripCost (đã bị ghi đè ở lớp sau) */
function handlingFeeForShipment(shipment){return shipmentLoadingLabel(shipment)==='Cần người xếp'?HANDLING_FEE_PER_ORDER:0;}
/* [gộp v8] bỏ định nghĩa cũ của estimateFullTruckCost (đã bị ghi đè ở lớp sau) */
/* [gộp v8] bỏ định nghĩa cũ của estimateSharedCost (đã bị ghi đè ở lớp sau) */

/* [gộp v8] bỏ định nghĩa cũ của finalMatchCost (đã bị ghi đè ở lớp sau) */
/* [gộp v8] bỏ định nghĩa cũ của estimateShipmentCost (đã bị ghi đè ở lớp sau) */
function pricingLabelForShipment(shipment,trip){
  if(!shipment)return "";
  return shipment.order_type==="Đơn hàng nguyên chuyến"||shipment.allow_merge===false?"Nguyên chuyến":"Hàng ghép";
}
/* [gộp v8] bỏ định nghĩa cũ của updateShipmentEstimatedCost (đã bị ghi đè ở lớp sau) */

function selectedTotalCost(){
  return Object.keys(selected).reduce((sum,id)=>{const sh=shipmentsCache.find(x=>String(x.id)===String(id));return sum+finalMatchCost(sh,currentTrip,selected[id]);},0);
}
function matchScore(s,t){
  const bd=scoreBreakdownForShipment(s,t);
  return bd?.eligible===false ? 0 : Number(bd?.overall||0);
}
const AUTO_MATCH_MIN_SCORE=70;
function renderShipmentResults(){
  const body=document.getElementById("shipmentResults");
  const info=document.getElementById("currentTripInfo");
  const remainEl=document.getElementById("currentTripRemaining");
  const select=document.getElementById("matchingTripSelect");
  if(!body)return;

  const myTrips=tripsCache.filter(t=>String(t.user_id)===String(currentUserId));

  if(select){
    const wanted=String(currentTripId||"");
    if(!myTrips.length){
      select.innerHTML='<option value="">Chưa có chuyến xe</option>';
      select.value='';
    }else{
      const html=myTrips.map(t=>{
        const remain=Math.max(0,Number(t.capacity)-Number(t.loaded)-Number(t.matched_weight||0));
        const code=t.trip_code||("CX-"+String(t.id).slice(0,6).toUpperCase());
        return `<option value="${esc(t.id)}">${esc(code)} · ${esc(t.origin)} → ${esc(t.destination)} · còn ${fmt(remain)} tấn</option>`;
      }).join("");
      if(select.innerHTML!==html) select.innerHTML=html;
      if([...select.options].some(o=>String(o.value)===wanted)) select.value=wanted;
      else if(!currentTripId){ currentTripId=myTrips[0].id; currentTrip=myTrips[0]; select.value=String(currentTripId); }
    }
  }
  if(currentTrip){
    const remain=tripAvailableCapacity(currentTrip);
    info.textContent=`${currentTrip.vehicle_type} ${fmt(currentTrip.capacity)} tấn · ${currentTrip.origin}${currentTrip.origin_ward?" · "+currentTrip.origin_ward:""} → ${currentTrip.destination}${currentTrip.destination_ward?" · "+currentTrip.destination_ward:""} · Ghép hàng: ${tripAllowsMerge(currentTrip)?"Có":"Không"}${currentTrip.estimated_cost?" · Chi phí dự kiến: "+currentTrip.estimated_cost:""}`;
    remainEl.textContent=fmt(remain)+" tấn";
  }else{
    info.textContent="Bạn chưa có chuyến xe. Hãy đăng chuyến xe trước để ghép hàng.";
    remainEl.textContent="0,0 tấn";
  }

  renderMergeSuggestions(currentTrip);

  if(!shipmentsCache.length){
    body.innerHTML='<tr><td colspan="6" class="muted">Chưa có đơn hàng nào được đăng.</td></tr>';
    return;
  }

  body.innerHTML=shipmentsCache.filter(s=>shipmentAvailableForMatching(s) && (!currentTrip || getShipmentCompatibility(s,currentTrip).ok)).map(s=>{
    const compatibility=currentTrip?getShipmentCompatibility(s,currentTrip):{ok:false,reason:"Chưa chọn chuyến xe"};
    const score=currentTrip?matchScore(s,currentTrip):"-";
    const code=s.order_code||("DH-"+String(s.id).slice(0,6).toUpperCase());
    const color=compatibility.ok ? (score>=90?"var(--green)":score>=75?"#d97706":"#667085") : "#98a2b3";
    const isSelected=Object.prototype.hasOwnProperty.call(selected,String(s.id));
    const action=compatibility.ok
      ? `<button class="btn ${isSelected?"danger":(score>=75?"green":"ghost")}" onclick="choose(this,'${s.id}',${Number(s.weight)})">${isSelected?"Bỏ chọn":"Chọn"}</button>`
      : `<button class="btn ghost" disabled style="opacity:.55;cursor:not-allowed" title="${esc(compatibility.reason)}">Không chọn được</button>`;
    return `<tr style="${compatibility.ok?"":"opacity:.72"}">
      <td><b>${esc(code)}</b></td>
      <td>${routeText(s.origin,s.destination)}</td>
      <td>${fmt(s.weight)} tấn</td>
      <td>${esc(shipmentLoadingLabel(s))}</td>
      <td><b>${fmtMoney(estimateShipmentCost(s,currentTrip))} đ</b><br><span class="muted" style="font-size:11px">${pricingLabelForShipment(s,currentTrip)} · đã gồm phí nền tảng 2,5%</span></td>
      <td class="score" style="color:${color}">${compatibility.ok ? "★ "+score+"%" : "✕ "+esc(compatibility.reason)}</td>
      <td>${action}</td>
    </tr>`;
  }).join("");

  // Không reset selected ở đây.
  // loadAllData() chạy định kỳ/realtime nên nếu reset tại renderShipmentResults,
  // các đơn vừa chọn sẽ biến mất khỏi state dù người dùng vẫn đang ở màn hình ghép.
  updateSelectedUI();
}

function renderOwnerShipmentOptions(){
  const el=document.getElementById("ownerShipmentSelect");
  if(!el || currentRole!=="owner") return;
  const mine=shipmentsCache.filter(s=>String(s.user_id)===String(currentUserId) && shipmentAvailableForMatching(s));
  const wanted=String(ownerSelectedShipmentId||"");
  el.innerHTML='<option value="">— Chọn đơn hàng của bạn —</option>'+mine.map(s=>{
    const code=s.order_code||("DH-"+String(s.id).slice(0,6).toUpperCase());
    const type=s.order_type==="Đơn hàng nguyên chuyến"?"🚛 Nguyên chuyến":"🤝 Cần ghép";
    return `<option value="${esc(s.id)}">${type} · ${esc(code)} · ${esc(s.origin||"—")} → ${esc(s.destination||"—")} · ${fmt(s.weight)} tấn</option>`;
  }).join("");
  if(mine.some(s=>String(s.id)===wanted)) el.value=wanted;
  else if(wanted) ownerSelectedShipmentId="";
}

function selectOwnerShipment(id){
  ownerSelectedShipmentId=String(id||"");
  const s=shipmentsCache.find(x=>String(x.id)===ownerSelectedShipmentId);
  if(s){
    // Đơn được chọn là nguồn dữ liệu duy nhất để gợi ý xe.
    const o=document.getElementById("vehicleSearchOrigin"),d=document.getElementById("vehicleSearchDest"),date=document.getElementById("vehicleSearchDate"),type=document.getElementById("vehicleSearchType");
    if(o)o.value=s.origin||"";
    if(d)d.value=s.destination||"";
    if(date)date.value=s.departure_date||"";
    if(type)type.value=vehicleCategory(s.vehicle_type)||"";
    const hint=document.getElementById("ownerMatchHint");
    if(hint){
      const full=s.order_type==="Đơn hàng nguyên chuyến";
      hint.innerHTML=full
        ? '🚛 <b>Đơn nguyên chuyến:</b> hệ thống chỉ gợi ý xe <b>trống hoàn toàn</b>, đủ tải trọng và đúng tuyến/ngày/loại xe.'
        : '🤝 <b>Đơn cần ghép:</b> hệ thống chỉ gợi ý xe <b>có nhận ghép</b>, còn đủ tải trọng và đúng tuyến/ngày/loại xe.';
    }
  }
  renderSuitableVehicles();
}

function shipmentGroupCandidates(trip){
  if(!trip)return [];
  const remain=tripAvailableCapacity(trip);
  const candidates=shipmentsCache.filter(s=>{
    if(!s||s.status==='Đã ghép'||Number(s.weight||0)<=0)return false;
    if(String(s.user_id||'')===String(currentUserId||''))return false;
    return getShipmentCompatibility(s,trip).ok;
  }).map(s=>{
    const c=getShipmentCompatibility(s,trip);
    return {...s,_compat:c,_score:matchScore(s,trip)};
  });
  const combos=[];
  const maxN=Math.min(candidates.length,10);
  for(let i=0;i<maxN;i++){
    const a=candidates[i];
    if(Number(a.weight)>remain+1e-9)continue;
    combos.push([a]);
    for(let j=i+1;j<maxN;j++){
      const b=candidates[j];
      const w=Number(a.weight)+Number(b.weight);
      if(w>remain+1e-9)continue;
      if(a.origin&&b.origin&&!samePlace(a.origin,b.origin))continue;
      const td=pickupTimeDiffMin(a,b);
      const pd=pickupDistanceKm(a,b);
      if(td> MATCH_RULES.maxPickupTimeDiffMin || pd> MATCH_RULES.pickupRadiusKm)continue;
      combos.push([a,b]);
      for(let k=j+1;k<maxN;k++){
        const c=candidates[k],ww=w+Number(c.weight);
        if(ww>remain+1e-9)continue;
        const pds=[pickupDistanceKm(a,c),pickupDistanceKm(b,c)];
        const tds=[pickupTimeDiffMin(a,c),pickupTimeDiffMin(b,c)];
        if(pds.some(x=>x> MATCH_RULES.pickupRadiusKm)||tds.some(x=>x> MATCH_RULES.maxPickupTimeDiffMin))continue;
        if(!samePlace(a.origin,c.origin)||!samePlace(a.destination,c.destination))continue;
        combos.push([a,b,c]);
      }
    }
  }
  const unique=new Map();
  combos.forEach(group=>{
    const ids=group.map(x=>String(x.id)).sort().join('|');
    const weight=group.reduce((n,x)=>n+Number(x.weight||0),0);
    const avg=group.reduce((n,x)=>n+Number(x._score||0),0)/group.length;
    const maxPd=Math.max(...group.flatMap((x,i)=>group.slice(i+1).map(y=>pickupDistanceKm(x,y))),0);
    const maxTd=Math.max(...group.flatMap((x,i)=>group.slice(i+1).map(y=>pickupTimeDiffMin(x,y))),0);
    const util=remain?weight/remain*100:0;
    const score=Math.min(100,Math.round(avg*0.65+Math.min(util,100)*0.25+(maxPd<=10?10:5)));
    const item={group,weight,util,maxPd,maxTd,score};
    if(!unique.has(ids)||unique.get(ids).score<score)unique.set(ids,item);
  });
  return [...unique.values()].sort((a,b)=>b.score-a.score||b.util-a.util).slice(0,3);
}
function pickupTimeMinutes(x){
  if(!x?.departure_time)return 24*60+1;
  const p=String(x.departure_time).split(':').map(Number);
  return (Number(p[0])||0)*60+(Number(p[1])||0);
}
function pickupDistanceFromTrip(shipment,trip){
  const a=coordOf(shipment), b=trip?coordOf(trip):null;
  if(a&&b)return haversineKm(a,b);
  return samePlace(shipment?.origin,trip?.origin)?0:routeDistanceKm(shipment?.origin,trip?.origin);
}

function renderMergeSuggestions(trip){
  const box=document.getElementById('mergeSuggestionBox');
  if(!box)return;
  if(!trip){box.innerHTML='<div class="muted">Hãy chọn một chuyến xe để xem đề xuất ghép.</div>';return;}
  const groups=shipmentGroupCandidates(trip);
  if(!groups.length){box.innerHTML=`<div class="muted">Chưa có nhóm đơn thỏa điều kiện ghép. Ngưỡng hiện tại: điểm lấy hàng ≤ ${MATCH_RULES.pickupRadiusKm} km và thời gian lấy hàng lệch ≤ ${MATCH_RULES.maxPickupTimeDiffMin/60} giờ.</div>`;return;}
  box.innerHTML=groups.map((g,idx)=>{
    const ordered=[...g.group].sort((a,b)=>{
      const ta=pickupTimeMinutes(a),tb=pickupTimeMinutes(b);
      if(ta!==tb)return ta-tb;
      const da=pickupDistanceFromTrip(a,trip),db=pickupDistanceFromTrip(b,trip);
      return da-db;
    });
    const sequence=ordered.map((x,i)=>{
      const tm=x.departure_time||'chưa rõ giờ';
      return `<div class=\"mergeOrderStep\"><span class=\"mergeStepNo\">${i+1}</span><div><b>${esc(x.order_code||('DH-'+String(x.id).slice(0,6).toUpperCase()))}</b> · lấy lúc <b>${esc(tm)}</b> · ${esc(x.origin)} → ${esc(x.destination)} · ${fmt(x.weight)} tấn</div></div>`;
    }).join('');
    const first=ordered[0],last=ordered[ordered.length-1];
    const why=ordered.length>1?(first?.departure_time&&last?.departure_time?`Ưu tiên lấy ${first.order_code||'đơn '+String(first.id).slice(0,6)} trước vì có giờ lấy sớm hơn.`:'Thứ tự lấy được xếp theo thời gian yêu cầu; nếu cùng giờ sẽ ưu tiên điểm gần điểm xuất phát xe.'):'Đơn phù hợp để lấy trước theo thời gian yêu cầu.';
    return `<div class=\"mergeSuggestion\">
      <div class=\"mergeSuggestionHead\"><b>Phương án ${idx+1}</b><span class=\"score\">★ ${g.score}%</span></div>
      <div class=\"small muted\">${g.group.length} đơn · ${fmt(g.weight)} / ${fmt(tripAvailableCapacity(trip))} tấn · sử dụng ${Math.round(g.util)}% tải còn trống</div>
      <div class=\"mergeOrders\"><b>🛣 Thứ tự lấy hàng đề xuất</b>${sequence}</div>
      <div class=\"small\">📍 Điểm lấy lệch tối đa: <b>${fmt(g.maxPd)} km</b> · ⏱ Lệch giờ tối đa: <b>${g.maxTd} phút</b></div>
      <div class=\"small muted\">💡 ${why}</div>
    </div>`;
  }).join('');
}

function renderSuitableVehicles(){
  const body=document.getElementById("suitableVehiclesResults");
  if(!body)return;
  if(currentRole==="owner") renderOwnerShipmentOptions();

  const origin=document.getElementById("vehicleSearchOrigin")?.value||"";
  const dest=document.getElementById("vehicleSearchDest")?.value||"";
  const date=document.getElementById("vehicleSearchDate")?.value||"";
  const type=document.getElementById("vehicleSearchType")?.value||"";
  const firstSelected=currentRole==="owner"
    ? shipmentsCache.find(s=>String(s.id)===String(ownerSelectedShipmentId))
    : (()=>{const firstId=Object.keys(selected)[0];return firstId?shipmentsCache.find(s=>String(s.id)===String(firstId)):null;})();

  if(currentRole==="owner" && !firstSelected){
    const countEl=document.getElementById('vehicleResultCount');
    if(countEl)countEl.textContent="Chọn đơn hàng để xem xe phù hợp";
    body.innerHTML='<tr><td colspan="7" class="muted" style="padding:24px;text-align:center">📦 Hãy chọn một đơn hàng ở phía trên. Hệ thống sẽ tự gợi ý xe phù hợp với loại đơn.</td></tr>';
    return;
  }

  const weight=Number(firstSelected?.weight||0);
  const fullTruck=firstSelected?.order_type==="Đơn hàng nguyên chuyến";
  const effectiveOrigin=origin||firstSelected?.origin||"";
  const effectiveDest=dest||firstSelected?.destination||"";
  const effectiveDate=date||firstSelected?.departure_date||"";

  const trips=tripsCache.map(t=>{
    const remain=tripAvailableCapacity(t);
    const existingLoad=Number(t.loaded||0)+Number(t.matched_weight||0);
    const c=firstSelected?getShipmentCompatibility(firstSelected,t):{ok:false,reason:"Chưa chọn đơn"};
    const manualRouteOk=(!effectiveOrigin||!effectiveDest)||((t.origin===effectiveOrigin&&t.destination===effectiveDest)||(t.origin===effectiveDest&&t.destination===effectiveOrigin));
    const manualDateOk=!effectiveDate||!t.departure_date||Math.abs((new Date(t.departure_date+'T00:00:00')-new Date(effectiveDate+'T00:00:00'))/86400000)<1;
    const sameType=(!type||vehicleCategory(t.vehicle_type)===type);
    const capacityOk=weight<=remain+1e-9;
    const compatibility=!!firstSelected && c.ok && manualRouteOk && manualDateOk && sameType && capacityOk;
    return {...t,remain,existingLoad,compatibility,matchDirection:c.direction,compatibilityReason:c.reason,score:firstSelected?matchScore(firstSelected,t):0};
  }).filter(t=>{
    if(t.remain<=0)return false;
    if(currentUserId && String(t.user_id)===String(currentUserId))return false;
    if(!t.compatibility)return false;
    return true;
  }).sort((a,b)=>b.score-a.score||a.remain-b.remain);

  const countEl=document.getElementById('vehicleResultCount');
  if(countEl) countEl.textContent=trips.length
    ? `Tìm thấy ${trips.length} xe ${fullTruck?"trống phù hợp":"có thể ghép phù hợp"}`
    : 'Chưa có xe phù hợp';

  if(!trips.length){
    body.innerHTML=`<tr><td colspan="7" class="muted" style="padding:24px;text-align:center">${fullTruck?'⚠️ Chưa có xe trống đủ tải trọng và đúng tuyến.':'⚠️ Chưa có xe nhận ghép còn đủ tải trọng và đúng tuyến.'}</td></tr>`;
    return;
  }

  body.innerHTML=trips.slice(0,12).map(t=>{
    const code=t.trip_code||("CX-"+String(t.id).slice(0,6).toUpperCase());
    const plate=t.plate_number||t.license_plate||t.plate||"Chưa cập nhật";
    const score=firstSelected?Math.min(100,t.score):"—";
    const cost=firstSelected?finalMatchCost(firstSelected,t,Number(firstSelected.weight||0)):Number(t.estimated_cost||0);
    const statusText=fullTruck
      ? '<span class="small matchTag full">🚛 Xe trống</span>'
      : '<span class="small matchTag merge">🤝 Nhận ghép</span>';
    return `<tr>
      <td><b>${esc(code)}</b><br><span class="small muted">${esc(t.vehicle_type||"Xe")}</span><br><span class="small">${esc(plate)}</span><br>${statusText}</td>
      <td>${routeText(t.origin,t.destination,t.origin_ward,t.destination_ward)}</td>
      <td>${esc(t.departure_date||"—")}<br>${esc(t.departure_time||"—")}</td>
      <td><b>${fmt(t.remain)} tấn</b>${fullTruck?'<br><span class="small muted">Không có hàng ghép</span>':''}</td>
      <td><b class="cost">${fmtMoney(cost)} đ</b><br><span class="small muted">${fullTruck?'Nguyên chuyến':'Ghép hàng'} · đã gồm phí nền tảng 2,5%</span></td>
      <td class="score">${score==="—"?"—":"★ "+score+"%"}</td>
      <td><button class="btn green" onclick="selectVehicleForOwner('${esc(String(t.id))}')">Gửi đề nghị</button></td>
    </tr>`;
  }).join("");
}

function resetVehicleSearch(){
  if(currentRole==="owner"){
    ownerSelectedShipmentId="";
    const s=document.getElementById("ownerShipmentSelect"); if(s)s.value="";
    const hint=document.getElementById("ownerMatchHint"); if(hint)hint.innerHTML='Chọn đơn hàng để hệ thống tự lọc xe phù hợp. <b>Đơn nguyên chuyến</b> chỉ được gợi ý xe đang trống; <b>đơn cần ghép</b> chỉ được gợi ý xe có nhận ghép.';
  }
  ['vehicleSearchOrigin','vehicleSearchDest','vehicleSearchType'].forEach(id=>{const e=document.getElementById(id);if(e)e.value='';});
  const d=document.getElementById('vehicleSearchDate'); if(d)d.value='';
  renderSuitableVehicles();
}

function selectVehicleForOwner(id){
  if(currentRole!=="owner"){selectVehicleFromList(id);return;}
  const shipment=shipmentsCache.find(s=>String(s.id)===String(ownerSelectedShipmentId));
  const trip=tripsCache.find(t=>String(t.id)===String(id));
  if(!shipment||!trip){alert("Vui lòng chọn đơn hàng trước.");return;}
  const c=getShipmentCompatibility(shipment,trip);
  if(!c.ok){alert("Xe này không phù hợp: "+c.reason+".");return;}
  selected={[String(shipment.id)]:Number(shipment.weight||0)};
  currentTripId=trip.id; currentTrip=trip;
  showSelectedDetail();
}

function selectVehicleFromList(id){
  if(currentRole==="owner"){selectVehicleForOwner(id);return;}
  selectMatchingTrip(id);
  const el=document.getElementById("matchingTripSelect");
  if(el)el.value=id;
  // Không tự cuộn lại trang khi chọn chuyến; tránh cảm giác giao diện bị nhảy.

}

function selectMatchingTrip(id){
  const nextId=String(id||"");
  const trip=tripsCache.find(t=>String(t.id)===nextId)||null;
  if(!trip)return;
  currentTripId=trip.id; currentTrip=trip; selected={};
  const select=document.getElementById('matchingTripSelect'); if(select)select.value=nextId;
  renderShipmentResults();
  renderSuitableVehicles();
  if(document.getElementById('detail')?.classList.contains('active')) renderDetailMap(currentTrip);
  if(document.getElementById('autoMatchResults')) autoSuggestMatches(true);
}

function choose(btn,id,w){
  id=String(id);
  if(Object.prototype.hasOwnProperty.call(selected,id)){
    delete selected[id];
    if(btn){ btn.textContent="Chọn"; btn.classList.remove("danger"); btn.classList.add("ghost"); }
    updateSelectedUI();
    return;
  }
  if(!currentTrip){alert("Hãy đăng một chuyến xe trước.");return;}
  const shipment=shipmentsCache.find(x=>String(x.id)===String(id));
  const compatibility=getShipmentCompatibility(shipment,currentTrip);
  if(!compatibility.ok){
    alert("Không thể chọn đơn này: "+compatibility.reason+".");
    return;
  }
  const remain=tripAvailableCapacity(currentTrip);
  const total=Object.values(selected).reduce((a,b)=>a+b,0);
  if(total+Number(w)>remain){alert("Đơn này làm vượt công suất chiều về.");return;}
  selected[id]=Number(w);
  if(btn){ btn.textContent="Bỏ chọn"; btn.classList.remove("ghost","green"); btn.classList.add("danger"); }
  updateSelectedUI();
}
function updateSelectedUI(){
  const keys=Object.keys(selected);
  const total=Object.values(selected).reduce((a,b)=>a+Number(b||0),0);
  const remain=currentTrip?tripAvailableCapacity(currentTrip):0;
  const selectedList=document.getElementById("selectedList");
  const selectedWeight=document.getElementById("selectedWeight");
  const selectedCapacity=document.getElementById("selectedCapacity");
  const selectedProgress=document.getElementById("selectedProgress");
  const selectedCost=document.getElementById("selectedCost");
  const optimalScore=document.getElementById("optimalScore");
  if(selectedList) selectedList.textContent=keys.length?keys.map(id=>{
    const x=shipmentsCache.find(v=>String(v.id)===String(id)); return x?.order_code||("DH-"+String(id).slice(0,6).toUpperCase());
  }).join(" + "):"Chưa chọn đơn";
  if(selectedWeight) selectedWeight.textContent=fmt(total);
  if(selectedCapacity) selectedCapacity.textContent=fmt(remain);
  if(selectedProgress) selectedProgress.style.width=(remain?Math.min(100,(total/remain)*100):0)+"%";
  if(selectedCost) selectedCost.textContent=keys.length?fmtMoney(selectedTotalCost())+" đ":"—";
  const avgScore=keys.length&&currentTrip?Math.round(keys.reduce((sum,id)=>sum+matchScore(shipmentsCache.find(x=>String(x.id)===String(id)),currentTrip),0)/keys.length):0;
  if(optimalScore) optimalScore.textContent=keys.length?(avgScore+"%"):"—";
}

function getEligibleShipments(){
  if(!currentTrip || !tripAllowsMerge(currentTrip)) return [];
  // Chỉ đưa vào GỢI Ý TỰ ĐỘNG những đơn thực sự có nhu cầu ghép.
  return shipmentsCache.filter(s=>shipmentAvailableForMatching(s) && s.order_type==="Đơn hàng cần ghép" && s.allow_merge!==false && getShipmentCompatibility(s,currentTrip).ok);
}

function findBestCombinations(items, capacity, limit=3){
  const combos=[];
  function pairwiseCompatible(chosen,next){
    // Mỗi đơn đã đủ điều kiện với chuyến; khi ghép nhiều đơn phải kiểm tra thêm
    // tính khả thi giữa các điểm lấy hàng và thời gian sẵn sàng của chính các đơn.
    for(const other of chosen){
      const pd=pickupDistanceKm(other,next);
      if(pd>MATCH_RULES.pickupRadiusKm)return false;
      const td=pickupTimeDiffMin(other,next);
      if(td>MATCH_RULES.maxPickupTimeDiffMin)return false;
      if(other.departure_date&&next.departure_date){
        const a=new Date(other.departure_date+'T00:00:00');
        const b=new Date(next.departure_date+'T00:00:00');
        if(Math.abs((a-b)/86400000)>0)return false;
      }
    }
    return true;
  }
  function dfs(i,chosen,total){
    if(total>capacity+1e-9)return;
    if(chosen.length){
      const utilization=capacity?total/capacity:0;
      // Ưu tiên sử dụng tải hợp lý nhưng không coi lấp đầy là tiêu chí duy nhất.
      const score=Math.min(100,utilization*70+Math.min(chosen.length,5)*6+18);
      combos.push({ids:chosen.map(x=>x.id),total,utilization,count:chosen.length,score});
    }
    if(chosen.length>=8)return;
    for(let j=i;j<items.length;j++){
      const item=items[j];
      if(!pairwiseCompatible(chosen,item))continue;
      dfs(j+1,[...chosen,item],total+Number(item.weight||0));
    }
  }
  dfs(0,[],0);
  const seen=new Set();
  return combos
    .sort((a,b)=>b.score-a.score||b.utilization-a.utilization||b.count-a.count)
    .filter(c=>{const k=c.ids.slice().sort().join('|');if(seen.has(k))return false;seen.add(k);return true;})
    .slice(0,limit);
}

function autoMatchReasonText(shipment, trip, scoreData){
  const c=getShipmentCompatibility(shipment,trip);
  if(!c.ok) return c.reason||'Chưa đủ điều kiện';
  const parts=[];
  if(c.direction) parts.push(c.direction);
  if(Number.isFinite(Number(scoreData?.pickupKm))) parts.push(`điểm lấy cách ${fmt(scoreData.pickupKm)} km`);
  if(Number.isFinite(Number(scoreData?.pickupTimeDiff)) && shipment?.departure_time && trip?.departure_time){
    parts.push(`lệch giờ ${fmt(scoreData.pickupTimeDiff)} phút`);
  }
  if(scoreData?.utilization!=null) parts.push(`sử dụng ${Math.round(scoreData.utilization)}% tải trống`);
  return parts.join(' · ')||'Đủ điều kiện ghép';
}
function autoMatchRankValue(item){
  // Điểm phù hợp là tiêu chí chính; chi phí và độ lệch tuyến chỉ dùng để phân biệt
  // các phương án đã đủ điều kiện, không được dùng để bỏ qua ràng buộc bắt buộc.
  const score=Number(item?.score||0);
  const detour=Number(item?.detourKm||0);
  const cost=Number(item?.cost||0);
  return score*1000000 - detour*1000 - Math.min(cost,100000000)/100;
}
function enrichAutoOwnerCandidate(s,t){
  const scoreData=scoreBreakdownForShipment(s,t);
  const cost=estimateShipmentCost(s,t);
  const detour=routeDistanceKm(s?.origin||'',t?.origin||'') + routeDistanceKm(s?.destination||'',t?.destination||'');
  return {...t,score:scoreData.overall,remain:tripAvailableCapacity(t),cost,detourKm:detour,_scoreData:scoreData,_reason:autoMatchReasonText(s,t,scoreData)};
}
function enrichAutoCarrierCandidate(s,t,available){
  const scoreData=scoreBreakdownForShipment(s,t);
  const cost=estimateShipmentCost(s,t);
  const detour=routeDistanceKm(s?.origin||'',t?.origin||'') + routeDistanceKm(s?.destination||'',t?.destination||'');
  return {...s,score:scoreData.overall,remain:available,cost,detourKm:detour,_scoreData:scoreData,_reason:autoMatchReasonText(s,t,scoreData)};
}

function autoSuggestMatches(silent=false){
  const box=document.getElementById('autoMatchResults');
  if(!box)return;
  autoSuggestions=[];

  // Hai chiều theo vai trò:
  // - Nhà vận tải: tìm đơn ghép phù hợp cho từng chuyến của mình.
  // - Chủ hàng: tìm các chuyến có thể phục vụ từng đơn của mình.
  if(currentRole==='carrier'){
    const groups=getAutoMatchesForCarrier();
    if(!groups.length){
      box.innerHTML='<div class="notice">⚠️ Chưa có chuyến nào của bạn tìm được đơn đủ điều kiện ghép. Hệ thống đã kiểm tra tuyến/chiều, tải trọng, ngày/giờ, loại xe và yêu cầu xếp hàng.</div>';
      return;
    }
    const cards=[];
    groups.slice(0,6).forEach((g,gi)=>{
      const t=g.trip;
      const top=g.candidates[0];
      const selectedNames=g.candidates.slice(0,3).map(x=>x.order_code||('DH-'+String(x.id).slice(0,6).toUpperCase())).join(' · ');
      const reason=top._reason||'Đủ điều kiện ghép';
      cards.push(`<div class="matchCard ${gi===0?'optimal':''}">
        <div class="matchTop"><div><span class="badge">${gi===0?'PHÙ HỢP CAO':'PHÙ HỢP'}</span> <b>🚛 ${esc(t.trip_code||'Chuyến xe')}</b></div><span class="score">${Math.round(top.score||0)}%</span></div>
        <p><b>${esc(t.origin||'TP. Hồ Chí Minh')} → ${esc(t.destination||'—')}</b> · còn ${fmt(tripAvailableCapacity(t))} tấn</p>
        <p class="muted">Có thể ghép: ${esc(selectedNames)}</p>
        <p class="small muted">Vì sao được đề xuất: ${esc(reason)}</p>
        <div style="display:flex;gap:8px;flex-wrap:wrap">${g.candidates.map((x,xi)=>`<button class="btn ${xi===0?'green':'ghost'}" onclick="useAutoCarrierSuggestion('${esc(String(t.id))}','${esc(String(x.id))}')">${xi===0?'✓ Ghép đề xuất':'Chọn'} ${esc(x.order_code||'Đơn')}</button>`).join('')}</div>
      </div>`);
    });
    box.innerHTML=cards.join('');
    return;
  }

  if(currentRole==='owner'){
    const groups=getAutoMatchesForOwner();
    if(!groups.length){
      box.innerHTML='<div class="notice">⚠️ Chưa tìm thấy chuyến xe đủ điều kiện cho đơn của bạn. Hệ thống đã kiểm tra tuyến/chiều, tải trọng, ngày/giờ, loại xe và khả năng nhận ghép.</div>';
      return;
    }
    const cards=[];
    groups.slice(0,6).forEach((g,gi)=>{
      const s=g.shipment;
      const top=g.candidates[0];
      const names=g.candidates.slice(0,3).map(x=>x.trip_code||('CX-'+String(x.id).slice(0,6).toUpperCase())).join(' · ');
      cards.push(`<div class="matchCard ${gi===0?'optimal':''}">
        <div class="matchTop"><div><span class="badge">${gi===0?'PHÙ HỢP CAO':'PHÙ HỢP'}</span> <b>📦 ${esc(s.order_code||'Đơn hàng')}</b></div><span class="score">${Math.round(top.score||0)}%</span></div>
        <p><b>${esc(s.origin||'—')} → ${esc(s.destination||'—')}</b> · ${fmt(s.weight)} tấn</p>
        <p class="muted">Chuyến phù hợp: ${esc(names)}</p>
        <p class="small muted">Vì sao chuyến được đề xuất: ${esc(top._reason||'Đủ điều kiện ghép')}</p>
        <div style="display:flex;gap:8px;flex-wrap:wrap">${g.candidates.map((x,xi)=>`<button class="btn ${xi===0?'green':'ghost'}" onclick="useAutoOwnerSuggestion('${esc(String(s.id))}','${esc(String(x.id))}')">${xi===0?'✓ Chọn đề xuất':'Chọn'} ${esc(x.trip_code||'Chuyến')}</button>`).join('')}</div>
      </div>`);
    });
    box.innerHTML=cards.join('');
    return;
  }

  if(!currentTrip){
    box.innerHTML='<div class="notice">ℹ️ Đăng nhập với vai trò chủ hàng hoặc nhà vận tải để dùng đề xuất tự động. Với nhà vận tải, hãy đăng ít nhất một chuyến; với chủ hàng, hãy đăng ít nhất một đơn.</div>';
    return;
  }
  if(!tripAllowsMerge(currentTrip)){
    box.innerHTML='<div class="notice">🚛 Chuyến đang chọn không nhận ghép hàng nên hệ thống không đề xuất đơn ghép cho chuyến này.</div>';
    return;
  }
  const remain=tripAvailableCapacity(currentTrip);
  const items=getEligibleShipments();
  const results=findBestCombinations(items,remain,3);
  autoSuggestions=results;
  if(!results.length){box.innerHTML='<div class="notice">⚠️ Chưa tìm thấy tổ hợp đơn đủ điều kiện cho chuyến này. Hệ thống không tự bỏ qua các ràng buộc tải trọng, tuyến hoặc thời gian.</div>';return;}
  box.innerHTML=results.map((c,i)=>{
    const names=c.ids.map(id=>{const s=shipmentsCache.find(x=>x.id===id);return esc(s?.order_code||('DH-'+String(id).slice(0,6).toUpperCase()));}).join(' + ');
    const detour=(()=>{const ss=c.ids.map(id=>shipmentsCache.find(x=>x.id===id)).filter(Boolean);return mlBuildMergedRoute(currentTrip,ss).detour||0;})();
    return `<div class="matchCard ${i===0?'optimal':''}">
      <div class="matchTop"><div><span class="badge">${i===0?'PHÙ HỢP CAO':'PHƯƠNG ÁN'}</span> <b>Phương án ${i+1}</b></div><span class="score">${Math.round(c.score)}%</span></div>
      <p><b>${names}</b></p><p class="muted">${fmt(c.total)} / ${fmt(remain)} tấn · sử dụng ${Math.round(c.utilization*100)}% công suất${detour?` · phát sinh khoảng ${fmt(detour)} km`:''}</p>
      <div class="progress"><div style="width:${Math.min(100,c.utilization*100)}%"></div></div>
      <button class="btn ${i===0?'green':'ghost'}" onclick="useAutoSuggestion(${i})">${i===0?'✓ Dùng đề xuất':'Xem & dùng phương án'}</button>
    </div>`;
  }).join('');
}

function useAutoCarrierSuggestion(tripId,shipmentId){
  const t=tripsCache.find(x=>String(x.id)===String(tripId));
  const s=shipmentsCache.find(x=>String(x.id)===String(shipmentId));
  if(!t||!s)return;
  const c=getShipmentCompatibility(s,t);
  if(!c.ok){alert('Không thể ghép: '+c.reason);return;}
  currentTrip=t; currentTripId=t.id; selected={[s.id]:Number(s.weight||0)};
  updateSelectedUI(); showSelectedDetail();
}

function useAutoOwnerSuggestion(shipmentId,tripId){
  const s=shipmentsCache.find(x=>String(x.id)===String(shipmentId));
  const t=tripsCache.find(x=>String(x.id)===String(tripId));
  if(!s||!t)return;
  const c=getShipmentCompatibility(s,t);
  if(!c.ok){alert('Không thể gửi đề nghị: '+c.reason);return;}
  ownerSelectedShipmentId=String(s.id);
  selectOwnerShipment(String(s.id));
  currentTrip=t; currentTripId=t.id;
  renderSuitableVehicles();
  alert(`Đã chọn ${s.order_code||'đơn hàng'} và chuyến ${t.trip_code||'chuyến xe'}. Bạn có thể kiểm tra chi phí rồi gửi đề nghị.`);
}

function useAutoSuggestion(index){
  const c=autoSuggestions[index];
  if(!c)return;
  selected={};
  c.ids.forEach(id=>{const s=shipmentsCache.find(x=>x.id===id);if(s)selected[id]=Number(s.weight||0);});
  updateSelectedUI();
  calculateSelectedCost();
}

function calculateSelectedCost(){
  const cost=selectedTotalCost();
  const el=document.getElementById("selectedCost");
  if(el) el.textContent=Object.keys(selected).length?fmtMoney(cost)+" đ":"—";
  return cost;
}

function fmtMoney(n){return Number(n||0).toLocaleString('vi-VN',{maximumFractionDigits:0});
}

function extractLoadingRequirement(shipment){
  const text=String(shipment?.notes||"");
  const m=text.match(/Xếp hàng\s*:\s*(Tự xếp hàng|Cần người xếp)/i);
  return m ? (m[1].toLowerCase().includes("cần") ? "Cần người xếp" : "Tự xếp hàng") : "";
}
function shipmentLoadingLabel(shipment){
  return shipment?.loading_requirement || extractLoadingRequirement(shipment) || "Tự xếp hàng";
}

function getShipmentOwnerInfo(shipment){
  if(!shipment) return {name:"Chủ hàng",phone:"—"};
  const profile=profilesCache.find(p=>String(p.id)===String(shipment.user_id));
  return {
    name: shipment.sender_name || profile?.name || "Chủ hàng",
    phone: shipment.contact_phone || profile?.phone || "—"
  };
}
// Đánh giá độ phù hợp theo các tiêu chí thực tế.
// Các điều kiện bắt buộc được kiểm tra trước ở getShipmentCompatibility().
// Chỉ phương án đủ điều kiện mới được chấm điểm và xếp hạng.
const MATCH_WEIGHTS={route:30,dateTime:20,capacity:25,vehicle:15,loading:10};
function scoreBreakdownForShipment(shipment,trip){
  if(!shipment||!trip) return {route:0,capacity:0,time:0,vehicle:0,loading:0,overall:0,utilization:0,eligible:false,reason:"Thiếu dữ liệu"};
  const c=getShipmentCompatibility(shipment,trip);
  if(!c.ok) return {route:0,capacity:0,time:0,vehicle:0,loading:0,overall:0,utilization:0,eligible:false,reason:c.reason};

  const reverse=c.direction==='Chiều về';
  const remain=tripAvailableCapacity(trip);
  const w=Number(shipment.weight||0);
  const utilization=remain>0&&w>0?Math.min(100,Math.round((w/remain)*100)):0;
  const pickupKm=pickupDistanceKm(shipment,trip);
  const pickupTimeDiff=pickupTimeDiffMin(shipment,trip);

  // 1) TUYẾN/CHIỀU - 30 điểm.
  // Chiều về được xem là phù hợp trực tiếp với mục tiêu tận dụng chuyến xe quay về.
  let route=reverse?MATCH_WEIGHTS.route:28;
  if(shipment.origin_ward&&trip.origin_ward&&normPlace(shipment.origin_ward)===normPlace(trip.origin_ward)) route=Math.min(30,route+1);
  if(shipment.destination_ward&&trip.destination_ward&&normPlace(shipment.destination_ward)===normPlace(trip.destination_ward)) route=Math.min(30,route+1);
  if(pickupKm<=MATCH_RULES.preferredPickupRadiusKm) route=Math.min(30,route+1);

  // 2) TẢI TRỌNG - 25 điểm.
  // Đủ tải là điều kiện bắt buộc. Sau đó ưu tiên đơn tận dụng phần tải trống hợp lý.
  let capacity=0;
  if(w>0&&w<=remain+1e-9){
    const u=w/remain;
    capacity=u>=0.70?25:u>=0.50?21:u>=0.30?17:12;
  }

  // 3) THỜI GIAN - 20 điểm.
  // Cùng ngày là quan trọng nhất. Cùng chiều còn xét độ lệch giờ; chiều về
  // không ép giờ đơn phải trùng giờ xuất phát ban đầu của xe.
  let time=8;
  if(shipment.departure_date&&trip.departure_date){
    const sd=new Date(shipment.departure_date+'T00:00:00'),td=new Date(trip.departure_date+'T00:00:00');
    const d=Math.abs((sd-td)/86400000);
    time=d===0?12:0;
  }
  if(!reverse&&shipment.departure_time&&trip.departure_time){
    const a=shipment.departure_time.split(':').map(Number),b=trip.departure_time.split(':').map(Number);
    const diff=Math.abs((a[0]*60+a[1])-(b[0]*60+b[1]));
    time += diff<=30?8:diff<=MATCH_RULES.preferredPickupTimeDiffMin?6:3;
  }else if(reverse){
    time += 8;
  }else if(!shipment.departure_time||!trip.departure_time){
    time += 6;
  }
  time=Math.min(MATCH_WEIGHTS.dateTime,time);

  // 4) LOẠI XE - 15 điểm. Điều kiện tương thích đã được kiểm tra trước.
  const vehicle=vehicleCompatible(shipment,trip)?MATCH_WEIGHTS.vehicle:0;

  // 5) XẾP HÀNG - 10 điểm.
  const loading=loadingCompatible(shipment,trip)?MATCH_WEIGHTS.loading:0;

  const overall=Math.min(100,Math.round(route+capacity+time+vehicle+loading));
  return {route,capacity,time,vehicle,loading,utilization,overall,eligible:true,reason:"Đủ điều kiện ghép",pickupKm,pickupTimeDiff};
}
function shipmentTripEligibilityDetail(shipment,trip){
  const checks=[];
  if(!shipment||!trip)return {ok:false,checks:[{label:"Dữ liệu đầy đủ",ok:false}]};
  const remain=tripAvailableCapacity(trip);
  checks.push({label:"Đúng tuyến",ok:shipment.origin===trip.origin && shipment.destination===trip.destination,detail:`${shipment.origin} → ${shipment.destination}`});
  checks.push({label:"Cùng ngày",ok:!shipment.departure_date||!trip.departure_date||shipment.departure_date===trip.departure_date});
  checks.push({label:"Đủ công suất",ok:Number(shipment.weight||0)<=remain,detail:`còn ${fmt(remain)} tấn`});
  checks.push({label:"Đúng loại xe",ok:!shipment.vehicle_type||!trip.vehicle_type||shipment.vehicle_type===trip.vehicle_type});
  let timeOk=true;
  if(shipment.departure_time&&trip.departure_time){const a=shipment.departure_time.split(':').map(Number),b=trip.departure_time.split(':').map(Number);timeOk=Math.abs((a[0]*60+a[1])-(b[0]*60+b[1]))<=120;}
  checks.push({label:"Giờ lệch không quá 2 giờ",ok:timeOk});
  checks.push({label:"Yêu cầu xếp hàng đáp ứng",ok:loadingCompatible(shipment,trip),detail:tripLoadingSupport(trip)==="Có"?"Xe có hỗ trợ":"Xe không hỗ trợ"});
  return {ok:checks.every(x=>x.ok),checks,remain};
}
function formatDateTimeLocal(d,t){return [d||"",t||""].filter(Boolean).join(" · ");}
function getMapShipmentForTrip(trip){
  if(!trip)return null;
  const ids=Object.keys(selected||{});
  const selectedShipment=ids.map(id=>shipmentsCache.find(x=>String(x.id)===String(id))).find(Boolean);
  if(selectedShipment)return selectedShipment;
  return shipmentsCache.find(s=>shipmentAvailableForMatching(s) && getShipmentCompatibility(s,trip).ok) || null;
}
function mapPointText(point, fallbackCity){
  if(!point)return '';
  const address=point.address||point.address_text||point.origin_address||point.destination_address||'';
  const ward=point.ward||point.origin_ward||point.destination_ward||'';
  const city=point.city||point.origin||point.destination||fallbackCity||'';
  return [address,ward,city,'Việt Nam'].filter(Boolean).join(', ');
}
function getDetailMapStops(trip){
  if(!trip)return [];
  const stops=[];
  const origin=[trip.origin_address,trip.origin_ward,trip.origin,'Việt Nam'].filter(Boolean).join(', ');
  stops.push({kind:'start',label:'🚛 Điểm xuất phát xe',text:origin||trip.origin||'Điểm xuất phát'});
  try{
    const selection=(typeof selected==='object'&&selected)?selected:{};
    const schedule=typeof window.mlOperationalSchedule==='function' ? window.mlOperationalSchedule(trip,selection) : null;
    if(schedule?.items?.length){
      schedule.items.forEach((item,i)=>{
        const sh=item.shipment||{};
        const pickup=[sh.origin_address,sh.origin_ward,sh.origin,'Việt Nam'].filter(Boolean).join(', ');
        const delivery=[sh.destination_address,sh.destination_ward,sh.destination,'Việt Nam'].filter(Boolean).join(', ');
        stops.push({kind:'pickup',label:`${i+1}. 📦 Lấy hàng ${sh.order_code||''}`.trim(),text:pickup||sh.origin||'Điểm lấy hàng'});
        stops.push({kind:'delivery',label:`${i+1}. 🏁 Giao hàng ${sh.order_code||''}`.trim(),text:delivery||sh.destination||'Điểm giao hàng'});
      });
    }
  }catch(e){/* dùng tuyến đơn nếu lịch ghép chưa sẵn sàng */}
  const destination=[trip.destination_address,trip.destination_ward,trip.destination,'Việt Nam'].filter(Boolean).join(', ');
  if(destination && destination!==stops[stops.length-1]?.text){
    stops.push({kind:'end',label:'🏁 Điểm kết thúc chuyến',text:destination});
  }
  return stops;
}
function mapsUrl(originAddress,destAddress,origin,destination,liveLat,liveLng,waypoints){
  const hasLive=Number.isFinite(Number(liveLat))&&Number.isFinite(Number(liveLng))&&Math.abs(Number(liveLat))>0.0001&&Math.abs(Number(liveLng))>0.0001;
  const a=hasLive ? `${Number(liveLat)},${Number(liveLng)}` : String(originAddress||origin||"TP. Hồ Chí Minh").trim();
  const b=String(destAddress||destination||"").trim();
  if(!b) return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(a)}`;
  let url=`https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(a)}&destination=${encodeURIComponent(b)}&travelmode=driving`;
  const wp=(Array.isArray(waypoints)?waypoints:[]).filter(Boolean);
  if(wp.length){
    // Google Maps URLs hỗ trợ tối đa 3 waypoint trên mobile và tối đa 9 trên các nền tảng khác.
    // Giữ 3 waypoint để hành vi nhất quán trên desktop + điện thoại và tránh URL quá dài.
    const safeWp=wp.slice(0,3);
    const candidate=url+'&waypoints='+safeWp.map(x=>encodeURIComponent(x)).join('%7C');
    url=candidate.length<=1900?candidate:url;
  }
  return url;
}
function googleMapsNavigationUrl(trip){
  if(!trip)return '';
  const stops=getDetailMapStops(trip);
  if(stops.length>=2){
    const origin=stops[0].text;
    const destination=stops[stops.length-1].text;
    const waypoints=stops.slice(1,-1).map(x=>x.text);
    return mapsUrl('',destination,origin,destination,'','',waypoints);
  }
  return mapsUrl(trip.origin_address||'',trip.destination_address||'',trip.origin||'TP. Hồ Chí Minh',trip.destination||'',trip.current_lat,trip.current_lng);
}
function openGoogleMapsNavigation(){
  const trip=currentTrip;
  if(!trip){ alert("Chưa có chuyến xe để mở chỉ đường."); return false; }
  const url=googleMapsNavigationUrl(trip);
  if(!url){ alert("Chưa đủ thông tin điểm đi/điểm đến để mở Google Maps."); return false; }
  window.open(url,'_blank','noopener,noreferrer');
  return false;
}
function clearDetailMap(){}
function fitDetailMap(){
  const trip=currentTrip;
  if(trip) openGoogleMapsNavigation();
}
async function renderDetailMap(trip){
  if(!trip)return;
  const stops=getDetailMapStops(trip);
  const meta=document.getElementById('detailMapMeta');
  const quick=document.getElementById('detailRouteQuick');
  const map=document.getElementById('detailMap');
  const ml=document.getElementById('detailMapLink');
  if(!stops.length)return;
  if(meta)meta.textContent=`${stops.length} điểm trên phương án · Google Maps xác định tuyến đường thực tế khi mở chỉ đường.`;
  if(quick)quick.textContent=`${stops[0].text} → ${stops[stops.length-1].text}`;
  if(map){
    map.innerHTML=`<div style="width:100%"><div style="font-weight:800;margin-bottom:8px">Thứ tự điểm dự kiến</div>${stops.map((x,i)=>`<div style="display:flex;gap:9px;align-items:flex-start;padding:7px 0;border-bottom:1px solid #e4e7ec"><span style="min-width:24px;height:24px;border-radius:50%;display:grid;place-items:center;background:#eef4ff;color:#2457a6;font-weight:800;font-size:11px">${i+1}</span><div><b>${esc(x.label)}</b><div class="small muted">${esc(x.text)}</div></div></div>`).join('')}<div class="small muted" style="margin-top:9px">💡 Web không nhúng bản đồ tương tác để tránh tải nặng. Khi bấm chỉ đường, Google Maps sẽ tính lại cự ly/ETA theo đường thực tế.</div></div>`;
  }
  if(ml)ml.href=googleMapsNavigationUrl(trip)||'#';
}

function showSelectedDetail(){
  if(!Object.keys(selected).length){ alert("Hãy chọn ít nhất một đơn hàng."); return; }
  if(!currentTrip){ alert("Chưa có chuyến xe."); return; }
  const total=Object.values(selected).reduce((a,b)=>a+Number(b||0),0);
  const remain=tripAvailableCapacity(currentTrip);
  if(total>remain+1e-9){ alert("Tổng khối lượng đã chọn vượt công suất còn trống."); return; }
  const incompatible=Object.keys(selected).map(id=>shipmentsCache.find(x=>String(x.id)===String(id))).filter(Boolean).map(s=>({s,c:getShipmentCompatibility(s,currentTrip)})).find(x=>!x.c.ok);
  if(incompatible){ alert("Đơn "+(incompatible.s.order_code||String(incompatible.s.id).slice(0,8))+" chưa đủ điều kiện ghép: "+incompatible.c.reason+"."); return; }
  const firstId=Object.keys(selected)[0];
  const firstShipment=shipmentsCache.find(x=>String(x.id)===String(firstId));
  const bd=scoreBreakdownForShipment(firstShipment,currentTrip);
  const totalCost=selectedTotalCost();
  const orderCodes=Object.keys(selected).map(id=>shipmentsCache.find(v=>String(v.id)===String(id))?.order_code||String(id).slice(0,8)).join(", ");
  const route=(currentTrip.origin||"—")+" → "+(currentTrip.destination||"—");
  window.pendingMatchSummary={orderCodes,route,weight:total,cost:totalCost};

  document.getElementById("detailVehicle").textContent=(currentTrip.vehicle_type||"Xe")+" "+fmt(currentTrip.capacity)+" tấn";
  document.getElementById("detailTripRoute").textContent=route+" · "+(currentTrip.departure_date||"—")+" · "+(currentTrip.departure_time||"—");
  const loaded=Number(currentTrip.loaded||0)+Number(currentTrip.matched_weight||0);
  document.getElementById("detailTripProgress").style.width=(currentTrip.capacity?Math.min(100,loaded/Number(currentTrip.capacity)*100):0)+"%";
  document.getElementById("detailLoadedWeight").textContent=fmt(currentTrip.loaded||0)+" tấn";
  document.getElementById("detailReturnCapacity").textContent=fmt(remain)+" tấn";
  const support=tripLoadingSupport(currentTrip); const supportEl=document.getElementById("detailLoadingSupport"); supportEl.textContent=support; supportEl.className=support==="Có"?"supportYes":"supportNo";
  document.getElementById("detailTotalCost").textContent=fmtMoney(totalCost)+" đ";
  document.getElementById("detailSelectedWeight").textContent=fmt(total);
  document.getElementById("detailSelectedCapacity").textContent=fmt(remain);
  document.getElementById("detailUtilization").textContent="Công suất sử dụng "+(remain?Math.round(total/remain*100):0)+"%";
  document.getElementById("detailOrdersCost").textContent=fmtMoney(totalCost)+" đ";
  const mapShipment=getMapShipmentForTrip(currentTrip);
  const mapReverse=mapShipment && samePlace(mapShipment.origin,currentTrip.destination)&&samePlace(mapShipment.destination,currentTrip.origin);
  document.getElementById("detailRouteOrigin").textContent=currentTrip.origin||"—";
  document.getElementById("detailRouteDestination").textContent=mapShipment?(mapReverse?(mapShipment.origin_address||mapShipment.origin):(mapShipment.destination_address||mapShipment.destination)):(currentTrip.destination||"—");
  document.getElementById("detailRouteText").textContent="Chiều về: "+(currentTrip.destination||"—")+" → "+(currentTrip.origin||"—")+" · Thời gian dự kiến "+(currentTrip.departure_time||"—");
  document.getElementById("detailRouteScore").textContent=bd.route+" điểm";
  document.getElementById("detailCapacityScore").textContent=bd.capacity+" điểm";
  document.getElementById("detailTimeScore").textContent=bd.time+" điểm";
  document.getElementById("detailVehicleScore").textContent=bd.vehicle+" điểm";
  const ds=document.getElementById("detailLoadingScore"); if(ds)ds.textContent=bd.loading+" điểm";
  document.getElementById("detailOverallScore").textContent=bd.overall;
  const en=document.getElementById("detailEligibilityNote");
  if(en){en.innerHTML=bd.eligible
    ? '✅ <b>Đủ điều kiện ghép.</b> Trọng số: tuyến/chiều <b>30</b> · tải trọng <b>25</b> · thời gian <b>20</b> · loại xe <b>15</b> · xếp hàng <b>10</b>.'
    : '⚠️ <b>Chưa đủ điều kiện ghép:</b> '+esc(bd.reason||'Không phù hợp')+'. Điểm số không được dùng để bỏ qua điều kiện bắt buộc.';}
  const cb=document.getElementById("detailCostBreakdown"); if(cb){ const c=costBreakdown(firstShipment,currentTrip); cb.innerHTML=`<b>Chi phí tham khảo</b><br>Quãng đường ước tính: <b>${fmt(c.distance)} km</b><br>Phí vận chuyển: <b>${fmtMoney(c.transport)} đ</b><br>Phụ phí xếp hàng: <b>${fmtMoney(c.loading)} đ</b><br><span class="small muted">Công thức demo; chưa phải báo giá thị trường.</span>`;}
  const ml=document.getElementById("detailMapLink"); if(ml){ml.href=googleMapsNavigationUrl(currentTrip)||"#"; ml.title="Mở Google Maps để dẫn đường theo chuyến xe";}
  const detailBtn=document.getElementById("detailConfirmBtn");
  if(detailBtn){
    const full=firstShipment?.order_type==="Đơn hàng nguyên chuyến";
    detailBtn.textContent=currentRole==="owner"?(full?"🚛 Gửi đề nghị xe nguyên chuyến":"🤝 Gửi đề nghị ghép"):"🤝 Gửi đề nghị ghép";
  }

  const owner=getShipmentOwnerInfo(firstShipment);
  document.getElementById("detailOwnerName").textContent=owner.name;
  document.getElementById("detailOwnerPhone").textContent=owner.phone;
  const detailRows=document.getElementById("detailSelectedRows");
  if(detailRows) detailRows.innerHTML=Object.keys(selected).map(id=>{
    const x=shipmentsCache.find(v=>String(v.id)===String(id));
    const oi=getShipmentOwnerInfo(x);
    return `<tr><td>${esc(x?.order_code||String(id).slice(0,8))}</td><td>${routeText(x?.origin,x?.destination)}</td><td>${fmt(x?.weight)} tấn</td><td>${esc(shipmentLoadingLabel(x))}</td><td>${esc(oi.name)}</td></tr>`;
  }).join("");
  go("detail");
  setTimeout(()=>renderDetailMap(currentTrip),30);
}


function getAutoMatchesForOwner(){
  const me=String(currentUserId||"");
  const ownerShipments=shipmentsCache.filter(s=>String(s.user_id)===me&&shipmentAvailableForMatching(s)&&s.order_type!=="Đơn hàng nguyên chuyến"&&s.allow_merge!==false);
  return ownerShipments.map(s=>{
    const candidates=tripsCache
      .filter(t=>String(t.user_id)!==me&&t.status!=="Đã ghép"&&t.status!=="Hoàn tất"&&t.status!=="Đã hủy"&&tripAllowsMerge(t))
      .filter(t=>getShipmentCompatibility(s,t).ok)
      .map(t=>enrichAutoOwnerCandidate(s,t))
      .filter(t=>t.score>=AUTO_MATCH_MIN_SCORE&&Number(s.weight||0)<=Number(t.remain||0))
      .sort((a,b)=>autoMatchRankValue(b)-autoMatchRankValue(a))
      .slice(0,3);
    return {shipment:s,candidates};
  }).filter(x=>x.candidates.length)
    .sort((a,b)=>autoMatchRankValue(b.candidates[0])-autoMatchRankValue(a.candidates[0]));
}
function getAutoMatchesForCarrier(){
  const me=String(currentUserId||"");
  const carrierTrips=tripsCache.filter(t=>String(t.user_id)===me&&t.status!=="Đã ghép"&&t.status!=="Hoàn tất"&&t.status!=="Đã hủy");
  return carrierTrips.map(t=>{
    const available=tripAvailableCapacity(t);
    const candidates=shipmentsCache
      .filter(s=>String(s.user_id)!==me&&shipmentAvailableForMatching(s))
      .filter(s=>getShipmentCompatibility(s,t).ok)
      .map(s=>enrichAutoCarrierCandidate(s,t,available))
      .filter(s=>s.score>=AUTO_MATCH_MIN_SCORE&&Number(s.weight||0)<=available)
      .sort((a,b)=>autoMatchRankValue(b)-autoMatchRankValue(a))
      .slice(0,3);
    return {trip:t,candidates};
  }).filter(x=>x.candidates.length)
    .sort((a,b)=>autoMatchRankValue(b.candidates[0])-autoMatchRankValue(a.candidates[0]));
}

function renderAutoNotifications(){
  const box=document.getElementById('dashboardNotifications'); if(!box)return;
  const role=currentRole;
  if(!currentUserId || !['owner','carrier'].includes(role)){ box.innerHTML='<div class="muted">Vui lòng đăng nhập để xem thông báo của bạn.</div>'; return; }
  const mine=matchesCache.filter(m=>{
    const s=shipmentsCache.find(x=>String(x.id)===String(m.shipment_id));
    const t=tripsCache.find(x=>String(x.id)===String(m.trip_id));
    return (role==='owner' && String(s?.user_id)===String(currentUserId)) || (role==='carrier' && String(t?.user_id)===String(currentUserId));
  });
  const pending=mine.filter(m=>isPendingMatchStatus(m.status));
  const confirmed=mine.filter(m=>m.status==='Đã xác nhận');
  const html=[];
  const localExpiry=readExpiryNotifications().filter(n=>String(n.user_id)===String(currentUserId));
  const dbExpiry=(notificationsCache||[]).filter(n=>String(n.user_id)===String(currentUserId)&&n.type==='expiry');
  const deletedKeys=readDeletedNotificationKeys();
  const expiryMap=new Map();
  [...localExpiry,...dbExpiry].forEach(n=>{
    const key=String(n.notification_key||n.id||'');
    if(key && !deletedKeys.has(key)) expiryMap.set(key,n);
  });
  [...expiryMap.values()]
    .sort((a,b)=>String(b.created_at||'').localeCompare(String(a.created_at||'')))
    .slice(0,10)
    .forEach(n=>{
      const key=String(n.notification_key||n.id||'');
      html.push(`<div class="matchCard mlExpiryNotice" data-notification-key="${esc(key)}">
        <div class="mlNoticeTop"><b>${esc(n.title||'⏰ Thông báo hết hạn')}</b>
          <button type="button" class="btn ghost mlDeleteNotif" onclick="deleteDashboardNotification('${esc(key)}')" title="Xóa thông báo">🗑 Xóa</button>
        </div>
        <p>${esc(n.message||'')}</p>
        <p class="muted">${esc(new Date(n.created_at).toLocaleString('vi-VN'))}</p>
      </div>`);
    });
  pending.slice(0,10).forEach(m=>{
    const s=shipmentsCache.find(x=>String(x.id)===String(m.shipment_id)); const t=tripsCache.find(x=>String(x.id)===String(m.trip_id));
    const incoming=role==='owner' && String(s?.user_id)===String(currentUserId);
    const key=`match-pending:${String(m.id)}:${role}`;
    if(deletedKeys.has(key)) return;
    html.push(`<div class="matchCard" data-notification-key="${esc(key)}" style="${incoming?'border:2px solid #12b76a;background:#f0fdf4;':''}">
      <div class="mlNoticeTop"><b>${incoming?'🔔 Yêu cầu cần bạn xác nhận':'🤝 Đề nghị ghép của bạn đang chờ'}</b>
        <button type="button" class="btn ghost mlDeleteNotif" onclick="deleteDashboardNotification('${esc(key)}')" title="Xóa thông báo">✕</button>
      </div>
      <p>${esc(s?.order_code||'Đơn')} ↔ ${esc(t?.trip_code||'Chuyến')} · ${fmt(m.weight)} tấn</p>
      <p class="muted">${routeText(s?.origin||t?.origin,s?.destination||t?.destination,s?.origin_ward||t?.origin_ward,s?.destination_ward||t?.destination_ward)}</p>
      ${incoming?'<p><b>Nhà vận tải đang chờ bạn xác nhận.</b></p>':''}
      ${incoming?`<button class="btn green" onclick="respondToMatch('${esc(String(m.id))}','accept')">✓ Đồng ý</button> <button class="btn ghost" onclick="respondToMatch('${esc(String(m.id))}','reject')">Từ chối</button>`:'<span class="badge">Đang chờ xác nhận</span>'}
    </div>`);
  });
  confirmed.slice(0,10).forEach(m=>{
    const s=shipmentsCache.find(x=>String(x.id)===String(m.shipment_id)); const t=tripsCache.find(x=>String(x.id)===String(m.trip_id));
    const contact=role==='owner'?(t?.driver_phone||'Chưa có SĐT'):(s?.contact_phone||'Chưa có SĐT');
    const who=role==='owner'?'Nhà vận tải':'Chủ hàng';
    const key=`match-confirmed:${String(m.id)}:${role}`;
    if(deletedKeys.has(key)) return;
    html.push(`<div class="matchCard" data-notification-key="${esc(key)}">
      <div class="mlNoticeTop"><b>🎉 Kết nối của bạn đã xác nhận</b>
        <button type="button" class="btn ghost mlDeleteNotif" onclick="deleteDashboardNotification('${esc(key)}')" title="Xóa thông báo">✕</button>
      </div>
      <p>${esc(s?.order_code||'Đơn')} ↔ ${esc(t?.trip_code||'Chuyến')} · ${fmt(m.weight)} tấn</p>
      <p class="muted">${routeText(s?.origin||t?.origin,s?.destination||t?.destination,s?.origin_ward||t?.origin_ward,s?.destination_ward||t?.destination_ward)}</p>
      <p class="muted">🔓 ${esc(who)}: <strong>${esc(contact)}</strong></p><span class="badge">Đã xác nhận</span>
    </div>`);
  });
  if(!html.length) html.push('<div class="notice">✅ Chưa có thông báo mới liên quan đến tài khoản của bạn.</div>');
  box.innerHTML=html.join('');
}

function openSuggestedOwnerMatch(shipmentId,tripId){
  const s=shipmentsCache.find(x=>String(x.id)===String(shipmentId)); const t=tripsCache.find(x=>String(x.id)===String(tripId));
  if(!s||!t)return; currentTrip=t; currentTripId=t.id; selected={[s.id]:Number(s.weight||0)}; showSelectedDetail();
}
function openSuggestedCarrierMatch(tripId,shipmentId){
  const t=tripsCache.find(x=>String(x.id)===String(tripId)); const s=shipmentsCache.find(x=>String(x.id)===String(shipmentId));
  if(!s||!t)return; currentTrip=t; currentTripId=t.id; selected={[s.id]:Number(s.weight||0)}; showSelectedDetail();
}

function showLiveRequestToast(role, shipments, trip){
  const toast=document.getElementById('liveMatchToast');
  const title=document.getElementById('liveMatchToastTitle');
  const text=document.getElementById('liveMatchToastText');
  if(!toast||!title||!text)return;
  const codes=(shipments||[]).map(s=>s.order_code||('DH-'+String(s.id).slice(0,6).toUpperCase())).join(', ');
  title.textContent=role==='owner'?'📨 Đã gửi yêu cầu ghép':'📨 Đã gửi yêu cầu ghép';
  text.textContent=role==='owner'?`Yêu cầu ${codes} đã gửi đến nhà vận tải ${trip?.trip_code||'được chọn'}. Nhà vận tải sẽ nhận thông báo để xử lý.`:`Yêu cầu ${codes} đã gửi đến chủ hàng. Chủ hàng sẽ nhận thông báo để xử lý.`;
  toast.classList.add('show'); clearTimeout(window.__requestToastTimer);
  window.__requestToastTimer=setTimeout(()=>toast.classList.remove('show'),7000);
}

async function proposeMatchRows(rows){
  if(!rows?.length) return false;
  try{
    // Nếu đã có đề nghị đang chờ cho cùng đơn + chuyến thì không tạo bản ghi trùng.
    const shipmentIds=[...new Set(rows.map(r=>String(r.shipment_id)))];
    const tripIds=[...new Set(rows.map(r=>String(r.trip_id)))];
    const {data:existing,error:existingError}=await db.from('bm_matches')
      .select('id,shipment_id,trip_id,status')
      .in('shipment_id',shipmentIds)
      .in('trip_id',tripIds)
      .in('status',['Đề nghị','Chờ nhà xe xác nhận','Chờ chủ hàng xác nhận']);

    if(!existingError && existing?.length){
      alert('Đơn hàng/chuyến xe này đã có đề nghị ghép đang chờ chủ hàng xác nhận.');
      return false;
    }
    const insertPromise=db.from('bm_matches').insert(rows);
    const timeout=new Promise((_,reject)=>setTimeout(()=>reject(new Error('Kết nối Supabase quá chậm hoặc bị chặn.')),15000));
    const {error}=await Promise.race([insertPromise,timeout]);
    if(error){
      const msg=String(error.message||error);
      const code=String(error.code||'');
      let hint='';
      if(code==='42501' || /row-level security|permission denied|not authorized|policy/i.test(msg)){
        hint='\n\nNguyên nhân có thể là Supabase đang chặn quyền INSERT vào bảng bm_matches (RLS/policy).';
      }else if(/duplicate|unique|already exists/i.test(msg)){
        hint='\n\nCó thể đơn hàng và chuyến xe này đã có một đề nghị ghép đang chờ.';
      }else if(/foreign key|violates/i.test(msg)){
        hint='\n\nMột mã đơn/chuyến hoặc người gửi đề nghị không tồn tại/không hợp lệ trong cơ sở dữ liệu.';
      }
      alert('Không thể gửi đề nghị ghép: '+msg+hint);
      console.error('bm_matches INSERT error:',{code,message:msg,rows});
      return false;
    }
    // Không chờ loadAllData ở đây vì RLS/SELECT có thể làm giao diện bị treo.
    // Giao diện thành công phải phản hồi ngay sau khi INSERT thành công.
    const trip=tripsCache.find(t=>String(t.id)===String(rows[0]?.trip_id));
    const shipments=rows.map(r=>shipmentsCache.find(x=>String(x.id)===String(r.shipment_id))).filter(Boolean);
    // Tạo thông báo cho đúng bên nhận để hai bên đồng bộ qua Supabase.
    try{
      const targets=new Map();
      shipments.forEach(sh=>{ if(sh?.user_id && String(sh.user_id)!==String(currentUserId)) targets.set(String(sh.user_id),{title:'🚛 Có xe, có xe',message:`Có đề nghị ghép mới cho ${sh.order_code||'đơn hàng'}.`,type:'vehicle'}); });
      if(trip?.user_id && String(trip.user_id)!==String(currentUserId)) targets.set(String(trip.user_id),{title:'📦 Có đơn, có đơn',message:`Có đề nghị ghép mới cho ${trip.trip_code||'chuyến xe'}.`,type:'order'});
      const notiRows=[...targets.entries()].map(([user_id,n])=>({user_id,title:n.title,message:n.message,type:n.type,notification_key:`match-request:${rows.map(r=>r.id||r.shipment_id+'-'+r.trip_id).join('|')}:${Date.now()}`,created_at:new Date().toISOString()}));
      if(notiRows.length) await db.from('bm_notifications').insert(notiRows);
    }catch(e){console.warn('Không tạo được thông báo đối tác:',e);}
    showLiveRequestToast(currentRole,shipments,trip);
    setTimeout(()=>{
      loadAllData().then(()=>renderAutoNotifications()).catch(err=>console.warn('Làm mới dữ liệu sau khi gửi đề nghị:',err));
    },50);
    return true;
  }catch(err){
    alert('Không thể gửi đề nghị ghép: '+(err?.message||err));
    return false;
  }
}

function mlAgreementSnapshot(x){
  return JSON.stringify({
    agreementId:x.agreementId||'', orderCodes:x.orderCodes||'', route:x.route||'',
    totalWeight:Number(x.totalWeight||0), loadingRequirement:x.loadingRequirement||'',
    ownerName:x.ownerName||'', carrierName:x.carrierName||'', version:'v1.1/2026'
  });
}
function mlAgreementLocalKey(){
  const x=window.lastConfirmedMatch||{};
  return 'mekong_loop_agreement_ack:'+String(x.agreementId||x.orderCodes||'unknown');
}
function openTransportAgreement(){
  const x=window.lastConfirmedMatch||{};
  const agreementId=x.agreementId||('ML-AG-'+String(x.orderCodes||Date.now()).replace(/[^a-zA-Z0-9_-]/g,'').slice(0,40));
  x.agreementId=agreementId; x.agreementVersion='v1.1/2026';
  window.lastConfirmedMatch=x;
  const order=document.getElementById('agreementOrder'),route=document.getElementById('agreementRoute'),weight=document.getElementById('agreementWeight'),loading=document.getElementById('agreementLoading'),owner=document.getElementById('agreementOwner'),carrier=document.getElementById('agreementCarrier'),idEl=document.getElementById('agreementId'),ver=document.getElementById('agreementVersion'),status=document.getElementById('agreementStatus');
  if(idEl)idEl.textContent=agreementId;
  if(order)order.textContent=x.orderCodes||'—';
  if(route)route.textContent=x.route||'—';
  if(weight)weight.textContent=x.totalWeight?fmt(x.totalWeight)+' tấn':'—';
  if(loading)loading.textContent=x.loadingRequirement||'—';
  if(owner)owner.textContent=x.ownerName||'—';
  if(carrier)carrier.textContent=x.carrierName||'Nhà vận tải';
  if(ver)ver.textContent=x.agreementVersion||'v1.1/2026';
  const snapshot=mlAgreementSnapshot(x);
  let saved=null;
  try{saved=JSON.parse(localStorage.getItem(mlAgreementLocalKey())||'null');}catch(e){}
  const confirmed=!!saved && saved.snapshot===snapshot;
  const ack=document.getElementById('agreementAck'); if(ack)ack.innerHTML=confirmed?'<span class="badge" style="background:#ecfbf4;color:#087a4d">✓ Bạn đã xác nhận nội dung phiên bản này · '+new Date(saved.acceptedAt).toLocaleString('vi-VN')+'</span>':'';
  if(status){status.textContent=confirmed?'✓ Đã xác nhận trên thiết bị này':'Chưa xác nhận';status.style.background=confirmed?'#ecfbf4':'';status.style.color=confirmed?'#087a4d':'';}
  const check=document.getElementById('agreementAcceptCheck'); if(check)check.checked=confirmed;
  const btn=document.getElementById('agreementConfirmBtn'); if(btn){btn.disabled=confirmed||!check?.checked;btn.textContent=confirmed?'✓ Đã xác nhận':'✓ Xác nhận thỏa thuận';}
  const m=document.getElementById('transportAgreementModal'); if(m){m.classList.add('open');m.setAttribute('aria-hidden','false');}
}
function closeTransportAgreement(){const m=document.getElementById('transportAgreementModal');if(m){m.classList.remove('open');m.setAttribute('aria-hidden','true');}}
function syncAgreementConfirmState(){
  const check=document.getElementById('agreementAcceptCheck'); const btn=document.getElementById('agreementConfirmBtn');
  if(!btn)return;
  let already=false; try{const x=JSON.parse(localStorage.getItem(mlAgreementLocalKey())||'null'); already=!!x&&x.snapshot===mlAgreementSnapshot(window.lastConfirmedMatch||{});}catch(e){}
  btn.disabled=already||!check?.checked;
}
document.addEventListener('change',function(e){if(e.target&&e.target.id==='agreementAcceptCheck')syncAgreementConfirmState();});
async function ackTransportAgreement(){
  const check=document.getElementById('agreementAcceptCheck');
  if(check && !check.checked){const ack=document.getElementById('agreementAck');if(ack)ack.innerHTML='<span style="color:#b42318">Vui lòng đọc và tích vào ô xác nhận trước khi tiếp tục.</span>';return;}
  const x=window.lastConfirmedMatch||{};
  const snapshot=mlAgreementSnapshot(x), stamp=new Date().toISOString();
  const userId=window.currentUserId||currentUserId||null;
  const role=window.currentRole||currentRole||'';
  const record={agreementId:x.agreementId||('ML-AG-'+Date.now()),acceptedAt:stamp,version:'v1.1/2026',userId,role,snapshot,orderCodes:x.orderCodes||'',route:x.route||''};
  try{localStorage.setItem(mlAgreementLocalKey(),JSON.stringify(record));localStorage.setItem('mekong_loop_last_agreement_ack',JSON.stringify(record));}catch(e){console.warn('Không lưu được bản ghi thỏa thuận trên thiết bị:',e);}
  const ack=document.getElementById('agreementAck'); if(ack)ack.innerHTML='<span class="badge" style="background:#ecfbf4;color:#087a4d">✓ Đã ghi nhận xác nhận · '+new Date(stamp).toLocaleString('vi-VN')+'</span>';
  const status=document.getElementById('agreementStatus'); if(status){status.textContent='✓ Đã xác nhận trên thiết bị này';status.style.background='#ecfbf4';status.style.color='#087a4d';}
  const btn=document.getElementById('agreementConfirmBtn'); if(btn){btn.disabled=true;btn.textContent='✓ Đã xác nhận';}
  // Best-effort backend record. Nếu chưa có cột/bảng tương ứng, giao dịch chính không bị lỗi.
  try{
    if(typeof db!=='undefined' && x.matchId){
      const payload={agreement_version:'v1.1/2026',agreement_confirmed_at:stamp,agreement_confirmation_by:userId,agreement_snapshot:snapshot};
      const r=await db.from('bm_matches').update(payload).eq('id',x.matchId);
      if(r?.error)console.warn('Chưa lưu được xác nhận thỏa thuận vào backend (có thể cần migration Supabase):',r.error.message);
    }
  }catch(e){console.warn('Backend agreement confirmation unavailable:',e);}
}
async function respondToMatch(matchId, action){
  const match=matchesCache.find(m=>String(m.id)===String(matchId)); if(!match)return;
  const {data:{user}}=await db.auth.getUser(); if(!user)return;
  const s=shipmentsCache.find(x=>String(x.id)===String(match.shipment_id));
  const t=tripsCache.find(x=>String(x.id)===String(match.trip_id));
  const isOwner=!!s && String(s.user_id)===String(currentUserId);
  const isCarrier=!!t && String(t.user_id)===String(currentUserId);
  const expectedRole=String(match.status||'').includes('nhà xe')?'carrier':String(match.status||'').includes('chủ hàng')?'owner':'';
  if((expectedRole==='owner'&&!isOwner)||(expectedRole==='carrier'&&!isCarrier)){alert('Bạn không có quyền xử lý đề nghị này.');return;}
  if(!isOwner&&!isCarrier){alert('Bạn không có quyền xử lý đề nghị này.');return;}
  if(action==='reject'){
    // Từ chối vẫn thực hiện được ngay; lý do chỉ là thông tin bổ sung, không bắt buộc.
    const reason=prompt('Lý do từ chối (nếu có):','');
    const rejectionReason=String(reason==null?'':reason).trim();
    const now=new Date().toISOString();

    // Cập nhật trạng thái trước để không làm mất thao tác từ chối nếu schema
    // Supabase chưa có cột lưu lý do.
    const {error}=await db.from('bm_matches').update({status:'Từ chối'}).eq('id',match.id);
    if(error){alert('Không thể từ chối: '+error.message);return;}

    // Lưu lý do nếu database đã có cột tương ứng. Đây là best-effort để vẫn
    // tương thích với schema cũ của bản prototype.
    if(rejectionReason){
      try{
        const rr=await db.from('bm_matches').update({rejection_reason:rejectionReason,rejected_at:now,rejected_by:user.id,rejected_by_role:isCarrier?'carrier':'owner'}).eq('id',match.id);
        if(rr.error) console.warn('Chưa lưu được lý do từ chối (có thể cần thêm cột rejection_reason):',rr.error.message);
      }catch(e){console.warn('Lưu lý do từ chối không khả dụng:',e);}
    }

    // Lưu tạm trên thiết bị để người vừa từ chối vẫn thấy lịch sử lý do ngay cả
    // khi backend chưa có cột rejection_reason.
    try{
      const key='mekong_loop_rejection_reasons_v1';
      const store=JSON.parse(localStorage.getItem(key)||'{}');
      store[String(match.id)]={reason:rejectionReason,at:now,by:user.id,role:isCarrier?'carrier':'owner'};
      localStorage.setItem(key,JSON.stringify(store));
    }catch(e){}

    await loadAllData(); await loadDashboard(); return;
  }
  const payment=getPaymentForMatch(match.id);
  if(!payment || payment.status!=='held'){
    alert('🔒 Chưa thể xác nhận ghép. Chủ hàng phải thanh toán, gửi ảnh minh chứng và chờ Admin duyệt trước.');
    if(isOwner){ go('dashboard'); renderPayments(); }
    return;
  }
  const {error}=await db.from('bm_matches').update({status:'Đã xác nhận'}).eq('id',match.id);
  if(error){alert('Không thể xác nhận: '+error.message);return;}

  // Chỉ khi Chủ hàng xác nhận mới cập nhật chi phí đã chốt trên chính đơn hàng.
  if(s){
    const agreed=costBreakdownByWeight(s,t,Number(match.weight||s.weight||0)).total;
    let shipmentUpdate=await db.from('bm_shipments').update({status:'Đã ghép',agreed_cost:agreed}).eq('id',s.id).eq('user_id',currentUserId);
    if(shipmentUpdate.error && /agreed_cost|column .* does not exist|schema cache/i.test(String(shipmentUpdate.error.message||''))){
      shipmentUpdate=await db.from('bm_shipments').update({status:'Đã ghép',notes:[s.notes||'',`Chi phí ghép đã xác nhận: ${agreed} đ`].filter(Boolean).join('\n')}).eq('id',s.id).eq('user_id',currentUserId);
    }
    if(shipmentUpdate.error) console.warn('Cập nhật chi phí/trạng thái đơn:',shipmentUpdate.error.message);
  }
  if(t){
    const newMatched=Number(t.matched_weight||0)+Number(match.weight||0);
    const newRemain=Math.max(0,Number(t.capacity||0)-Number(t.loaded||0)-newMatched);
    const tripUpdate=await db.from('bm_trips').update({matched_weight:newMatched,status:newRemain>0?'Đang chờ':'Đã ghép'}).eq('id',t.id);
    if(tripUpdate.error) console.warn('Cập nhật trạng thái chuyến:',tripUpdate.error.message);
  }
  await loadAllData();
  showConfirmedContact(shipmentsCache.find(x=>String(x.id)===String(match.shipment_id)),tripsCache.find(x=>String(x.id)===String(match.trip_id)),match);
  setTimeout(()=>loadDashboard().catch(err=>console.warn('Làm mới dashboard:',err)),100);
}

function showConfirmedContact(s,t,m){
  const owner=getShipmentOwnerInfo(s);
  window.lastConfirmedMatch={agreementId:'ML-AG-'+String(m?.id||s?.id||Date.now()).replace(/[^a-zA-Z0-9_-]/g,'').slice(0,40),matchId:m?.id||null,orderCodes:s?.order_code||'—',route:routeText(s?.origin||t?.origin,s?.destination||t?.destination),totalWeight:Number(m?.weight||s?.weight||0),loadingRequirement:shipmentLoadingLabel(s),ownerPhone:owner.phone,carrierPhone:t?.driver_phone||t?.contact_phone||'—',ownerName:owner.name,carrierName:'Nhà vận tải'};
  const x=window.lastConfirmedMatch;
  document.getElementById('confirmOrderCodes').textContent=x.orderCodes; document.getElementById('confirmRoute').textContent=x.route; document.getElementById('confirmWeight').textContent=fmt(x.totalWeight)+' tấn'; document.getElementById('confirmLoadingRequirement').textContent=x.loadingRequirement;
  document.getElementById('confirmStatusBadge').textContent='Đã xác nhận';
  const cc=document.getElementById('confirmContactCard'); if(cc)cc.style.display='block';
  document.getElementById('confirmOwnerContact').textContent=x.ownerName+' · '+x.ownerPhone;
  document.getElementById('confirmCarrierContact').textContent=x.carrierName+' · '+x.carrierPhone;
  // Hiển thị màn hình xác nhận ngay, không phụ thuộc vào go()/loadAllData().
  // Tránh trường hợp truy vấn role hoặc refresh dữ liệu làm giao diện đứng ở trang chi tiết.
  pages.forEach(p=>{const el=document.getElementById(p);if(el)el.classList.toggle("active",p==="confirm");});
  document.querySelectorAll(".navlinks button").forEach(b=>b.classList.remove("active"));
  window.scrollTo({top:0,behavior:"auto"});
}

function showLiveConfirmedMatch(match){
  const s=shipmentsCache.find(x=>String(x.id)===String(match.shipment_id));
  const t=tripsCache.find(x=>String(x.id)===String(match.trip_id));
  const order=s?.order_code||('DH-'+String(match.shipment_id||'').slice(0,8).toUpperCase());
  const trip=t?.trip_code||('CX-'+String(match.trip_id||'').slice(0,8).toUpperCase());
  const route=routeText(s?.origin||t?.origin,s?.destination||t?.destination);
  const toast=document.getElementById('liveMatchToast');
  const title=document.getElementById('liveMatchToastTitle');
  const text=document.getElementById('liveMatchToastText');
  if(title) title.textContent='🎉 Chủ hàng đã xác nhận ghép';
  if(text) text.textContent=`${order} ↔ ${trip} · ${fmt(match.weight)} tấn · ${route}. Bạn có thể xem thông tin liên hệ ngay.`;
  if(toast){
    toast.classList.add('show');
    clearTimeout(window.__matchToastTimer);
    window.__matchToastTimer=setTimeout(()=>toast.classList.remove('show'),9000);
    toast.onclick=()=>showConfirmedContact(s,t,match);
    toast.style.cursor='pointer';
  }
  // Hiện ngay thông tin liên hệ trên màn hình xác nhận nếu người vận tải đang ở Dashboard.
  if(currentRole==='carrier' && document.getElementById('dashboard')?.classList.contains('active')){
    renderAutoNotifications();
  }
}

function startMatchWatcher(){
  if(matchWatcher){clearInterval(matchWatcher);matchWatcher=null;}
}

async function confirmMatch(){
  if(!Object.keys(selected).length){alert("Hãy chọn ít nhất một đơn hàng.");return;}
  if(!currentTrip){alert("Chưa có chuyến xe.");return;}
  const {data:{user}}=await db.auth.getUser(); if(!user)return;
  const totalWeight=Object.values(selected).reduce((a,b)=>a+Number(b||0),0);
  const availableBefore=tripAvailableCapacity(currentTrip);
  if(totalWeight>availableBefore+1e-9){alert("Tổng khối lượng đã chọn vượt tải trọng còn trống của xe.");return;}
  const selectedShipments=Object.keys(selected).map(id=>shipmentsCache.find(x=>String(x.id)===String(id))).filter(Boolean);
  if(!selectedShipments.length){alert("Không tìm thấy đơn hàng đã chọn.");return;}
  const rows=Object.entries(selected).map(([shipment_id,weight])=>({shipment_id,trip_id:currentTrip.id,weight:Number(weight),matched_by:user.id,status:(currentRole==='owner'?'Chờ nhà xe xác nhận':'Chờ chủ hàng xác nhận')}));
  const ok=await proposeMatchRows(rows);
  if(!ok){
    const detailMsg=document.getElementById("detailOverallScore");
    if(detailMsg) detailMsg.textContent="Gửi đề nghị thất bại";
    return;
  }
  // Khi đã chọn đúng một chuyến cụ thể, chốt cùng một con số chi phí thực
  // cho đơn hàng, màn hình ghép và giao dịch thanh toán.
  if(currentRole==='owner'){
    for(const sh of selectedShipments){
      const w=Number(selected[String(sh.id)]||sh.weight||0);
      const actual=finalMatchCost(sh,currentTrip,w);
      if(actual>0){
        sh.estimated_cost=actual;
        try{
          await db.from('bm_shipments').update({estimated_cost:actual,notes:[sh.notes||'',`Chi phí thực theo chuyến đã chọn: ${actual} đ`].filter(Boolean).join('\n')}).eq('id',sh.id).eq('user_id',currentUserId);
        }catch(err){ console.warn('Không cập nhật được chi phí thực vào đơn:',err); }
      }
    }
    updateSelectedUI();
  }
  showProposalSent(selectedShipments,currentTrip,totalWeight);
}

function showProposalSent(shipments,trip,totalWeight){
  const first=shipments[0];
  const owner=getShipmentOwnerInfo(first);
  const orderCodes=shipments.map(s=>s.order_code||("DH-"+String(s.id).slice(0,6).toUpperCase())).join(", ");
  document.getElementById('confirmIcon').textContent='✅';
  document.getElementById('confirmTitle').textContent='Gửi đề nghị ghép thành công!';
  document.getElementById('confirmSubtitle').textContent=currentRole==='owner'?'Đề nghị đã được gửi đến nhà vận tải. Vui lòng chờ nhà vận tải xác nhận.':'Đề nghị đã được gửi đến chủ đơn hàng. Vui lòng chờ chủ hàng xác nhận.';
  document.getElementById('confirmOrderCodes').textContent=orderCodes;
  document.getElementById('confirmRoute').textContent=(trip.origin||'—')+' → '+(trip.destination||'—');
  document.getElementById('confirmWeight').textContent=fmt(totalWeight)+' tấn';
  document.getElementById('confirmLoadingRequirement').textContent=shipmentLoadingLabel(first);
  document.getElementById('confirmStatusBadge').textContent=currentRole==='owner'?'Đang chờ nhà xe xác nhận':'Đang chờ chủ hàng xác nhận';
  document.getElementById('confirmStatusText').textContent=currentRole==='owner'?'Bạn đã gửi đề nghị. Nhà vận tải sẽ nhận được thông báo để đồng ý hoặc từ chối.':'Bạn đã gửi đề nghị. Chủ đơn hàng sẽ nhận được thông báo để đồng ý hoặc từ chối.';
  const cc=document.getElementById('confirmContactCard');
  if(cc) cc.style.display='none';
  document.getElementById('confirmOwnerContact').textContent='Chỉ mở sau khi chủ hàng xác nhận.';
  document.getElementById('confirmCarrierContact').textContent='Chỉ mở sau khi chủ hàng xác nhận.';
  const orderSummary=document.getElementById('confirmOrderSummary');
  if(orderSummary) orderSummary.textContent=orderCodes+' · '+fmt(totalWeight)+' tấn';
  const tripSummary=document.getElementById('confirmTripSummary');
  if(tripSummary) tripSummary.textContent=(trip.trip_code||('CX-'+String(trip.id).slice(0,8)))+' · '+(trip.vehicle_type||'Xe')+' '+fmt(trip.capacity||0)+' tấn';
  go('confirm');
}


function statusClass(status){
  if(status==="Đã hết hạn") return 'style="background:#f2f4f7;color:#667085"';
  if(status==="Đã hủy") return "style=\"background:#fff1f0;color:#b42318\"";
  if(status==="Hoàn tất"||status==="Đã giao") return "style=\"background:#ecfbf4;color:#087a4d\"";
  if(status==="Đã nhận hàng"||status==="Đang vận chuyển") return "style=\"background:#eef4ff;color:#2457a6\"";
  return "style=\"background:#fff5dc;color:#9a6700\"";
}
function shipmentStatusOptions(status){return ["Đang chờ","Đã ghép","Đã nhận hàng","Đã giao","Hoàn tất","Đã hủy","Đã hết hạn"].map(x=>`<option ${x===status?'selected':''}>${x}</option>`).join('');}
function tripStatusOptions(status){return ["Đang chờ","Đang vận chuyển","Hoàn tất","Đã hủy","Đã hết hạn"].map(x=>`<option ${x===status?'selected':''}>${x}</option>`).join('');}
function historyStatusStyle(status){const s=String(status||'');if(['Hoàn tất','Đã giao'].includes(s))return'background:#ecfbf4;color:#087a4d';if(['Đang vận chuyển','Đã nhận hàng','Đã đến điểm lấy hàng','Đã đến điểm giao'].includes(s))return'background:#eef4ff;color:#2457a6';if(['Đã hủy','Từ chối'].includes(s))return'background:#fff1f0;color:#b42318';if(s==='Đã hết hạn')return'background:#f2f4f7;color:#667085';return'background:#fff5dc;color:#9a6700';}
function renderHistory(){
 const box=document.getElementById('historyTimeline');if(!box)return;
 const mineS=shipmentsCache.filter(x=>String(x.user_id)===String(currentUserId)),mineT=tripsCache.filter(x=>String(x.user_id)===String(currentUserId));
 const events=[],dateText=v=>{if(!v)return'Chưa có thời gian';const d=new Date(v);return isNaN(d)?String(v):d.toLocaleString('vi-VN')};
 mineS.forEach(s=>{const m=matchesCache.find(x=>String(x.shipment_id)===String(s.id)&&x.status==='Đã xác nhận'),last=m?latestDeliveryUpdate(m.id):null,t=m?tripsCache.find(x=>String(x.id)===String(m.trip_id)):null;events.push({date:last?.created_at||s.updated_at||s.created_at||s.departure_date,icon:'📦',type:'Đơn hàng',code:s.order_code||'Đơn hàng',status:last?.status||s.status||'Đang chờ',text:routeText(s.origin,s.destination,s.origin_ward,s.destination_ward),meta:[fmt(s.weight)+' tấn',s.agreed_cost!=null?fmtMoney(s.agreed_cost)+' đ':'Chưa chốt chi phí'],points:[['📦','Điểm lấy hàng',`${s.origin_ward||s.origin||'—'} · ${s.origin_address||'Chưa cập nhật'}`],['🏁','Điểm giao hàng',`${s.destination_ward||s.destination||'—'} · ${s.destination_address||'Chưa cập nhật'}`]],match:m,last,t});});
 mineT.forEach(t=>{const m=matchesCache.find(x=>String(x.trip_id)===String(t.id)&&x.status==='Đã xác nhận'),last=m?latestDeliveryUpdate(m.id):null;events.push({date:last?.created_at||t.updated_at||t.created_at||t.departure_date,icon:'🚛',type:'Chuyến xe',code:t.trip_code||'Chuyến xe',status:last?.status||t.status||'Đang chờ',text:routeText(t.origin,t.destination,t.origin_ward,t.destination_ward),meta:[fmt(t.capacity)+' tấn',t.estimated_cost||'Chưa cập nhật chi phí'],points:[['📍','Điểm xuất phát',`${t.origin_ward||t.origin||'—'} · ${t.origin_address||'Chưa cập nhật'}`],['🎯','Điểm đến',`${t.destination_ward||t.destination||'—'} · ${t.destination_address||'Chưa cập nhật'}`]],match:m,last,t});});
 matchesCache.filter(m=>m.status!=='Đã xác nhận'&&(mineS.some(x=>String(x.id)===String(m.shipment_id))||mineT.some(x=>String(x.id)===String(m.trip_id))||String(m.matched_by)===String(currentUserId))).forEach(m=>{const s=shipmentsCache.find(x=>String(x.id)===String(m.shipment_id)),t=tripsCache.find(x=>String(x.id)===String(m.trip_id));events.push({date:m.updated_at||m.created_at,icon:'🤝',type:'Kết nối',code:`${s?.order_code||'Đơn'} ↔ ${t?.trip_code||'Chuyến'}`,status:m.status||'Đề nghị',text:routeText(s?.origin||t?.origin,s?.destination||t?.destination,s?.origin_ward||t?.origin_ward,s?.destination_ward||t?.destination_ward),meta:[fmt(m.weight)+' tấn'],points:[],match:m,last:null,t});});
 events.sort((a,b)=>String(b.date||'').localeCompare(String(a.date||'')));
 if(!events.length){box.innerHTML='<div class="muted">Chưa có lịch sử giao dịch.</div>';return;}
 box.innerHTML=events.slice(0,30).map(e=>{const canReview=e.match?.status==='Đã xác nhận'&&['Đã giao','Hoàn tất'].includes(e.last?.status||'');const photo=e.last?.photo_url?`<a class="btn ghost" href="${esc(e.last.photo_url)}" target="_blank" rel="noopener">📷 Ảnh giao hàng</a>`:'';const chat=e.match?.status==='Đã xác nhận'?`<button class="btn ghost" onclick="openChat('${esc(String(e.match.id))}')">💬 Nhắn tin</button>`:'';const review=canReview?`<button class="btn green" onclick="openRatingModal('${esc(String(e.match.id))}')">⭐ Đánh giá</button>`:'';return `<div class="historyCard"><div class="historyTop"><div><b>${e.icon} ${esc(e.type)} · ${esc(e.code)}</b><div class="small muted">${esc(dateText(e.date))}</div></div><span class="badge" style="${historyStatusStyle(e.status)}">${esc(e.status)}</span></div><div class="historyRoute">${e.text}</div><div class="historyMeta">${e.meta.map(x=>`<span>${esc(x)}</span>`).join('')}</div>${e.points.length?`<div class="pointTimeline">${e.points.map(p=>`<div class="pointItem ${e.last?.status==='Đã giao'?'done':''}"><span class="pointDot">${p[0]}</span><div><b>${esc(p[1])}</b><div class="small muted">${esc(p[2])}</div></div></div>`).join('')}</div>`:''}<div style="margin-top:10px;display:flex;gap:7px;flex-wrap:wrap">${photo}${chat}${review}</div></div>`}).join('');
}

function updateNotificationCount(){
  const uid=String(currentUserId||'');
  const matchCount=matchesCache.filter(m=>{
    if(!isPendingMatchStatus(m.status)) return false;
    const s=shipmentsCache.find(x=>String(x.id)===String(m.shipment_id));
    const t=tripsCache.find(x=>String(x.id)===String(m.trip_id));
    return (currentRole==='owner'&&String(s?.user_id||'')===uid) || (currentRole==='carrier'&&String(t?.user_id||'')===uid);
  }).length;

  // Gộp localStorage + Supabase để một thông báo không bị đếm 2 lần.
  const deletedKeys=window.readDeletedNotificationKeys ? window.readDeletedNotificationKeys() : new Set();
  const expiryMap=new Map();
  [...readExpiryNotifications(),...(notificationsCache||[])].forEach(n=>{
    if(String(n.user_id)!==uid || (n.type && n.type!=='expiry')) return;
    const key=String(n.notification_key||n.id||'');
    if(key && !deletedKeys.has(key)) expiryMap.set(key,n);
  });
  const expiryCount=Math.min(expiryMap.size,10);
  const count=matchCount+expiryCount;

  ['notificationCount','homeNotifCount'].forEach(id=>{
    const el=document.getElementById(id);
    if(!el)return;
    el.textContent=String(count);
    el.style.display=count?'inline-grid':'none';
    el.title=count?`Có ${matchCount} yêu cầu ghép và ${expiryCount} thông báo hết hạn`:'Không có thông báo mới';
  });
}

function locationOptions(selected=""){
  return Object.keys(VN_LOCATION_DATA).map(x=>`<option value="${esc(x)}" ${x===selected?'selected':''}>${esc(x)}</option>`).join('');
}
function editWardSelect(cityId,wardId,selected){
  setTimeout(()=>updateWards(cityId,wardId,selected||''),0);
}
function openEditShipment(id){document.body.classList.add('modal-open');
  const s=shipmentsCache.find(x=>String(x.id)===String(id)); if(!s)return;
  editingEntity={type:'shipment',id:s.id};
  document.getElementById('editTitle').textContent='Chỉnh sửa đơn hàng';
  document.getElementById('editSubtitle').textContent=s.order_code||'Đơn hàng';
  document.getElementById('editFields').innerHTML=`<div class="formgrid">
    <div><label>Thành phố/Tỉnh lấy hàng *</label><select id="eOrigin" onchange="updateWards('eOrigin','eOriginWard');syncEditRouteCities('shipment');validateEditRoute()" required>${locationOptions('TP. Hồ Chí Minh')}</select></div>
    <div><label>Phường/Xã lấy hàng *</label><input id="eOriginWard" type="text" list="wardList_eOriginWard" autocomplete="off" maxlength="80" placeholder="Nhập hoặc chọn phường/xã" onchange="validateEditRoute()" required><datalist id="wardList_eOriginWard"></datalist></div>
    <div><label>Thành phố/Tỉnh giao hàng (theo đơn vị cấp tỉnh hiện hành) *</label><select id="eDest" onchange="updateWards('eDest','eDestWard');validateEditRoute()" required>${locationOptions(s.destination)}</select></div>
    <div><label>Phường/Xã giao hàng *</label><input id="eDestWard" type="text" list="wardList_eDestWard" autocomplete="off" maxlength="80" placeholder="Nhập hoặc chọn phường/xã" onchange="validateEditRoute()" required><datalist id="wardList_eDestWard"></datalist></div>
    <div><label>Địa chỉ đi *</label><input id="eOriginAddress" value="${esc(s.origin_address||'')}" required></div>
    <div><label>Địa chỉ đến *</label><input id="eDestAddress" value="${esc(s.destination_address||'')}" required></div>
    <div><label>Ngày lấy hàng *</label><input id="eDate" type="date" value="${esc(s.departure_date||'')}" required></div>
    <div><label>Giờ lấy hàng *</label><input id="eTime" type="time" value="${esc(s.departure_time||'')}" required></div>
    <div><label>Khối lượng *</label><input id="eWeight" type="number" min="0.1" step="0.1" value="${Number(s.weight||0)}" required></div>
    <div><label>Phân loại đơn *</label><select id="eOrderType"><option value="Đơn hàng cần ghép" ${s.order_type==='Đơn hàng cần ghép'?'selected':''}>🤝 Đơn hàng cần ghép</option><option value="Đơn hàng nguyên chuyến" ${s.order_type==='Đơn hàng nguyên chuyến'?'selected':''}>🚛 Đơn hàng nguyên chuyến</option></select></div>
    
    <div><label>Loại xe</label><select id="eVehicle">${['Xe tải','Xe tải thùng kín','Xe tải mui bạt','Container'].map(x=>`<option ${x===s.vehicle_type?'selected':''}>${x}</option>`).join('')}</select></div>
    <div><label>Xếp hàng</label><select id="eLoading"><option ${shipmentLoadingLabel(s)==='Tự xếp hàng'?'selected':''}>Tự xếp hàng</option><option ${shipmentLoadingLabel(s)==='Cần người xếp'?'selected':''}>Cần người xếp</option></select></div>
    <div><label>Trạng thái</label><select id="eStatus">${shipmentStatusOptions(s.status||'Đang chờ')}</select></div>
    <div><label>Số kiện</label><input id="ePackages" type="number" min="1" value="${Number(s.packages||1)}"></div>
    <div class="full ml-dimension-box"><div class="dimensionTitle">📐 Kích thước hàng / kiện</div><div class="dimensionGrid"><div><label>Dài (m) *</label><input id="eCargoLength" type="number" min="0.01" step="0.01" value="${Number(readCargoDims(s)?.length||0)}"></div><div><label>Rộng (m) *</label><input id="eCargoWidth" type="number" min="0.01" step="0.01" value="${Number(readCargoDims(s)?.width||0)}"></div><div><label>Cao (m) *</label><input id="eCargoHeight" type="number" min="0.01" step="0.01" value="${Number(readCargoDims(s)?.height||0)}"></div></div><div class="privateHint">Nếu bỏ trống kích thước, hệ thống sẽ chỉ matching theo tải trọng/loại xe.</div></div>
    <div><label>SĐT liên hệ</label><input id="ePhone" type="tel" value="${esc(s.contact_phone||'')}"></div>
    <div class="full"><label>Ghi chú</label><textarea id="eNotes">${esc(s.notes||'')}</textarea></div>
  </div>`;
  document.getElementById('eOrigin').value='TP. Hồ Chí Minh'; document.getElementById('eOrigin').disabled=true; editWardSelect('eOrigin','eOriginWard',s.origin_ward);
  editWardSelect('eDest','eDestWard',s.destination_ward);
  syncEditRouteCities('shipment');
  document.getElementById('editMsg').textContent='';
  setFutureDateLimits();
  document.getElementById('editModal').classList.add('show');
}
function openEditTrip(id){document.body.classList.add('modal-open');
  const t=tripsCache.find(x=>String(x.id)===String(id)); if(!t)return;
  editingEntity={type:'trip',id:t.id};
  document.getElementById('editTitle').textContent='Chỉnh sửa chuyến xe';
  document.getElementById('editSubtitle').textContent=t.trip_code||'Chuyến xe';
  document.getElementById('editFields').innerHTML=`<div class="formgrid">
    <div><label>Thành phố/Tỉnh xuất phát *</label><select id="eOrigin" onchange="updateWards('eOrigin','eOriginWard');syncEditRouteCities('trip');validateEditRoute()" required>${locationOptions('TP. Hồ Chí Minh')}</select></div>
    <div><label>Phường/Xã xuất phát *</label><input id="eOriginWard" type="text" list="wardList_eOriginWard" autocomplete="off" maxlength="80" placeholder="Nhập hoặc chọn phường/xã" onchange="validateEditRoute()" required><datalist id="wardList_eOriginWard"></datalist></div>
    <div><label>Thành phố/Tỉnh đến (theo đơn vị cấp tỉnh hiện hành) *</label><select id="eDest" onchange="updateWards('eDest','eDestWard');validateEditRoute()" required>${locationOptions(t.destination)}</select></div>
    <div><label>Phường/Xã đến *</label><input id="eDestWard" type="text" list="wardList_eDestWard" autocomplete="off" maxlength="80" placeholder="Nhập hoặc chọn phường/xã" onchange="validateEditRoute()" required><datalist id="wardList_eDestWard"></datalist></div>
    <div><label>Địa chỉ xuất phát *</label><input id="eOriginAddress" value="${esc(t.origin_address||'')}" required></div>
    <div><label>Địa chỉ đến *</label><input id="eDestAddress" value="${esc(t.destination_address||'')}" required></div>
    <div><label>Ngày xe chạy *</label><input id="eDate" type="date" value="${esc(t.departure_date||'')}" required></div>
    <div><label>Giờ xuất phát *</label><input id="eTime" type="time" value="${esc(t.departure_time||'')}" required></div>
    <div><label>Tải trọng *</label><input id="eCapacity" type="number" min="0.5" step="0.5" value="${Number(t.capacity||0)}" required></div>
    <div><label>Hàng đang chở *</label><input id="eLoaded" type="number" min="0" step="0.1" value="${Number(t.loaded||0)}" required></div>
    <div><label>Biển số *</label><input id="ePlate" value="${esc(t.vehicle_plate||t.plate_number||'')}" required></div>
    <div><label>SĐT tài xế/nhà xe *</label><input id="ePhone" type="tel" value="${esc(t.driver_phone||'')}" required></div>
    <div><label>Giá cước vận chuyển (đ/km) *</label><input id="eBaseCost" type="number" min="1000" step="500" value="${Number(t.base_cost||t.estimated_base_cost||0)}" oninput="updateEditEstimatedCost()" required></div>
    <div><label>Xem trước cước</label><input id="eEstimatedCost" class="readonlyCost" value="${esc(t.base_cost?fmtMoney(t.base_cost)+' đ/km':'Chưa nhập')}" readonly></div>
    <div class="full ml-dimension-box"><div class="dimensionTitle">📐 Kích thước thùng xe / container</div><div class="dimensionGrid"><div><label>Dài (m) *</label><input id="eVehicleLength" type="number" min="0.1" step="0.01" value="${Number(readVehicleDims(t)?.length||0)}"></div><div><label>Rộng (m) *</label><input id="eVehicleWidth" type="number" min="0.1" step="0.01" value="${Number(readVehicleDims(t)?.width||0)}"></div><div><label>Cao (m) *</label><input id="eVehicleHeight" type="number" min="0.1" step="0.01" value="${Number(readVehicleDims(t)?.height||0)}"></div></div><div class="privateHint">Kích thước dùng để kiểm tra thể tích hàng và khả năng lọt lòng.</div></div>
    <div><label>Đồng ý ghép hàng? *</label><select id="eAllowMerge"><option value="Có" ${tripAllowsMerge(t)?'selected':''}>Có</option><option value="Không" ${!tripAllowsMerge(t)?'selected':''}>Không</option></select></div>
    <div><label>Hỗ trợ xếp hàng *</label><select id="eLoading"><option ${tripLoadingSupport(t)==='Có'?'selected':''}>Có</option><option ${tripLoadingSupport(t)==='Không'?'selected':''}>Không</option></select></div>
    <div><label>Trạng thái</label><select id="eStatus">${tripStatusOptions(t.status||'Đang chờ')}</select></div>
    <div><label>Bằng lái xe</label><input id="eDriverLicense" value="${esc(t.driver_license||'')}" placeholder="Nhập số bằng lái"><div class="privateHint">🔒 Không công khai cho chủ hàng.</div></div>
    <div class="full"><label>Ghi chú</label><textarea id="eNotes">${esc(t.notes||'')}</textarea></div>
  </div>`;
  document.getElementById('eOrigin').value='TP. Hồ Chí Minh'; document.getElementById('eOrigin').disabled=true; editWardSelect('eOrigin','eOriginWard',t.origin_ward);
  editWardSelect('eDest','eDestWard',t.destination_ward);
  syncEditRouteCities('trip');
  updateEditEstimatedCost();
  document.getElementById('editMsg').textContent='';
  setTripDateLimits();
  document.getElementById('editModal').classList.add('show');
}
function syncEditRouteCities(type){
  const o=document.getElementById('eOrigin'),d=document.getElementById('eDest'); if(!o||!d)return;
  // Không khóa cùng tỉnh/thành: cho phép tuyến nội tỉnh/nội thành khi chỉnh sửa.
  [...d.options].forEach(x=>{x.disabled=false;});
  if(d.value) updateWards('eDest','eDestWard');
}
function validateEditRoute(){
  const d=document.getElementById('eDest');
  if(d)d.setCustomValidity('');
  return true;
}
/* [gộp v8] bỏ định nghĩa cũ của updateEditEstimatedCost (đã bị ghi đè ở lớp sau) */
function closeEditModal(){document.getElementById('editModal').classList.remove('show');editingEntity=null;syncModalBodyLock();}
async function saveEdit(e){
  e.preventDefault(); if(!editingEntity)return;
  const msg=document.getElementById('editMsg'); msg.textContent='⏳ Đang lưu...';
  try{
    if(!validateEditRoute()) throw new Error('Tuyến không hợp lệ.');
    if(editingEntity.type==='shipment'){
      const id=editingEntity.id,s=shipmentsCache.find(x=>String(x.id)===String(id));
      const origin=eOrigin.value,destination=eDest.value,ow=eOriginWard.value,dw=eDestWard.value,weight=Number(eWeight.value||0);
      if(!ow||!dw||weight<=0)throw new Error('Vui lòng chọn đầy đủ tỉnh/thành, phường/xã và khối lượng.');
      const editDateYMD=eDate.dataset.ymd||eDate.value;
      if(!isFuturePostingDate(editDateYMD))throw new Error('Ngày vận chuyển không được ở quá khứ.');
      if(!isValidShipmentReadyWindow(editDateYMD, eTime.value)) throw new Error('Thời gian vận chuyển không được trước thời gian hiện tại.');
      const loading=eLoading.value,orderType=eOrderType.value,allow=orderType==="Đơn hàng cần ghép"?"Có":"Không";
      const contactPhone=ePhone.value.replace(/\D/g,"").trim();
      if(contactPhone && !isValidVNPhone(contactPhone))throw new Error('Số điện thoại liên hệ phải là số di động Việt Nam hợp lệ, đủ 10 chữ số.');
      const cargoDims={length:Number(eCargoLength?.value||0),width:Number(eCargoWidth?.value||0),height:Number(eCargoHeight?.value||0),packages:Number(ePackages.value||1)};
      const notes=[`Phân loại đơn: ${orderType}`,`Đồng ý ghép hàng: ${allow}`,`Phường lấy hàng: ${ow}`,`Phường giao hàng: ${dw}`,`[ML_CARGO_DIMS]${JSON.stringify(cargoDims)}[/ML_CARGO_DIMS]`,eNotes.value.trim()].filter(Boolean).join('\n');
      let payload={origin,origin_ward:ow,origin_address:eOriginAddress.value.trim(),destination,destination_ward:dw,destination_address:eDestAddress.value.trim(),departure_date:editDateYMD,departure_time:eTime.value,weight,packages:Number(ePackages.value||1),contact_phone:contactPhone,vehicle_type:eVehicle.value,loading_requirement:loading,order_type:orderType,allow_merge:allow==='Có',status:eStatus.value,notes};
      let res=await db.from('bm_shipments').update(payload).eq('id',id).eq('user_id',currentUserId);
      if(res.error&&/origin_ward|destination_ward|order_type|allow_merge|loading_requirement|schema cache|column .* does not exist/i.test(res.error.message)){
        const fb={...payload}; delete fb.origin_ward;delete fb.destination_ward;delete fb.order_type;delete fb.allow_merge;delete fb.loading_requirement;
        res=await db.from('bm_shipments').update(fb).eq('id',id).eq('user_id',currentUserId);
      }
      if(res.error)throw res.error;
    }else{
      const id=editingEntity.id,t=tripsCache.find(x=>String(x.id)===String(id));
      const capacity=Number(eCapacity.value||0),loaded=Number(eLoaded.value||0); if(capacity<=0||loaded<0||loaded>capacity)throw new Error('Tải trọng và hàng đang chở không hợp lệ.');
      const editDateYMD=eDate.dataset.ymd||eDate.value;
      if(!isValidTripDepartureWindow(editDateYMD,eTime.value))throw new Error('Thời gian vận chuyển không hợp lệ. Giờ vận chuyển không được trước thời điểm hiện tại; các ngày sau được phép.');
      const baseCost=Number(eBaseCost.value||0),estimated=0,allow=eAllowMerge.value;
      const driverPhone=ePhone.value.replace(/\D/g,"").trim();
      const driverLicense=eDriverLicense.value.replace(/\D/g,"").trim();
      if(!isValidVNPhone(driverPhone))throw new Error('Số điện thoại tài xế/nhà xe phải là số di động Việt Nam hợp lệ, đủ 10 chữ số.');
      if(!/^\d{12}$/.test(driverLicense))throw new Error('Bằng lái xe phải gồm đúng 12 chữ số.');
      if(baseCost<=0)throw new Error('Chi phí dự kiến phải lớn hơn 0.');
      const vehicleDims={length:Number(eVehicleLength?.value||0),width:Number(eVehicleWidth?.value||0),height:Number(eVehicleHeight?.value||0)};
      const notes=[`Phường xuất phát: ${eOriginWard.value}`,`Phường đến: ${eDestWard.value}`,`Ghép hàng: ${allow}`,`Giá cước: ${fmtMoney(baseCost)} ${mlPricingUnit(mlPricingForm('edit'))}`,`[ML_PRICING]${JSON.stringify(mlPricingForm('edit'))}[/ML_PRICING]`,`[ML_VEHICLE_DIMS]${JSON.stringify(vehicleDims)}[/ML_VEHICLE_DIMS]`,`Hỗ trợ xếp hàng: ${eLoading.value}`,eNotes.value.trim()].filter(Boolean).join('\n');
      let payload={origin:eOrigin.value,origin_ward:eOriginWard.value,origin_address:eOriginAddress.value.trim(),destination:eDest.value,destination_ward:eDestWard.value,destination_address:eDestAddress.value.trim(),departure_date:editDateYMD,departure_time:eTime.value,capacity,loaded,vehicle_plate:ePlate.value.trim(),driver_phone:driverPhone,base_cost:baseCost,estimated_cost:estimated,allow_merge:allow==='Có',driver_license:driverLicense,loading_support:eLoading.value,status:eStatus.value,notes};
      let res=await db.from('bm_trips').update(payload).eq('id',id).eq('user_id',currentUserId);
      if(res.error&&/origin_ward|destination_ward|allow_merge|driver_license|estimated_cost|base_cost|loading_support|schema cache|column .* does not exist/i.test(res.error.message)){
        const fb={...payload}; delete fb.origin_ward;delete fb.destination_ward;delete fb.allow_merge;delete fb.driver_license;delete fb.estimated_cost;delete fb.base_cost;delete fb.loading_support;
        res=await db.from('bm_trips').update(fb).eq('id',id).eq('user_id',currentUserId);
      }
      if(res.error)throw res.error;
    }
    closeEditModal(); await loadAllData(); if(document.getElementById('dashboard')?.classList.contains('active'))await loadDashboard(); alert('✅ Đã cập nhật dữ liệu.');
  }catch(err){msg.innerHTML='<span style="color:#b42318">❌ '+esc(err.message||String(err))+'</span>';}
}
function ratingKey(matchId){return `${String(matchId)}_${String(currentUserId||'')}`;}
function openRatingModal(matchId){document.body.classList.add('modal-open');
  const mm=matchesCache.find(x=>String(x.id)===String(matchId));
  const delivery=latestDeliveryUpdate(matchId)?.status||'';
  if(mm?.status!=='Đã xác nhận'||!['Đã giao hàng','Hoàn tất'].includes(delivery)){alert('Chỉ có thể đánh giá sau khi đơn hàng đã giao hàng.');return;}
  ratingTarget=matchId;
  const m=matchesCache.find(x=>String(x.id)===String(matchId));
  const s=shipmentsCache.find(x=>String(x.id)===String(m?.shipment_id)),t=tripsCache.find(x=>String(x.id)===String(m?.trip_id));
  document.getElementById('ratingSubtitle').textContent=`${s?.order_code||'Đơn'} ↔ ${t?.trip_code||'Chuyến'}`;
  const existing=getRatings()[ratingKey(matchId)]?.stars||0;
  renderStars(existing);
  document.getElementById('ratingComment').value=getRatings()[ratingKey(matchId)]?.comment||'';
  document.getElementById('ratingMsg').textContent='';
  document.getElementById('ratingModal').classList.add('show');
}
function renderStars(value){const box=document.getElementById('starPicker'); if(!box)return; box.innerHTML=[1,2,3,4,5].map(i=>`<button type="button" aria-label="${i} sao" class="${i<=value?'active':''}" onclick="pickStar(${i})">★</button>`).join(''); box.dataset.value=value||0;}
function pickStar(v){renderStars(v);}
function closeRatingModal(){document.getElementById('ratingModal').classList.remove('show');ratingTarget=null;syncModalBodyLock();}
function getRatings(){try{return JSON.parse(localStorage.getItem('bm_ratings')||'{}')}catch{return {}}}
function saveRating(){
  if(!ratingTarget)return;
  const box=document.getElementById('starPicker'),stars=Number(box?.dataset.value||0);
  if(!stars){document.getElementById('ratingMsg').textContent='Hãy chọn số sao.';return;}
  const r=getRatings();
  r[ratingKey(ratingTarget)]={match_id:String(ratingTarget),user_id:String(currentUserId||''),stars,comment:document.getElementById('ratingComment').value.trim(),updated_at:new Date().toISOString()};
  localStorage.setItem('bm_ratings',JSON.stringify(r));
  closeRatingModal();renderReviews();
}
function renderReviews(){
  const box=document.getElementById('reviewArea');if(!box)return;
  const r=getRatings();
  const list=matchesCache.filter(m=>m.status==='Đã xác nhận' && ['Đã giao hàng','Hoàn tất'].includes(latestDeliveryUpdate(m.id)?.status||'') && ((currentRole==='owner'&&shipmentsCache.some(s=>String(s.id)===String(m.shipment_id)&&String(s.user_id)===String(currentUserId)))||(currentRole==='carrier'&&tripsCache.some(t=>String(t.id)===String(m.trip_id)&&String(t.user_id)===String(currentUserId)))));
  if(!list.length){box.innerHTML='<div class="muted">Chưa có kết nối đủ điều kiện đánh giá.</div>';return;}
  box.innerHTML=list.slice(0,10).map(m=>{
    const s=shipmentsCache.find(x=>String(x.id)===String(m.shipment_id)),t=tripsCache.find(x=>String(x.id)===String(m.trip_id)),rr=r[ratingKey(m.id)];
    return `<div class="matchCard"><b>${esc(s?.order_code||'Đơn')} ↔ ${esc(t?.trip_code||'Chuyến')}</b><p class="muted">${routeText(s?.origin||t?.origin,s?.destination||t?.destination)} · ${fmt(m.weight)} tấn</p>${rr?`<div>Đã đánh giá: <span class="ratingStars">${'★'.repeat(rr.stars)}${'☆'.repeat(5-rr.stars)}</span></div><div class="small muted">${esc(rr.comment||'Không có nhận xét')}</div><button class="btn ghost" style="margin-top:8px" onclick="openRatingModal('${esc(String(m.id))}')">✏️ Sửa đánh giá</button>`:`<button class="btn green" onclick="openRatingModal('${esc(String(m.id))}')">⭐ Đánh giá đối tác</button>`}</div>`;
  }).join('');
}
async function renderChat(){
  const list=document.getElementById('chatMatchList'); if(!list)return;
  const mine=matchesCache.filter(m=>!['Từ chối','Đã hủy'].includes(m.status) && ((currentRole==='owner'&&shipmentsCache.some(s=>String(s.id)===String(m.shipment_id)&&String(s.user_id)===String(currentUserId)))||(currentRole==='carrier'&&tripsCache.some(t=>String(t.id)===String(m.trip_id)&&String(t.user_id)===String(currentUserId)))));
  if(!mine.length){list.innerHTML='Chưa có kết nối đã xác nhận.';document.getElementById('chatPanel').style.display='none';return;}
  list.innerHTML=mine.slice(0,20).map(m=>{const s=shipmentsCache.find(x=>String(x.id)===String(m.shipment_id)),t=tripsCache.find(x=>String(x.id)===String(m.trip_id));return `<button type="button" class="btn ghost" style="margin:3px" onclick="openChat('${esc(String(m.id))}')">💬 ${esc(s?.order_code||'Đơn')} ↔ ${esc(t?.trip_code||'Chuyến')}</button>`}).join('');
  // Không tự gọi openChat() ở đây để tránh vòng lặp renderChat → openChat → renderChat.
}
async function loadChatMessages(matchId){
  const box=document.getElementById('chatMessages'); if(!box)return;
  const rows=chatMessagesCache.filter(x=>String(x.match_id)===String(matchId)).sort((a,b)=>String(a.created_at).localeCompare(String(b.created_at)));
  box.innerHTML=rows.length?rows.map(x=>`<div class="chatBubble ${String(x.user_id)===String(currentUserId)?'me':'them'}"><div>${esc(x.text)}</div><div class="chatMeta">${new Date(x.created_at).toLocaleString('vi-VN')}</div></div>`).join(''):'<div class="muted">Chưa có tin nhắn. Hãy bắt đầu trao đổi.</div>';
  box.scrollTop=box.scrollHeight;
}
async function openChat(matchId){
  const allowed=matchesCache.some(m=>String(m.id)===String(matchId)&&m.status==='Đã xác nhận'&&((currentRole==='owner'&&shipmentsCache.some(s=>String(s.id)===String(m.shipment_id)&&String(s.user_id)===String(currentUserId)))||(currentRole==='carrier'&&tripsCache.some(t=>String(t.id)===String(m.trip_id)&&String(t.user_id)===String(currentUserId)))));
  if(!allowed){alert('Chat chỉ mở sau khi hai bên đã xác nhận ghép.');return;}
  activeChatMatchId=String(matchId);
  const dashboard=document.getElementById('dashboard');
  if(!dashboard?.classList.contains('active')){
    await go('dashboard');
  }
  // go()/loadDashboard() có thể đã render lại dữ liệu; chỉ render danh sách chat, không mở lại chat.
  await renderChat();
  const panel=document.getElementById('chatPanel');
  if(panel)panel.style.display='block';
  await loadChatMessages(activeChatMatchId);
  setTimeout(()=>document.getElementById('chatInput')?.focus(),80);
}
async function sendChatMessage(){
  if(!activeChatMatchId)return;
  const input=document.getElementById('chatInput'),text=input.value.trim();if(!text)return;
  const {data:{user}}=await db.auth.getUser();if(!user)return;
  const allowed=matchesCache.some(m=>String(m.id)===String(activeChatMatchId)&&m.status==='Đã xác nhận');
  if(!allowed){alert('Chat chỉ mở sau khi hai bên đã xác nhận ghép.');return;}
  const {data,error}=await db.from('bm_chat_messages').insert({match_id:Number(activeChatMatchId),user_id:user.id,text}).select('*').single();
  if(error){alert('Không thể gửi tin nhắn: '+error.message);return;}
  input.value='';
  if(data)chatMessagesCache.push(data);
  await loadChatMessages(activeChatMatchId);
}

function initChatInput(){const input=document.getElementById('chatInput');if(input&&!input.dataset.bound){input.dataset.bound='1';input.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();sendChatMessage();}});}}

function deliveryDisplayStatus(update){
  if(!update)return '';
  const m=String(update.note||'').match(/\[BM_STEP\]([^\n]*)/);
  return (m?.[1]||update.status||'').trim();
}
function deliveryDisplayNote(update){
  if(!update)return '';
  return String(update.note||'').replace(/^\[BM_STEP\][^\n]*\n?/,'').trim();
}
function deliveryDbStatus(step){
  // Tương thích với schema cũ của Supabase nếu CHECK chưa được mở rộng.
  // Giao diện vẫn giữ đủ 7 bước; DB cũ lưu các bước giữa dưới “Đã nhận hàng”.
  return ({
    'Đã xác nhận':'Đã xác nhận',
    'Đã đến điểm lấy hàng':'Đã nhận hàng',
    'Đã xếp hàng lên xe':'Đã nhận hàng',
    'Đang vận chuyển':'Đã nhận hàng',
    'Đã đến điểm giao':'Đã nhận hàng',
    'Đã giao hàng':'Đã giao',
    'Hoàn tất':'Hoàn tất'
  })[step]||step;
}
function normalizeDeliveryUpdate(update){
  if(!update)return null;
  return {...update,status:deliveryDisplayStatus(update)||update.status,note:deliveryDisplayNote(update)};
}
function latestDeliveryUpdate(matchId){
  const raw=deliveryUpdatesCache.filter(x=>String(x.match_id)===String(matchId)).sort((a,b)=>String(b.created_at).localeCompare(String(a.created_at)))[0]||null;
  return normalizeDeliveryUpdate(raw);
}

// ===== QUY TRÌNH GIAO HÀNG =====
// 1. Đã xác nhận
// 2. Đã đến điểm lấy hàng
// 3. Đã xếp hàng lên xe  -> BẮT BUỘC ảnh xếp hàng
// 4. Đang vận chuyển
// 5. Đã đến điểm giao
// 6. Đã giao hàng         -> BẮT BUỘC ảnh giao hàng
// 7. Hoàn tất             -> Chủ hàng xác nhận sau khi xem ảnh giao hàng
const DELIVERY_FLOW=[
  {status:'Đã xác nhận',icon:'🤝',label:'Đã xác nhận',photo:false},
  {status:'Đã đến điểm lấy hàng',icon:'📍',label:'Đã đến điểm lấy hàng',photo:false},
  {status:'Đã xếp hàng lên xe',icon:'📦',label:'Đã xếp hàng lên xe',photo:true,photoLabel:'Ảnh xếp hàng lên xe'},
  {status:'Đang vận chuyển',icon:'🚛',label:'Đang vận chuyển',photo:false},
  {status:'Đã đến điểm giao',icon:'📍',label:'Đã đến điểm giao',photo:false},
  {status:'Đã giao hàng',icon:'📸',label:'Đã giao hàng',photo:true,photoLabel:'Ảnh giao hàng cho khách'},
  {status:'Hoàn tất',icon:'✅',label:'Hoàn tất',photo:false}
];
function deliveryStepIndex(status){
  const i=DELIVERY_FLOW.findIndex(x=>x.status===status); return i<0?0:i;
}
function deliveryStep(status){return DELIVERY_FLOW.find(x=>x.status===status)||DELIVERY_FLOW[0];}
function deliveryNextStatus(status){
  const i=deliveryStepIndex(status); return DELIVERY_FLOW[i+1]?.status||null;
}
function deliveryUpdatesForMatch(matchId){
  return deliveryUpdatesCache.filter(x=>String(x.match_id)===String(matchId)).sort((a,b)=>String(a.created_at).localeCompare(String(b.created_at))).map(normalizeDeliveryUpdate);
}
function deliveryPhotoForStatus(matchId,status){
  return deliveryUpdatesForMatch(matchId).slice().reverse().find(x=>x.status===status&&x.photo_url)?.photo_url||null;
}
function deliveryStatusOptionsForRole(current,role,matchId){
  const cur=current||'Đã xác nhận';
  const next=deliveryNextStatus(cur);
  let opts=[];
  if(role==='carrier' && next) opts.push(next);
  if(role==='owner' && cur==='Đã giao hàng') opts.push('Hoàn tất');
  if(!opts.length) opts.push(cur);
  return opts.map(x=>`<option value="${esc(x)}" ${x===cur?'selected':''}>${x===cur?'Đã cập nhật':'➡️ '+x}</option>`).join('');
}

async function updateMyVehicleLocation(tripId){
  if(currentRole!="carrier"){alert("Chỉ nhà vận chuyển mới có thể cập nhật vị trí xe.");return;}
  if(!navigator.geolocation){alert("Trình duyệt không hỗ trợ định vị.");return;}
  const mine=tripsCache.filter(t=>String(t.user_id)===String(currentUserId)&&["Đang vận chuyển","Đang chờ"].includes(t.status||"Đang chờ"));
  if(!mine.length){alert("Bạn chưa có chuyến xe đang hoạt động.");return;}
  const trip=mine.find(t=>String(t.id)===String(tripId)) || (currentTrip&&mine.find(t=>String(t.id)===String(currentTrip.id))) || mine[0];
  currentTrip=trip; currentTripId=trip.id;
  navigator.geolocation.getCurrentPosition(async pos=>{
    const {latitude,longitude,accuracy}=pos.coords;
    const now=new Date().toISOString();
    const {error}=await db.from('bm_trips').update({current_lat:latitude,current_lng:longitude,location_updated_at:now}).eq('id',trip.id).eq('user_id',currentUserId);
    if(error){alert('Chưa cập nhật được vị trí: '+error.message);return;}
    trip.current_lat=latitude;trip.current_lng=longitude;trip.location_updated_at=now;
    renderDashboardTable();
    if(document.getElementById('detail')?.classList.contains('active')) await renderDetailMap(trip);
    alert(`✅ Đã cập nhật vị trí ${trip.trip_code||'chuyến xe'} (sai số khoảng ${Math.round(accuracy||0)} m).`);
  },err=>{
    const msg=err?.code===1?'Bạn chưa cấp quyền vị trí cho trình duyệt.':err?.code===3?'Định vị quá lâu, hãy thử lại ở nơi có GPS tốt hơn.':'Không lấy được vị trí hiện tại.';
    alert(msg);
  },{enableHighAccuracy:true,timeout:15000,maximumAge:10000});
}

async function mlNotifyUser(userId,title,message,key,type){
  if(!userId)return;
  try{const nr=await db.from('bm_notifications').insert({user_id:userId,title,message,type:type||'delivery',notification_key:key,created_at:new Date().toISOString()});if(nr&&nr.error)console.warn('notify (có thể do RLS/trùng key):',nr.error.message);}
  catch(e){console.warn('notify:',e?.message||e);}
}
window.mlNotifyUser=mlNotifyUser;
window.mlOpenDeliveryTracking=async function(matchId){
  try{if(!document.getElementById('dashboard')?.classList.contains('active'))await go('dashboard');}catch(_){}
  setTimeout(()=>{
    const card=document.getElementById('dashboardDeliveryCard'); if(!card)return;
    card.style.display='';
    card.classList.remove('ml-collapsed');card.classList.add('ml-open');
    try{renderDeliveryTracking();}catch(e){console.warn(e);}
    card.scrollIntoView({behavior:'smooth',block:'start'});
    const hit=[...card.querySelectorAll('.deliveryCard')].find(x=>x.innerHTML.includes('deliveryStatus_'+matchId)||x.innerHTML.includes('saveDeliveryUpdate(&#39;'+matchId)||x.innerHTML.includes("saveDeliveryUpdate('"+matchId+"'"));
    if(hit){hit.style.transition='box-shadow .4s';hit.style.boxShadow='0 0 0 3px #12b76a';setTimeout(()=>{hit.style.boxShadow='';},2500);}
  },250);
};
function renderDeliveryTracking(){
  const box=document.getElementById('deliveryTrackingList');if(!box)return;
  const mine=matchesCache.filter(m=>m.status==='Đã xác nhận'&&!(typeof window.mlIsFinishedForMe==='function'&&window.mlIsFinishedForMe(m))&&((currentRole==='owner'&&shipmentsCache.some(s=>String(s.id)===String(m.shipment_id)&&String(s.user_id)===String(currentUserId)))||(currentRole==='carrier'&&tripsCache.some(t=>String(t.id)===String(m.trip_id)&&String(t.user_id)===String(currentUserId)))));
  if(!mine.length){box.innerHTML='<div class="muted">Không có đơn nào đang cần theo dõi.</div>';return;}
  box.innerHTML=mine.slice(0,20).map(m=>{
    const sh=shipmentsCache.find(s=>String(s.id)===String(m.shipment_id)),tr=tripsCache.find(t=>String(t.id)===String(m.trip_id));
    const last=latestDeliveryUpdate(m.id),status=last?.status||'Đã xác nhận';
    const currentIdx=deliveryStepIndex(status);
    const updates=deliveryUpdatesForMatch(m.id);
    const next=deliveryNextStatus(status);
    const needsPhoto=deliveryStep(next)?.photo===true;
    const currentPhoto=last?.photo_url?`<a class="btn ghost" href="${esc(last.photo_url)}" target="_blank" rel="noopener">📷 Xem ảnh bước hiện tại</a>`:'';
    const timeline=DELIVERY_FLOW.map((step,i)=>{
      const done=i<currentIdx, active=i===currentIdx;
      const u=updates.find(x=>x.status===step.status);
      const photo=u?.photo_url?`<a href="${esc(u.photo_url)}" target="_blank" rel="noopener" class="small">📷 Xem ảnh</a>`:'';
      return `<div class="deliveryStep ${done?'done':''} ${active?'active':''}"><div class="deliveryStepIcon">${done?'✓':step.icon}</div><div><b>${esc(step.label)}</b>${u?.created_at?`<div class="small muted">${new Date(u.created_at).toLocaleString('vi-VN')}</div>`:''}${step.photo?`<div class="small ${u?.photo_url?'':'muted'}">${u?.photo_url?photo:'📷 Bắt buộc ảnh'}</div>`:''}</div></div>`;
    }).join('');
    const ownerCanFinish=currentRole==='owner'&&String(sh?.user_id)===String(currentUserId)&&status==='Đã giao hàng'&&!!deliveryPhotoForStatus(m.id,'Đã giao hàng');
    const carrierCanUpdate=currentRole==='carrier'&&String(tr?.user_id)===String(currentUserId)&&!!next;
    const payment=getPaymentForMatch(m.id);
    const paymentReady=!!payment&&['held','released'].includes(payment.status);
    const canUpdate=ownerCanFinish||(carrierCanUpdate&&paymentReady);
    const opts=deliveryStatusOptionsForRole(status,currentRole,m.id);
    return `<div class="matchCard deliveryCard">
      <div class="matchTop"><div><b>${esc(sh?.order_code||'Đơn')} ↔ ${esc(tr?.trip_code||'Chuyến')}</b><div class="small muted">${routeText(sh?.origin||tr?.origin,sh?.destination||tr?.destination,sh?.origin_ward||tr?.origin_ward,sh?.destination_ward||tr?.destination_ward)} · ${fmt(m.weight)} tấn</div></div><span class="badge">${esc(status)}</span></div>
      <div class="deliveryFlow">${timeline}</div>
      ${canUpdate?`<div class="formgrid deliveryUpdateBox"><div><label>Bước tiếp theo</label><select id="deliveryStatus_${m.id}">${opts}</select></div><div><label>${needsPhoto?`📷 ${esc(deliveryStep(next).photoLabel)}`:'Ảnh chứng từ (nếu có)'}</label><input id="deliveryPhoto_${m.id}" type="file" accept="image/*" capture="environment"><div class="privateHint">${needsPhoto?'BẮT BUỘC ảnh để chuyển sang bước này.':'Có thể đính kèm ảnh.'}</div></div><div class="full"><label>Ghi chú</label><input id="deliveryNote_${m.id}" placeholder="Ví dụ: Đã nhận đủ hàng, giao tại kho..." value="${esc(deliveryDisplayNote(last)||'')}"></div></div><div style="margin-top:10px">${currentPhoto} <button class="btn green" onclick="saveDeliveryUpdate('${esc(String(m.id))}')">💾 ${ownerCanFinish?'Xác nhận hoàn tất':'Cập nhật bước tiếp theo'}</button> </div>`:`<div class="subtleCard"><b>${status==='Hoàn tất'?'✅ Đơn đã hoàn tất.':status==='Đã giao hàng'?'📸 Đã giao hàng. Đang chờ chủ hàng xác nhận hoàn tất.':(currentRole==='carrier'&&!paymentReady)?'🔒 Chờ chủ hàng thanh toán trước khi giao hàng.':'⏳ Đang chờ bước tiếp theo.'}</b></div>${status==='Hoàn tất'&&typeof window.mlCompletedRatingHtml==='function'?window.mlCompletedRatingHtml(m.id):''}`}
    ${window.mlCancelBtnHtml?window.mlCancelBtnHtml(m):''}
    </div>`;
  }).join('');
}

async function saveDeliveryUpdate(matchId){
  const match=matchesCache.find(m=>String(m.id)===String(matchId));if(!match)return;
  const s=shipmentsCache.find(x=>String(x.id)===String(match.shipment_id)),t=tripsCache.find(x=>String(x.id)===String(match.trip_id));
  const isOwner=currentRole==='owner'&&String(s?.user_id)===String(currentUserId);
  const isCarrier=currentRole==='carrier'&&String(t?.user_id)===String(currentUserId);
  if(!isOwner&&!isCarrier){alert('Bạn không có quyền cập nhật kết nối này.');return;}
  if(isCarrier){
    const pay=getPaymentForMatch(matchId);
    if(!pay || !['held','released'].includes(pay.status)){
      alert('🔒 Chưa thể bắt đầu giao hàng. Chủ hàng phải thanh toán trước và hệ thống phải ghi nhận trạng thái đã giữ tiền bảo đảm.');
      return;
    }
  }
  const current=latestDeliveryUpdate(matchId)?.status||'Đã xác nhận';
  const status=document.getElementById(`deliveryStatus_${matchId}`)?.value;
  const note=document.getElementById(`deliveryNote_${matchId}`)?.value.trim()||'';
  const file=document.getElementById(`deliveryPhoto_${matchId}`)?.files?.[0];
  const next=deliveryNextStatus(current);
  if(!status||status===current){alert('Hãy chọn đúng bước tiếp theo.');return;}
  const ownerFinish=isOwner&&current==='Đã giao hàng'&&status==='Hoàn tất';
  const carrierAdvance=isCarrier&&status===next;
  if(!ownerFinish&&!carrierAdvance){alert('Trạng thái không đúng trình tự. Vui lòng thực hiện từng bước.');return;}
  const step=deliveryStep(status);
  if(step.photo&&!file&&!deliveryPhotoForStatus(matchId,status)){alert(`📷 Bắt buộc chụp/tải ${step.photoLabel.toLowerCase()} trước khi xác nhận bước “${status}”.`);return;}
  if(file&&(!file.type||!file.type.startsWith('image/'))){alert('Chỉ được tải file hình ảnh.');return;}
  if(file&&file.size>8*1024*1024){alert('Ảnh tối đa 8MB.');return;}
  let photo_url=null, uploadedPath=null;
  if(file){
    const ext=(file.name.split('.').pop()||'jpg').toLowerCase().replace(/[^a-z0-9]/g,'')||'jpg';
    uploadedPath=`${currentUserId}/${matchId}/${Date.now()}.${ext}`;
    const up=await db.storage.from('delivery-proofs').upload(uploadedPath,file,{contentType:file.type||'image/jpeg',upsert:false});
    if(up.error){alert('Không thể tải ảnh lên: '+up.error.message+'\nHãy kiểm tra Storage bucket delivery-proofs và policy Supabase.');return;}
    photo_url=db.storage.from('delivery-proofs').getPublicUrl(uploadedPath).data.publicUrl;
  }

  // Lưu tên bước trong note để giao diện giữ đúng quy trình 7 bước ngay cả khi
  // database hiện tại vẫn đang dùng CHECK constraint của schema cũ.
  const storedNote=`[BM_STEP]${status}\n${note}`.trim();
  const payload={match_id:Number(matchId),shipment_id:Number(match.shipment_id),updated_by:currentUserId,status,note:storedNote,photo_url};
  let ins=await db.from('bm_delivery_updates').insert(payload);
  if(ins.error && /check constraint|bm_delivery_status_check/i.test(ins.error.message||'')){
    const legacyStatus=deliveryDbStatus(status);
    if(legacyStatus!==status){
      ins=await db.from('bm_delivery_updates').insert({...payload,status:legacyStatus});
    }
  }
  if(ins.error){
    if(uploadedPath){try{await db.storage.from('delivery-proofs').remove([uploadedPath]);}catch{}}
    alert('Không thể lưu trạng thái giao hàng: '+ins.error.message+'\nNếu vẫn lỗi, cần cập nhật CHECK constraint của bảng bm_delivery_updates trên Supabase.');
    return;
  }

  // Đồng bộ trạng thái tổng của đơn/chuyến với quy trình.
  if(['Đã xếp hàng lên xe','Đang vận chuyển','Đã đến điểm giao'].includes(status)){
    await db.from('bm_shipments').update({status:'Đã nhận hàng'}).eq('id',s.id);
    await db.from('bm_trips').update({status:'Đang vận chuyển'}).eq('id',t.id);
  }
  if(status==='Đã giao hàng') await db.from('bm_shipments').update({status:'Đã giao'}).eq('id',s.id);
  if(status==='Hoàn tất'){
    await db.from('bm_shipments').update({status:'Hoàn tất'}).eq('id',s.id);
    await db.from('bm_trips').update({status:'Hoàn tất'}).eq('id',t.id);
    await releaseEscrowPayment(matchId);
  }
  try{
    const code=(s?.order_code||'đơn hàng')+' ↔ '+(t?.trip_code||'chuyến xe');
    const toOwner=isCarrier, target=toOwner?s?.user_id:t?.user_id;
    let msg='Trạng thái '+code+': '+status+'.';
    if(status==='Đã giao hàng')msg='Nhà vận tải đã giao '+code+'. Vui lòng kiểm tra hàng và bấm "Xác nhận hoàn tất" để giải ngân.';
    if(status==='Hoàn tất')msg='Chủ hàng đã xác nhận hoàn tất '+code+'. Tiền cước sẽ được giải ngân theo quy trình.';
    if(status==='Đã xếp hàng lên xe')msg='Hàng của '+code+' đã được xếp lên xe (có ảnh bằng chứng).';
    if(status==='Đang vận chuyển')msg=code+' đang trên đường vận chuyển.';
    mlNotifyUser(target,(status==='Đã giao hàng'?'📦 Hàng đã giao · cần bạn xác nhận':'🚚 Cập nhật giao hàng: '+status),msg,'delivery:'+matchId+':'+status,'delivery');
  }catch(e){console.warn(e);}
  await loadAllData();renderDeliveryTracking();renderAutoNotifications();
  alert(`✅ Đã cập nhật: ${status}${step.photo?' và lưu ảnh bằng chứng.':''}`);
}

async function updateShipmentStatus(id,status){
  if(currentRole!=='owner'){alert('Chỉ chủ đơn mới có thể cập nhật trạng thái đơn.');return;}
  const s=shipmentsCache.find(x=>String(x.id)===String(id)); if(!s||String(s.user_id)!==String(currentUserId)){alert('Bạn không có quyền cập nhật đơn này.');return;}
  if(status==='Đã nhận hàng'&&s.status==='Đang chờ'){alert('Đơn chưa được ghép với chuyến xe.');return;}
  const {error}=await db.from('bm_shipments').update({status}).eq('id',id).eq('user_id',currentUserId);
  if(error){alert('Không thể cập nhật trạng thái: '+error.message);return;}
  await loadAllData();
}
async function updateTripStatus(id,status){
  if(currentRole!=='carrier'){alert('Chỉ nhà vận tải mới có thể cập nhật trạng thái chuyến.');return;}
  const t=tripsCache.find(x=>String(x.id)===String(id)); if(!t||String(t.user_id)!==String(currentUserId)){alert('Bạn không có quyền cập nhật chuyến này.');return;}
  const {error}=await db.from('bm_trips').update({status}).eq('id',id).eq('user_id',currentUserId);
  if(error){alert('Không thể cập nhật trạng thái: '+error.message);return;}
  await loadAllData();
}
async function adminDeleteTrip(id){
  if(!(await requireAdmin()))return;
  if(!confirm('Xóa chuyến xe này và các kết nối liên quan? Thao tác không thể hoàn tác.'))return;
  const r=await db.from('bm_matches').delete().eq('trip_id',id); if(r.error){alert('Không thể xóa kết nối: '+r.error.message);return;}
  const d=await db.from('bm_trips').delete().eq('id',id); if(d.error){alert('Không thể xóa chuyến: '+d.error.message);return;}
  await loadAllData(); if(document.getElementById('admin')?.classList.contains('active'))renderAdmin(); alert('✅ Đã xóa chuyến xe.');
}
async function adminDeleteShipment(id){
  if(!(await requireAdmin()))return;
  if(!confirm('Xóa đơn hàng này và các kết nối liên quan? Thao tác không thể hoàn tác.'))return;
  const r=await db.from('bm_matches').delete().eq('shipment_id',id); if(r.error){alert('Không thể xóa kết nối: '+r.error.message);return;}
  const d=await db.from('bm_shipments').delete().eq('id',id); if(d.error){alert('Không thể xóa đơn: '+d.error.message);return;}
  await loadAllData(); if(document.getElementById('admin')?.classList.contains('active'))renderAdmin(); alert('✅ Đã xóa đơn hàng.');
}

async function requireAdmin(){
  if(!(await requireLogin())) return false;
  const role=await getCurrentRole();
  if(role!=="admin"){ alert("Bạn không có quyền truy cập khu vực Admin."); return false; }
  return true;
}

function switchAdminTab(tab){
  if(currentRole!=="admin") return;
  const tabs=["users","shipments","trips","matches","payments","passwordResets"];
  tabs.forEach(x=>{
    const panel=document.getElementById("admin"+x.charAt(0).toUpperCase()+x.slice(1)+"Panel");
    const btn=document.getElementById("adminTab"+x.charAt(0).toUpperCase()+x.slice(1));
    if(panel) panel.style.display=x===tab?"":"none";
    if(btn) btn.classList.toggle("active",x===tab);
  });
}

async function loadAdminDashboard(){
  if(!(await requireAdmin())) return;
  await loadAllData();
  document.getElementById("adminUsers").textContent=profilesCache.length||0;
  document.getElementById("adminShipments").textContent=shipmentsCache.length||0;
  document.getElementById("adminPendingShipments").textContent=shipmentsCache.filter(s=>s.status!=="Đã ghép").length||0;
  document.getElementById("adminTrips").textContent=tripsCache.length||0;
  const adminRemaining=tripsCache.reduce((sum,t)=>sum+Math.max(0,Number(t.capacity||0)-Number(t.loaded||0)-Number(t.matched_weight||0)),0);
  document.getElementById("adminRemainingCapacity").textContent=fmt(adminRemaining)+" tấn";
  document.getElementById("adminMatches").textContent=matchesCache.length||0;
  const pendingPayments=(paymentsCache||[]).filter(p=>p.status==='pending_admin').length;
  const pendingPaymentEl=document.getElementById("adminPendingPayments");
  if(pendingPaymentEl) pendingPaymentEl.textContent=pendingPayments;
  const quickPaymentText=document.getElementById('adminQuickPaymentText');
  if(quickPaymentText) quickPaymentText.textContent=pendingPayments>0 ? `${pendingPayments} minh chứng đang chờ duyệt` : 'Không có giao dịch chờ duyệt';
  renderAdminUsers(); renderAdminShipments(); renderAdminTrips(); renderAdminMatches(); await renderAdminPayments(); await renderAdminPasswordResets();
  // Nếu có minh chứng mới chờ duyệt, mở thẳng tab Minh chứng thanh toán để Admin nhìn thấy ngay.
  if(pendingPayments>0) switchAdminTab('payments');
}

function renderAdminUsers(){
  const body=document.getElementById("adminUsersTable"); if(!body)return;
  if(!profilesCache.length){body.innerHTML='<tr><td colspan="5" class="muted">Chưa có hồ sơ hoặc Admin không có quyền đọc bm_profiles.</td></tr>';return;}
  body.innerHTML=profilesCache.slice(0,200).map(p=>{
    const role=normalizeRole(p.role);
    const cls=role==="admin"?"admin":"";
    return `<tr><td><b>${esc(p.name||"—")}</b></td><td>${esc(p.phone||"—")}</td><td>${esc(p.email||"—")}</td><td><span class="roleBadge ${cls}">${esc(roleLabel(role))}</span></td><td>${p.created_at?new Date(p.created_at).toLocaleDateString("vi-VN"):"—"}</td></tr>`;
  }).join("");
}

function renderAdminShipments(){
  const body=document.getElementById("adminShipmentsTable"); if(!body)return;
  const q=(document.getElementById("adminShipmentSearch")?.value||"").toLowerCase();
  const status=document.getElementById("adminShipmentStatus")?.value||"";
  const list=shipmentsCache.filter(s=>{
    const text=[s.order_code,s.origin,s.destination,s.origin_address,s.destination_address].join(" ").toLowerCase();
    return (!q||text.includes(q))&&(!status||s.status===status);
  });
  body.innerHTML=list.slice(0,200).map(s=>`<tr><td><b>${esc(s.order_code||("DH-"+String(s.id).slice(0,6).toUpperCase()))}</b></td><td>${routeText(s.origin,s.destination)}</td><td>${fmt(s.weight)} tấn</td><td>${esc(shipmentLoadingLabel(s))}</td><td>${esc(s.status||"—")}</td><td class="small">${esc(String(s.user_id||"—").slice(0,12))}</td><td><button class="btn danger" onclick="adminDeleteShipment('${esc(String(s.id))}')">🗑 Xóa</button></td></tr>`).join("")||'<tr><td colspan="7" class="muted">Không có dữ liệu phù hợp.</td></tr>';
}

function renderAdminTrips(){
  const body=document.getElementById("adminTripsTable"); if(!body)return;
  const q=(document.getElementById("adminTripSearch")?.value||"").toLowerCase();
  const status=document.getElementById("adminTripStatus")?.value||"";
  const list=tripsCache.filter(t=>{
    const text=[t.trip_code,t.origin,t.destination,t.vehicle_plate,t.plate_number,t.vehicle_type].join(" ").toLowerCase();
    return (!q||text.includes(q))&&(!status||t.status===status);
  });
  body.innerHTML=list.slice(0,200).map(t=>{const used=Number(t.loaded||0)+Number(t.matched_weight||0);const remain=Math.max(0,Number(t.capacity||0)-used);return `<tr><td><b>${esc(t.trip_code||("CX-"+String(t.id).slice(0,6).toUpperCase()))}</b></td><td>${routeText(t.origin,t.destination,t.origin_ward,t.destination_ward)}</td><td>${esc(t.vehicle_type||"Xe")}<br><span class="small">${esc(t.vehicle_plate||t.plate_number||"—")}</span></td><td><button class="btn ghost" onclick="selectMatchingTrip('${esc(String(t.id))}');go('detail');setTimeout(()=>updateMyVehicleLocation('${esc(String(t.id))}'),120)">📍 Vị trí</button></td><td>${fmt(t.capacity)} tấn</td><td>${fmt(remain)} tấn</td><td>${esc(t.status||"—")}</td><td><button class="btn danger" onclick="adminDeleteTrip('${esc(String(t.id))}')">🗑 Xóa</button></td></tr>`;}).join("")||'<tr><td colspan="8" class="muted">Không có dữ liệu phù hợp.</td></tr>';
}

function renderAdminMatches(){
  const body=document.getElementById("adminMatchesTable"); if(!body)return;
  body.innerHTML=matchesCache.slice(0,200).map(m=>{
    const s=shipmentsCache.find(x=>String(x.id)===String(m.shipment_id));
    const t=tripsCache.find(x=>String(x.id)===String(m.trip_id));
    return `<tr><td>${esc(s?.order_code||String(m.shipment_id||"—").slice(0,8))}</td><td>${esc(t?.trip_code||String(m.trip_id||"—").slice(0,8))}</td><td>${fmt(m.weight)} tấn</td><td>${routeText(s?.origin||t?.origin,s?.destination||t?.destination)}</td><td>${esc(m.status||"—")}</td><td class="small">${esc(String(m.matched_by||"—").slice(0,12))}</td></tr>`;
  }).join("")||'<tr><td colspan="6" class="muted">Chưa có kết nối.</td></tr>';
}

async function adminApprovePayment(id){
  if(!(await requireAdmin()))return;
  const p=paymentsCache.find(x=>String(x.id)===String(id));
  if(!p||p.status!=='pending_admin'){alert('Giao dịch không còn ở trạng thái chờ duyệt.');return;}
  const r=await db.from('bm_payments').update({status:'held',provider:'demo_escrow_admin_approved'}).eq('id',p.id).eq('status','pending_admin').select('id');
  if(r.error){alert('Không thể duyệt thanh toán: '+r.error.message);return;}
  if(!r.data||!r.data.length){alert('Supabase chưa cho phép cập nhật (RLS bảng bm_payments). Hãy chạy file fix_bm_payments_rls.sql rồi thử lại.');return;}
  p.status='held';p.provider='demo_escrow_admin_approved';
  try{
    const mm=matchesCache.find(x=>String(x.id)===String(p.match_id));
    const ss=shipmentsCache.find(x=>String(x.id)===String(p.shipment_id||mm?.shipment_id)),tt=tripsCache.find(x=>String(x.id)===String(mm?.trip_id||p.trip_id));
    const code=(ss?.order_code||'đơn hàng')+' ↔ '+(tt?.trip_code||'chuyến xe');
    await Promise.all([mlNotifyUser(p.owner_id||ss?.user_id,'✅ Admin đã duyệt thanh toán','Thanh toán '+code+' đã được duyệt và giữ bảo đảm. Bạn có thể theo dõi tiến độ giao hàng trong mục Thông báo.','pay-approved:'+p.match_id+':owner','payment'),
    mlNotifyUser(p.carrier_id||tt?.user_id,'💰 Chủ hàng đã thanh toán','Thanh toán '+code+' đã được bảo đảm. Bạn có thể bắt đầu giao hàng và cập nhật từng bước.','pay-approved:'+p.match_id+':carrier','payment')]);
  }catch(e){console.warn(e);}
  renderAdminPayments(); // hiện "Đã duyệt" ngay, không chờ tải lại dữ liệu
  try{playNotificationSound('payment');}catch(_){}
  loadAllData().then(()=>renderAdminPayments()).catch(()=>{});
  alert('✅ Đã duyệt minh chứng. Giao dịch được giữ bảo đảm; hai bên có thể xác nhận ghép.');
}
async function adminRejectPayment(id){
  if(!(await requireAdmin()))return;
  const p=paymentsCache.find(x=>String(x.id)===String(id));
  if(!p||p.status!=='pending_admin')return;
  const reason=prompt('Lý do từ chối minh chứng (không bắt buộc):','Ảnh chưa rõ hoặc chưa thể xác minh giao dịch');
  const r=await db.from('bm_payments').update({status:'unpaid',provider:'payment_proof_rejected',transaction_ref:reason||p.transaction_ref}).eq('id',p.id).eq('status','pending_admin');
  if(r.error){alert('Không thể từ chối: '+r.error.message);return;}
  p.status='unpaid';p.provider='payment_proof_rejected';if(reason)p.transaction_ref=reason;
  try{mlNotifyUser(p.owner_id,'⚠️ Minh chứng thanh toán bị từ chối','Admin chưa xác minh được minh chứng'+(reason?(' · Lý do: '+reason):'')+'. Vui lòng gửi lại ảnh rõ hơn.','pay-rejected:'+p.match_id+':'+Date.now(),'payment');}catch(e){}
  renderAdminPayments();
  loadAllData().then(()=>renderAdminPayments()).catch(()=>{});
  alert('Đã từ chối minh chứng. Chủ hàng có thể gửi lại ảnh khác.');
}
async function renderAdminPayments(){
  const body=document.getElementById("adminPaymentsTable"); if(!body)return;
  const list=(paymentsCache||[]).filter(p=>['pending_admin','held','released','unpaid'].includes(p.status));
  if(!list.length){
    body.innerHTML='<tr><td colspan="6"><div class="adminEmptyState"><div class="icon">💳</div><b>Chưa có minh chứng thanh toán để hiển thị</b><span>Chủ hàng cần gửi ảnh giao dịch từ mục thanh toán. Nếu đã gửi nhưng Admin vẫn không thấy, hãy kiểm tra RLS quyền đọc bảng <code>bm_payments</code> trong Supabase.</span><button class="btn ghost" type="button" onclick="loadAdminDashboard()">↻ Kiểm tra lại</button></div></td></tr>';
    return;
  }
  body.innerHTML=list.slice(0,200).map(p=>{
    const m=matchesCache.find(x=>String(x.id)===String(p.match_id));
    const ss=shipmentsCache.find(x=>String(x.id)===String(p.shipment_id)),tt=tripsCache.find(x=>String(x.id)===String(p.trip_id));
    const raw=String(p.transaction_ref||'');
    const proof=raw.startsWith('http')?`<div class="paymentProofCell"><img class="paymentProofThumb" src="${esc(raw)}" alt="Ảnh minh chứng thanh toán" data-proof-url="${esc(raw)}" onerror="this.style.display='none';const n=this.parentElement.querySelector('.paymentProofError');if(n)n.style.display='block'"><div class="paymentProofError small muted" style="display:none;margin-bottom:5px">Không tải được ảnh trực tiếp. Hãy bấm Mở ảnh.</div><a class="btn ghost paymentProofLink" href="${esc(raw)}" target="_blank" rel="noopener">📷 Mở ảnh</a><a class="btn ghost" href="${esc(raw)}" target="_blank" rel="noopener">🔎 Xem ảnh</a></div>`:'<span class="muted">⚠ Chưa có URL ảnh minh chứng</span>';
    const action=p.status==='pending_admin'?`<button class="btn green" onclick="adminApprovePayment('${esc(String(p.id))}')">✓ Duyệt</button> <button class="btn danger" onclick="adminRejectPayment('${esc(String(p.id))}')">✕ Từ chối</button>`:(p.status==='held'||p.status==='released')?`<span class="small supportYes" style="font-weight:800;color:#087a4d">✓ Đã duyệt</span>`:(p.provider==='payment_proof_rejected'?`<span class="small supportNo" style="font-weight:800;color:#b42318">✕ Đã từ chối</span>`:`<span class="small">${esc(paymentStatusLabel(p.status))}</span>`);
    return `<tr data-payment-id="${esc(String(p.id||''))}"><td><b>TT-${String(p.match_id).padStart(6,'0')}</b></td><td>${esc(ss?.order_code||'Đơn')} ↔ ${esc(tt?.trip_code||'Chuyến')}<br><span class="small muted">${esc(m?.status||'—')}</span></td><td><b>${fmtMoney(p.amount||0)} đ</b>${paymentAdminPayoutHtml(p,m)}</td><td>${proof}</td><td><span class="paymentStatus ${paymentStatusClass(p.status)}">${esc(paymentStatusLabel(p.status))}</span></td><td>${action}</td></tr>`;
  }).join('');
  // Bucket delivery-proofs có thể đang ở chế độ private: tạo signed URL để Admin vẫn xem được ảnh.
  await Promise.all(list.slice(0,200).map(async p=>{
    const raw=String(p.transaction_ref||''); if(!raw.startsWith('http'))return;
    const marker='/storage/v1/object/public/delivery-proofs/';
    const idx=raw.indexOf(marker); if(idx<0)return;
    const path=decodeURIComponent(raw.slice(idx+marker.length).split('?')[0]);
    try{
      const signed=await db.storage.from('delivery-proofs').createSignedUrl(path,3600);
      const url=signed?.data?.signedUrl; if(!url)return;
      const row=body.querySelector(`tr[data-payment-id="${CSS.escape(String(p.id||''))}"]`) || [...body.querySelectorAll('tr')].find(tr=>tr.innerHTML.includes(`TT-${String(p.match_id).padStart(6,'0')}`));
      const img=row?.querySelector('.paymentProofThumb'); const links=row?.querySelectorAll('a[href]');
      if(img)img.src=url; if(links)links.forEach(a=>a.href=url);
    }catch(err){console.warn('Không tạo được signed URL ảnh thanh toán:',err);}
  }));
}

function resetAdminFilters(type){
  if(type==="shipment"){document.getElementById("adminShipmentSearch").value="";document.getElementById("adminShipmentStatus").value="";renderAdminShipments();}
  if(type==="trip"){document.getElementById("adminTripSearch").value="";document.getElementById("adminTripStatus").value="";renderAdminTrips();}
}

async function loadMatching(){await loadAllData();}

async function loadDashboard(){
  await loadAllData();
  const role=currentRole||await getCurrentRole();
  applyRoleUI(role);
  const myShipments=shipmentsCache.filter(s=>String(s.user_id)===String(currentUserId));
  const myTrips=tripsCache.filter(t=>String(t.user_id)===String(currentUserId));
  const myShipmentIds=new Set(myShipments.map(s=>String(s.id)));
  const myTripIds=new Set(myTrips.map(t=>String(t.id)));
  const myMatches=matchesCache.filter(m=>role==="owner"?myShipmentIds.has(String(m.shipment_id)):role==="carrier"?myTripIds.has(String(m.trip_id)):true);
  const pending=myShipments.filter(s=>s.status!=="Đã ghép").length;
  const done=myShipments.filter(s=>s.status==="Đã ghép").length;
  const connectedWeight=myMatches.reduce((a,m)=>a+Number(m.weight||0),0);
  const totalCapacity=myTrips.reduce((a,t)=>a+Number(t.capacity||0),0);
  const totalUsed=myTrips.reduce((a,t)=>a+Number(t.loaded||0)+Number(t.matched_weight||0),0);
  const remaining=Math.max(0,totalCapacity-totalUsed);
  const util=totalCapacity?Math.min(100,totalUsed/totalCapacity*100):0;

  document.getElementById("dashPending").textContent=role==="carrier"?myTrips.filter(t=>t.status!=="Đã ghép").length:pending;
  document.getElementById("dashDone").textContent=role==="carrier"?myMatches.length:done;
  document.getElementById("dashTrips").textContent=myTrips.length;
  document.getElementById("dashWeight").textContent=fmt(connectedWeight)+" tấn";
  document.getElementById("dashUtil").textContent=Math.round(util)+"%";
  document.getElementById("dashUtilCircle").style.background=`conic-gradient(var(--green) ${util}%,#e9edf2 0)`;
  document.getElementById("dashCapacityText").textContent=fmt(remaining)+" tấn còn trống";

  const owner=role==="owner", carrier=role==="carrier";
  document.getElementById("dashboardTitle").textContent=owner?"📦 Quản lý đơn hàng của tôi":carrier?"🚛 Quản lý chuyến xe của tôi":"📊 Quản lý của tôi";
  document.getElementById("dashboardSubtitle").textContent=owner?"Chỉ hiển thị đơn hàng và các kết nối thuộc tài khoản của bạn.":carrier?"Chỉ hiển thị chuyến xe và các kết nối thuộc tài khoản của bạn.":"Vui lòng đăng nhập bằng tài khoản phù hợp.";
  document.getElementById("dashPendingLabel").textContent=owner?"Đơn đang chờ":"Chuyến đang chờ";
  document.getElementById("dashDoneLabel").textContent=owner?"Đơn đã ghép":"Kết nối đã xác nhận";
  document.getElementById("dashTripsLabel").textContent="Chuyến xe của tôi";
  document.getElementById("dashWeightLabel").textContent="Khối lượng đã kết nối";
  document.getElementById("dashboardShipmentsCard").style.display=owner?"":"none";
  document.getElementById("dashboardTripsCard").style.display=carrier?"":"none";
  document.getElementById("dashboardMatchesCard").style.display=myMatches.length?"":"none";
  document.getElementById("dashCardTrips").style.display=carrier?"":"none";
  document.getElementById("dashboardHistoryCard").style.display=(owner||carrier)?"":"none";
  document.getElementById("dashboardReviewsCard").style.display=(owner||carrier)?"":"none";
  document.getElementById("dashboardDeliveryCard").style.display=(owner||carrier)?"":"none";
  document.getElementById("dashboardChatCard").style.display=(owner||carrier)?"":"none";
  document.getElementById("dashboardPaymentCard").style.display=(owner||carrier)?"":"none";
  document.querySelector('.dashboardCards')?.classList.toggle('role-owner',owner);
  document.querySelector('.dashboardCards')?.classList.toggle('role-carrier',carrier);
  document.getElementById("dashboardNotificationsCard").style.display=(owner||carrier)?"":"none";
  document.getElementById("dashboardActionCard").style.display=(owner||carrier)?"":"none";

  /* Nội dung "Việc cần làm" do safeRender() vẽ (có đếm số đơn/chuyến). Chỉ dùng bản này khi safeRender chưa nạp,
     tránh hai nơi ghi đè chữ qua lại. */
  { const _t=document.getElementById("dashboardActionTitle"); if(_t) _t.textContent="Việc cần làm của tôi"; }
  if(!window.mlSafeRenderDashboard){
  const actionList=document.getElementById("dashboardActionList");
  const actionBtn=document.getElementById("dashboardActionBtn");
  if(owner){
    document.getElementById("dashboardActionTitle").textContent="Việc cần làm của tôi";
    document.getElementById("dashboardActionText").textContent=pending?`Bạn có ${pending} đơn đang chờ tìm chuyến xe phù hợp.`:"Hiện không có đơn đang chờ.";
    actionBtn.textContent="🔎 Tìm xe phù hợp"; actionBtn.onclick=()=>go("matching");
    actionList.innerHTML=pending?'<div>📦 Có đơn đang chờ ghép. Hãy vào <b>Tìm phù hợp</b> để xem các chuyến xe còn tải.</div>':'<div>✅ Các đơn hiện tại đã được xử lý hoặc chưa có đơn mới.</div>';
  }else if(carrier){
    const openTrips=myTrips.filter(t=>Math.max(0,Number(t.capacity||0)-Number(t.loaded||0)-Number(t.matched_weight||0))>0).length;
    document.getElementById("dashboardActionTitle").textContent="Việc cần làm của tôi";
    document.getElementById("dashboardActionText").textContent=openTrips?`Có ${openTrips} chuyến còn tải trống để tìm đơn hàng.`:"Chưa có chuyến còn tải trống.";
    actionBtn.textContent="🔎 Tìm đơn phù hợp"; actionBtn.onclick=()=>go("matching");
    actionList.innerHTML=openTrips?'<div>🚛 Chọn chuyến xe trong <b>Tìm phù hợp</b> để xem đơn hàng phù hợp và xếp phương án ghép.</div>':'<div>💡 Đăng thêm chuyến xe hoặc cập nhật tải trọng để tiếp tục tìm hàng.</div>';
  }else{
    actionList.innerHTML='<div>Vui lòng đăng nhập bằng tài khoản Chủ hàng hoặc Nhà vận tải để sử dụng quản lý.</div>';
  }
  }
  // Dashboard ưu tiên hiển thị phần chính. Các khối phụ chỉ dựng nội dung khi người dùng mở.
  renderDashboardTable();
  updateNotificationCount();
  if(window.__mlPrepareDashboardCompact) window.__mlPrepareDashboardCompact();
}

function toggleDashboardOrder(detailId,item){
  const detail=document.getElementById(detailId); if(!detail)return;
  const btn=item?.querySelector('.orderExpandBtn');
  const open=item?.classList.toggle('open')||false;
  detail.hidden=!open;
  if(btn){btn.setAttribute('aria-expanded',open?'true':'false');btn.textContent=open?'⌃ Thu gọn':'⌄ Xem chi tiết';}
}

function renderDashboardTable(){
  const myShipments=shipmentsCache.filter(s=>String(s.user_id)===String(currentUserId));
  const myTrips=tripsCache.filter(t=>String(t.user_id)===String(currentUserId));
  const myShipmentIds=new Set(myShipments.map(s=>String(s.id)));
  const myTripIds=new Set(myTrips.map(t=>String(t.id)));
  const myMatches=matchesCache.filter(m=>currentRole==="owner"?myShipmentIds.has(String(m.shipment_id)):currentRole==="carrier"?myTripIds.has(String(m.trip_id)):true);
  const body=document.getElementById("dashboardShipments");
  if(body){
    body.innerHTML=myShipments.length?myShipments.slice(0,50).map(x=>{
      const id=String(x.id);
      const code=esc(x.order_code||("DH-"+id.slice(0,6).toUpperCase()));
      const route=esc(routeText(x.origin,x.destination,x.origin_ward,x.destination_ward));
      const status=x.status||"Đang chờ";
      const safeId=id.replace(/[^a-zA-Z0-9_-]/g,'');
      const detailId="orderDetail_"+safeId;
      return `<div class="dashboardOrderItem" data-order-id="${esc(id)}">
        <div class="dashboardOrderMain" onclick="toggleDashboardOrder('${esc(detailId)}',this.parentElement)">
          <div class="dashboardOrderIdentity"><span class="orderIcon">📦</span><div><b>${code}</b><span>${route}</span></div></div>
          <div class="dashboardOrderStatus"><span class="orderStatusDot ${status==='Hoàn tất'||status==='Đã giao'?'done':''}"></span><span>${esc(status)}</span></div>
          <button type="button" class="orderExpandBtn" aria-expanded="false" onclick="event.stopPropagation();toggleDashboardOrder('${esc(detailId)}',this.parentElement)">⌄ Xem chi tiết</button>
        </div>
        <div id="${detailId}" class="dashboardOrderDetail" hidden>
          <div class="dashboardOrderDetailGrid">
            <div><small>Khối lượng</small><b>${fmt(x.weight)} tấn</b></div>
            <div><small>Xếp hàng</small><b>${esc(shipmentLoadingLabel(x))}</b></div>
            <div><small>Chi phí đã chốt</small><b>${x.agreed_cost!=null?fmtMoney(x.agreed_cost)+' đ':'—'}</b></div>
            <div><small>Ngày</small><b>${esc(x.departure_date||"—")}</b></div>
            <div><small>Trạng thái</small><select class="statusBtn compactStatus" onchange="updateShipmentStatus('${esc(id)}',this.value)">${shipmentStatusOptions(status)}</select></div>
            <div class="orderDetailAction" style="display:flex;gap:7px;flex-wrap:wrap"><button class="btn ghost" type="button" onclick="openEditShipment('${esc(id)}')">✏️ Sửa đơn</button><button class="btn danger" type="button" onclick="deleteMyShipment('${esc(id)}')">🗑 Xóa</button></div>
          </div>
        </div>
      </div>`;
    }).join(""): '<div class="dashboardEmptyCompact">Bạn chưa đăng đơn hàng nào.</div>';
  }
    const tripBody=document.getElementById("dashboardTripsTable");
  if(tripBody){
    tripBody.innerHTML=myTrips.length?myTrips.slice(0,50).map(t=>{const used=Number(t.loaded||0)+Number(t.matched_weight||0);const remain=Math.max(0,Number(t.capacity||0)-used);return `<tr><td><b>${esc(t.trip_code||("CX-"+String(t.id).slice(0,6).toUpperCase()))}</b></td><td>${routeText(t.origin,t.destination,t.origin_ward,t.destination_ward)}</td><td>${esc(t.vehicle_type||"Xe")}<br><span class="small">${esc(t.vehicle_plate||t.plate_number||"—")}</span></td><td>${esc(t.current_location||"—")}</td><td>${fmt(t.capacity)} tấn</td><td>${fmt(used)} tấn</td><td><b>${fmt(remain)} tấn</b></td><td><select class="statusBtn" onchange="updateTripStatus('${esc(String(t.id))}',this.value)">${tripStatusOptions(t.status||"Đang chờ")}</select></td><td><div style="display:flex;gap:6px;flex-wrap:wrap"><button class="btn ghost" onclick="openEditTrip('${esc(String(t.id))}')">✏️ Sửa</button><button class="btn danger" onclick="deleteMyTrip('${esc(String(t.id))}')">🗑 Xóa</button></div></td></tr>`}).join(""):'<tr><td colspan="9" class="muted">Bạn chưa đăng chuyến xe nào.</td></tr>';
  }
  const matchBody=document.getElementById("dashboardMatchesTable");
  if(matchBody){
    matchBody.innerHTML=myMatches.slice(0,50).map(m=>{const s=shipmentsCache.find(x=>String(x.id)===String(m.shipment_id));const t=tripsCache.find(x=>String(x.id)===String(m.trip_id));return `<tr><td>${esc(s?.order_code||String(m.shipment_id||"—").slice(0,8))}</td><td>${esc(t?.trip_code||String(m.trip_id||"—").slice(0,8))}</td><td>${fmt(m.weight)} tấn</td><td><span class="badge">${esc(m.status||"Đã xác nhận")}</span></td><td><button class="btn danger" onclick="deleteMyMatch('${esc(String(m.id))}')">${m.status==='Đã xác nhận'?'🚫 Hủy':'🗑 Xóa'}</button></td></tr>`}).join("")||'<tr><td colspan="5" class="muted">Chưa có kết nối.</td></tr>';
  }
}


function renderHomeRecent(){
  const orders=document.getElementById("homeRecentOrders");
  if(!orders) return;
  const rows=(shipmentsCache||[]).filter(x=>!currentUserId || String(x.user_id)===String(currentUserId)).slice(0,4);
  orders.innerHTML=rows.length ? rows.map(x=>`<div class="noticeItem"><span class="nDot ${x.status==="Đã giao"||x.status==="Hoàn tất"?"green":"blue"}"></span><div style="flex:1"><b>${esc(x.order_code||"Đơn hàng")}</b><small>${esc(routeText(x.origin,x.destination,x.origin_ward,x.destination_ward))} · ${fmt(x.weight)} tấn · ${esc(x.status||"Đang chờ")}</small></div><span class="noticeArrow">›</span></div>`).join("") : '<div class="muted" style="padding:14px">Chưa có đơn hàng để hiển thị.</div>';
  const acts=document.getElementById("homeActivities");
  if(acts){
    const items=(shipmentsCache||[]).slice(0,4).map(x=>({text:`Đơn ${x.order_code||"mới"} · ${x.status||"Đang chờ"}`,time:x.updated_at||x.created_at}));
    acts.innerHTML=items.length?items.map((a,i)=>`<div class="activityItem"><span class="nDot ${i%2?"green":"blue"}"></span><div><b>${esc(a.text)}</b><small>${a.time?new Date(a.time).toLocaleString("vi-VN"):"Mới cập nhật"}</small></div></div>`).join(""):'<div class="muted" style="padding:14px">Chưa có hoạt động gần đây.</div>';
  }
}
function updateHomeStats(){
  // Trang chủ dùng số liệu thật từ database thay cho số liệu mẫu.
  renderHomeRecent();
  const stats=document.querySelectorAll("#home .stats .stat strong");
  if(stats.length>=4){
    stats[0].textContent=tripsCache.length+"+";
    stats[1].textContent=shipmentsCache.length;
    const connected=shipmentsCache.filter(x=>x.status==="Đã ghép").reduce((a,x)=>a+Number(x.weight||0),0);
    stats[2].textContent=fmt(connected)+" tấn";
    const cap=tripsCache.reduce((a,x)=>a+Number(x.capacity||0),0);
    const used=tripsCache.reduce((a,x)=>a+Number(x.loaded||0)+Number(x.matched_weight||0),0);
    stats[3].textContent=(cap?Math.round(used/cap*100):0)+"%";
  }
}

let vehicleLocationPoller=null;
let vehicleLocationLoading=false;
async function refreshCurrentTripLocation(){
  if(vehicleLocationLoading || !currentTrip?.id || document.visibilityState==='hidden') return;
  if(!document.getElementById('detail')?.classList.contains('active')) return;
  const active=['Đang vận chuyển','Đang chờ'].includes(currentTrip.status||'Đang chờ');
  if(!active) return;
  vehicleLocationLoading=true;
  try{
    // Chỉ lấy vị trí của chuyến đang xem thay vì tải lại toàn bộ 8 bảng dữ liệu.
    const {data,error}=await db.from('bm_trips')
      .select('id,current_lat,current_lng,location_updated_at,status')
      .eq('id',currentTrip.id).maybeSingle();
    if(!error && data){
      Object.assign(currentTrip,data);
      const cached=tripsCache.find(x=>String(x.id)===String(data.id));
      if(cached) Object.assign(cached,data);
      renderDetailMap(currentTrip).catch(()=>{});
    }
  }catch(e){}
  finally{vehicleLocationLoading=false;}
}
function startVehicleLocationPolling(){
  clearInterval(vehicleLocationPoller);
  vehicleLocationPoller=setInterval(refreshCurrentTripLocation,30000);
}

function unlockNotificationAudio(){
  try{
    if(!notificationAudioContext) notificationAudioContext=new (window.AudioContext||window.webkitAudioContext)();
    if(notificationAudioContext.state==='suspended') notificationAudioContext.resume();
    soundInitialized=true;
  }catch{}
}
function playNotificationSound(kind='message'){
  if(!soundInitialized)return;
  try{
    if(!notificationAudioContext)unlockNotificationAudio();
    const ctx=notificationAudioContext; if(!ctx)return;
    const osc=ctx.createOscillator(),gain=ctx.createGain();
    osc.type='sine'; osc.frequency.value=kind==='payment'?880:kind==='match'?660:740;
    gain.gain.setValueAtTime(0.0001,ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.055,ctx.currentTime+0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001,ctx.currentTime+0.28);
    osc.connect(gain);gain.connect(ctx.destination);osc.start();osc.stop(ctx.currentTime+0.3);
  }catch{}
}
document.addEventListener('pointerdown',unlockNotificationAudio,{once:false,passive:true});

function startRealtime(){
  // Performance: chỉ realtime các dữ liệu lõi. Chat/thanh toán/theo dõi được tải khi mở đúng màn hình.
  realtimeChannels.forEach(ch=>{try{db.removeChannel(ch)}catch{}}); realtimeChannels=[];
  const core=["bm_shipments","bm_trips","bm_matches","bm_notifications"];
  core.forEach(table=>{
    try{
      const ch=db.channel('bm-live-core-'+table)
        .on('postgres_changes',{event:'*',schema:'public',table},()=>{scheduleDataRefresh(table==='bm_notifications'?250:900);})
        .subscribe();
      realtimeChannels.push(ch);
    }catch(err){console.warn('Realtime chưa khả dụng:',err.message||err);}
  });
}
db.auth.onAuthStateChange(()=>setTimeout(()=>{updateAccountUI();loadAllData();startRealtime();},0));
updateAccountUI();
syncShipmentVehicleFields(); syncTripVehicleFields(); calcCapacity(); if(typeof initAddressAutocomplete==='function')initAddressAutocomplete();
loadAllData();
startRealtime();
initLocationSelects();
// TP.HCM là điểm xuất phát cố định cho cả Chủ hàng và Chủ xe.
(function forceFixedHCMOrigin(){
  ["tOriginCity","sOriginCity"].forEach(id=>{
    const el=document.getElementById(id);
    if(!el)return;
    el.innerHTML='<option value="TP. Hồ Chí Minh" selected>TP. Hồ Chí Minh</option>';
    el.value="TP. Hồ Chí Minh";
    el.disabled=true;
    el.removeAttribute("required");
  });
  setTimeout(()=>{
    updateWards("tOriginCity","tOriginWard");
    updateWards("sOriginCity","sOriginWard");
    syncTripDestinationCities();
    syncOwnerDestinationCities();
  },0);
})();
updateTripEstimatedCost();
calcCapacity();
startVehicleLocationPolling();
initChatInput();

function toggleMobileMenu(){
  const menu=document.querySelector('.navlinks');
  const btn=document.getElementById('mobileMenuBtn');
  if(!menu||!btn)return;
  const open=menu.classList.toggle('mobileOpen');
  btn.setAttribute('aria-expanded',open?'true':'false');
  btn.textContent=open?'×':'☰';
}
document.addEventListener('click',function(e){
  const menu=document.querySelector('.navlinks');
  const btn=document.getElementById('mobileMenuBtn');
  if(!menu||!btn||!menu.classList.contains('mobileOpen'))return;
  if(!menu.contains(e.target)&&!btn.contains(e.target)){
    menu.classList.remove('mobileOpen');btn.setAttribute('aria-expanded','false');btn.textContent='☰';
  }
  if(e.target.closest('.navlinks button')){
    setTimeout(()=>{menu.classList.remove('mobileOpen');btn.setAttribute('aria-expanded','false');btn.textContent='☰';},80);
  }
});
window.addEventListener('resize',function(){
  if(window.innerWidth>600){const m=document.querySelector('.navlinks'),b=document.getElementById('mobileMenuBtn');if(m)m.classList.remove('mobileOpen');if(b){b.setAttribute('aria-expanded','false');b.textContent='☰';}}
});
// Numeric fields: dùng 1 listener chung thay vì MutationObserver toàn trang để nhẹ hơn.
(function(){
  document.addEventListener('input',function(e){
    const el=e.target;
    if(el && el.matches && el.matches('input[inputmode="numeric"]') && !el.classList.contains('ml-date-display')){
      const pos=el.selectionStart;
      el.value=el.value.replace(/\D/g,'');
      try{el.setSelectionRange(Math.min(pos||0,el.value.length),Math.min(pos||0,el.value.length));}catch(_){}
    }
  },{passive:true});
})();

(function(){
  function setPostingDateLimits(){
    if(typeof setFutureDateLimits==='function') setFutureDateLimits();
  }
  document.addEventListener('DOMContentLoaded',()=>{setPostingDateLimits(); setTimeout(setPostingDateLimits,500);});
  window.addEventListener('load',setPostingDateLimits);
  // Đã có polling 20 giây ở bộ quản lý dữ liệu; không tạo thêm vòng refresh trùng.
})();

// Đóng mọi cửa sổ nổi bằng phím ESC để giao diện dùng như một website hoàn chỉnh.
document.addEventListener('keydown',function(e){
  if(e.key!=='Escape') return;
  const visible=[...document.querySelectorAll('.modal.show')];
  const top=visible[visible.length-1];
  if(!top) return;
  if(top.id==='accountModal') closeAccount();
  else if(top.id==='forgotPasswordModal') closeForgotPassword();
  else if(top.id==='paymentModal') closePaymentModal();
  else if(top.id==='editModal') closeEditModal();
  else if(top.id==='ratingModal') closeRatingModal();
  else { top.classList.remove('show'); syncModalBodyLock(); }
});

// School MVP framing: avoid presenting demo estimates as binding commercial quotes.
document.addEventListener('DOMContentLoaded',()=>{
  const schoolNotice=document.getElementById('schoolMvpNotice');
  if(schoolNotice){
    clearTimeout(window.__schoolMvpNoticeTimer);
    window.__schoolMvpNoticeTimer=setTimeout(()=>{
      if(schoolNotice && schoolNotice.isConnected) schoolNotice.remove();
    },5000);
  }
  document.querySelectorAll('input,select,textarea').forEach(el=>{
    const t=(el.placeholder||el.value||'').toLowerCase();
    if(t.includes('gps')||t.includes('thanh toán thật')) el.title='Chức năng này thuộc giai đoạn triển khai thực tế';
  });
});