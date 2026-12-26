/* ===== v13: (2) Khiếu nại kèm bằng chứng · (3) Khóa đổi trạng thái tùy ý · (4) GPS tự cập nhật ===== */
(function(){
'use strict';
var $=function(id){return document.getElementById(id);};
var E=function(s){return (typeof esc==='function')?esc(s):String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});};

/* ---------- Bước 2: Khiếu nại (Điều 40–41) ---------- */
var CP_REASONS=[['damage','Hàng hư hỏng / thất lạc'],['delay','Giao trễ so với thỏa thuận'],['fee','Phát sinh phí không đúng thỏa thuận'],['noshow','Bên kia không đến / không nhận hàng'],['conduct','Thái độ, hành vi không phù hợp'],['other','Vấn đề khác']];
function myMatch(id){
  var m=matchesCache.find(function(x){return String(x.id)===String(id);}); if(!m)return null;
  var s=shipmentsCache.find(function(x){return String(x.id)===String(m.shipment_id);}), t=tripsCache.find(function(x){return String(x.id)===String(m.trip_id);});
  var isO=currentRole==='owner'&&s&&String(s.user_id)===String(currentUserId), isC=currentRole==='carrier'&&t&&String(t.user_id)===String(currentUserId);
  return (isO||isC)?{m:m,s:s,t:t,role:isO?'owner':'carrier'}:null;
}
var origCancelBtn=window.mlCancelBtnHtml;
window.mlCancelBtnHtml=function(m){
  var h=origCancelBtn?origCancelBtn(m):'';
  if(h.indexOf('openCancelDeal')>=0) return h; /* còn được hủy thường -> chưa cần khiếu nại */
  return h+'<div style="margin-top:10px"><button class="btn ghost" type="button" onclick="openComplaint(\''+E(String(m.id))+'\')">⚠️ Gửi khiếu nại</button></div>';
};
var RETURN_MARK='[YÊU CẦU TRẢ HÀNG]';
function returnBlock(c){
  var sh=c.s||{}, isOwner=c.role==='owner';
  var addr=isOwner?[sh.origin_address,sh.origin_ward,sh.origin].filter(Boolean).join(', '):'';
  var phone=isOwner?(sh.contact_phone||''):'';
  return '<div style="margin-top:14px;padding:12px;border:1px solid #fedf89;border-radius:12px;background:#fffcf5">'
   +'<label style="display:flex;gap:8px;align-items:center;margin:0;cursor:pointer"><input type="checkbox" id="mlCpRet" style="width:auto"> <b>📦 Yêu cầu trả hàng</b></label>'
   +'<div class="muted small" style="margin-top:4px">'+(isOwner?'Đề nghị nhà vận tải trả lại hàng cho bạn (hàng sai, hư hỏng, không đúng thỏa thuận...).':'Đề nghị chủ hàng nhận lại hàng (không giao được, người nhận từ chối, hàng không đúng khai báo...).')+'</div>'
   +'<div id="mlCpRetBox" style="display:none">'
   +'<label>Phạm vi trả hàng *</label><select id="mlCpRetScope"><option value="Toàn bộ lô hàng">Toàn bộ lô hàng</option><option value="Một phần lô hàng">Một phần lô hàng (ghi rõ trong mô tả)</option></select>'
   +'<label>Địa điểm nhận lại hàng *</label><input id="mlCpRetAddr" type="text" placeholder="Số nhà, đường, phường/xã, tỉnh/thành" value="'+E(addr)+'" style="width:100%;box-sizing:border-box">'
   +'<label>SĐT người nhận lại hàng *</label><input id="mlCpRetPhone" type="tel" placeholder="Ví dụ: 0901234567" value="'+E(phone)+'" style="width:100%;box-sizing:border-box">'
   +'<label>Thời gian mong muốn <span class="muted" style="font-weight:400">(không bắt buộc)</span></label><input id="mlCpRetTime" type="text" placeholder="Ví dụ: sáng mai, trước 17h ngày 05/10" style="width:100%;box-sizing:border-box">'
   +'<div class="mlCxFee" style="margin-top:10px">Chi phí vận chuyển trả hàng do <b>bên có lỗi</b> chịu, theo Hợp đồng và kết quả xử lý của Admin. Hàng đang tranh chấp nên được giữ nguyên hiện trạng, chụp ảnh trước khi trả.</div>'
   +'</div></div>';
}
window.openComplaint=async function(matchId){
  var c=myMatch(matchId); if(!c){alert('Không tìm thấy kết nối hoặc bạn không có quyền khiếu nại.');return;}
  var old=$('mlCpOv'); if(old)old.remove();
  var ov=document.createElement('div'); ov.className='mlCxOv'; ov.id='mlCpOv';
  ov.innerHTML='<div class="mlCxBox"><h3>⚠️ Gửi khiếu nại</h3><div class="muted small">'+E((c.s&&c.s.order_code)||'Đơn')+' ↔ '+E((c.t&&c.t.trip_code)||'Chuyến')+' · Điều 40–41 Chính sách</div>'
   +'<label>Nội dung khiếu nại *</label><select id="mlCpReason">'+CP_REASONS.map(function(r){return '<option value="'+r[0]+'">'+E(r[1])+'</option>';}).join('')+'</select>'
   +'<label>Mô tả sự việc * <span class="muted" style="font-weight:400">(tối thiểu 20 ký tự)</span></label><textarea id="mlCpDesc" rows="4" placeholder="Nêu rõ thời điểm, địa điểm, thiệt hại và đề nghị xử lý..."></textarea>'
   +returnBlock(c)
   +'<label>Bằng chứng (ảnh, tối đa 5 ảnh, mỗi ảnh ≤ 8MB)</label><input id="mlCpFiles" type="file" accept="image/*" multiple><div class="mlCpFiles" id="mlCpFileInfo">Chưa chọn ảnh. Nên đính kèm ảnh hàng, biên nhận hoặc ảnh chụp tin nhắn.</div>'
   +'<div class="mlCxAct"><button class="btn ghost" type="button" id="mlCpClose">Đóng</button><button class="btn primary" type="button" id="mlCpOk">Gửi khiếu nại</button></div>'
   +'<div class="mlCpHist" id="mlCpHist"></div></div>';
  document.body.appendChild(ov);
  $('mlCpClose').onclick=function(){ov.remove();};
  ov.addEventListener('click',function(e){if(e.target===ov)ov.remove();});
  $('mlCpFiles').onchange=function(){var n=this.files.length;$('mlCpFileInfo').textContent=n?('Đã chọn '+n+' ảnh.'):'Chưa chọn ảnh.';};
  $('mlCpRet').onchange=function(){$('mlCpRetBox').style.display=this.checked?'':'none';};
  $('mlCpOk').onclick=function(){submitComplaint(c,ov);};
  try{
    var r=await db.from('bm_complaints').select('reason,status,created_at,admin_note,description').eq('match_id',Number(matchId)).eq('reporter_id',currentUserId).order('created_at',{ascending:false});
    if(!r.error&&r.data&&r.data.length&&$('mlCpHist')){
      $('mlCpHist').innerHTML='<b>Khiếu nại đã gửi</b>'+r.data.map(function(x){var lb=(CP_REASONS.find(function(k){return k[0]===x.reason;})||[0,x.reason])[1];
        return '<div>'+new Date(x.created_at).toLocaleString('vi-VN')+' · '+E(lb)+(String(x.description||'').indexOf(RETURN_MARK)===0?' · 📦 Trả hàng':'')+' · <b>'+E(x.status||'Chờ xử lý')+'</b>'+(x.admin_note?'<br><span class="muted">Admin: '+E(x.admin_note)+'</span>':'')+'</div>';}).join('');
    }
  }catch(e){}
};
async function submitComplaint(c,ov){
  var reason=$('mlCpReason').value, desc=$('mlCpDesc').value.trim(), files=Array.prototype.slice.call($('mlCpFiles').files||[]);
  if(desc.length<20){alert('Vui lòng mô tả sự việc (ít nhất 20 ký tự) để Admin có thể xem xét.');return;}
  var wantReturn=!!($('mlCpRet')&&$('mlCpRet').checked);
  if(wantReturn){
    var ra=($('mlCpRetAddr').value||'').trim(), rp=($('mlCpRetPhone').value||'').trim(), rt=($('mlCpRetTime').value||'').trim(), rs=$('mlCpRetScope').value;
    if(ra.length<8){alert('Vui lòng nhập địa điểm nhận lại hàng (đầy đủ số nhà/đường/phường/tỉnh).');return;}
    if(rp.replace(/\D/g,'').length<9){alert('Vui lòng nhập số điện thoại hợp lệ của người nhận lại hàng.');return;}
    desc=RETURN_MARK+'\nPhạm vi: '+rs+'\nĐịa điểm nhận lại: '+ra+'\nSĐT liên hệ: '+rp+(rt?'\nThời gian mong muốn: '+rt:'')+'\n\n'+desc;
  }
  if(files.length>5){alert('Tối đa 5 ảnh bằng chứng.');return;}
  for(var i=0;i<files.length;i++){if(!files[i].type||files[i].type.indexOf('image/')!==0){alert('Chỉ được tải file hình ảnh.');return;} if(files[i].size>8*1024*1024){alert('Mỗi ảnh tối đa 8MB.');return;}}
  var ok=$('mlCpOk'); ok.disabled=true; ok.textContent='Đang gửi...';
  var urls=[], paths=[];
  try{
    for(var j=0;j<files.length;j++){
      var ext=(files[j].name.split('.').pop()||'jpg').toLowerCase().replace(/[^a-z0-9]/g,'')||'jpg';
      var p=currentUserId+'/complaints/'+c.m.id+'/'+Date.now()+'-'+j+'.'+ext;
      var up=await db.storage.from('delivery-proofs').upload(p,files[j],{contentType:files[j].type||'image/jpeg',upsert:false});
      if(up.error)throw new Error('Không tải được ảnh '+(j+1)+': '+up.error.message);
      paths.push(p); urls.push(db.storage.from('delivery-proofs').getPublicUrl(p).data.publicUrl);
    }
    var ins=await db.from('bm_complaints').insert({match_id:Number(c.m.id),shipment_id:c.m.shipment_id!=null?Number(c.m.shipment_id):null,trip_id:c.m.trip_id!=null?Number(c.m.trip_id):null,reporter_id:currentUserId,reporter_role:c.role,reason:reason,description:desc,evidence_urls:urls,status:'Chờ xử lý'});
    if(ins.error){
      var hint=/relation|does not exist|schema cache/i.test(ins.error.message||'')?'\nBảng bm_complaints chưa có: hãy chạy file ml_complaints.sql trên Supabase.':'';
      throw new Error(ins.error.message+hint);
    }
    ov.remove();
    if(wantReturn){
      try{
        var other=c.role==='owner'?(c.t&&c.t.user_id):(c.s&&c.s.user_id), code=((c.s&&c.s.order_code)||'đơn hàng')+' ↔ '+((c.t&&c.t.trip_code)||'chuyến xe');
        if(typeof mlNotifyUser==='function')mlNotifyUser(other,'📦 Có yêu cầu trả hàng','Bên '+(c.role==='owner'?'chủ hàng':'nhà vận tải')+' đã gửi khiếu nại kèm yêu cầu trả hàng cho '+code+'. Admin sẽ xem xét và liên hệ hai bên.','return-req:'+c.m.id+':'+Date.now(),'complaint');
      }catch(e){}
    }
    alert('✅ Đã gửi khiếu nại'+(wantReturn?' kèm yêu cầu trả hàng':'')+(urls.length?' kèm '+urls.length+' ảnh bằng chứng':'')+'. Admin sẽ xem xét và phản hồi theo Điều 41.');
  }catch(err){
    if(paths.length){try{await db.storage.from('delivery-proofs').remove(paths);}catch(e){}}
    ok.disabled=false; ok.textContent='Gửi khiếu nại'; alert('❌ '+(err.message||err));
  }
}

/* ---------- Bước 3: Khóa đổi trạng thái đơn/chuyến tùy ý ---------- */
var SHIP_FLOW_ONLY=['Đã ghép','Đã nhận hàng','Đã giao','Hoàn tất'];
var TRIP_FLOW_ONLY=['Đang vận chuyển','Hoàn tất'];
function hasActiveMatch(kind,id){
  var key=kind==='shipment'?'shipment_id':'trip_id';
  return matchesCache.some(function(m){return String(m[key])===String(id)&&m.status==='Đã xác nhận';});
}
var LOCK_MSG='🔒 Trạng thái này chỉ thay đổi theo luồng giao nhận có ảnh bằng chứng (mục “Cập nhật trạng thái đơn hàng”), không đổi tay được.';
var origShip=window.updateShipmentStatus, origTrip=window.updateTripStatus;
window.updateShipmentStatus=async function(id,status){
  if(hasActiveMatch('shipment',id)||SHIP_FLOW_ONLY.indexOf(status)>=0){alert(LOCK_MSG);if(typeof renderDashboardTable==='function')renderDashboardTable();return;}
  return origShip(id,status);
};
window.updateTripStatus=async function(id,status){
  if(hasActiveMatch('trip',id)||TRIP_FLOW_ONLY.indexOf(status)>=0){alert(LOCK_MSG);if(typeof renderDashboardTable==='function')renderDashboardTable();return;}
  return origTrip(id,status);
};
function lockSelects(root){
  Array.prototype.forEach.call((root||document).querySelectorAll('select'),function(sel){
    var oc=sel.getAttribute('onchange')||'', m=oc.match(/update(Shipment|Trip)Status\('([^']+)'/), isEdit=sel.id==='eStatus';
    if(!m&&!isEdit)return;
    var kind=m?(m[1]==='Shipment'?'shipment':'trip'):(Array.prototype.some.call(sel.options,function(o){return o.text==='Đã nhận hàng';})?'shipment':'trip');
    var flowOnly=kind==='shipment'?SHIP_FLOW_ONLY:TRIP_FLOW_ONLY;
    if(m&&hasActiveMatch(kind,m[2])){sel.disabled=true;sel.title='Đã ghép: trạng thái đổi theo luồng giao nhận';return;}
    Array.prototype.forEach.call(sel.options,function(o){if(flowOnly.indexOf(o.value||o.text)>=0&&!o.selected)o.disabled=true;});
  });
}
if(typeof renderDashboardTable==='function'){
  var origRender=window.renderDashboardTable;
  window.renderDashboardTable=function(){var r=origRender.apply(this,arguments);try{lockSelects(document);}catch(e){}return r;};
}
(function watchEdit(){
  var modal=$('editModal'); if(!modal||modal.__mlV13)return; modal.__mlV13=true;
  new MutationObserver(function(){try{lockSelects(modal);}catch(e){}}).observe(modal,{childList:true,subtree:true});
})();

/* ---------- Bước 4: Vị trí xe tự cập nhật ---------- */
var AUTO={watchId:null,lastSent:0,lastLat:null,lastLng:null,tripId:null,denied:false};
function chip(text,warn){var el=$('mlGpsChip');if(!el){el=document.createElement('div');el.id='mlGpsChip';document.body.appendChild(el);}
  if(!text){el.style.display='none';return;} el.className=warn?'warn':''; el.textContent=text; el.style.display='block';}
function distM(a,b,c,d){var R=6371000,x=(c-a)*Math.PI/180,y=(d-b)*Math.PI/180,q=Math.sin(x/2)*Math.sin(x/2)+Math.cos(a*Math.PI/180)*Math.cos(c*Math.PI/180)*Math.sin(y/2)*Math.sin(y/2);return 2*R*Math.asin(Math.sqrt(q));}
function activeTrip(){
  if(typeof currentRole==='undefined'||currentRole!=='carrier'||!currentUserId)return null;
  return tripsCache.find(function(t){return String(t.user_id)===String(currentUserId)&&t.status==='Đang vận chuyển';})||null;
}
function stopAuto(msg,warn){
  if(AUTO.watchId!=null){try{navigator.geolocation.clearWatch(AUTO.watchId);}catch(e){} AUTO.watchId=null;}
  AUTO.tripId=null; chip(msg||'',warn);
}
async function pushPos(trip,pos){
  var now=Date.now(), la=pos.coords.latitude, lo=pos.coords.longitude;
  var moved=AUTO.lastLat==null?Infinity:distM(AUTO.lastLat,AUTO.lastLng,la,lo);
  if(now-AUTO.lastSent<60000)return;               /* tối đa 1 lần/phút */
  if(moved<50&&now-AUTO.lastSent<300000)return;    /* đứng yên: 5 phút/lần */
  AUTO.lastSent=now; AUTO.lastLat=la; AUTO.lastLng=lo;
  var iso=new Date().toISOString();
  var r=await db.from('bm_trips').update({current_lat:la,current_lng:lo,location_updated_at:iso}).eq('id',trip.id).eq('user_id',currentUserId);
  if(r.error){chip('📡 Chưa gửi được vị trí: '+r.error.message,true);return;}
  trip.current_lat=la;trip.current_lng=lo;trip.location_updated_at=iso;
  chip('📡 Đang tự cập nhật vị trí xe · '+new Date().toLocaleTimeString('vi-VN',{hour:'2-digit',minute:'2-digit'}));
}
function evaluateAuto(){
  var trip=activeTrip();
  if(!trip){if(AUTO.watchId!=null)stopAuto('');return;}
  if(AUTO.watchId!=null&&String(AUTO.tripId)===String(trip.id))return;
  if(AUTO.denied||!navigator.geolocation)return;
  var ok=false; try{ok=localStorage.getItem('ml_autoloc_ok')==='1';}catch(e){}
  if(!ok){
    if(!confirm('Chuyến '+(trip.trip_code||'')+' đang vận chuyển.\nCho phép MEKONG LOOP tự cập nhật vị trí xe để chủ hàng đã ghép theo dõi? (Chỉ gửi khi chuyến đang vận chuyển; cần giữ trang này mở.)')){AUTO.denied=true;return;}
    try{localStorage.setItem('ml_autoloc_ok','1');}catch(e){}
  }
  AUTO.tripId=trip.id; AUTO.lastSent=0; AUTO.lastLat=null;
  AUTO.watchId=navigator.geolocation.watchPosition(function(pos){var t=activeTrip();if(!t){stopAuto('');return;}pushPos(t,pos);},function(err){
    AUTO.denied=err&&err.code===1;
    stopAuto(err&&err.code===1?'📡 Chưa có quyền vị trí — hãy bật vị trí cho trang này':'📡 Không lấy được vị trí, sẽ thử lại',true);
    if(!AUTO.denied)setTimeout(evaluateAuto,30000);
  },{enableHighAccuracy:true,timeout:20000,maximumAge:15000});
  chip('📡 Đang tự cập nhật vị trí xe');
}
setInterval(evaluateAuto,30000);
document.addEventListener('visibilitychange',function(){if(!document.hidden)evaluateAuto();});
setTimeout(evaluateAuto,4000);

/* Chủ hàng: tự làm mới vị trí xe trên màn chi tiết (30 giây/lần) */
setInterval(async function(){
  try{
    if(document.hidden||typeof currentRole==='undefined'||currentRole!=='owner')return;
    var d=$('detail'); if(!d||!d.classList.contains('active')||typeof currentTrip==='undefined'||!currentTrip||typeof renderDetailMap!=='function')return;
    var r=await db.from('bm_trips').select('current_lat,current_lng,location_updated_at').eq('id',currentTrip.id).single();
    if(r.error||!r.data)return;
    if(r.data.location_updated_at&&r.data.location_updated_at!==currentTrip.location_updated_at){Object.assign(currentTrip,r.data);await renderDetailMap(currentTrip);}
  }catch(e){}
},30000);
})();


(function(){
'use strict';
if(window.__ML_REPAIR_STEP2)return; window.__ML_REPAIR_STEP2=true;
// BƯỚC 2: một luồng chọn đơn/chuyến duy nhất. Không cuộn trang tự động.
const role=()=>String(window.currentRole||'');
const cache=()=>Array.isArray(window.shipmentsCache)?window.shipmentsCache:[];
const trips=()=>Array.isArray(window.tripsCache)?window.tripsCache:[];
const ids=()=>Object.keys(window.selected&&typeof window.selected==='object'?window.selected:{}).map(String);
function syncOwner(){
  const arr=Array.isArray(window.ownerSelectedShipmentIds)?window.ownerSelectedShipmentIds.map(String):ids();
  window.ownerSelectedShipmentIds=[...new Set(arr.filter(Boolean))];
  window.mlMergeFlow=window.mlMergeFlow||{};
  window.mlMergeFlow.shipmentIds=window.ownerSelectedShipmentIds.slice();
  window.mlMergeFlow.tripId=window.currentTrip?.id||window.currentTripId||null;
}
function validSelection(){
  const list=ids().map(id=>cache().find(s=>String(s.id)===id)).filter(Boolean);
  if(!list.length){alert('Vui lòng chọn ít nhất một đơn hàng.');return null;}
  const full=list.some(s=>s.order_type==='Đơn hàng nguyên chuyến'||s.allow_merge===false);
  if(full&&list.length>1){alert('Đơn nguyên chuyến phải được chọn riêng, không ghép chung với đơn khác.');return null;}
  return list;
}
window.mlOwnerFinishSelection=function(){
  if(role()!=='owner')return;
  const list=validSelection(); if(!list)return;
  syncOwner();
  try{
    if(typeof window.renderOwnerMultiVehicles==='function')window.renderOwnerMultiVehicles();
    else if(typeof window.renderOwnerMultiVehicles==='undefined'&&typeof window.renderOwnerMultiVehiclesSafe==='function')window.renderOwnerMultiVehiclesSafe();
    const c=document.getElementById('suitableVehiclesCard');
    if(c)c.style.display='block';
    const count=document.getElementById('vehicleResultCount');
    if(count)count.textContent='Bước 2/3 · Chọn xe phù hợp cho '+list.length+' đơn · Tổng '+list.reduce((a,s)=>a+Number(s.weight||0),0)+' tấn';
  }catch(e){console.error('[ML step2 owner finish]',e);alert('Không thể mở bước chọn xe. Vui lòng thử lại.');}
};
window.mlFinalFinishOwnerSelection=window.mlOwnerFinishSelection;
window.mlCarrierFinishSelection=function(){
  if(role()!=='carrier')return;
  const list=validSelection(); if(!list)return;
  const trip=window.currentTrip;
  if(!trip){alert('Chưa có chuyến xe. Vui lòng chọn chuyến xe trước.');return;}
  const total=list.reduce((a,s)=>a+Number(s.weight||0),0);
  let remain=0;
  try{remain=typeof window.tripAvailableCapacity==='function'?Number(window.tripAvailableCapacity(trip)||0):Math.max(0,Number(trip.capacity||0)-Number(trip.loaded||0)-Number(trip.matched_weight||0));}catch(e){remain=Math.max(0,Number(trip.capacity||0)-Number(trip.loaded||0)-Number(trip.matched_weight||0));}
  if(total>remain+1e-9){alert('Tổng khối lượng đã chọn vượt công suất còn trống của chuyến xe.');return;}
  for(const s of list){
    try{const c=typeof window.getShipmentCompatibility==='function'?window.getShipmentCompatibility(s,trip):{ok:true};if(!c?.ok){alert('Đơn '+(s.order_code||s.id)+' chưa đủ điều kiện: '+(c.reason||'Không phù hợp')+'.');return;}}catch(e){console.warn('[ML step2 compatibility]',e);}
  }
  syncOwner();
  try{
    if(typeof window.showSelectedDetail==='function')window.showSelectedDetail();
    else {window.go?.('detail');}
  }catch(e){console.error('[ML step2 carrier finish]',e);alert('Không thể mở bước xác nhận ghép. Vui lòng thử lại.');}
};
window.mlFinalCarrierFinish=window.mlCarrierFinishSelection;
// Chủ xe bấm Xong ở mọi phiên bản nút đều đi qua một handler cuối.
document.addEventListener('click',function(e){
  const b=e.target?.closest?.('#mlCarrierOrderPicker .ml-v8-next,#suitableOrdersCard .ml-v8-next,#mlCarrierFinalCard button.btn.primary');
  if(b&&role()==='carrier'){e.preventDefault();e.stopImmediatePropagation();window.mlCarrierFinishSelection();}
},true);
})();


(function(){
'use strict';
if(window.__ML_REPAIR_STEP3)return; window.__ML_REPAIR_STEP3=true;
// BƯỚC 3: gửi yêu cầu ghép + khóa đơn. Nếu không đọc được trạng thái backend thì fail-closed.
const S=v=>String(v==null?'':v);
const role=()=>S(window.currentRole||'');
const uid=()=>S(window.currentUserId||'');
const arr=()=>Array.isArray(window.shipmentsCache)?window.shipmentsCache:[];
const trip=()=>window.currentTrip||null;
const selectedIds=()=>Object.keys(window.selected&&typeof window.selected==='object'?window.selected:{}).map(S).filter(Boolean);
const active=['Đề nghị','Chờ nhà xe xác nhận','Chờ chủ hàng xác nhận','Đã xác nhận'];
function groupId(){try{return 'MLG-'+crypto.randomUUID();}catch(e){return 'MLG-'+Date.now()+'-'+Math.random().toString(36).slice(2,9);}}
function lockKey(id){return 'ml-merge-lock:'+S(id);}
function localLocked(id){try{const x=JSON.parse(localStorage.getItem(lockKey(id))||'null');return x&&x.until>Date.now();}catch(e){return false;}}
function setLocal(ids,gid){try{ids.forEach(id=>localStorage.setItem(lockKey(id),JSON.stringify({groupId:gid,until:Date.now()+120000})));}catch(e){}}
function clearLocal(ids){try{ids.forEach(id=>localStorage.removeItem(lockKey(id)));}catch(e){}}
async function readExisting(ids){
  const r=await db.from('bm_matches').select('id,shipment_id,trip_id,status,merge_group_id,created_at,matched_by,agreed_cost').in('shipment_id',ids).in('status',active).order('created_at',{ascending:true});
  if(r.error)throw r.error; return r.data||[];
}
window.mlCheckMergeLock=async function(ids){
  ids=(ids||[]).map(S).filter(Boolean);
  if(ids.some(localLocked))return {ok:false,reason:'Một đơn vừa được giữ trên thiết bị này. Vui lòng chờ hệ thống đồng bộ.'};
  try{const rows=await readExisting(ids);if(rows.length)return {ok:false,rows,reason:'Có đơn đang được yêu cầu/xác nhận ghép trên hệ thống.'};return {ok:true,rows:[]};}
  catch(e){return {ok:false,error:e,reason:'Không thể kiểm tra trạng thái khóa đơn. Hệ thống không gửi yêu cầu để tránh trùng đơn.'};}
};
window.confirmMatch=async function(){
  if(window.__mlConfirmBusy){alert('Đang gửi yêu cầu, vui lòng chờ hệ thống xử lý xong.');return;}
  window.__mlConfirmBusy=true;
  const ids=selectedIds(); const t=trip();
  try{
    if(!ids.length){alert('Vui lòng chọn ít nhất một đơn hàng.');return;}
    if(!t){alert('Chưa có chuyến xe. Vui lòng chọn chuyến xe trước.');return;}
    const orders=ids.map(id=>arr().find(s=>S(s.id)===id)).filter(Boolean);
    if(orders.length!==ids.length){alert('Một hoặc nhiều đơn không còn tồn tại. Vui lòng tải lại danh sách.');return;}
    const total=orders.reduce((a,s)=>a+Number(s.weight||0),0);
    let remain=0;try{remain=typeof window.tripAvailableCapacity==='function'?Number(window.tripAvailableCapacity(t)||0):Math.max(0,Number(t.capacity||0)-Number(t.loaded||0)-Number(t.matched_weight||0));}catch(e){remain=0;}
    if(total>remain+1e-9){alert('Tổng khối lượng đã chọn vượt công suất còn trống.');return;}
    for(const s of orders){const c=typeof window.getShipmentCompatibility==='function'?window.getShipmentCompatibility(s,t):{ok:true};if(!c?.ok){alert('Đơn '+(s.order_code||s.id)+' chưa đủ điều kiện: '+(c.reason||'Không phù hợp')+'.');return;}}
    const {data:{user}}=await db.auth.getUser();if(!user){alert('Phiên đăng nhập đã hết. Vui lòng đăng nhập lại.');return;}
    const lock=await window.mlCheckMergeLock(ids);
    if(!lock.ok){alert(lock.reason);return;}
    const gid=groupId();
    const status=role()==='owner'?'Chờ nhà xe xác nhận':'Chờ chủ hàng xác nhận';
    const rows=orders.map(s=>({shipment_id:s.id,trip_id:t.id,weight:Number(s.weight||0),matched_by:user.id,status,merge_group_id:gid}));
    setLocal(ids,gid);
    let ins=await db.from('bm_matches').insert(rows);
    // Tương thích schema cũ nếu chưa có merge_group_id.
    if(ins.error&&/merge_group_id|schema cache|column .* does not exist/i.test(S(ins.error.message))){
      const legacyRows=rows.map(({merge_group_id,...x})=>x);ins=await db.from('bm_matches').insert(legacyRows);
    }
    if(ins.error){clearLocal(ids);alert('Không thể gửi yêu cầu ghép: '+ins.error.message);return;}
    // Reconcile race: yêu cầu có created_at sớm nhất giữ đơn; yêu cầu của phiên này bị hủy nếu thua.
    let all=[];try{all=await readExisting(ids);}catch(e){console.warn('[ML step3 reconcile]',e);}
    const losers=[];
    for(const sid of ids){
      const rs=all.filter(m=>S(m.shipment_id)===sid).sort((a,b)=>String(a.created_at||'').localeCompare(String(b.created_at||'')));
      if(rs.length>1){
        const win=rs[0];
        rs.slice(1).filter(m=>S(m.merge_group_id)===gid||S(m.matched_by)===S(user.id)).forEach(m=>losers.push(m.id));
      }
    }
    if(losers.length){try{await db.from('bm_matches').update({status:'Đã hủy'}).in('id',losers);}catch(e){}clearLocal(ids);alert('Đơn vừa được yêu cầu khác giữ trước. Yêu cầu trùng của bạn đã tự đóng.');if(typeof window.loadAllData==='function')await window.loadAllData();return;}
    window.mlMergeFlow={shipmentIds:ids,tripId:t.id,vehicleId:t.vehicle_id||null,status:'pending',groupId:gid};
    clearLocal(ids); setLocal(ids,gid);
    // Thông báo chỉ một bản cho mỗi tài khoản nhận.
    try{
      const receivers=new Set();orders.forEach(s=>{if(s.user_id&&S(s.user_id)!==uid())receivers.add(S(s.user_id));});if(t.user_id&&S(t.user_id)!==uid())receivers.add(S(t.user_id));
      const title=role()==='owner'?'🚛 Yêu cầu ghép đơn mới':'📦 Đề nghị ghép đơn mới';
      const message=(role()==='owner'?'Có yêu cầu ghép ':'Có đề nghị ghép ')+orders.length+' đơn vào chuyến '+(t.trip_code||'đã chọn')+'.';
      const ns=[...receivers].map(user_id=>({user_id,title,message,type:'match',notification_key:'merge-request:'+gid,created_at:new Date().toISOString()}));if(ns.length){const nr=await db.from('bm_notifications').insert(ns);if(nr.error)console.warn('[ML step3 notification]',nr.error.message);}
    }catch(e){console.warn('[ML step3 notification]',e);}
    try{if(typeof window.showProposalSent==='function')window.showProposalSent(orders,t,total);else alert('Đã gửi yêu cầu ghép thành công.');}catch(e){alert('Đã gửi yêu cầu ghép thành công.');}
    if(typeof window.loadAllData==='function')setTimeout(()=>window.loadAllData().catch(()=>{}),250);
  }finally{window.__mlConfirmBusy=false;}
};
})();


(function(){
'use strict';
if(window.__ML_REPAIR_STEP4)return; window.__ML_REPAIR_STEP4=true;
// BƯỚC 4: xác nhận/từ chối theo đúng vai trò + chốt cùng chi phí cho hai bên.
const S=v=>String(v==null?'':v);
const role=()=>S(window.currentRole||'');
const uid=()=>S(window.currentUserId||'');
const matches=()=>Array.isArray(window.matchesCache)?window.matchesCache:[];
const ships=()=>Array.isArray(window.shipmentsCache)?window.shipmentsCache:[];
const trips=()=>Array.isArray(window.tripsCache)?window.tripsCache:[];
const active=['Đề nghị','Chờ nhà xe xác nhận','Chờ chủ hàng xác nhận'];
function findGroup(clicked){
  const gid=clicked?.merge_group_id;
  return gid?matches().filter(m=>S(m.merge_group_id)===S(gid)):[clicked];
}
function expectedFor(m){
  const s=ships().find(x=>S(x.id)===S(m.shipment_id));
  const t=trips().find(x=>S(x.id)===S(m.trip_id));
  if(s&&S(s.user_id)===uid()&&(!t||S(t.user_id)!==uid()))return 'owner';
  if(t&&S(t.user_id)===uid()&&(!s||S(s.user_id)!==uid()))return 'carrier';
  const st=S(m.status);
  if(st.includes('nhà xe'))return 'carrier';
  if(st.includes('chủ hàng'))return 'owner';
  return '';
}
function costFor(s,t,w){try{return typeof window.costBreakdownByWeight==='function'?window.costBreakdownByWeight(s,t,Number(w||s?.weight||0)):null;}catch(e){return null;}}
async function releaseTripWeight(t,total){
  if(!t||!total)return;
  const old=Number(t.matched_weight||0);
  const next=Math.max(0,old+total);
  const remain=Math.max(0,Number(t.capacity||0)-Number(t.loaded||0)-next);
  let r=await db.from('bm_trips').update({matched_weight:next,status:remain>0?'Đang chờ':'Đã ghép'}).eq('id',t.id);
  if(r.error)console.warn('[ML step4] cập nhật tải chuyến:',r.error.message);
}
window.respondToMatch=async function(matchId,action){
  if(window.__mlRespondBusy){alert('Đang xử lý yêu cầu, vui lòng chờ.');return;}
  window.__mlRespondBusy=true;
  try{
    const clicked=matches().find(m=>S(m.id)===S(matchId));
    if(!clicked){alert('Không tìm thấy yêu cầu ghép. Vui lòng tải lại dữ liệu.');return;}
    const group=findGroup(clicked).filter(Boolean);
    if(!group.length)return;
    const expected=expectedFor(clicked);
    if(!expected||role()!==expected){alert('Bạn không có quyền xử lý yêu cầu này.');return;}
    if(action!=='accept'&&action!=='reject'){alert('Thao tác không hợp lệ.');return;}
    const ids=group.map(m=>m.id);
    const fresh=await db.from('bm_matches').select('*').in('id',ids);
    if(fresh.error){alert('Không thể đọc trạng thái yêu cầu mới nhất: '+fresh.error.message);return;}
    const rows=fresh.data||[];
    if(rows.some(m=>!active.includes(S(m.status)))){alert('Yêu cầu đã được xử lý hoặc không còn hiệu lực. Danh sách sẽ được cập nhật.');if(typeof window.loadAllData==='function')await window.loadAllData();return;}
    if(action==='reject'){
      const reason=prompt('Lý do từ chối (nếu có):','');
      const r=await db.from('bm_matches').update({status:'Từ chối'}).in('id',ids);
      if(r.error){alert('Không thể từ chối: '+r.error.message);return;}
      try{const key='mekong_loop_rejection_reasons_v1',store=JSON.parse(localStorage.getItem(key)||'{}');ids.forEach(id=>store[S(id)]={reason:S(reason).trim(),at:new Date().toISOString(),by:uid(),role:role()});localStorage.setItem(key,JSON.stringify(store));}catch(e){}
      if(typeof window.loadAllData==='function')await window.loadAllData();
      return;
    }
    // Chỉ xác nhận khi thanh toán của toàn bộ nhóm đã ở trạng thái held.
    if(typeof window.getPaymentForMatch==='function'){
      const missing=rows.filter(m=>{try{const p=window.getPaymentForMatch(m.id);return !p||p.status!=='held';}catch(e){return true;}});
      if(missing.length){alert('🔒 Chưa thể xác nhận. Chủ hàng phải hoàn tất thanh toán và chờ Admin duyệt giữ tiền trước.');if(role()==='owner'){window.go?.('dashboard');try{window.renderPayments?.();}catch(e){}}return;}
    }
    // Kiểm tra tải mới nhất trước khi chốt.
    const t0=trips().find(t=>S(t.id)===S(rows[0].trip_id));
    const totalWeight=rows.reduce((a,m)=>a+Number(m.weight||0),0);
    if(t0){
      const freshTrip=await db.from('bm_trips').select('*').eq('id',t0.id).maybeSingle();
      const t=freshTrip.data||t0;
      const remain=Math.max(0,Number(t.capacity||0)-Number(t.loaded||0)-Number(t.matched_weight||0));
      if(totalWeight>remain+1e-9){alert('Chuyến xe không còn đủ tải trống cho yêu cầu này. Yêu cầu chưa được xác nhận.');return;}
    }
    const upd=await db.from('bm_matches').update({status:'Đã xác nhận'}).in('id',ids).in('status',active);
    if(upd.error){alert('Không thể xác nhận: '+upd.error.message);return;}
    // Chốt chi phí giống nhau trên từng match. Nếu cột agreed_cost chưa có, trạng thái vẫn được giữ.
    for(const m of rows){
      const s=ships().find(x=>S(x.id)===S(m.shipment_id));
      const t=trips().find(x=>S(x.id)===S(m.trip_id));
      const c=costFor(s,t,Number(m.weight||s?.weight||0));
      const agreed=Number(c?.total||0);
      if(agreed>0){
        try{const cr=await db.from('bm_matches').update({agreed_cost:agreed}).eq('id',m.id);if(cr.error&&!/agreed_cost|schema cache|column .* does not exist/i.test(S(cr.error.message)))console.warn('[ML step4] agreed_cost:',cr.error.message);}catch(e){}
      }
      // Chỉ chủ đơn cập nhật được shipment của mình; chủ xe không bị chặn bởi RLS ở bước này.
      if(s&&S(s.user_id)===uid()){
        let su=await db.from('bm_shipments').update({status:'Đã ghép',agreed_cost:agreed||null}).eq('id',s.id).eq('user_id',uid());
        if(su.error&&/agreed_cost|schema cache|column .* does not exist/i.test(S(su.error.message)))su=await db.from('bm_shipments').update({status:'Đã ghép'}).eq('id',s.id).eq('user_id',uid());
        if(su.error)console.warn('[ML step4] shipment:',su.error.message);
      }
    }
    // Cộng tải ghép đúng một lần cho cả nhóm.
    if(t0)await releaseTripWeight(t0,totalWeight);
    if(typeof window.loadAllData==='function')await window.loadAllData();
    const freshMatches=Array.isArray(window.matchesCache)?window.matchesCache:[];
    const first=freshMatches.find(m=>S(m.id)===S(rows[0].id))||rows[0];
    const s=Array.isArray(window.shipmentsCache)?window.shipmentsCache.find(x=>S(x.id)===S(first.shipment_id)):null;
    const t=Array.isArray(window.tripsCache)?window.tripsCache.find(x=>S(x.id)===S(first.trip_id)):t0;
    try{if(typeof window.showConfirmedContact==='function')window.showConfirmedContact(s,t,first);}catch(e){console.warn('[ML step4] confirmed screen:',e);}
  }finally{window.__mlRespondBusy=false;}
};
// Không cho click lặp trên các nút xác nhận/từ chối trong danh sách.
document.addEventListener('click',function(e){
  const b=e.target?.closest?.('button');
  if(!b)return;
  const oc=S(b.getAttribute('onclick')||'');
  if(/respondToMatch\(/.test(oc)){
    b.disabled=true;b.dataset.mlBusy='1';setTimeout(()=>{b.disabled=false;b.dataset.mlBusy='0';},1200);
  }
},true);
})();