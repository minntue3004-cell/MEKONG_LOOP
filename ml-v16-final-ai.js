(function(){
'use strict';
var PHONE='0799 255 796';
function $(id){return document.getElementById(id);}
function nrm(s){return String(s||'').toLowerCase().replace(/đ/g,'d').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9\s]/g,' ').replace(/(\d)([a-z])/g,'$1 $2').replace(/\s+/g,' ').trim();}
function has(x,p){return (' '+x+' ').indexOf(' '+p+' ')>-1;}
function fmt(n){try{return Number(n).toLocaleString('vi-VN');}catch(e){return String(n);}}
function role(){try{return String(typeof currentRole!=='undefined'?(currentRole||''):'').toLowerCase();}catch(e){return '';}}
function logged(){try{return !!(typeof currentUserId!=='undefined'&&currentUserId);}catch(e){return false;}}

/* ---------- Địa danh ---------- */
var PLACES=[
 ['TP. Hồ Chí Minh',['tp ho chi minh','thanh pho ho chi minh','ho chi minh','tphcm','tp hcm','hcm','sai gon','sg']],
 ['Cần Thơ',['can tho']],['An Giang',['an giang']],['Cà Mau',['ca mau']],['Vĩnh Long',['vinh long']],
 ['Đồng Tháp',['dong thap']],['Tiền Giang',['tien giang']],['Bến Tre',['ben tre']],['Trà Vinh',['tra vinh']],
 ['Sóc Trăng',['soc trang']],['Bạc Liêu',['bac lieu']],['Kiên Giang',['kien giang']],['Hậu Giang',['hau giang']],
 ['Long An',['long an']],['Tây Ninh',['tay ninh']],['Bình Dương',['binh duong']],['Đồng Nai',['dong nai']],
 ['Bà Rịa - Vũng Tàu',['ba ria vung tau','ba ria','vung tau']],['Lâm Đồng',['lam dong','da lat']],
 ['Đà Nẵng',['da nang']],['Hà Nội',['ha noi']]
];
function findPlaces(x){
  var found=[],padded=' '+x+' ';
  PLACES.forEach(function(p){
    var best=-1,len=0;
    p[1].forEach(function(a){var i=padded.indexOf(' '+a+' ');if(i>-1&&(best<0||a.length>len)){best=i;len=a.length;}});
    if(best>-1)found.push({name:p[0],idx:best,len:len});
  });
  found.sort(function(a,b){return a.idx-b.idx;});
  // loại trùng vùng chồng lấn (vd "ho chi minh" nằm trong "tp ho chi minh")
  return found;
}
function parseRoute(x){
  var pl=findPlaces(x),o=null,d=null;
  pl.forEach(function(p){
    var before=(' '+x).slice(Math.max(0,p.idx-8),p.idx+1);
    if(/ (tu|xuat phat|khoi hanh) $/.test(before)||/ (tu|xuat phat) \w*$/.test(before)){if(!o)o=p.name;}
    else if(/ (den|di|toi|ve|ra|vao|qua) $/.test(before)){if(!d)d=p.name;}
  });
  if(pl.length>=2){ if(!o&&!d){o=pl[0].name;d=pl[1].name;} else if(!o){o=pl.filter(function(p){return p.name!==d;})[0]; o=o&&o.name;} else if(!d){d=pl.filter(function(p){return p.name!==o;})[0]; d=d&&d.name;} }
  return {o:o,d:d,n:pl.length,any:pl.map(function(p){return p.name;})};
}
function samePl(a,b){return nrm(a)&&nrm(a)===nrm(b);}
function openTrips(){
  try{ if(typeof tripsCache!=='undefined'&&Array.isArray(tripsCache))
    return tripsCache.filter(function(t){return ['Hoàn tất','Đã hủy','Đã ghép'].indexOf(String(t.status||''))<0;}); }catch(e){}
  return null;
}
function openShipments(){
  try{ if(typeof shipmentsCache!=='undefined'&&Array.isArray(shipmentsCache))
    return shipmentsCache.filter(function(t){return ['Hoàn tất','Đã hủy','Đã ghép','Đã giao hàng'].indexOf(String(t.status||''))<0;}); }catch(e){}
  return null;
}

/* ---------- Số tiền trong câu hỏi ---------- */
function parseMoney(raw){
  var t=String(raw).toLowerCase().replace(/đ/g,'d').normalize('NFD').replace(/[\u0300-\u036f]/g,'');
  var re=/(\d+(?:[.,]\d+)*)\s*(trieu|tr|nghin|ngan|k|dong|d|vnd)?\b/g,m,best=0;
  while((m=re.exec(t))){
    var numStr=m[1],unit=m[2]||'',v;
    if(unit==='trieu'||unit==='tr')v=parseFloat(numStr.replace(/\./g,'').replace(',','.'))*1e6;
    else if(unit==='nghin'||unit==='ngan'||unit==='k')v=parseFloat(numStr.replace(/\./g,'').replace(',','.'))*1e3;
    else v=parseFloat(numStr.replace(/[.,]/g,''));
    if(isFinite(v)&&v>=100000){best=v;break;}
  }
  return best;
}

/* ---------- Câu trả lời ---------- */
var A={};
A.about=function(){return '🚛 **MEKONG LOOP** kết nối Chủ hàng với Nhà vận tải trên tuyến TP. Hồ Chí Minh – Đồng bằng sông Cửu Long, giúp tận dụng tải trống chiều về.\n\nQuy trình 4 bước:\n1) Đăng ký, chọn vai trò Chủ hàng hoặc Nhà vận tải.\n2) Đăng đơn (Chủ hàng) hoặc đăng chuyến (Nhà vận tải).\n3) Hệ thống gợi ý ghép → hai bên xác nhận hợp đồng điện tử.\n4) Vận chuyển, thanh toán và đánh giá sau giao hàng.';};
A.who=function(){return 'Mình là trợ lý MEKONG LOOP 🤖 Mình giải đáp về: đăng đơn, đăng chuyến, tìm chuyến theo tuyến, ghép/kết nối, chi phí, thanh toán, hồ sơ, theo dõi giao hàng và chính sách. Bạn cứ hỏi tự nhiên nhé!';};
A.backhaul=function(){return '🔁 **Chiều về** là khi xe giao hàng xong và quay lại với tải trống. Nhà vận tải đăng phần tải còn trống để có thêm hàng, giảm chạy rỗng; Chủ hàng có xe đúng tuyến với giá hợp lý hơn.\n\nHệ thống ưu tiên gợi ý chuyến chiều về khi tuyến của đơn khớp với hướng quay đầu của xe.';};
A.owner_post=function(){
  var pre='';
  if(role()==='carrier')pre='ℹ️ Tài khoản của bạn đang là Nhà vận tải nên chỉ thấy mục Đăng chuyến; mục Đăng đơn dành cho tài khoản Chủ hàng.\n\n';
  else if(!logged())pre='ℹ️ Bạn cần đăng nhập trước khi đăng đơn.\n\n';
  return pre+'📦 **Đăng đơn (Chủ hàng):**\n1) Hoàn tất Hồ sơ (CCCD + 2 ảnh).\n2) Vào **Đăng đơn** → chọn điểm lấy/điểm giao (tỉnh/thành, phường/xã, địa chỉ).\n3) Nhập ngày giờ lấy hàng, loại hàng, khối lượng/kích thước, yêu cầu xe và bảo quản.\n4) Đăng đơn rồi vào **Tìm phù hợp** để xem xe gợi ý và gửi đề nghị kết nối.\n\nĐăng đơn không mất phí.';
};
A.carrier_post=function(){
  var pre='';
  if(role()==='owner')pre='ℹ️ Tài khoản của bạn đang là Chủ hàng nên chỉ thấy mục Đăng đơn; mục Đăng chuyến dành cho tài khoản Nhà vận tải.\n\n';
  else if(!logged())pre='ℹ️ Bạn cần đăng nhập trước khi đăng chuyến.\n\n';
  return pre+'🚛 **Đăng chuyến (Nhà vận tải):**\n1) Hoàn tất Hồ sơ và thông tin xe.\n2) Vào **Đăng chuyến** → nhập điểm xuất phát, điểm đến, ngày giờ.\n3) Khai báo loại xe, tải trọng còn trống và giá cước — hệ thống hiện phí nền tảng 2,5% mỗi bên, số tiền bạn thực nhận và tổng khách trả.\n4) Sau khi đăng, vào **Tìm phù hợp** để chọn đơn hàng gợi ý.\n\nĐăng chuyến không mất phí. Khi ghép thành công, Chủ xe bị trừ phí nền tảng 2,5% trên phần cước vận chuyển.';
};
A.route=function(q,x){
  var r=parseRoute(x),trips=openTrips(),head;
  if(r.o&&r.d)head='🔎 Tuyến **'+r.o+' → '+r.d+'**';
  else if(r.d)head='🔎 Các chuyến đi **'+r.d+'**';
  else if(r.o)head='🔎 Các chuyến xuất phát từ **'+r.o+'**';
  else head='🔎 Tìm chuyến theo tuyến';
  var body='';
  if(trips&&trips.length&&(r.o||r.d)){
    var same=trips.filter(function(t){return (!r.o||samePl(t.origin,r.o))&&(!r.d||samePl(t.destination,r.d));});
    var back=(r.o&&r.d)?trips.filter(function(t){return samePl(t.origin,r.d)&&samePl(t.destination,r.o);}):[];
    if(same.length||back.length){
      body=': hiện có **'+same.length+'** chuyến đang mở'+((r.o&&r.d)?(' và **'+back.length+'** chuyến chiều ngược lại (có thể ghép chiều về)'):'')+'.';
    }else{
      body=': hiện chưa thấy chuyến đang mở khớp tuyến này.\nBạn có thể đăng đơn để nhà vận tải thấy và chủ động liên hệ, hoặc thử đổi ngày/điểm đến gần đó.';
    }
  }else if(!trips||!trips.length){
    body=': dữ liệu chuyến xe hiển thị đầy đủ trong mục **Khám phá**'+(logged()?'.':' (một số thông tin cần đăng nhập).');
  }else{
    body=':';
  }
  return head+body+'\n\nCách xem: vào **Khám phá** hoặc **Tìm phù hợp** → chọn điểm đi, điểm đến, ngày vận chuyển và loại xe để lọc. Chuyến nào còn đủ tải trống sẽ được ưu tiên hiển thị.';
};
A.find_orders=function(q){
  if(role()==='carrier'){
    return '📋 Mình đã liệt kê bên dưới các đơn phù hợp với chuyến của bạn (nếu có). Bạn bấm chọn đơn để đưa vào phần ghép và kiểm tra lại tải trọng, giờ lấy hàng trước khi gửi đề nghị.';
  }
  return '📋 Gợi ý đơn phù hợp dành cho **Nhà vận tải**: đăng nhập tài khoản Nhà vận tải, đăng chuyến, rồi vào **Tìm phù hợp** — hệ thống sẽ chấm điểm các đơn theo tuyến, thời gian, loại xe và tải trống.';
};
A.connect=function(q,x){
  var s1,s2;
  if(/\b(chu xe|nha van tai|tai xe|xe)\b/.test(x)&&!/\b(chu hang)\b/.test(x)){
    s1='1) Đăng đơn (nếu chưa có), vào **Tìm phù hợp** và chọn chuyến xe đúng tuyến, đúng ngày, còn đủ tải.';
    s2='2) Gửi đề nghị kết nối tới chủ xe; chủ xe xem và xác nhận.';
  }else if(/\b(chu hang|don hang|don)\b/.test(x)){
    s1='1) Đăng chuyến (nếu chưa có), vào **Tìm phù hợp** và chọn đơn hàng phù hợp tải trống.';
    s2='2) Gửi đề nghị kết nối tới chủ hàng; chủ hàng xem và xác nhận.';
  }else{
    s1='1) Vào **Tìm phù hợp** (hoặc Khám phá) và chọn đơn/chuyến đúng tuyến, ngày, tải trọng.';
    s2='2) Gửi đề nghị kết nối; bên kia xem và xác nhận.';
  }
  return '🤝 **Cách kết nối:**\n'+s1+'\n'+s2+'\n3) Hai bên thỏa thuận, hệ thống tạo Hợp đồng vận chuyển điện tử để cùng xác nhận.\n4) Sau khi xác nhận ghép, mục **Trao đổi** trong Quản lý mở để nhắn tin, rồi sang bước thanh toán.\n\nLưu ý: gợi ý ghép chỉ là đề xuất — chưa phát sinh hợp đồng cho đến khi hai bên xác nhận.';
};
A.distance=function(){return '📏 Nhà vận tải có thể đặt phạm vi ghép tối đa **20 km** quanh điểm nhận/giao trên tuyến của chuyến. Đây chỉ là tiêu chí gợi ý ghép, **không** giới hạn độ dài cả tuyến vận chuyển. Hệ thống không đề xuất giao dịch vượt phạm vi bạn đã đặt, trừ khi bạn tự chọn.';};
A.chat_partner=function(){return '💬 Nhắn tin với đối tác chỉ mở **sau khi hai bên đã xác nhận ghép**.\nCách dùng: vào **Quản lý** → mục **Trao đổi** → chọn giao dịch đã xác nhận → nhập tin nhắn và gửi.\n\nTrước đó, bạn trao đổi thông qua đề nghị kết nối và các thông tin trên đơn/chuyến.';};
A.cost=function(q){
  var base='💰 **Chi phí Chủ hàng trả** = cước vận chuyển (do chủ xe báo) + bốc xếp/phụ phí (nếu có) + **phí nền tảng 2,5%** trên cước. Chủ xe bị trừ **2,5%** trên cước khi nhận tiền (tổng phí nền tảng 5%, chia đều hai bên).\n\nSố tiền cuối cùng xem trong giao dịch đã kết nối; số dự toán ban đầu chỉ để tham khảo.';
  var v=parseMoney(q);
  if(v>=100000&&v<=5e9){
    var fee=Math.round(v*0.025/1000)*1000;
    base+='\n\n🧮 Ví dụ cước **'+fmt(v)+' đ**: phí nền tảng 2,5% mỗi bên ≈ '+fmt(fee)+' đ → Chủ hàng trả ≈ **'+fmt(v+fee)+' đ** (chưa gồm bốc xếp/phụ phí); chủ xe nhận ≈ **'+fmt(v-fee)+' đ** sau khi trừ '+fmt(fee)+' đ.';
  }
  return base;
};
A.fee_post=function(){return '🆓 Đăng đơn và đăng chuyến **không tính phí**.\nKhi hai bên ghép thành công: Chủ hàng trả cước + phụ phí (nếu có) + **phí nền tảng 2,5%** trên cước; Chủ xe bị trừ **2,5%** phí nền tảng trên phần cước.\nHủy sát giờ có thể phát sinh phí hủy 10%–50% cước tùy thời điểm.';};
A.cancel=function(){return '⚠️ **Hủy/đổi lịch:** hủy sát giờ có thể phát sinh phí hủy từ **10% đến 50%** cước tùy thời điểm hủy (xem Điều 24, 25 và 35 trong Chính sách). Hủy càng sớm càng tốt và thông báo cho đối tác qua mục Trao đổi.\nNếu cần xử lý trường hợp cụ thể, liên hệ hỗ trợ '+PHONE+'.';};
A.payment=function(){return '💳 **Thanh toán trên MEKONG LOOP:**\n1) Sau khi hai bên xác nhận hợp đồng và chi phí đã chốt, Chủ hàng vào **Quản lý → Thanh toán**.\n2) Kiểm tra đúng mã giao dịch, tuyến và số tiền.\n3) Chuyển khoản/quét QR theo thông tin hiển thị.\n4) Tải ảnh minh chứng giao dịch (nhìn rõ số tiền, thời gian — không dùng ảnh QR thay minh chứng).\n5) Giao dịch ở trạng thái **Chờ Admin duyệt**; được duyệt xong mới ghi nhận tiền giữ bảo đảm và tiếp tục giao hàng.\n\n⚠️ Hiện chưa tự động nhận/chuyển tiền qua ngân hàng, VNPay hay MoMo — Admin duyệt thủ công.';};
A.payout=function(){return '🏦 Sau khi giao hàng thành công, giao dịch chuyển sang bước **đối soát**. Thông tin ngân hàng nhận tiền bạn khai trong **Hồ sơ**. Chủ xe nhận phần cước vận chuyển sau khi trừ phí nền tảng 2,5% (Chủ hàng cũng trả thêm 2,5%).\nTiền được chuyển trong vòng **24 giờ** kể từ khi Chủ hàng xác nhận hoàn tất (nếu không có tranh chấp). Nếu quá hạn, vui lòng liên hệ hỗ trợ '+PHONE+'.';};
A.profile=function(){return '🪪 **Hồ sơ:** nhập họ tên, SĐT, email, CCCD hợp lệ và tải **2 ảnh CCCD** (mặt trước, mặt sau) — bắt buộc trước khi đăng đơn/đăng chuyến. Nếu có doanh nghiệp: thêm mã số thuế, địa chỉ. Thông tin ngân hàng nhận tiền cũng khai tại đây.\nNhà vận tải có thể được yêu cầu thêm GPLX, giấy đăng ký và kiểm định xe.';};
A.account=function(){return '👤 Bạn xem được nội dung công khai mà chưa cần đăng nhập. Muốn đăng đơn/đăng chuyến, gửi đề nghị kết nối, thanh toán thì cần tài khoản.\nBấm nút tài khoản ở góc trên → **Đăng ký / Đăng nhập** và chọn vai trò **Chủ hàng** hoặc **Nhà vận tải**. Không đăng nhập được hoặc quên mật khẩu: liên hệ '+PHONE+'.';};
A.tracking=function(){return '📍 Sau khi ghép, theo dõi tiến độ trong **Quản lý**. Nhà vận tải cập nhật từng bước giao hàng; các bước cần bằng chứng sẽ yêu cầu tải ảnh trước khi xác nhận. Chủ hàng xem trạng thái và ảnh bằng chứng ngay tại đó.';};
A.review=function(){return '⭐ Sau khi giao hàng hoàn tất, hai bên có thể **đánh giá** nhau trong Quản lý. Đánh giá cùng việc xác thực hồ sơ giúp bạn chọn đối tác đáng tin cậy — hãy xem điểm và nhận xét trước khi gửi đề nghị kết nối.';};
A.cargo=function(){return '📦 Khi đăng đơn hãy ghi rõ: loại hàng, khối lượng, số kiện, kích thước, yêu cầu bảo quản (hàng lạnh, dễ vỡ…) và loại xe cần. Chọn xe đủ tải và đúng đặc tính hàng (xe thường, xe lạnh, container…).\nHàng cấm hoặc hàng có điều kiện chưa đủ giấy phép **không** được đăng/vận chuyển (Điều 12).';};
A.incident=function(){return '🛠️ Hàng hư hỏng, thiếu hoặc giao trễ: trách nhiệm được xác định theo nguyên nhân, nội dung hợp đồng và quy định pháp luật (mục Sự cố & bồi thường trong Chính sách).\nBạn nên chụp ảnh, giữ trao đổi và báo ngay qua '+PHONE+' để được hỗ trợ.';};
A.area=function(){return '🗺️ Hiện MEKONG LOOP tập trung tại **TP. Hồ Chí Minh và Đồng bằng sông Cửu Long**. Bạn có thể đăng tuyến giữa các tỉnh/thành trong khu vực này.';};
A.support=function(){return '📞 Hỗ trợ trực tiếp: **'+PHONE+'**.\nĐiều khoản, Bảo mật, Thanh toán và Chính sách xem ở cuối trang hoặc mục Chính sách.';};
A.thanks=function(){return 'Không có gì ạ 😊 Cần hỏi thêm về đăng đơn, đăng chuyến, chi phí hay thanh toán, cứ nhắn mình nhé!';};
A.bye=function(){return 'Chào bạn nhé 👋 Chúc bạn vận chuyển thuận lợi!';};
A.greet=function(){return 'Xin chào 👋 Bạn muốn hỏi về việc gì: tìm chuyến, đăng đơn, đăng chuyến, chi phí hay thanh toán?';};
A.ack=function(){return 'Bạn cần mình hỗ trợ thêm phần nào? Ví dụ: tìm chuyến theo tuyến, đăng đơn, chi phí, thanh toán, hồ sơ.';};

var INTENTS=[
 ['find_orders',[['tim hang',4],['tim don',4],['hang phu hop',5],['don phu hop',5],['de xuat hang',4],['de xuat don',4],['goi y don',4],['goi y hang',4]],'tìm đơn phù hợp'],
 ['fee_post',[['mat phi',7],['mien phi',7],['co phi khong',7],['phi dang',7],['hoa hong',7],['phi su dung',6]],'phí đăng'],
 ['cost',[['chi phi',4],['gia cuoc',5],['cuoc',3],['tra bao nhieu',4],['bao nhieu',2],['tinh sao',3],['tinh the nao',4],['tinh nhu the nao',4],['tinh tien',4],['bao nhieu tien',4],['phi nen tang',5],['bao gia',3],['gia',1],['tinh phi',4],['phi van chuyen',5]],'chi phí'],
 ['cancel',[['huy',3],['huy don',5],['huy chuyen',5],['phi huy',5],['hoan tien',4],['doi lich',3],['doi gio',3]],'hủy/đổi lịch'],
 ['payment',[['thanh toan',5],['chuyen khoan',4],['minh chung',5],['qr',3],['dat coc',4],['tra tien',4],['da thanh toan',5],['han thanh toan',5],['vnpay',4],['momo',4],['ngan hang',2]],'thanh toán'],
 ['payout',[['nhan tien',5],['rut tien',5],['doi soat',4],['khi nao nhan tien',6],['tien ve',3],['giai ngan',5]],'nhận tiền'],
 ['chat_partner',[['nhan tin',5],['chat voi',4],['tin nhan',4],['trao doi',3],['lien lac voi',4],['noi chuyen',4],['so dien thoai chu',4]],'nhắn tin'],
 ['connect',[['ket noi',5],['ghep',4],['ghep don',5],['ghep hang',5],['matching',5],['match',4],['de nghi',3],['xac nhan ghep',5],['hop dong',3]],'kết nối/ghép'],
 ['distance',[['khoang cach',5],['20 km',5],['ban kinh',4],['pham vi ghep',5],['bao nhieu km',4]],'khoảng cách ghép'],
 ['backhaul',[['chieu ve',6],['chay rong',6],['tan dung',4],['tai trong con',3],['tai trong trong',4],['tai trong',1]],'chiều về'],
 ['route',[['tim chuyen',5],['xem chuyen',5],['chuyen xe',3],['tuyen',3],['hanh trinh',3],['khoi hanh',2],['xuat phat',2],['di',0]],'tìm chuyến'],
 ['owner_post',[['co hang',4],['dang don',6],['dang hang',5],['chu hang',2],['gui hang',4],['can tim xe',5],['tim xe',4],['can van chuyen',4],['dang nhu cau',5],['can chuyen hang',5],['van chuyen hang',3],['hang can van chuyen',5]],'đăng đơn'],
 ['carrier_post',[['co xe',4],['dang chuyen',6],['dang xe',5],['nha van tai',2],['chu xe',2],['con cho',4],['xe con trong',5],['dang tai trong',5],['xe di ve',4]],'đăng chuyến'],
 ['profile',[['ho so',5],['cccd',5],['can cuoc',5],['xac minh',4],['xac thuc',4],['ma so thue',4],['giay phep lai xe',4],['gplx',4],['kiem dinh',3],['mat truoc',3],['mat sau',3]],'hồ sơ'],
 ['account',[['dang nhap',5],['dang ky',4],['tai khoan',3],['quen mat khau',6],['mat khau',4],['vai tro',4],['doi vai tro',5],['dang xuat',4]],'tài khoản'],
 ['tracking',[['theo doi',5],['trang thai',4],['dang o dau',6],['vi tri',4],['tien do',4],['anh bang chung',4],['da giao',3]],'theo dõi giao hàng'],
 ['review',[['danh gia',5],['review',4],['uy tin',4],['tin cay',4],['diem sao',3]],'đánh giá'],
 ['cargo',[['loai hang',5],['hang cam',5],['hang nguy hiem',5],['hang lanh',4],['xe lanh',4],['container',4],['khoi luong',3],['kich thuoc',3],['bao quan',4],['loai xe',4],['xe tai',3],['hang de vo',4],['bao nhieu tan',4]],'loại hàng/xe'],
 ['incident',[['hu hong',5],['mat hang',5],['den bu',5],['boi thuong',5],['giao tre',5],['su co',5],['khieu nai',5],['tranh chap',5],['bi mat',3]],'sự cố/bồi thường'],
 ['area',[['khu vuc',4],['tinh nao',4],['pham vi hoat dong',5],['dbscl',5],['dong bang',4],['o dau',2]],'khu vực'],
 ['support',[['ho tro',3],['lien he',5],['hotline',5],['admin',4],['chinh sach',4],['dieu khoan',4],['bao mat',4],['quy che',4],['nhan vien',4],['tong dai',5]],'hỗ trợ/chính sách'],
 ['who',[['ban la ai',6],['bot la gi',5],['tro ly la gi',5],['ban lam duoc gi',6],['giup duoc gi',6],['ho tro gi',4],['lam duoc gi',5]],'về trợ lý'],
 ['about',[['mekong loop',2],['mekong',1],['nen tang',2],['gioi thieu',5],['la gi',1],['hoat dong',3],['cach thuc hoat dong',6],['quy trinh',3],['may buoc',4],['bat dau',3],['huong dan',2]],'giới thiệu nền tảng']
];
var LABEL={};INTENTS.forEach(function(i){LABEL[i[0]]=i[2];});

function classify(q){
  var x=nrm(q);
  if(!x)return {id:null,x:x};
  if(/^(xin chao|chao|hello|hi|alo|hey|chao ban|chao bot)( ban| bot| em| ad| admin)?$/.test(x))return {id:'greet',x:x};
  if(/^(cam on|camon|thanks|thank you|thank|cam on ban)( nhieu| ban)?$/.test(x)||has(x,'cam on')||has(x,'thanks'))return {id:'thanks',x:x};
  if(/^(tam biet|bye|bai bai|goodbye)$/.test(x))return {id:'bye',x:x};
  if(/^(ok|oke|okay|vang|da|duoc|co|uh|um|u|roi|hieu roi)$/.test(x))return {id:'ack',x:x};
  var scores=[];
  INTENTS.forEach(function(it){
    var s=0;it[1].forEach(function(k){if(k[1]>0&&has(x,k[0]))s+=k[1];});
    if(s>0)scores.push({id:it[0],s:s});
  });
  // Địa danh + từ khóa tuyến → tìm chuyến
  var r=parseRoute(x);
  if(r.n>=1&&(has(x,'tim')||has(x,'xem')||has(x,'chuyen')||has(x,'xe')||has(x,'tuyen')||has(x,'di')||has(x,'den')||has(x,'tu'))){
    var f=scores.filter(function(a){return a.id==='route';})[0];
    var bonus=r.n>=2?6:3;
    if(f)f.s+=bonus;else scores.push({id:'route',s:bonus+1});
  }
  scores.sort(function(a,b){return b.s-a.s;});
  if(!scores.length||scores[0].s<3)return {id:null,x:x};
  var out={id:scores[0].id,x:x,s:scores[0].s};
  if(scores[1]&&scores[1].s>=Math.max(4,scores[0].s*0.75)&&scores[1].id!==scores[0].id)out.alt=scores[1].id;
  return out;
}
function answer(q){
  var c=classify(q);
  if(!c.id)return {id:null,text:null};
  var t=A[c.id](q,c.x);
  if(c.alt)t+='\n\n💡 Bạn cũng có thể đang hỏi về **'+LABEL[c.alt]+'** — gõ “'+LABEL[c.alt]+'” để mình giải thích riêng.';
  return {id:c.id,text:t};
}
window.mlAIAnswer=answer;
window.aiAnswer=function(q){var a=answer(q);return a.text;};

/* ---------- Giao diện tin nhắn ---------- */
function escHtml(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
window.addAIMessage=function(text,type){
  var b=$('aiBody');if(!b)return null;
  var d=document.createElement('div');d.className='aiMsg '+(type||'bot');
  d.innerHTML=escHtml(text).replace(/\*\*(.+?)\*\*/g,'<strong>$1</strong>');
  b.appendChild(d);b.scrollTop=b.scrollHeight;return d;
};
var busy=false;
window.askMEKONGAI=function(q){
  q=String(q||'').trim();if(!q)return;
  window.addAIMessage(q,'user');
  var typing=window.addAIMessage('…','bot');if(typing)typing.classList.add('typing');
  var res=answer(q);
  setTimeout(function(){
    if(typing&&typing.parentNode)typing.parentNode.removeChild(typing);
    if(res.text){
      window.addAIMessage(res.text,'bot');
      if(res.id==='find_orders'&&typeof window.showAICompatibleOrders==='function'){setTimeout(function(){window.showAICompatibleOrders(q);},120);}
      else if(typeof window.hideAIOrderSuggestions==='function'){window.hideAIOrderSuggestions();}
    }else{
      var short=q.length>60?q.slice(0,57)+'…':q;
      var m=window.addAIMessage('Mình chưa hiểu rõ câu “'+short+'”. Bạn thử hỏi cụ thể hơn, ví dụ: “tìm chuyến từ Cần Thơ đi TP.HCM”, “cách đăng đơn”, “phí nền tảng là bao nhiêu”, “thanh toán thế nào”. Hoặc gọi hỗ trợ '+PHONE+'.','bot');
      try{if(typeof sendUnknownQuestionToAdmin==='function'){Promise.resolve(sendUnknownQuestionToAdmin(q)).then(function(ok){if(ok&&m)m.innerHTML+='<br><small>Mình đã ghi nhận câu hỏi này để quản trị viên bổ sung.</small>';});}}catch(e){}
    }
  },320);
};
window.sendMEKONGAI=function(){
  var i=$('aiInput');var q=i&&i.value?i.value.trim():'';if(!q)return;
  i.value='';window.askMEKONGAI(q);
};
})();


(function(){
'use strict';
var fab=document.getElementById('aiFab'),box=document.getElementById('mekongAI');
if(!fab||!box)return;
var head=box.querySelector('.aiHead');
var KEY='mekong_ai_group_v16',M=12,GAP=10;
var st={fx:1,fy:1,place:'above',alignRight:true};
function c01(v){return Math.max(0,Math.min(1,v));}
try{var sv=JSON.parse(localStorage.getItem(KEY)||'null');if(sv&&isFinite(sv.fx)&&isFinite(sv.fy)){st.fx=c01(+sv.fx);st.fy=c01(+sv.fy);}}catch(e){}
function save(){try{localStorage.setItem(KEY,JSON.stringify({fx:st.fx,fy:st.fy}));}catch(e){}}

/* vùng an toàn (tai thỏ, thanh home) */
var probe=document.createElement('div');
probe.style.cssText='position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)';
document.body.appendChild(probe);
function insets(){var cs=getComputedStyle(probe);return {t:parseFloat(cs.paddingTop)||0,b:parseFloat(cs.paddingBottom)||0};}

/* vùng nhìn thấy thật (đã trừ bàn phím trên điện thoại) */
function area(){
  var v=window.visualViewport,i=insets(),x=0,y=0,w=window.innerWidth,h=window.innerHeight;
  if(v){x=v.offsetLeft;y=v.offsetTop;w=v.width;h=v.height;}
  return {L:x+M,T:y+M+i.t,R:x+w-M,B:y+h-M-i.b};
}
function setPos(el,x,y){
  el.style.setProperty('left',Math.round(x)+'px','important');
  el.style.setProperty('top',Math.round(y)+'px','important');
  el.style.setProperty('right','auto','important');
  el.style.setProperty('bottom','auto','important');
}
function fabSize(){return {w:fab.offsetWidth||56,h:fab.offsetHeight||56};}

function placeBox(A,x,y,fw,fh){
  var availW=A.R-A.L,availH=A.B-A.T;
  var bw=Math.min(availW,400),pref=availW<520?Math.min(500,availH*0.7):Math.min(560,availH);
  var above=y-A.T-GAP,below=A.B-(y+fh)-GAP,need=Math.min(pref,300);
  var place=st.place;
  if(place==='above'&&above<need&&below>above)place='below';
  else if(place==='below'&&below<need&&above>below)place='above';
  st.place=place;
  var bh=Math.max(0,Math.min(pref,place==='above'?above:below)),left,top;
  if(bh<170){ /* quá thấp (điện thoại nằm ngang): đặt cạnh nút thay vì trên/dưới */
    bh=Math.min(pref,availH);
    bw=Math.max(240,Math.min(bw,availW-fw-GAP));
    top=A.T;
    left=(x+fw/2>(A.L+A.R)/2)?x-GAP-bw:x+fw+GAP;
  }else{
    top=place==='above'?y-GAP-bh:y+fh+GAP;
    left=st.alignRight?x+fw-bw:x;
  }
  left=Math.max(A.L,Math.min(A.R-bw,left));
  top=Math.max(A.T,Math.min(A.B-bh,top));
  box.style.setProperty('width',Math.round(bw)+'px','important');
  box.style.setProperty('height',Math.round(bh)+'px','important');
  setPos(box,left,top);
  box.classList.toggle('ml-compact',bh<360);
  box.classList.toggle('ml-tiny',bh<260);
}
function layout(){
  var A=area(),s=fabSize();
  var maxX=Math.max(A.L,A.R-s.w),maxY=Math.max(A.T,A.B-s.h);
  var x=A.L+(maxX-A.L)*st.fx,y=A.T+(maxY-A.T)*st.fy;
  setPos(fab,x,y);
  if(box.classList.contains('show'))placeBox(A,x,y,s.w,s.h);
}
var raf=0;
function schedule(){if(raf)return;raf=requestAnimationFrame(function(){raf=0;if(!drag)layout();});}

/* ---- Mở / đóng ---- */
var coarse=window.matchMedia&&matchMedia('(pointer:coarse)').matches;
window.toggleMEKONGAI=function(force){
  var open=(typeof force==='boolean')?force:!box.classList.contains('show');
  box.classList.toggle('show',open);
  box.setAttribute('aria-hidden',open?'false':'true');
  fab.setAttribute('aria-expanded',open?'true':'false');
  if(open){
    var A=area(),r=fab.getBoundingClientRect();
    st.alignRight=(r.left+r.width/2)>(A.L+A.R)/2;
    st.place=(r.top+r.height/2)>(A.T+A.B)/2?'above':'below';
    layout();
    var b=document.getElementById('aiBody');if(b)b.scrollTop=b.scrollHeight;
    if(!coarse)setTimeout(function(){var i=document.getElementById('aiInput');if(i)i.focus();},80);
  }
};
document.addEventListener('keydown',function(e){if(e.key==='Escape'&&box.classList.contains('show'))window.toggleMEKONGAI(false);});

/* ---- Kéo: nút nổi + khung chat di chuyển như MỘT khối ---- */
var drag=null,suppressUntil=0;
function down(e,handle){
  if(e.pointerType==='mouse'&&e.button!==0)return;
  if(handle===head&&e.target.closest&&e.target.closest('button,a,input,textarea,select'))return;
  var open=box.classList.contains('show');
  var fr=fab.getBoundingClientRect(),br=open?box.getBoundingClientRect():null;
  var U=br?{l:Math.min(fr.left,br.left),t:Math.min(fr.top,br.top),r:Math.max(fr.right,br.right),b:Math.max(fr.bottom,br.bottom)}:{l:fr.left,t:fr.top,r:fr.right,b:fr.bottom};
  drag={id:e.pointerId,h:handle,sx:e.clientX,sy:e.clientY,fr:fr,br:br,U:U,moved:false};
  try{handle.setPointerCapture(e.pointerId);}catch(_){}
  e.preventDefault();
}
function move(e){
  if(!drag||e.pointerId!==drag.id)return;
  var dx=e.clientX-drag.sx,dy=e.clientY-drag.sy;
  if(!drag.moved){if(Math.abs(dx)<6&&Math.abs(dy)<6)return;drag.moved=true;fab.classList.add('dragging');box.classList.add('dragging');}
  var A=area(),U=drag.U;
  var minDx=A.L-U.l,maxDx=A.R-U.r,minDy=A.T-U.t,maxDy=A.B-U.b;
  dx=maxDx<minDx?minDx:Math.max(minDx,Math.min(maxDx,dx));
  dy=maxDy<minDy?minDy:Math.max(minDy,Math.min(maxDy,dy));
  setPos(fab,drag.fr.left+dx,drag.fr.top+dy);
  if(drag.br)setPos(box,drag.br.left+dx,drag.br.top+dy);
  e.preventDefault();
}
function up(e){
  if(!drag||e.pointerId!==drag.id)return;
  var d=drag;drag=null;
  try{d.h.releasePointerCapture(e.pointerId);}catch(_){}
  fab.classList.remove('dragging');box.classList.remove('dragging');
  if(!d.moved)return;
  suppressUntil=Date.now()+400;
  var A=area(),s=fabSize(),fr=fab.getBoundingClientRect();
  var maxX=Math.max(A.L,A.R-s.w),maxY=Math.max(A.T,A.B-s.h);
  st.fx=maxX>A.L?c01((fr.left-A.L)/(maxX-A.L)):1;
  st.fy=maxY>A.T?c01((fr.top-A.T)/(maxY-A.T)):1;
  if(box.classList.contains('show')){
    var br=box.getBoundingClientRect();
    st.place=br.top<fr.top?'above':'below';
    st.alignRight=Math.abs(br.right-fr.right)<=Math.abs(br.left-fr.left);
  }
  save();layout();
}
[fab,head].forEach(function(h){
  if(!h)return;
  h.addEventListener('pointerdown',function(e){down(e,h);});
  h.addEventListener('pointermove',move);
  h.addEventListener('pointerup',up);
  h.addEventListener('pointercancel',up);
});
window.addEventListener('click',function(e){
  if(Date.now()<suppressUntil&&e.target.closest&&e.target.closest('#aiFab')){e.stopImmediatePropagation();e.preventDefault();}
},true);

window.addEventListener('resize',schedule,{passive:true});
window.addEventListener('orientationchange',function(){setTimeout(schedule,200);});
if(window.visualViewport){
  window.visualViewport.addEventListener('resize',schedule,{passive:true});
  window.visualViewport.addEventListener('scroll',schedule,{passive:true});
}
var inp=document.getElementById('aiInput');
if(inp)inp.addEventListener('keydown',function(e){if(e.key==='Enter'&&!e.isComposing){e.preventDefault();window.sendMEKONGAI();}});
if(inp)inp.addEventListener('focus',function(){setTimeout(schedule,150);setTimeout(schedule,450);});
window.addEventListener('load',schedule);
layout();
})();
