(function(){
'use strict';
if(window.__mlV29ContractWorkflow)return; window.__mlV29ContractWorkflow=true;
const $=id=>document.getElementById(id), escx=v=>typeof esc==='function'?esc(String(v??'')):String(v??'').replace(/[&<>'"]/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[m]));
const uid=()=>String(typeof currentUserId!=='undefined'?(currentUserId||''):'');
const role=()=>String(typeof currentRole!=='undefined'?(currentRole||''):'');
const safe=v=>v==null?'':String(v);
window.mlContractsCache=[]; let activeContractId=null, activeContractMatchId=null;
const getMatch=id=>(typeof matchesCache!=='undefined'?matchesCache:[]).find(m=>safe(m.id)===safe(id));
const getShipment=id=>(typeof shipmentsCache!=='undefined'?shipmentsCache:[]).find(x=>safe(x.id)===safe(id));
const getTrip=id=>(typeof tripsCache!=='undefined'?tripsCache:[]).find(x=>safe(x.id)===safe(id));
const getProfile=id=>(typeof profilesCache!=='undefined'?profilesCache:[]).find(x=>safe(x.id)===safe(id));
function currentContract(id){return (window.mlContractsCache||[]).find(c=>safe(c.match_id)===safe(id))||null;}
function fmtDateTime(){return new Date().toLocaleString('vi-VN',{hour12:false});}
function contractNo(m){return 'ML-HĐ-'+String(m?.id||'0').padStart(6,'0');}
function route(s,t){return typeof routeText==='function'?routeText(s?.origin||t?.origin,s?.destination||t?.destination,s?.origin_ward||t?.origin_ward,s?.destination_ward||t?.destination_ward):`${s?.origin||t?.origin||'—'} → ${s?.destination||t?.destination||'—'}`;}
function profileFor(id){return getProfile(id)||{};}
function baseData(m){
  m=m||{};
  const s=getShipment(m.shipment_id)||{}, t=getTrip(m.trip_id)||{};
  const op=profileFor(s.user_id), cp=profileFor(t.user_id);
  let amount=Number(s.agreed_cost||m.agreed_cost||0)||0;
  try{if(typeof paymentAmountForMatch==='function'){const x=Number(paymentAmountForMatch(m)||0);if(Number.isFinite(x)&&x>0)amount=x;}}catch(e){console.warn('contract payment amount:',e);}
  let pp=null; try{if(typeof paymentPayoutForMatch==='function'&&amount>0)pp=paymentPayoutForMatch(m,amount);}catch(e){}
  return {
    contract_no:contractNo(m),contract_date:new Date().toISOString().slice(0,10),
    owner_name:s.sender_name||op.name||'Chủ hàng',owner_address:op.address||'',owner_phone:s.contact_phone||op.phone||'',owner_email:op.email||'',owner_tax_id:op.tax_id||op.citizen_id||'',owner_representative:'',owner_position:'',
    carrier_name:cp.name||t.carrier_name||'Nhà vận tải',carrier_address:cp.address||'',carrier_phone:t.driver_phone||cp.phone||'',carrier_email:cp.email||'',carrier_tax_id:cp.tax_id||cp.citizen_id||'',carrier_representative:'',carrier_position:'',
    vehicle_plate:t.vehicle_plate||'',vehicle_type:t.vehicle_type||'',vehicle_capacity:t.capacity||t.vehicle_capacity||'',vehicle_dimensions:'',vehicle_registration:'',vehicle_inspection_expiry:'',vehicle_special_equipment:'',vehicle_insurance:'',vehicle_gps:'',
    driver_name:t.driver_name||'',driver_cccd:'',driver_phone:t.driver_phone||'',driver_license:t.driver_license||((String(t.notes||'').match(/Bằng lái:\s*(\d{12})/)||[])[1])||'',driver_license_class:'',driver_license_expiry:'',driver_experience:'',driver_health:'',driver_training:'',
    cargo_name:s.goods_name||s.cargo_name||s.product_name||s.goods||'Chưa cập nhật',cargo_nature:'',cargo_temperature:'',cargo_preservation:'',cargo_dangerous:'',cargo_fragile:'',cargo_special:s.notes||'',
    pickup_address:s.origin_address||s.origin||t.origin||'Chưa cập nhật',delivery_address:s.destination_address||s.destination||t.destination||'Chưa cập nhật',pickup_contact:s.contact_name||'',pickup_phone:s.contact_phone||'',delivery_contact:'',delivery_phone:'',pickup_time:[s.departure_date,s.departure_time].filter(Boolean).join(' ')||'Chưa cập nhật',delivery_time:'',
    loading_party:s.loading_requirement||'',loading_cost:'',waiting_minutes:'',main_freight:(pp&&pp.transport>0?pp.transport:amount),surcharges:(pp&&pp.transport>0?Math.max(0,amount-pp.transport):''),total_amount:amount,
    quantity:s.weight||m.weight||'',unit:'tấn',special_notes:s.notes||''
  };
}
const autoFields=new Set(['contract_no','contract_date','owner_name','owner_phone','owner_email','carrier_name','carrier_phone','carrier_email','vehicle_plate','vehicle_type','vehicle_capacity','driver_phone','pickup_address','delivery_address','pickup_contact','pickup_phone','pickup_time','main_freight','total_amount','quantity','unit']);
const ownerFields=new Set(['owner_address','owner_tax_id','owner_representative','owner_position','cargo_name','cargo_nature','cargo_temperature','cargo_preservation','cargo_dangerous','cargo_fragile','cargo_special','delivery_contact','delivery_phone','delivery_time','loading_party','loading_cost','waiting_minutes','surcharges','special_notes']);
const carrierFields=new Set(['carrier_address','carrier_tax_id','carrier_representative','carrier_position','vehicle_dimensions','vehicle_registration','vehicle_inspection_expiry','vehicle_special_equipment','vehicle_insurance','vehicle_gps','driver_name','driver_cccd','driver_license','driver_experience','driver_health','driver_training','driver_license_class','driver_license_expiry']);
const requiredFields=new Set(['cargo_name','pickup_address','delivery_address','pickup_time','vehicle_plate','vehicle_type','vehicle_capacity','driver_name','driver_license','main_freight','total_amount']);
function canEdit(field){return (role()==='owner'&&ownerFields.has(field))||(role()==='carrier'&&carrierFields.has(field));}
function labelFor(k){const map={contract_no:'Số hợp đồng',contract_date:'Ngày hợp đồng',owner_name:'Tên chủ hàng',owner_address:'Địa chỉ',owner_phone:'Điện thoại',owner_email:'Email',owner_tax_id:'MST/CCCD',owner_representative:'Người đại diện',owner_position:'Chức vụ',carrier_name:'Tên bên vận chuyển',carrier_address:'Địa chỉ',carrier_phone:'Điện thoại',carrier_email:'Email',carrier_tax_id:'MST/CCCD',carrier_representative:'Người đại diện',carrier_position:'Chức vụ',vehicle_plate:'Biển số xe',vehicle_type:'Loại xe',vehicle_capacity:'Tải trọng cho phép',vehicle_dimensions:'Kích thước thùng (D × R × C)',vehicle_registration:'Số đăng kiểm',vehicle_inspection_expiry:'Hạn đăng kiểm',vehicle_special_equipment:'Thiết bị chuyên dụng',vehicle_insurance:'Bảo hiểm TNDS/hàng hóa',vehicle_gps:'Định vị GPS',driver_name:'Họ tên tài xế',driver_cccd:'CCCD/CMND tài xế',driver_phone:'SĐT tài xế',driver_license:'Số GPLX',driver_license_class:'Hạng GPLX',driver_license_expiry:'Ngày hết hạn GPLX',driver_experience:'Kinh nghiệm/tuyến quen',driver_health:'Giấy khám sức khỏe',driver_training:'Tập huấn nghiệp vụ',cargo_name:'Tên hàng',cargo_nature:'Tính chất hàng hóa',cargo_temperature:'Nhiệt độ kiểm soát',cargo_preservation:'Yêu cầu bảo quản',cargo_dangerous:'Hàng nguy hiểm/yêu cầu đặc biệt',cargo_fragile:'Hàng dễ vỡ',cargo_special:'Yêu cầu đặc biệt khác',pickup_address:'Địa điểm nhận hàng',delivery_address:'Địa điểm giao hàng',pickup_contact:'Người liên hệ nhận',pickup_phone:'SĐT điểm nhận',delivery_contact:'Người liên hệ giao',delivery_phone:'SĐT điểm giao',pickup_time:'Thời gian nhận',delivery_time:'Thời gian giao',loading_party:'Bên chịu trách nhiệm xếp dỡ',loading_cost:'Chi phí xếp dỡ',waiting_minutes:'Thời gian chờ tại điểm nhận/giao (phút)',main_freight:'Cước chính',surcharges:'Phí nền tảng Chủ hàng (2,5%) & phụ phí xếp dỡ',total_amount:'Tổng cộng',quantity:'Số lượng/khối lượng',unit:'Đơn vị',special_notes:'Ghi chú'};return map[k]||k;}
function inputFor(k,v){const edit=canEdit(k),auto=autoFields.has(k),owner=ownerFields.has(k),carrier=carrierFields.has(k),required=requiredFields.has(k),type=['cargo_special','special_notes','surcharges'].includes(k)?'textarea':'input';const ro=(!edit||auto)?' readonly':'';const tag=auto?'<span class="ml-auto-tag">TỰ ĐỘNG</span>':owner?'<span class="ml-manual-tag">CHỦ HÀNG NHẬP</span>':carrier?'<span class="ml-carrier-tag">CHỦ XE NHẬP</span>':'';const opt=required?' <span class="ml-contract-required">*</span>':' <span class="ml-optional-tag">TÙY CHỌN</span>';const val=escx(v??'');return `<div class="ml-contract-field ${type==='textarea'?'full':''}"><label>${escx(labelFor(k))}${opt} ${tag}</label>${type==='textarea'?`<textarea data-contract-field="${escx(k)}"${ro}>${val}</textarea>`:`<input data-contract-field="${escx(k)}" value="${val}"${ro}>`}</div>`;}
function section(title,fields,data,full=false){return `<div class="ml-contract-section ${full?'full':''}"><h4>${title}</h4><div class="ml-contract-fields">${fields.map(k=>inputFor(k,data[k])).join('')}</div></div>`;}
function partySection(title,roleName,fields,data,kind){return `<div class="ml-party-card ${kind}"><h4>${title}</h4><div class="party-desc">${roleName==='owner'?'Chủ hàng điền các thông tin thuộc đơn hàng và Bên A.':'Chủ xe điền các thông tin thuộc phương tiện, tài xế và Bên B.'}</div><div class="ml-contract-fields">${fields.map(k=>inputFor(k,data[k])).join('')}</div><div class="ml-contract-optional-note">* là thông tin cần có để xác nhận; mục <b>TÙY CHỌN</b> có thể bỏ trống.</div></div>`;}
function contractTermsHtml(){return `<details class="ml-contract-terms"><summary>📑 Điều khoản hợp đồng vận chuyển</summary><div class="ml-contract-terms-body">
<h5>Căn cứ và nguyên tắc chung</h5><p>Hợp đồng vận chuyển hàng hóa điện tử được xác lập trên MEKONG LOOP, căn cứ Bộ luật Dân sự năm 2015, Luật Thương mại năm 2005, Luật Giao dịch điện tử năm 2023, Quy chế hoạt động và giao dịch của MEKONG LOOP và nhu cầu, khả năng của các bên.</p>
<h5>Điều 1. Hàng hóa vận chuyển</h5><p>Chủ hàng khai báo trung thực tên hàng, tính chất, khối lượng và các yêu cầu bảo quản. Hàng cần kiểm soát nhiệt độ, hàng dễ vỡ, hàng nguy hiểm hoặc hàng có yêu cầu đặc biệt phải được khai báo trước khi xác nhận.</p>
<h5>Điều 2. Địa điểm nhận hàng và giao hàng</h5><p>Địa điểm nhận, địa điểm giao, người liên hệ, khung giờ và yêu cầu ra vào kho được lưu trên MEKONG LOOP và là một phần của Hợp đồng.</p>
<h5>Điều 3. Lịch thời gian giao nhận hàng</h5><p>Thời gian nhận và giao được xác định theo thông tin giao dịch đã xác nhận trên hệ thống. Hai bên có trách nhiệm phối hợp để thực hiện đúng lịch.</p>
<h5>Điều 4. Phương tiện vận tải</h5><p>Chủ xe chịu trách nhiệm về tình trạng kỹ thuật, vệ sinh và điều kiện vận hành của phương tiện; bảo đảm phương tiện, người điều khiển và giấy tờ liên quan đáp ứng pháp luật. Chủ hàng chịu trách nhiệm lựa chọn loại phương tiện phù hợp với đặc tính hàng hóa. Nếu chọn sai loại xe, Chủ hàng chịu các chi phí thực tế, hợp lý phát sinh theo Hợp đồng.</p><p>Chủ xe được thay đổi phương tiện/tài xế khi có sự cố khách quan hoặc trường hợp được phép; phương tiện/tài xế thay thế phải đáp ứng điều kiện tương đương/phù hợp và được cập nhật trên MEKONG LOOP. Chủ hàng có quyền kiểm tra và từ chối có căn cứ.</p>
<h5>Điều 5. Giấy tờ cho việc vận chuyển hàng hóa</h5><p>Chủ hàng cung cấp chứng từ hàng hóa cần thiết và chịu trách nhiệm về tính chính xác. Chủ xe duy trì giấy tờ cần thiết đối với phương tiện, người điều khiển và hoạt động vận chuyển. Dữ liệu đăng đơn, đăng chuyến, chứng từ, hình ảnh và xác nhận điện tử trên MEKONG LOOP là dữ liệu giao dịch.</p>
<h5>Điều 6. Phương thức giao nhận hàng hóa</h5><p>Hai bên kiểm đếm, chụp ảnh, niêm phong nếu có và xác nhận tình trạng hàng hóa khi giao nhận. Người nhận xác nhận bằng chữ ký điện tử, OTP hoặc phương thức điện tử tương đương.</p>
<h5>Điều 7. Trách nhiệm xếp dỡ hàng hóa</h5><p>Bên chịu trách nhiệm xếp dỡ và chi phí xếp dỡ được xác định trong Hợp đồng. Bên thực hiện xếp dỡ chịu trách nhiệm về thiệt hại do lỗi của mình.</p>
<h5>Điều 8. Giải quyết hao hụt hàng hóa</h5><p>Hao hụt tự nhiên được xác định theo tính chất hàng hóa, tiêu chuẩn/chứng từ và thỏa thuận. Hao hụt vượt mức cho phép do lỗi Chủ xe thì Chủ xe chịu trách nhiệm theo Hợp đồng.</p>
<h5>Điều 9. Người áp tải hàng hóa (nếu có)</h5><p>Nếu có người áp tải, người này phối hợp bảo vệ hàng hóa và thủ tục liên quan trong phạm vi được giao. Có người áp tải không loại trừ trách nhiệm của Chủ xe đối với thiệt hại do lỗi của Chủ xe.</p>
<h5>Điều 10. Thanh toán phí vận tải</h5><p>Cước chính, phụ phí và tổng tiền được xác nhận trên Hợp đồng. Sau khi hai bên hoàn tất xác nhận Hợp đồng điện tử, Chủ hàng thanh toán theo thời hạn đã ghi nhận. MEKONG LOOP thực hiện đối soát và thanh toán khoản tiền cước thuộc về Chủ xe (là cước vận chuyển sau khi trừ phí nền tảng 2,5%, cộng khoản xếp dỡ nếu có) trong vòng 24 giờ kể từ khi Chủ hàng xác nhận hoàn tất giao hàng, có đầy đủ bằng chứng giao nhận hợp lệ và giao dịch không còn khoản đang tranh chấp, theo quy trình của nền tảng. Trường hợp có tranh chấp, thời hạn 24 giờ được tính lại từ khi tranh chấp được giải quyết.</p>
<h5>Điều 11. Quyền và nghĩa vụ của các bên</h5><p>Chủ hàng có trách nhiệm khai báo trung thực, đóng gói phù hợp, cung cấp chứng từ, phối hợp giao nhận và thanh toán đúng hạn; có quyền yêu cầu vận chuyển đúng thỏa thuận và yêu cầu bồi thường khi có căn cứ. Chủ xe có trách nhiệm vận chuyển an toàn, đúng địa điểm/thời gian, giao đúng người nhận, cập nhật trạng thái và bảo quản hàng trong phạm vi trách nhiệm; có quyền kiểm tra hàng/chứng từ và từ chối hàng cấm, sai khai báo hoặc không phù hợp.</p>
<h5>Điều 12. Đăng ký bảo hiểm</h5><p>Chủ xe duy trì các bảo hiểm bắt buộc theo pháp luật và bảo hiểm khác nếu có thỏa thuận. Nếu giao dịch có bảo hiểm hàng hóa, việc giải quyết tổn thất thực hiện theo hợp đồng bảo hiểm tương ứng.</p>
<h5>Điều 13. Biện pháp bảo đảm và hủy giao dịch</h5><p>Có thể áp dụng đặt cọc, thanh toán trước, xác thực danh tính, xác nhận điện tử, lưu chứng từ và đánh giá uy tín. Sau khi Hợp đồng được xác nhận, hủy không có căn cứ hợp lệ có thể phát sinh nghĩa vụ hoàn trả và bồi hoàn chi phí thực tế, hợp lý; trường hợp có thỏa thuận phạt vi phạm thì áp dụng mức ghi trong Hợp đồng và trong giới hạn pháp luật cho phép.</p><p>Theo mẫu Hợp đồng: hủy trước 24 giờ được xử lý sau khi trừ chi phí thực tế; hủy từ 12 đến dưới 24 giờ có thể áp dụng 3% giá trị cước; từ 04 đến dưới 12 giờ có thể áp dụng 5%; dưới 04 giờ hoặc không đến nhận hàng có thể áp dụng 8%, nếu được xác định trong Hợp đồng và pháp luật cho phép.</p>
<h5>Điều 14. Trách nhiệm do vi phạm Hợp đồng</h5><p>Bên vi phạm chịu trách nhiệm về thiệt hại thực tế, trực tiếp do lỗi của mình và chịu phạt vi phạm nếu có thỏa thuận hợp lệ. Chủ hàng chịu trách nhiệm tương ứng nếu khai sai số lượng, trọng lượng, tính chất hàng hóa, chọn sai phương tiện hoặc hủy trái thỏa thuận. Chủ xe chịu trách nhiệm tương ứng nếu hủy chuyến, không đến nhận hàng hoặc thay đổi phương tiện/tài xế không đúng điều kiện/quy trình gây thiệt hại.</p>
<h5>Điều 15. Giải quyết tranh chấp</h5><p>Ưu tiên đối soát, thương lượng; MEKONG LOOP hỗ trợ dữ liệu giao dịch trong phạm vi pháp luật. Không thỏa thuận được thì giải quyết tại cơ quan có thẩm quyền theo thỏa thuận và pháp luật. Dữ liệu điện tử, hình ảnh, xác nhận, thanh toán và giao nhận có thể được sử dụng làm chứng cứ theo pháp luật.</p>
<h5>Điều 16. Hiệu lực của Hợp đồng</h5><p>Hợp đồng có hiệu lực khi Chủ hàng và Chủ xe hoàn tất xác nhận điện tử. Hết hiệu lực khi hoàn thành nghĩa vụ và đối soát, trừ nghĩa vụ còn tồn tại. Hợp đồng cùng thông tin giao dịch, phụ lục điện tử và Quy chế MEKONG LOOP là căn cứ điều chỉnh giao dịch.</p>
<div class="term-note"><b>Lưu ý:</b> Các mức phạt, bồi hoàn và nghĩa vụ cụ thể chỉ áp dụng khi được ghi nhận phù hợp trong Hợp đồng và trong giới hạn pháp luật cho phép. Các mục không bắt buộc được đánh dấu <b>TÙY CHỌN</b> và có thể để trống.</div>
</div></details>`;}
let _contractsRequest=null;
let _contractsLoadedAt=0;
const CONTRACT_CACHE_MS=5000;
function withTimeout(promise,ms,label){
 return Promise.race([
   promise,
   new Promise((_,reject)=>setTimeout(()=>reject(new Error(label||'timeout')),ms))
 ]);
}
async function loadContracts(force=false){
 const now=Date.now();
 if(!force && window.mlContractsCache?.length && now-_contractsLoadedAt<CONTRACT_CACHE_MS) return window.mlContractsCache;
 if(_contractsRequest) return _contractsRequest;
 _contractsRequest=(async()=>{
   try{
     const r=await withTimeout(db.from('bm_contracts').select('*').order('created_at',{ascending:false}).limit(300),6000,'LOAD_CONTRACTS_TIMEOUT');
     if(!r.error){window.mlContractsCache=r.data||[];_contractsLoadedAt=Date.now();}
     else console.warn('bm_contracts:',r.error.message);
   }catch(e){console.warn('loadContracts:',e?.message||e);}
   finally{_contractsRequest=null;}
   return window.mlContractsCache||[];
 })();
 return _contractsRequest;
}
async function ensureContract(m){
 let c=currentContract(m.id); if(c)return c;
 const s=getShipment(m.shipment_id),t=getTrip(m.trip_id); if(!s||!t)return null;
 const data=baseData(m); const payload={match_id:Number(m.id),shipment_id:Number(m.shipment_id),trip_id:Number(m.trip_id),owner_id:s.user_id,carrier_id:t.user_id,contract_no:data.contract_no,status:'draft',contract_data:data};
 try{
   const r=await withTimeout(db.from('bm_contracts').insert(payload).select('*').single(),7000,'CREATE_CONTRACT_TIMEOUT');
   if(r.error){console.warn('create contract:',r.error);return null;}
   window.mlContractsCache=[r.data,...(window.mlContractsCache||[])];_contractsLoadedAt=Date.now();return r.data;
 }catch(e){console.warn('create contract:',e?.message||e);return null;}
}
function contractState(c){if(!c)return {owner:false,carrier:false,full:false};return {owner:!!c.owner_confirmed_at,carrier:!!c.carrier_confirmed_at,full:!!c.fully_confirmed_at||String(c.status)==='confirmed'};}
function renderContract(c,m){
  const body=$('mlContractBody'), status=$('mlContractStatus'), sub=$('mlContractSub');
  if(!body)return false;
  try{
    const fresh=baseData(m), saved=c?.contract_data||{}; const data={...fresh,...saved}; Object.keys(fresh).forEach(k=>{if(!String(saved[k]??'').trim()&&String(fresh[k]??'').trim())data[k]=fresh[k];}); const st=contractState(c);
    let rt='Đơn hàng ↔ Chuyến xe'; try{rt=route(getShipment(m.shipment_id),getTrip(m.trip_id))||rt;}catch(e){}
    if(sub)sub.textContent=`${data.contract_no||contractNo(m)} · ${rt} · ${fmtDateTime()}`;
    if(status){status.textContent=st.full?'✓ Hai bên đã xác nhận hợp đồng':st.owner||st.carrier?'Đang chờ bên còn lại xác nhận':'Chờ xác nhận hợp đồng';status.className='ml-contract-status '+(st.full?'ok':'wait');}
    const ownerView=['owner_name','owner_address','owner_phone','owner_email','owner_tax_id','owner_representative','owner_position','cargo_name','cargo_nature','cargo_temperature','cargo_preservation','cargo_dangerous','cargo_fragile','cargo_special','delivery_contact','delivery_phone','delivery_time','loading_party','loading_cost','waiting_minutes','surcharges','special_notes'];
    const carrierView=['carrier_name','carrier_address','carrier_phone','carrier_email','carrier_tax_id','carrier_representative','carrier_position','vehicle_plate','vehicle_type','vehicle_capacity','vehicle_dimensions','vehicle_registration','vehicle_inspection_expiry','vehicle_special_equipment','vehicle_insurance','vehicle_gps','driver_name','driver_cccd','driver_phone','driver_license','driver_license_class','driver_license_expiry','driver_experience','driver_health','driver_training'];
    body.innerHTML=`<div class="ml-contract-section full"><h4>1. Thông tin giao dịch</h4><div class="ml-contract-fields">${['contract_no','contract_date','quantity','unit','pickup_address','delivery_address','pickup_contact','pickup_phone','pickup_time','main_freight','total_amount'].map(k=>inputFor(k,data[k])).join('')}</div></div>`+
      `<div class="ml-party-columns">${partySection('🟢 2. CHỦ HÀNG','owner',ownerView,data,'owner')}${partySection('🟠 3. CHỦ XE / NHÀ VẬN TẢI','carrier',carrierView,data,'carrier')}</div>`+
      `<div class="ml-contract-section full"><h4>4. Chi phí, xếp dỡ & ghi chú</h4><div class="ml-contract-fields">${['main_freight','surcharges','total_amount'].map(k=>inputFor(k,data[k])).join('')}</div><div class="ml-contract-optional-note">Các thông tin hàng hóa, giao nhận, xếp dỡ và ghi chú đã được phân về đúng cột Chủ hàng/Chủ xe để tránh nhập trùng.</div></div>`+
      contractTermsHtml()+
      `<div class="ml-contract-section full"><h4>5. Xác nhận điện tử</h4><div class="ml-contract-sign"><div class="ml-contract-check"><input id="mlContractAgree" type="checkbox" ${st.full?'checked disabled':''}><span>Tôi đã kiểm tra nội dung hợp đồng, các thông tin thuộc trách nhiệm của tôi và đồng ý xác nhận giao kết hợp đồng điện tử trên MEKONG LOOP.</span></div><div class="ml-contract-lock">Chủ hàng: <strong>${st.owner?'✓ Đã xác nhận':'Chưa xác nhận'}</strong> · Chủ xe: <strong>${st.carrier?'✓ Đã xác nhận':'Chưa xác nhận'}</strong></div></div></div>`;
    const save=$('mlContractSaveBtn'),conf=$('mlContractConfirmBtn'); if(save)save.disabled=st.full;
    if(conf){conf.disabled=st.full||((role()==='owner'&&st.owner)||(role()==='carrier'&&st.carrier));conf.textContent=st.full?'✓ Hợp đồng đã được hai bên xác nhận':'✓ Xác nhận hợp đồng điện tử';}
    return true;
  }catch(e){console.error('renderContract failed:',e);body.innerHTML=`<div class="ml-contract-section full"><h4>Thông tin hợp đồng</h4><div class="ml-contract-fields">${inputFor('contract_no',contractNo(m))}${inputFor('contract_date',new Date().toISOString().slice(0,10))}${inputFor('owner_name','Chủ hàng')}${inputFor('carrier_name','Nhà vận tải')}${inputFor('pickup_address','Chưa cập nhật')}${inputFor('delivery_address','Chưa cập nhật')}</div></div>`;if(status){status.textContent='Bản xem trước';status.className='ml-contract-status wait';}return false;}
}

window.openContractModal=async function(matchId){
 const m=getMatch(matchId);
 if(!m||String(m.status)!=='Đã xác nhận'){alert('Hợp đồng chỉ mở sau khi hai bên đã xác nhận ghép.');return;}
 activeContractMatchId=String(matchId); activeContractId=null;
 document.body.classList.add('modal-open');
 const modal=$('mlContractModal'); if(modal){modal.classList.add('show');modal.setAttribute('aria-hidden','false');}
 // Hiển thị hợp đồng NGAY LẬP TỨC từ dữ liệu giao dịch; không chờ Supabase.
 const localDraft={id:'local-'+String(matchId),match_id:Number(matchId),shipment_id:Number(m.shipment_id),trip_id:Number(m.trip_id),owner_id:getShipment(m.shipment_id)?.user_id||'',carrier_id:getTrip(m.trip_id)?.user_id||'',contract_no:contractNo(m),status:'draft',contract_data:baseData(m)};
 activeContractId=String(localDraft.id);
 const status=$('mlContractStatus');
 if(status){status.textContent='Đang tải bản xem trước…';status.className='ml-contract-status wait';}
 // Render bản xem trước trước khi gọi Supabase để hợp đồng không bị treo ở "Đang tải".
 const rendered=renderContract(localDraft,m);
 if(!rendered && status){status.textContent='Bản xem trước';status.className='ml-contract-status wait';}
 // Đồng bộ nền: không khóa giao diện nếu Supabase chậm/lỗi.
 try{
   await loadContracts(true);
   let c=currentContract(matchId);
   if(!c)c=await ensureContract(m);
   if(c){activeContractId=String(c.id);renderContract(c,m);if(status){status.textContent=contractState(c).full?'✓ Hai bên đã xác nhận hợp đồng':'Chờ xác nhận hợp đồng';status.className='ml-contract-status '+(contractState(c).full?'ok':'wait');}}
   else if(status){status.textContent='Bản xem trước · chưa đồng bộ';status.className='ml-contract-status wait';}
 }catch(e){
   console.warn('openContractModal sync:',e);
   if(status){status.textContent='Bản xem trước · kiểm tra kết nối';status.className='ml-contract-status wait';}
 }
};
window.closeContractModal=function(){const m=$('mlContractModal');if(m){m.classList.remove('show');m.setAttribute('aria-hidden','true');}activeContractId=null;activeContractMatchId=null;try{syncModalBodyLock();}catch(e){document.body.classList.remove('modal-open');}};
function collect(){const out={};document.querySelectorAll('#mlContractBody [data-contract-field]').forEach(el=>out[el.dataset.contractField]=el.value);return out;}
async function syncTripLicense(m,data){try{const t=getTrip(m.trip_id);const v=String(data.driver_license||'').replace(/\D/g,'');if(role()==='carrier'&&t&&v&&String(t.driver_license||'')!==v){const r=await db.from('bm_trips').update({driver_license:v}).eq('id',t.id);if(!r.error)t.driver_license=v;}}catch(e){console.warn('sync license:',e);}}
window.saveContractDraft=async function(){
 let c=currentContract(activeContractMatchId); const m=getMatch(activeContractMatchId); if(!m)return;
 if(!c || String(c.id).startsWith('local-')){c=await ensureContract(m);if(!c){alert('Chưa thể lưu: Supabase chưa tạo được hợp đồng. Hãy chạy SQL bm_contracts và kiểm tra đăng nhập/RLS.');return;}}
 const data={...(c.contract_data||{}),...collect()};
 const r=await withTimeout(db.from('bm_contracts').update({contract_data:data,updated_at:new Date().toISOString()}).eq('id',c.id),7000,'SAVE_CONTRACT_TIMEOUT');
 if(r.error){alert('Không lưu được hợp đồng: '+r.error.message);return;}c.contract_data=data;c.updated_at=new Date().toISOString();syncTripLicense(m,data);$('mlContractMsg').innerHTML='<span style="color:#087a4d">✓ Đã lưu thông tin hợp đồng.</span>';renderContract(c,m);
};
window.confirmElectronicContract=async function(){
 let c=currentContract(activeContractMatchId);const m=getMatch(activeContractMatchId);if(!m)return;
 const chk=$('mlContractAgree');if(!chk?.checked){alert('Vui lòng tích xác nhận đã kiểm tra nội dung hợp đồng.');return;}
 const missing=[...requiredFields].filter(k=>{const el=document.querySelector('#mlContractBody [data-contract-field="'+k+'"]');return el&&!String(el.value||'').trim();});
 if(missing.length){alert('Vui lòng bổ sung các thông tin bắt buộc: '+missing.map(labelFor).join(', '));return;}
 if(!c || String(c.id).startsWith('local-')){c=await ensureContract(m);if(!c){alert('Chưa thể xác nhận: chưa tạo được hợp đồng trên hệ thống. Hãy chạy SQL bm_contracts và kiểm tra đăng nhập/RLS.');return;}}
 const data={...(c.contract_data||{}),...collect()};const now=new Date().toISOString();const patch={contract_data:data,updated_at:now};
 if(role()==='owner'&&safe(c.owner_id)===uid()){patch.owner_confirmed_at=now;patch.owner_confirmed_by=uid();}
 else if(role()==='carrier'&&safe(c.carrier_id)===uid()){patch.carrier_confirmed_at=now;patch.carrier_confirmed_by=uid();}
 else{alert('Bạn không phải là bên của hợp đồng này.');return;}
 const ownerConfirmed=!!patch.owner_confirmed_at||!!c.owner_confirmed_at; const carrierConfirmed=!!patch.carrier_confirmed_at||!!c.carrier_confirmed_at;
 if(ownerConfirmed&&carrierConfirmed){patch.status='confirmed';patch.fully_confirmed_at=c.fully_confirmed_at||now;}
 const r=await db.from('bm_contracts').update(patch).eq('id',c.id).select('id');if(r.error){alert('Không thể xác nhận hợp đồng: '+r.error.message);return;}if(!r.data||!r.data.length){alert('Hệ thống chưa ghi được xác nhận (có thể do quyền RLS trên bảng bm_contracts). Hãy kiểm tra policy UPDATE cho chủ hàng/chủ xe.');return;}
 Object.assign(c,patch);syncTripLicense(m,data);renderContract(c,m);
 try{await db.from('bm_notifications').insert({user_id:role()==='owner'?c.carrier_id:c.owner_id,title:patch.status==='confirmed'?'📄 Hợp đồng đã được hai bên xác nhận':'📄 Hợp đồng chờ bạn xác nhận',message:patch.status==='confirmed'?`Hợp đồng ${c.contract_no} đã được hai bên xác nhận. Chủ hàng có thể thanh toán.`:`Bên ${role()==='owner'?'chủ hàng':'nhà vận tải'} đã xác nhận hợp đồng ${c.contract_no}. Vui lòng kiểm tra và xác nhận.`,type:'contract',notification_key:'contract:'+c.id+':'+(patch.status||'pending'),created_at:now});}catch(e){console.warn('contract notification:',e);}
 if(patch.status==='confirmed'){alert('🎉 Hợp đồng điện tử đã được hai bên xác nhận. Bây giờ Chủ hàng mới có thể bắt đầu thanh toán.');}
 else alert('✓ Bạn đã xác nhận hợp đồng. Đang chờ bên còn lại xác nhận.');
 _contractsLoadedAt=Date.now();try{window.renderAutoNotifications();}catch(e){}renderPayments();
};
window.mlContractIsConfirmed=async function(matchId){const c=currentContract(matchId)||((await loadContracts())&&currentContract(matchId));return contractState(c).full;};

// Chỉ cho phép thanh toán sau khi HỢP ĐỒNG đã được hai bên xác nhận.
const oldOpenPayment=window.openPaymentModal;
window.openPaymentModal=async function(matchId){const c=currentContract(matchId)||((await loadContracts())&&currentContract(matchId));if(!contractState(c).full){alert('🔒 Chưa thể thanh toán. Hai bên phải xác nhận Hợp đồng điện tử trước.');openContractModal(matchId);return;}return oldOpenPayment.apply(this,arguments);};

// Payment list: chặn nút thanh toán cho đến khi hợp đồng fully confirmed.
const oldRenderPayments=window.renderPayments;
window.renderPayments=async function(){await loadContracts();const box=document.getElementById('paymentList');if(!box){return oldRenderPayments?.();}
 const mine=(typeof matchesCache!=='undefined'?matchesCache:[]).filter(m=>!['Từ chối','Đã hủy'].includes(m.status)&&((role()==='owner'&&(typeof shipmentsCache!=='undefined'?shipmentsCache:[]).some(s=>safe(s.id)===safe(m.shipment_id)&&safe(s.user_id)===uid()))||(role()==='carrier'&&(typeof tripsCache!=='undefined'?tripsCache:[]).some(t=>safe(t.id)===safe(m.trip_id)&&safe(t.user_id)===uid()))));
 if(!mine.length){box.innerHTML='<div class="muted">Chưa có kết nối/đề nghị ghép đủ điều kiện để thanh toán.</div>';return;}
 const rows=mine.map(m=>{const p=typeof getPaymentForMatch==='function'?getPaymentForMatch(m.id):null;const c=currentContract(m.id);const full=contractState(c).full;const amount=typeof paymentAmountForMatch==='function'?Number(p?.amount||paymentAmountForMatch(m)||0):0;const s=getShipment(m.shipment_id),t=getTrip(m.trip_id);let action='';if(role()==='owner'&&String(m.status)==='Đã xác nhận'&&!full&&contractState(c).owner)action=`<span class="small" style="color:#b45309">✓ Đã xác nhận · Chờ chủ xe</span> <button class="btn" onclick="openContractModal('${escx(m.id)}')">👁 Xem hợp đồng</button>`;else if(role()==='owner'&&String(m.status)==='Đã xác nhận'&&!full)action=`<button class="btn green" onclick="openContractModal('${escx(m.id)}')">📄 Xem & xác nhận hợp đồng</button>`;else if(role()==='owner'&&String(m.status)==='Đã xác nhận'&&full&&(p?.status||'unpaid')==='unpaid')action=`<button class="btn green" onclick="openPaymentModal('${escx(m.id)}')">💳 Thanh toán ${fmtMoney(amount)} đ</button>`;else if(role()==='carrier'&&String(m.status)==='Đã xác nhận'&&!full&&contractState(c).carrier)action=`<span class="small" style="color:#b45309">✓ Đã xác nhận · Chờ chủ hàng</span> <button class="btn" onclick="openContractModal('${escx(m.id)}')">👁 Xem hợp đồng</button>`;else if(role()==='carrier'&&String(m.status)==='Đã xác nhận'&&!full)action=`<button class="btn" onclick="openContractModal('${escx(m.id)}')">📄 Xem & xác nhận hợp đồng</button>`;else if(!full)action='<span class="small muted">Chờ hai bên xác nhận hợp đồng</span>';else if(p?.status==='pending_admin')action='<span class="small">📷 Đã gửi minh chứng · Chờ Admin duyệt</span>';else if(p?.status==='held'||p?.status==='released')action=`<span class="small supportYes">🔒 ${escx(typeof paymentStatusLabel==='function'?paymentStatusLabel(p.status):'Đã thanh toán')}</span>`;else if(role()==='carrier')action='<span class="small muted">⏳ Chờ Chủ hàng thanh toán</span>';
 return `<div class="paymentItem"><div class="paymentTop"><div><b>📄 ${escx(c?.contract_no||('ML-HĐ-'+String(m.id).padStart(6,'0')))}</b><div class="small muted">${escx(s?.order_code||'Đơn')} ↔ ${escx(t?.trip_code||'Chuyến')}</div><div class="small muted">${route(s,t)}</div></div><div style="text-align:right"><div class="paymentAmount">${fmtMoney(amount)} đ</div><span class="paymentStatus ${full?'held':'unpaid'}">${full?(p?.status?escx(typeof paymentStatusLabel==='function'?paymentStatusLabel(p.status):p.status):'Hợp đồng đã xác nhận'):'Chờ xác nhận hợp đồng'}</span></div></div><div class="paymentFlow"><span class="done">1. Ghép</span><b class="paymentArrow">→</b><span class="done">2. Hai bên xác nhận hợp đồng</span><b class="paymentArrow">→</b><span class="${full?'active':'active'}">3. ${full?'Thanh toán':'Chờ hợp đồng'}</span><b class="paymentArrow">→</b><span>4. Giao hàng</span></div><div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">${action}</div></div>`;}).join('');box.innerHTML=rows;
};

// Thêm thẻ hợp đồng vào khu vực thông báo sau khi ghép đã được xác nhận.
const oldNotify=window.renderAutoNotifications;
window.renderAutoNotifications=function(){try{oldNotify&&oldNotify();}catch(e){console.warn('old notifications:',e);}setTimeout(async()=>{await loadContracts();const cards=[...document.querySelectorAll('#dashboardNotifications .matchCard')];(typeof matchesCache!=='undefined'?matchesCache:[]).filter(m=>String(m.status)==='Đã xác nhận').forEach(m=>{const s=getShipment(m.shipment_id),t=getTrip(m.trip_id);const card=cards.find(c=>c.textContent.includes(s?.order_code||'@@')&&c.textContent.includes(t?.trip_code||'##'));if(!card)return;const c=currentContract(m.id),st=contractState(c);card.querySelectorAll('[data-contract-card]').forEach(x=>x.remove());const wrap=document.createElement('div');wrap.setAttribute('data-contract-card','1');wrap.className='ml-contract-card '+(st.full?'ok':'wait');wrap.innerHTML=`<div class="row"><div><b>📄 Hợp đồng vận chuyển điện tử</b><div class="ml-contract-mini">${escx(c?.contract_no||contractNo(m))} · Chủ hàng ${st.owner?'✓':''} · Nhà vận tải ${st.carrier?'✓':''}</div></div><button class="btn ${st.full?'green':''}" type="button" onclick="openContractModal('${escx(m.id)}')">${(st.full||(role()==='owner'?st.owner:st.carrier))?'👁 Xem hợp đồng':'📄 Mở & xác nhận hợp đồng'}</button></div>${(!st.full&&(role()==='owner'?st.owner:st.carrier))?`<div class="ml-contract-mini" style="margin-top:7px;color:#b45309"><strong>✓ Bạn đã xác nhận hợp đồng.</strong> Đang chờ ${role()==='owner'?'chủ xe':'chủ hàng'} xác nhận.</div>`:st.full?'<div class="ml-contract-mini" style="margin-top:7px;color:#087a4d"><strong>Hợp đồng đã được hai bên xác nhận.</strong> Chủ hàng mới có thể thanh toán.</div>':'<div class="ml-contract-mini" style="margin-top:7px">Thanh toán chỉ mở sau khi cả hai bên xác nhận hợp đồng.</div>'}`;card.appendChild(wrap);if(role()==='owner'&&!st.full){const b=[...card.querySelectorAll('button')].find(x=>/Tiếp tục thanh toán/.test(x.textContent));if(b)b.remove();}});},80);};

// Mỗi lần dữ liệu được tải lại, cập nhật trạng thái hợp đồng và giao diện thanh toán.
const oldLoadAllData=window.loadAllData;
if(typeof oldLoadAllData==='function'&&!window.__mlV29LoadWrapped){window.__mlV29LoadWrapped=true;window.loadAllData=async function(){const r=await oldLoadAllData.apply(this,arguments);try{await loadContracts();window.renderAutoNotifications();if(document.getElementById('dashboardPaymentCard'))window.renderPayments();}catch(e){console.warn('contract sync:',e);}return r;};}

})();