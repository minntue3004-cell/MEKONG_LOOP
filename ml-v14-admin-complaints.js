/* ===== v14: Admin xử lý khiếu nại ===== */
(function(){
'use strict';
var $=function(id){return document.getElementById(id);};
var E=function(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});};
var REASON={damage:'Hàng hư hỏng / thất lạc',delay:'Giao trễ',fee:'Phát sinh phí sai thỏa thuận',noshow:'Bên kia không đến / không nhận',conduct:'Thái độ, hành vi',other:'Vấn đề khác'};
var STATUSES=['Chờ xử lý','Đang xem xét','Đã giải quyết','Từ chối'];
var rows=[];
function install(){
  var tabs=document.querySelector('#admin .adminTabs'); if(!tabs||$('adminTabComplaints'))return;
  var b=document.createElement('button'); b.className='btn ghost'; b.id='adminTabComplaints'; b.type='button'; b.textContent='⚠️ Khiếu nại';
  b.onclick=function(){switchAdminTab('complaints');}; tabs.appendChild(b);
  var p=document.createElement('div'); p.id='adminComplaintsPanel'; p.style.display='none';
  p.innerHTML='<div class="adminFilter"><select id="adminComplaintStatus"><option value="">Tất cả trạng thái</option>'+STATUSES.map(function(s){return '<option>'+s+'</option>';}).join('')+'</select><button class="btn ghost" type="button" id="adminComplaintReload">↻ Tải lại</button></div><div id="adminComplaintList"><div class="muted">Đang tải...</div></div>';
  var anchor=$('adminPasswordResetsPanel'); if(anchor&&anchor.parentNode)anchor.parentNode.insertBefore(p,anchor.nextSibling); else tabs.parentNode.appendChild(p);
  $('adminComplaintStatus').onchange=draw; $('adminComplaintReload').onclick=load;
}
var origSwitch=window.switchAdminTab;
window.switchAdminTab=function(tab){
  var mine=$('adminComplaintsPanel'), btn=$('adminTabComplaints');
  if(tab==='complaints'){
    if(currentRole!=='admin')return;
    ['users','shipments','trips','matches','payments','passwordResets'].forEach(function(x){var k=x.charAt(0).toUpperCase()+x.slice(1),pn=$('admin'+k+'Panel'),bt=$('adminTab'+k);if(pn)pn.style.display='none';if(bt)bt.classList.remove('active');});
    if(mine)mine.style.display=''; if(btn)btn.classList.add('active'); load(); return;
  }
  if(mine)mine.style.display='none'; if(btn)btn.classList.remove('active');
  return origSwitch.apply(this,arguments);
};
async function load(){
  var box=$('adminComplaintList'); if(!box)return; box.innerHTML='<div class="muted">Đang tải...</div>';
  var r=await db.from('bm_complaints').select('*').order('created_at',{ascending:false}).limit(200);
  if(r.error){box.innerHTML='<div class="notice">❌ '+E(r.error.message)+(/relation|does not exist|schema cache/i.test(r.error.message||'')?'<br>Hãy chạy ml_complaints.sql trên Supabase.':/permission|policy|row-level/i.test(r.error.message||'')?'<br>Thiếu policy cho Admin — chạy lại ml_complaints.sql bản mới.':'')+'</div>';return;}
  rows=r.data||[]; var n=rows.filter(function(x){return (x.status||'Chờ xử lý')==='Chờ xử lý';}).length;
  var bt=$('adminTabComplaints'); if(bt)bt.textContent='⚠️ Khiếu nại'+(n?' ('+n+')':''); draw();
}
function who(id){var p=(typeof profilesCache!=='undefined'&&profilesCache||[]).find(function(x){return String(x.id)===String(id);});return p?(p.full_name||p.name||p.phone||String(id).slice(0,8)):String(id).slice(0,8);}
function draw(){
  var box=$('adminComplaintList'); if(!box)return; var f=$('adminComplaintStatus').value;
  var list=rows.filter(function(x){return !f||(x.status||'Chờ xử lý')===f;});
  if(!list.length){box.innerHTML='<div class="muted">Chưa có khiếu nại.</div>';return;}
  box.innerHTML=list.map(function(c){
    var s=shipmentsCache.find(function(x){return String(x.id)===String(c.shipment_id);}), t=tripsCache.find(function(x){return String(x.id)===String(c.trip_id);});
    var ev=(Array.isArray(c.evidence_urls)?c.evidence_urls:[]).map(function(u,i){return '<a href="'+E(u)+'" target="_blank" rel="noopener" class="btn ghost" style="padding:4px 10px;font-size:12px">📷 Ảnh '+(i+1)+'</a>';}).join(' ')||'<span class="muted small">Không có ảnh</span>';
    return '<div class="matchCard" style="margin-bottom:12px"><div class="matchTop"><div><b>'+E((s&&s.order_code)||'Đơn')+' ↔ '+E((t&&t.trip_code)||'Chuyến')+'</b><div class="small muted">'+new Date(c.created_at).toLocaleString('vi-VN')+' · '+E(who(c.reporter_id))+' ('+(c.reporter_role==='owner'?'Chủ hàng':'Chủ xe')+')</div></div><span class="badge">'+E(c.status||'Chờ xử lý')+'</span></div>'
    +'<p style="margin:8px 0 4px"><b>'+E(REASON[c.reason]||c.reason)+'</b>'+(String(c.description||'').indexOf('[YÊU CẦU TRẢ HÀNG]')===0?' <span class="badge" style="background:#fff1f0;color:#b42318">📦 Yêu cầu trả hàng</span>':'')+'</p><p style="white-space:pre-wrap;margin:0 0 8px">'+E(c.description)+'</p><div style="margin-bottom:10px">'+ev+'</div>'
    +'<div class="formgrid"><div><label>Trạng thái</label><select id="cpSt_'+c.id+'">'+STATUSES.map(function(x){return '<option'+(x===(c.status||'Chờ xử lý')?' selected':'')+'>'+x+'</option>';}).join('')+'</select></div>'
    +'<div class="full"><label>Phản hồi / ghi chú của Admin (người khiếu nại sẽ thấy)</label><textarea id="cpNote_'+c.id+'" rows="2">'+E(c.admin_note||'')+'</textarea></div></div>'
    +'<div class="formActions"><button class="btn primary" type="button" onclick="adminSaveComplaint('+Number(c.id)+')">Lưu xử lý</button></div></div>';
  }).join('');
}
window.adminSaveComplaint=async function(id){
  if(typeof requireAdmin==='function'&&!(await requireAdmin()))return;
  var st=$('cpSt_'+id).value, note=$('cpNote_'+id).value.trim();
  if((st==='Đã giải quyết'||st==='Từ chối')&&note.length<5){alert('Vui lòng ghi phản hồi cho người khiếu nại trước khi đóng khiếu nại.');return;}
  var r=await db.from('bm_complaints').update({status:st,admin_note:note||null,resolved_at:(st==='Đã giải quyết'||st==='Từ chối')?new Date().toISOString():null}).eq('id',id);
  if(r.error){alert('❌ '+r.error.message);return;}
  await load(); alert('✅ Đã lưu xử lý khiếu nại.');
};
install(); document.addEventListener('DOMContentLoaded',install);
})();