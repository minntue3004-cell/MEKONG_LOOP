(function(){
  'use strict';
  const $=id=>document.getElementById(id);
  const h=v=>typeof esc==='function'?esc(v):String(v??'').replace(/[&<>\"]/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;'}[m]));
  const money=v=>Number(v||0).toLocaleString('vi-VN');
  const num=v=>Number(v||0).toLocaleString('vi-VN',{maximumFractionDigits:2});
  const arr=v=>Array.isArray(v)?v:[];
  const codeOf=s=>s?.order_code||(()=>{const m=String(s?.notes||'').match(/\[ML_ORDER_CODE\]([^\[]+)\[\/ML_ORDER_CODE\]/i);return m?.[1]?.trim()||('DH-'+String(s?.id||'').slice(0,6).toUpperCase());})();
  function safeRoute(x){
    const a=[x?.origin,x?.origin_ward].filter(Boolean).join(' · ');
    const b=[x?.destination,x?.destination_ward].filter(Boolean).join(' · ');
    return h((a||'—')+' → '+(b||'—'));
  }
  function safeRole(){
    try{return String(typeof currentRole!=='undefined'?currentRole:'').trim();}catch(e){return '';}
  }
  function safeUid(){
    try{return String(typeof currentUserId!=='undefined'?currentUserId:'');}catch(e){return '';}
  }
  function safeRender(){
    try{
      const role=safeRole(), uid=safeUid();
      const ships=arr(typeof shipmentsCache!=='undefined'?shipmentsCache:[]);
      const trips=arr(typeof tripsCache!=='undefined'?tripsCache:[]);
      const matches=arr(typeof matchesCache!=='undefined'?matchesCache:[]);
      const myShips=uid?ships.filter(s=>String(s.user_id)===uid):[];
      const myTrips=uid?trips.filter(t=>String(t.user_id)===uid):[];
      const shipIds=new Set(myShips.map(s=>String(s.id)));
      const tripIds=new Set(myTrips.map(t=>String(t.id)));
      const myMatches=matches.filter(m=>role==='owner'?shipIds.has(String(m.shipment_id)):role==='carrier'?tripIds.has(String(m.trip_id)):false);

      const title=$('dashboardTitle'), sub=$('dashboardSubtitle');
      if(title)title.textContent=role==='owner'?'📦 Quản lý đơn hàng của tôi':role==='carrier'?'🚛 Quản lý chuyến xe của tôi':'📊 Quản lý của tôi';
      if(sub)sub.textContent=role==='owner'?'Theo dõi đơn hàng và các kết nối thuộc tài khoản của bạn.':role==='carrier'?'Theo dõi chuyến xe và các kết nối thuộc tài khoản của bạn.':'Vui lòng đăng nhập bằng tài khoản phù hợp.';

      const body=$('dashboardShipments');
      /* Danh sách đơn do renderDashboardTable() vẽ (dạng thẻ). Chỉ gọi nó khi ô còn trống/"Đang tải",
         để không ghi đè qua lại giữa 2 giao diện (nguyên nhân gây giật/thụt lúc mới vào). */
      const _ph=el=>!el||!el.firstElementChild||/Đang tải/.test(el.textContent||'');
      if(_ph(body)||_ph($('dashboardTripsTable'))||_ph($('dashboardMatchesTable'))){
        try{ if(typeof renderDashboardTable==='function') renderDashboardTable(); }catch(e){}
      }
      if(false){
        const doneSt=['Đã ghép','Hoàn tất','Đã giao'],deadSt=['Đã hủy','Đã hết hạn'];
        const costCell=s=>{
          const st=String(s.status||'Đang chờ'),agreed=Number(s.agreed_cost||0);
          if(agreed>0)return `<b class="mlOrdCostMain">${money(agreed)} đ</b><small>Đã chốt</small>`;
          if(deadSt.includes(st))return '<b>—</b><small>Không còn hiệu lực</small>';
          return '<b>—</b><small>Giá hiện khi chọn xe</small>';
        };
        const head='<div class="mlOrdRow mlOrdHead"><span>Mã đơn</span><span>Tuyến</span><span>Khối lượng</span><span>Xếp hàng</span><span>Trạng thái</span><span>Chi phí</span><span>Ngày lấy hàng</span><span>Thao tác</span></div>';
        if(!myShips.length){ body.innerHTML='<div class="muted" style="padding:14px;text-align:center">Bạn chưa có đơn hàng nào.</div>'; }
        else body.innerHTML=head+myShips.slice(0,50).map(s=>{
          const st=String(s.status||'Đang chờ'),locked=doneSt.includes(st)||deadSt.includes(st);
          return `<div class="mlOrdRow">
          <span data-l="Mã đơn"><b>${h(codeOf(s))}</b></span>
          <span data-l="Tuyến">${safeRoute(s)}</span>
          <span data-l="Khối lượng">${num(s.weight)} tấn</span>
          <span data-l="Xếp hàng">${h(s.loading_requirement||'—')}</span>
          <span data-l="Trạng thái"><span class="badge">${h(st)}</span></span>
          <span data-l="Chi phí" class="mlOrdCost">${costCell(s)}</span>
          <span data-l="Ngày lấy hàng">${h(s.departure_date||'—')}</span>
          <span data-l="Thao tác" class="mlOrdAct"><button class="btn ghost" type="button" onclick="openEditShipment('${h(String(s.id))}')">✏️ Sửa</button><button class="btn danger" type="button" onclick="deleteMyShipment('${h(String(s.id))}')">🗑 Xóa</button></span>
        </div>`;}).join('');
      }

      const tb=$('dashboardTripsTable');
      if(false){
        if(!myTrips.length) tb.innerHTML='<tr class="ml-empty-row"><td colspan="9">Bạn chưa có chuyến xe nào.</td></tr>';
        else tb.innerHTML=myTrips.slice(0,50).map(t=>{const used=Number(t.loaded||0)+Number(t.matched_weight||0), remain=Math.max(0,Number(t.capacity||0)-used);return `<tr>
          <td><b>${h(t.trip_code||('CX-'+String(t.id||'').slice(0,6).toUpperCase()))}</b></td><td>${safeRoute(t)}</td><td>${h(t.vehicle_type||'Xe')}<br><span class="small">${h(t.vehicle_plate||t.plate_number||'—')}</span></td><td>${h(t.current_location||'—')}</td><td>${num(t.capacity)} tấn</td><td>${num(used)} tấn</td><td><b>${num(remain)} tấn</b></td><td><span class="badge">${h(t.status||'Đang chờ')}</span></td><td><button class="btn ghost" onclick="openEditTrip('${h(String(t.id))}')">✏️ Sửa</button></td>
        </tr>`}).join('');
      }

      const mb=$('dashboardMatchesTable');
      if(false){
        if(!myMatches.length)mb.innerHTML='<tr class="ml-empty-row"><td colspan="5">Chưa có kết nối.</td></tr>';
        else mb.innerHTML=myMatches.slice(0,50).map(m=>{const s=ships.find(x=>String(x.id)===String(m.shipment_id)),t=trips.find(x=>String(x.id)===String(m.trip_id));return `<tr><td>${h(s?codeOf(s):String(m.shipment_id||'—').slice(0,8))}</td><td>${h(t?.trip_code||String(m.trip_id||'—').slice(0,8))}</td><td>${num(m.weight)} tấn</td><td><span class="badge">${h(m.status||'Đã xác nhận')}</span></td><td>—</td></tr>`}).join('');
      }

      const action=$('dashboardActionList'), actionText=$('dashboardActionText'), actionBtn=$('dashboardActionBtn');
      if(action){
        if(role==='owner'){
          const waiting=myShips.filter(s=>!['Đã ghép','Hoàn tất','Đã giao','Đã hủy','Đã hết hạn'].includes(String(s.status||''))).length;
          action.innerHTML=waiting?`<div>📦 Có <b>${waiting}</b> đơn đang chờ tìm xe phù hợp.</div>`:'<div>✅ Hiện không có đơn nào cần xử lý.</div>';
          if(actionText)actionText.textContent=waiting?`Bạn có ${waiting} đơn đang chờ tìm xe phù hợp.`:'Hiện không có đơn đang chờ.';
          if(actionBtn){actionBtn.textContent='🔎 Tìm xe phù hợp';actionBtn.onclick=()=>go('matching');}
        }else if(role==='carrier'){
          const open=myTrips.filter(t=>Math.max(0,Number(t.capacity||0)-Number(t.loaded||0)-Number(t.matched_weight||0))>0).length;
          action.innerHTML=open?`<div>🚛 Có <b>${open}</b> chuyến còn tải trống để tìm đơn hàng.</div>`:'<div>✅ Hiện không có chuyến cần xử lý.</div>';
          if(actionText)actionText.textContent=open?`Có ${open} chuyến còn tải trống.`:'Chưa có chuyến còn tải trống.';
          if(actionBtn){actionBtn.textContent='🔎 Tìm đơn phù hợp';actionBtn.onclick=()=>go('matching');}
        }else action.innerHTML='<div>Vui lòng đăng nhập để xem dữ liệu quản lý.</div>';
      }

      const n=$('dashboardNotifications');
      if(n && /Đang tải/.test(n.textContent||'')) n.innerHTML='<div class="muted">Chưa có thông báo mới.</div>';

      const set=(id,val)=>{const e=$(id);if(e)e.textContent=val;};
      const pending=role==='owner'?myShips.filter(s=>!['Đã ghép','Hoàn tất','Đã giao','Đã hủy','Đã hết hạn'].includes(String(s.status||''))).length:myTrips.filter(t=>!['Đã ghép','Hoàn tất','Đã hủy','Đã hết hạn'].includes(String(t.status||''))).length;
      /* Số liệu thật: chỉ tính kết nối ĐÃ XÁC NHẬN (không đếm đề nghị đang chờ, bị từ chối, đã hủy, hết hạn). */
      const confirmedM=myMatches.filter(m=>String(m.status||'')==='Đã xác nhận');
      const shipOf=id=>ships.find(x=>String(x.id)===String(id));
      const wOf=m=>{const w=Number(m.weight);return (isFinite(w)&&w>0)?w:Number(shipOf(m.shipment_id)?.weight||0);};
      const connectedWeight=confirmedM.reduce((a,m)=>a+wOf(m),0);
      const matchedShipIds=new Set(confirmedM.map(m=>String(m.shipment_id)));
      myShips.forEach(x=>{if(String(x.status||'')==='Đã ghép')matchedShipIds.add(String(x.id));});
      const doneCount=role==='owner'?matchedShipIds.size:confirmedM.length;
      const postedWeight=myShips.reduce((a,x)=>a+Number(x.weight||0),0);
      const fm=v=>Number(v||0).toLocaleString('vi-VN',{maximumFractionDigits:1});
      set('dashPending',String(pending));set('dashDone',String(doneCount));set('dashTrips',String(myTrips.length));
      set('dashWeight',fm(connectedWeight)+' tấn');
      if(role==='owner'){
        set('dashPendingLabel','⏳ Đơn đang chờ');set('dashDoneLabel','🤝 Đơn đã ghép');set('dashWeightLabel','⚖️ Khối lượng đã kết nối');
        set('dashPendingHint',pending?'Cần tìm xe phù hợp':'Không có đơn cần xử lý');
        set('dashDoneHint',doneCount?'Đã kết nối với nhà vận tải':'Chưa có đơn nào được ghép');
        set('dashWeightHint',postedWeight?('Trên tổng '+fm(postedWeight)+' tấn đã đăng'):'Chưa đăng đơn nào');
      }else if(role==='carrier'){
        set('dashPendingLabel','⏳ Chuyến đang chờ');set('dashDoneLabel','🤝 Kết nối đã xác nhận');set('dashWeightLabel','⚖️ Khối lượng đã kết nối');
        set('dashPendingHint','Chưa đủ tải');set('dashDoneHint','Đã xác nhận ghép');set('dashWeightHint','Hàng đã nhận ghép');
        const cap=myTrips.reduce((a,t)=>a+Number(t.capacity||0),0);
        const used=myTrips.reduce((a,t)=>a+Number(t.loaded||0)+Number(t.matched_weight||0),0);
        const free=Math.max(0,cap-used), util=cap?Math.min(100,used/cap*100):0;
        set('dashUtil',Math.round(util)+'%');set('dashCapacityText',fm(free)+' tấn còn trống');
        const c=$('dashUtilCircle');if(c)c.style.background='conic-gradient(var(--green) '+util+'%,#e9edf2 0)';
      }
    }catch(e){console.warn('ML v5 safe dashboard render:',e);}
  }
  window.mlSafeRenderDashboard=safeRender;

  // Thay hẳn luồng Dashboard cũ: render ngay từ cache, sau đó tải lại nền.
  window.loadDashboard=async function(){
    safeRender();
    try{
      const p=(typeof loadAllData==='function')?loadAllData():Promise.resolve();
      await Promise.race([Promise.resolve(p),new Promise(resolve=>setTimeout(resolve,10000))]);
    }catch(e){console.warn('ML v5 dashboard refresh:',e);}
    safeRender();
    try{ if(typeof renderAutoNotifications==='function')renderAutoNotifications(); }catch(e){}
  };

  // Bắt cả nút điều hướng đã được bind từ trước, để không có khoảng thời gian treo "Đang tải...".
  document.addEventListener('click',function(ev){
    const b=ev.target.closest?.('[data-page="dashboard"]');
    if(b){setTimeout(safeRender,0);setTimeout(safeRender,500);setTimeout(safeRender,2500);}
  },true);
  const obs=new MutationObserver(()=>{if($('dashboard')?.classList.contains('active'))safeRender();});
  if($('dashboard'))obs.observe($('dashboard'),{attributes:true,attributeFilter:['class']});

  // Sau khi tải dữ liệu lõi ở bất kỳ màn nào, cập nhật lại Dashboard và picker nhiều đơn.
  const originalLoad=window.loadAllData;
  if(typeof originalLoad==='function'){
    window.loadAllData=async function(){
      try{return await originalLoad.apply(this,arguments);}finally{
        try{safeRender(); if(typeof currentRole!=='undefined'&&currentRole==='owner'&&typeof window.mlOwnerSetMultiSelection==='function'){
          // gọi picker qua loadMatching/renderOwnerAll của patch trước; không thay đổi lựa chọn hiện tại
          if(typeof window.renderSuitableVehicles==='function' && $('matching')?.classList.contains('active')) window.renderSuitableVehicles();
        }}catch(e){}
      }
    };
  }

  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>setTimeout(safeRender,200),{once:true});
  else setTimeout(safeRender,100);
})();