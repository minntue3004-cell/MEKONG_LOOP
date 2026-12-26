(function(){
  function el(html){const t=document.createElement('template');t.innerHTML=html.trim();return t.content.firstElementChild;}
  function addGuide(secId, role){
    const sec=document.getElementById(secId); if(!sec || sec.querySelector('.uxGuide')) return;
    const title=role==='owner'?'Chủ hàng · 3 bước để tìm xe':'Chủ xe / Nhà vận tải · 3 bước để lấp tải';
    const steps=role==='owner'
      ? ['Nhập nhu cầu','Chọn xe phù hợp','Theo dõi & thanh toán']
      : ['Đăng chuyến','Chọn hàng phù hợp','Giao hàng & nhận tiền'];
    const guide=el(`<div class="uxGuide"><div class="uxGuideTop"><div class="uxGuideTitle">${title}</div><div class="uxGuideHint">MEKONG LOOP tự xử lý phần đối chiếu tuyến, thời gian, tải trọng và loại xe.</div></div><div class="uxSteps">${steps.map((x,i)=>`<div class="uxStep ${i===0?'active':''}"><span class="uxStepNum">${i+1}</span><span>${x}</span></div>`).join('')}</div></div>`);
    const st=sec.querySelector('.sectionTitle'); st?.insertAdjacentElement('afterend',guide);
    const card=sec.querySelector(':scope > .card');
    if(card){ const note=el(`<div class="uxRequiredNote">💡 <b>Chỉ cần nhập thông tin vận chuyển thực tế.</b> Hệ thống sẽ tự kiểm tra điều kiện ghép; bạn không cần tự tính điểm phù hợp.</div>`); card.insertBefore(note,card.firstChild); }
  }
  function addMatchingUX(){
    const sec=document.getElementById('matching'); if(!sec) return;
    if(!sec.querySelector('.uxGuide')){
      const guide=el(`<div class="uxGuide"><div class="uxGuideTop"><div class="uxGuideTitle">🔎 Tìm đúng đối tác, ít thao tác hơn</div><div class="uxGuideHint">Chỉ cần chọn đơn/chuyến; hệ thống tự lọc điều kiện bắt buộc trước khi đưa ra gợi ý.</div></div><div class="uxSteps"><div class="uxStep active"><span class="uxStepNum">1</span><span>Chọn đơn hoặc chuyến</span></div><div class="uxStep"><span class="uxStepNum">2</span><span>Xem 3 thông tin chính: tuyến · tải · thời gian</span></div><div class="uxStep"><span class="uxStepNum">3</span><span>Gửi đề nghị & theo dõi</span></div></div></div>`);
      sec.querySelector('.sectionTitle')?.insertAdjacentElement('afterend',guide);
    }
    const hint=document.getElementById('ownerMatchHint');
    if(hint && !hint.dataset.ux){hint.dataset.ux='1';hint.innerHTML='⚡ <b>Không cần tự kiểm tra tất cả điều kiện.</b> Hệ thống đã lọc tuyến, ngày/giờ, tải trọng và loại xe; bạn chỉ cần chọn phương án phù hợp rồi gửi đề nghị.';}
    const tableHeaders=[...sec.querySelectorAll('th')];
    tableHeaders.forEach(th=>{if(th.textContent.trim()==='Điểm phù hợp'){th.textContent='Mức phù hợp';}});
    const auto=sec.querySelector('#autoMatchCard');
    if(auto && !auto.querySelector('.uxRoleTip')) auto.insertAdjacentHTML('afterbegin','<div class="uxRoleTip">🤖 <b>Gợi ý tự động:</b> dùng khi bạn muốn hệ thống chủ động tìm các cặp ghép phù hợp thay vì tự duyệt từng phương án.</div>');
  }
  function addDashboardUX(){
    const d=document.getElementById('dashboard'); if(!d || d.dataset.ux==='1') return; d.dataset.ux='1';
    const action=d.querySelector('#dashboardActionCard'); if(action) action.classList.add('dashboardActionCardUX');
    const delivery=d.querySelector('#dashboardDeliveryCard');
    if(delivery){const p=delivery.querySelector('.resultHead p');if(p)p.textContent='Ưu tiên xem trạng thái hiện tại, vị trí cuối cùng và bằng chứng giao/nhận.';}
    const pay=d.querySelector('#dashboardPaymentCard');
    if(pay){const p=pay.querySelector('.resultHead p');if(p)p.textContent='Trạng thái rõ ràng: Chưa thanh toán → Đang giữ bảo đảm → Đã giải ngân.';}
  }
  function addCostNotes(){
    [['sEstimatedCost','Giá dự kiến sẽ được hiển thị trước khi bạn xác nhận ghép.'],['tEstimatedCost','Chi phí dự kiến để chủ hàng xem trước khi xác nhận.']].forEach(([id,txt])=>{
      const x=document.getElementById(id); if(!x || x.parentElement.querySelector('.uxMicrocopy')) return;
      x.parentElement.insertAdjacentHTML('beforeend',`<div class="uxMicrocopy">💰 ${txt} <b>Kiểm tra lại tổng tiền trước khi gửi đề nghị.</b></div>`);
    });
  }
  function polishScores(){
    document.querySelectorAll('.score').forEach(x=>{
      const t=x.textContent.trim(); if(!t || t==='—' || x.dataset.ux==='1') return;
      if(/^★\s*\d+%$/.test(t)){x.textContent='Phù hợp '+t.replace('★','').trim();x.classList.add('uxFit');x.dataset.ux='1';}
    });
  }
  function run(){
    addGuide('shipment','owner'); addGuide('trip','carrier'); addMatchingUX(); addDashboardUX(); addCostNotes(); polishScores();
  }
  document.addEventListener('DOMContentLoaded',()=>{run();setTimeout(run,300);setTimeout(run,1200);});
  window.addEventListener('load',run); let uxResizeTimer=null; window.addEventListener('resize',()=>{clearTimeout(uxResizeTimer);uxResizeTimer=setTimeout(run,250);});
  // Không theo dõi toàn bộ body bằng MutationObserver để tránh giật khi Supabase render dữ liệu.
})();