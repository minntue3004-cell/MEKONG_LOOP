(function(){
  'use strict';
  const $=id=>document.getElementById(id);
  const escv=v=>typeof esc==='function'?esc(String(v??'')):String(v??'').replace(/[&<>'"]/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[m]));
  const money=v=>typeof fmtMoney==='function'?fmtMoney(Number(v||0)):Number(v||0).toLocaleString('vi-VN');
  const num=v=>Number(v||0);

  /* ---------- 1) Điều khoản hợp đồng ---------- */
  const TERMS=[
    ['Điều 1. Đối tượng hợp đồng','Chủ hàng thuê dịch vụ vận chuyển và Nhà vận tải nhận vận chuyển hàng hóa theo đơn hàng, chuyến xe và thông tin đã được hai bên xác nhận trên MEKONG LOOP.'],
    ['Điều 2. Ghép đơn','Đơn hàng được ghép khi đáp ứng điều kiện về tuyến, thời gian, tải trọng/dung tích, loại hàng và bán kính điểm lấy hàng theo thuật toán của hệ thống. Mỗi đơn vẫn được theo dõi và tính chi phí riêng trong nhóm ghép.'],
    ['Điều 3. Cước vận chuyển','Cước được tính theo thuật toán cước hiện hành của MEKONG LOOP, dựa trên giá cước của chuyến xe, quãng đường/tuyến ghép, tỷ lệ phân bổ cho từng đơn và các phụ phí hợp lệ. Mức cuối cùng phải được thể hiện trước khi giao dịch được xác nhận.'],
    ['Điều 4. Phí nền tảng','Phí nền tảng được tính mỗi bên 2,5% trên phần cước vận chuyển tương ứng (Chủ hàng trả thêm 2,5%; Chủ xe bị trừ 2,5% khi nhận cước). Các khoản xếp dỡ hoặc phụ phí khác chỉ được cộng khi có căn cứ từ thông tin đơn hàng/chuyến xe hoặc được hai bên xác nhận.'],
    ['Điều 5. Trách nhiệm Chủ hàng','Chủ hàng chịu trách nhiệm về tính chính xác của thông tin hàng hóa, khối lượng, địa điểm, thời gian, yêu cầu bảo quản và chứng từ thuộc phạm vi của mình; đóng gói phù hợp và bàn giao hàng đúng thỏa thuận.'],
    ['Điều 6. Trách nhiệm Nhà vận tải','Nhà vận tải chịu trách nhiệm về phương tiện, người điều khiển, giấy tờ cần thiết, khả năng chuyên chở, bảo quản hàng trong quá trình vận chuyển và thực hiện đúng tuyến/thời gian đã cam kết trong phạm vi điều kiện thực tế.'],
    ['Điều 7. Xếp dỡ và thời gian chờ','Bên chịu trách nhiệm xếp dỡ và mức phí liên quan phải được thể hiện trong hợp đồng. Thời gian chờ phát sinh phải được ghi nhận; khoản phí phát sinh chỉ áp dụng khi có thỏa thuận hoặc căn cứ giao dịch phù hợp.'],
    ['Điều 8. Thanh toán và bảo đảm','Sau khi hai bên xác nhận hợp đồng, Chủ hàng thực hiện thanh toán theo quy trình của MEKONG LOOP. Tiền có thể được hệ thống giữ bảo đảm và chỉ giải ngân theo trạng thái hoàn tất của giao dịch và quy trình quản trị. Cước được chuyển cho Chủ xe (sau khi trừ phí nền tảng 2,5%) trong vòng 24 giờ kể từ khi Chủ hàng xác nhận hoàn tất.'],
    ['Điều 9. Hủy hoặc thay đổi giao dịch','Việc hủy/thay đổi sau khi hai bên đã xác nhận phải được thông báo và xử lý theo chính sách MEKONG LOOP và thỏa thuận thực tế giữa hai bên; chi phí đã phát sinh hợp lệ được xem xét theo mức độ thực hiện dịch vụ.'],
    ['Điều 10. Bồi thường và vi phạm','Bên gây thiệt hại do vi phạm nghĩa vụ của mình có trách nhiệm bồi thường theo thiệt hại thực tế, chứng từ và quy định pháp luật áp dụng. Không tự động khấu trừ hoặc áp dụng mức phạt nếu chưa có căn cứ hợp lệ.'],
    ['Điều 11. Sự kiện ngoài khả năng kiểm soát','Thiên tai, tai nạn, cấm đường, quyết định của cơ quan có thẩm quyền hoặc sự kiện khách quan khác có thể làm thay đổi lịch trình. Bên bị ảnh hưởng phải thông báo sớm và phối hợp xử lý.'],
    ['Điều 12. Xác nhận điện tử','Hợp đồng được xem là đã xác nhận khi cả Chủ hàng và Nhà vận tải hoàn tất thao tác xác nhận điện tử trên hệ thống. Dữ liệu giao dịch và thời điểm xác nhận được lưu theo từng hợp đồng.'],
    ['Điều 13. Giải quyết tranh chấp','Hai bên ưu tiên trao đổi và cung cấp chứng từ để giải quyết. Trường hợp không thỏa thuận được, tranh chấp được xử lý theo pháp luật Việt Nam và cơ quan có thẩm quyền.'],
    ['Điều 14. Dữ liệu và thông tin giao dịch','Hai bên chịu trách nhiệm về thông tin mình cung cấp. MEKONG LOOP lưu dữ liệu giao dịch phục vụ xác nhận, đối soát, thanh toán và hỗ trợ xử lý tranh chấp theo chính sách của nền tảng.']
  ];

  function renderTerms(){
    const body=$('mlContractBody');
    if(!body || body.dataset.mlV30Terms==='1') return;
    const confirm=body.querySelector('.ml-contract-section.full:last-child');
    if(!confirm)return;
    const section=document.createElement('div');
    section.className='ml-contract-section full ml-v30-terms-section';
    section.innerHTML='<h4>5. Điều khoản hợp đồng</h4><div class="ml-contract-terms">'+
      TERMS.map(([title,text])=>`<div class="ml-contract-term"><b>${escv(title)}</b><br>${escv(text)}</div>`).join('')+
      '</div><div class="ml-contract-note">Các điều khoản trên là nội dung giao dịch hiển thị trên MEKONG LOOP; thông tin cụ thể của từng đơn/chuyến và các thỏa thuận được hai bên xác nhận là căn cứ thực hiện giao dịch.</div>';
    body.insertBefore(section,confirm);
    const h=confirm.querySelector('h4');if(h)h.textContent='6. Xác nhận điện tử';
    body.dataset.mlV30Terms='1';
  }

  /* ---------- 2) Chi phí khi Chủ hàng chọn chuyến ---------- */
  function selectedOrders(){
    const ids=Array.isArray(window.ownerSelectedShipmentIds)?window.ownerSelectedShipmentIds.map(String):[];
    const cache=Array.isArray(window.shipmentsCache)?window.shipmentsCache:(typeof shipmentsCache!=='undefined'?shipmentsCache:[]);
    if(ids.length)return ids.map(id=>cache.find(s=>String(s.id)===id)).filter(Boolean);
    const one=typeof ownerSelectedShipmentId!=='undefined'?ownerSelectedShipmentId:window.ownerSelectedShipmentId;
    if(one!=null){
      const s=cache.find(x=>String(x.id)===String(one));return s?[s]:[];
    }
    return [];
  }

  function renderOwnerTripCost(){
    if(String(typeof currentRole!=='undefined'?currentRole:'')!=='owner')return;
    const box=$('detailCostBreakdown'); if(!box)return;
    const trip=typeof currentTrip!=='undefined'?currentTrip:null;
    const orders=selectedOrders();
    if(!trip || !orders.length)return;

    let html='<div class="ml-v30-cost-head">💰 Chi phí dự kiến cho chuyến xe đã chọn</div>';
    try{
      /* Nếu có nhiều đơn: dùng đúng thuật toán tuyến ghép hiện tại. */
      if(orders.length>1 && typeof mergedTripCost==='function'){
        const selection={};
        orders.forEach(s=>selection[String(s.id)]=num(s.weight));
        const c=mergedTripCost(trip,selection);
        if(c && c.pricing && num(c.pricing.value)>0 || c && num(c.rate)>0){
          const alloc=c.alloc||{};
          html+=`<div>🤝 <b>Phương án ghép ${orders.length} đơn</b> · Tuyến chung: <b>${escv(c.route?.baseDistance||0)} km</b> → <b>${escv(c.route?.distance||0)} km</b>${num(c.route?.detour)>0?` · Phát sinh ${escv(c.route.detour)} km`:''}</div>`;
          html+='<table class="ml-contract-cost-table"><thead><tr><th>Đơn hàng</th><th>Khối lượng</th><th>Cước vận chuyển</th><th>Phí nền tảng 2,5%</th><th>Phụ phí</th><th>Tổng</th></tr></thead><tbody>';
          orders.forEach(s=>{
            const a=alloc[String(s.id)]||{};
            html+=`<tr><td>${escv(s.order_code||s.id)}</td><td>${escv(s.weight||0)} tấn</td><td>${money(a.transport)} đ</td><td>${money(a.commission)} đ</td><td>${money(a.loading)} đ</td><td><b>${money(a.total)} đ</b></td></tr>`;
          });
          html+='</tbody></table>';
          const total=num(c.total)||orders.reduce((x,s)=>x+num(alloc[String(s.id)]?.total),0);
          html+=`<div class="ml-contract-cost-total">🧾 Tổng dự kiến Chủ hàng trả: ${money(total)} đ</div>`;
          html+='<div class="ml-contract-note">Chi phí được phân bổ theo thuật toán tuyến ghép hiện tại; khi gửi yêu cầu, hệ thống giữ bộ đơn đã chọn và chuyến xe để đối soát cùng một giao dịch.</div>';
        }else{
          html+='<div class="ml-v30-cost-note">⚠️ Chuyến xe chưa có giá cước hợp lệ nên chưa thể tính thành tiền. Không hiển thị 0 đ để tránh hiểu nhầm.</div>';
        }
      }else{
        const s=orders[0];
        const c=typeof costBreakdownByWeight==='function'?costBreakdownByWeight(s,trip,num(s.weight)):null;
        if(c && num(c.total)>0){
          html+=`<div>📍 Quãng đường: <b>${money(c.distance)} km</b> · 💵 Giá cước: <b>${money(c.rate||0)} ${c.method==='per_km'?'đ/km':'đ'}</b></div>`;
          html+=`<div>🚚 Cước vận chuyển: <b>${money(c.transport)} đ</b> · 🌐 Phí nền tảng 2,5%: <b>${money(c.commission)} đ</b>${num(c.loading)?` · 👷 Xếp dỡ: <b>${money(c.loading)} đ</b>`:''}</div>`;
          html+=`<div class="ml-contract-cost-total">🧾 Tổng dự kiến Chủ hàng trả: ${money(c.total)} đ</div>`;
        }else{
          html+='<div class="ml-v30-cost-note">⚠️ Chuyến xe chưa có giá cước hợp lệ nên chưa thể tính thành tiền. Không hiển thị 0 đ để tránh hiểu nhầm.</div>';
        }
      }
    }catch(e){
      console.warn('[ML v30] cost render:',e);
      html+='<div class="ml-v30-cost-note">⚠️ Chưa thể tính chi phí từ dữ liệu chuyến xe hiện tại.</div>';
    }
    box.innerHTML=html;
    box.classList.add('ml-v30-owner-cost');
  }

  /* Bọc hàm hiển thị chi tiết: sau khi chọn xe sẽ luôn cập nhật giá. */
  const oldDetail=window.showSelectedDetail;
  if(typeof oldDetail==='function' && !window.__mlV30DetailWrapped){
    window.__mlV30DetailWrapped=true;
    window.showSelectedDetail=function(){
      const r=oldDetail.apply(this,arguments);
      setTimeout(()=>{renderOwnerTripCost();},0);
      return r;
    };
  }

  /* Nếu code khác thay detail sau khi render, cập nhật lại khi trạng thái chọn xe/đơn thay đổi. */
  document.addEventListener('click',()=>setTimeout(renderOwnerTripCost,80),true);
  document.addEventListener('change',e=>{
    if(e.target?.matches?.('input[type="checkbox"]') || e.target?.id==='matchingTripSelect')setTimeout(renderOwnerTripCost,80);
  },true);

  /* Sau khi mở hợp đồng, thêm điều khoản nếu renderer tạo lại innerHTML. */
  let __termsRaf=0;
  const observer=new MutationObserver(()=>{
    if(__termsRaf)return;
    __termsRaf=requestAnimationFrame(()=>{__termsRaf=0;
      const body=$('mlContractBody');
      if(body && body.querySelector('.ml-contract-section'))renderTerms();
    });
  });
  { const host=document.getElementById('mlContractModal')||document.getElementById('mlContractBody')?.parentElement; if(host)observer.observe(host,{subtree:true,childList:true}); else if(document.body)observer.observe(document.body,{childList:true}); }
  window.addEventListener('load',()=>{setTimeout(renderTerms,300);setTimeout(renderOwnerTripCost,400);});
  document.addEventListener('DOMContentLoaded',()=>{setTimeout(renderTerms,300);setTimeout(renderOwnerTripCost,400);});
})();
