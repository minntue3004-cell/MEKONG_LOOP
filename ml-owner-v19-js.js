(function(){
  'use strict';
  const $=id=>document.getElementById(id);
  const escV=v=>typeof esc==='function'?esc(v):String(v??'').replace(/[&<>\"]/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;'}[m]));
  const fmtV=v=>typeof fmt==='function'?fmt(v):Number(v||0).toLocaleString('vi-VN',{maximumFractionDigits:2});
  const moneyV=v=>typeof fmtMoney==='function'?fmtMoney(v):Number(v||0).toLocaleString('vi-VN');
  const isOwner=()=>String(typeof currentRole!=='undefined'?currentRole:'')==='owner';
  const uid=()=>String(typeof currentUserId!=='undefined'?currentUserId:'');
  const open=s=>s&&!['Đã ghép','Hoàn tất','Đã giao','Đã hủy','Đã hết hạn'].includes(String(s.status||''))&&!(typeof shipmentHasActiveMatch==='function'&&shipmentHasActiveMatch(s.id));
  const cache=()=>Array.isArray(typeof shipmentsCache!=='undefined'?shipmentsCache:window.shipmentsCache)?(typeof shipmentsCache!=='undefined'?shipmentsCache:window.shipmentsCache):[];
  const trips=()=>Array.isArray(typeof tripsCache!=='undefined'?tripsCache:window.tripsCache)?(typeof tripsCache!=='undefined'?tripsCache:window.tripsCache):[];
  const code=s=>s?.order_code||(()=>{const m=String(s?.notes||'').match(/\[ML_ORDER_CODE\]([^\[]+)\[\/ML_ORDER_CODE\]/i);return m?.[1]?.trim()||('DH-'+String(s?.id||'').slice(0,6).toUpperCase());})();
  const mine=()=>cache().filter(s=>String(s?.user_id||'')===uid()&&open(s));
  const selectedIds=()=>Array.isArray(window.ownerSelectedShipmentIds)?window.ownerSelectedShipmentIds.map(String):[];
  const selectedOrders=()=>{const ids=new Set(selectedIds());return mine().filter(s=>ids.has(String(s.id)));};
  function groupable(a,b){
    const same=(x,y)=>typeof samePlace==='function'?samePlace(x,y):String(x||'')===String(y||'');
    const da=String(a?.departure_date||'').slice(0,10),db=String(b?.departure_date||'').slice(0,10);
    if(!da||!db||da!==db)return {ok:false,reason:'Khác ngày'};
    if(!same(a.origin,b.origin)||!same(a.destination,b.destination))return {ok:false,reason:'Khác tuyến'};
    try{
      if(typeof pickupDistanceKm==='function'&&pickupDistanceKm(a,b)>MATCH_RULES.pickupRadiusKm)return {ok:false,reason:'Điểm lấy hàng quá xa'};
      if(typeof pickupTimeDiffMin==='function'&&pickupTimeDiffMin(a,b)>MATCH_RULES.maxPickupTimeDiffMin)return {ok:false,reason:'Lệch giờ lấy hàng quá 2 giờ'};
    }catch(e){}
    return {ok:true,reason:''};
  }
  window.mlOrdersGroupable=groupable;
  function conflictWithChosen(s,chosen){
    for(const o of chosen){if(String(o.id)===String(s.id))continue;const g=groupable(o,s);if(!g.ok)return g.reason+' với '+code(o);}
    return '';
  }
  function setIds(ids){
    const valid=new Set(mine().map(s=>String(s.id)));
    const clean=[...new Set(ids.map(String))].filter(id=>valid.has(id));
    const full=clean.map(id=>mine().find(s=>String(s.id)===id)).find(s=>s&&(s.order_type==='Đơn hàng nguyên chuyến'||s.allow_merge===false));
    window.ownerSelectedShipmentIds=full?[String(full.id)]:clean;
    if(typeof ownerSelectedShipmentId!=='undefined')ownerSelectedShipmentId=window.ownerSelectedShipmentIds[0]||'';
    return window.ownerSelectedShipmentIds;
  }
  function remain(t){
    try{return typeof tripAvailableCapacity==='function'?Math.max(0,Number(tripAvailableCapacity(t)||0)):Math.max(0,Number(t?.capacity||0)-Number(t?.loaded||0)-Number(t?.matched_weight||0));}
    catch(e){return Math.max(0,Number(t?.capacity||0)-Number(t?.loaded||0)-Number(t?.matched_weight||0));}
  }
  function compat(s,t){
    try{return typeof getShipmentCompatibility==='function'?getShipmentCompatibility(s,t):{ok:true};}
    catch(e){return {ok:false,reason:'Không kiểm tra được điều kiện ghép'};}
  }
  function score(s,t){
    try{return typeof matchScore==='function'?Number(matchScore(s,t)||0):0;}catch(e){return 0;}
  }
  function price(s,t){
    try{return typeof finalMatchCost==='function'?Number(finalMatchCost(s,t,Number(s.weight||0))||0):Number(t?.estimated_cost||0);}catch(e){return Number(t?.estimated_cost||0);}
  }
  function firstTripForOrder(s){
    return trips().find(t=>{
      if(String(t.user_id||'')===uid()||remain(t)<=0)return false;
      const c=compat(s,t);return !!c?.ok&&remain(t)>=Number(s.weight||0);
    });
  }
  function render(){
    if(!isOwner())return;
    document.body.classList.add('ml-owner-v19');
    const matching=$('matching'); if(!matching)return;
    let host=$('mlOwnerFinalWorkspace');
    if(!host){
      host=document.createElement('div');host.id='mlOwnerFinalWorkspace';
      const title=matching.querySelector('.sectionTitle');
      (title||matching.firstElementChild)?.insertAdjacentElement('afterend',host);
    }
    const orders=mine().slice().sort((a,b)=>String(a.departure_date||'9999-12-31').localeCompare(String(b.departure_date||'9999-12-31'))||String(a.departure_time||'99:99').localeCompare(String(b.departure_time||'99:99')));
    const ids=new Set(selectedIds());
    const chosen=orders.filter(s=>ids.has(String(s.id)));
    const total=chosen.reduce((a,s)=>a+Number(s.weight||0),0);
    const hasFull=chosen.some(s=>s.order_type==='Đơn hàng nguyên chuyến'||s.allow_merge===false);
    host.innerHTML=`
      <div class="resultHead"><div><span class="badge">📦 CHỦ HÀNG</span><h3 style="margin:4px 0 0">Chọn đơn hàng cần tìm xe</h3><p class="muted" style="margin:5px 0 0">Tick các đơn <b>Cần ghép</b> để hệ thống tìm một chuyến xe phù hợp. Đơn nguyên chuyến phải chọn riêng.</p></div><button class="btn ghost" type="button" id="mlV19AddOrder">+ Đăng đơn</button></div>
      ${orders.length?`<div class="ml-v19-grid">${orders.map(s=>{
        const id=String(s.id),checked=ids.has(id),full=s.order_type==='Đơn hàng nguyên chuyến'||s.allow_merge===false;
        const block=(!checked&&chosen.length)?conflictWithChosen(s,chosen):'';
        return `<label class="ml-v19-order ${checked?'selected':''} ${block?'disabled':''}" ${block?'title="'+escV(block)+'"':''}><input type="checkbox" data-ml-v19-order="${escV(id)}" ${checked?'checked':''} ${block?'disabled':''}><div class="ml-v19-main"><div class="ml-v19-top"><div><b>${escV(code(s))}</b><div class="small muted">${escV(s.origin||'—')} → ${escV(s.destination||'—')}</div></div><span class="matchTag ${full?'full':'merge'}">${full?'🚛 Nguyên chuyến':'🤝 Cần ghép'}</span></div><div class="ml-v19-meta"><span class="ml-v19-chip">📅 Lấy hàng ${escV(s.departure_date||'—')}</span><span class="ml-v19-chip">🕐 ${escV(String(s.departure_time||'—').slice(0,5))}</span><span class="ml-v19-chip">⚖️ ${fmtV(s.weight)} tấn</span></div>${block?`<div class="small" style="color:#b42318;margin-top:6px">🚫 Không ghép được: ${escV(block)}</div>`:''}</div></label>`;
      }).join('')}</div>`:'<div class="ml-v19-empty" style="margin-top:12px">Bạn chưa có đơn hàng đang chờ tìm xe. Hãy đăng đơn trước.</div>'}
      <div class="ml-v19-summary"><div class="ml-v19-summary-text"><b>Đã chọn:</b> <span id="mlV19SelectedText">${chosen.length?chosen.map(s=>escV(code(s))).join(' + '):'Chưa chọn đơn'}</span><br><b>Tổng khối lượng:</b> <span id="mlV19SelectedWeight">${fmtV(total)}</span> tấn${chosen.length>1?' · <b>'+chosen.length+' đơn</b>':''}</div><div class="ml-v19-actions"><button class="btn primary" type="button" id="mlV19Finish">✓ Xong – Tìm xe phù hợp →</button></div></div>
      ${hasFull&&chosen.length>1?'<div class="notice" style="margin-top:10px">⚠️ Đơn nguyên chuyến không thể ghép chung với đơn khác.</div>':''}
      <div id="mlV19Auto" class="ml-v19-auto"></div>
      <div id="mlV19Results" class="ml-v19-results"></div>
    `;
    $('mlV19AddOrder')?.addEventListener('click',()=>{if(typeof go==='function')go('shipment');});
    host.querySelectorAll('[data-ml-v19-order]').forEach(cb=>cb.addEventListener('change',()=>{
      const id=String(cb.getAttribute('data-ml-v19-order')||'');
      let next=selectedIds();
      if(cb.checked){
        const s=mine().find(x=>String(x.id)===id);const full=s&&(s.order_type==='Đơn hàng nguyên chuyến'||s.allow_merge===false);
        const bad=s&&!full?conflictWithChosen(s,selectedOrders()):'';
        if(bad){alert('Không thể chọn đơn này: '+bad+'. Chỉ ghép các đơn cùng ngày, cùng tuyến.');cb.checked=false;return;}
        if(full)next=[id];else next=next.filter(x=>{const q=mine().find(a=>String(a.id)===x);return q&&q.order_type!=='Đơn hàng nguyên chuyến'&&q.allow_merge!==false;}).concat(next.includes(id)?[]:[id]);
      }else next=next.filter(x=>x!==id);
      setIds(next);render();
    }));
    $('mlV19Finish')?.addEventListener('click',renderVehicleResults);
    renderAutoMerge(host,chosen,total);
  }
  function renderAutoMerge(host,chosen,total){
    const box=$('mlV19Auto');if(!box)return;
    if(!chosen.length){box.innerHTML='<div class="ml-v19-auto-head"><div><span class="badge">🤖 TỰ ĐỘNG GHÉP ĐƠN</span><b style="display:block;margin-top:5px">Đề xuất ghép đơn tự động</b><div class="ml-v19-note">Chọn ít nhất một đơn. Hệ thống sẽ tìm các đơn Cần ghép có tuyến và thời gian gần nhau để bạn có thể ghép chung.</div></div></div>';return;}
    const base=chosen[0];
    const candidates=mine().filter(s=>!chosen.some(x=>String(x.id)===String(s.id))&&(s.order_type!=='Đơn hàng nguyên chuyến'&&s.allow_merge!==false)&&Number(s.weight||0)>0).map(s=>{
      const sameRoute=String(s.origin||'')===String(base.origin||'')&&String(s.destination||'')===String(base.destination||'');
      const reverse=String(s.origin||'')===String(base.destination||'')&&String(s.destination||'')===String(base.origin||'');
      const dd=Math.abs((new Date(String(s.departure_date||'').slice(0,10)+'T00:00:00')-new Date(String(base.departure_date||'').slice(0,10)+'T00:00:00'))/86400000);
      const sameDay=Number.isFinite(dd)&&dd<1;
      const routeScore=sameRoute?60:(reverse?35:0),timeScore=sameDay?25:0;
      const weightScore=Number(s.weight||0)<=Math.max(0,20-total)?15:0;
      const possible=firstTripForOrder(base)&&firstTripForOrder(s);
      return {...s,autoScore:routeScore+timeScore+weightScore+(possible?10:0),sameRoute,sameDay};
    }).filter(s=>s.autoScore>=45&&!conflictWithChosen(s,chosen)).sort((a,b)=>b.autoScore-a.autoScore).slice(0,4);
    box.innerHTML=`<div class="ml-v19-auto-head"><div><span class="badge">🤖 TỰ ĐỘNG GHÉP ĐƠN</span><b style="display:block;margin-top:5px">Đề xuất ghép thêm đơn vào phương án</b><div class="ml-v19-note">Ưu tiên cùng tuyến, ngày gần nhau và đơn Cần ghép. Đây là gợi ý để tận dụng tải trống; bạn vẫn là người quyết định.</div></div>${candidates.length?`<button class="btn green" type="button" id="mlV19AutoAddAll">+ Thêm gợi ý phù hợp</button>`:''}</div>`+
      (candidates.length?`<div class="ml-v19-auto-list">${candidates.map(s=>`<div class="ml-v19-auto-row"><div class="ml-v19-auto-main"><b>${escV(code(s))}</b><div class="small muted">${escV(s.origin||'—')} → ${escV(s.destination||'—')} · 📅 ${escV(s.departure_date||'—')} · ⚖️ ${fmtV(s.weight)} tấn</div><div class="small">🎯 ${Math.min(100,s.autoScore)}% phù hợp ghép</div></div><button class="btn ghost" type="button" data-ml-v19-add="${escV(String(s.id))}">Thêm</button></div>`).join('')}</div>`:'<div class="ml-v19-empty" style="margin-top:10px">Chưa tìm thấy đơn Cần ghép đủ gần để đề xuất tự động.</div>');
    host.querySelectorAll('[data-ml-v19-add]').forEach(btn=>btn.addEventListener('click',()=>{setIds(selectedIds().concat(String(btn.getAttribute('data-ml-v19-add'))));render();}));
    $('mlV19AutoAddAll')?.addEventListener('click',()=>{setIds(selectedIds().concat(candidates.map(s=>String(s.id))));render();});
  }
  function renderVehicleResults(){
    if(!isOwner())return;
    const chosen=selectedOrders(), box=$('mlV19Results');
    if(!box)return;
    if(!chosen.length){box.className='ml-v19-results show';box.innerHTML='<div class="ml-v19-empty">⚠️ Hãy chọn ít nhất một đơn trước khi tìm xe.</div>';return;}
    const full=chosen.some(s=>s.order_type==='Đơn hàng nguyên chuyến'||s.allow_merge===false);
    if(full&&chosen.length>1){box.className='ml-v19-results show';box.innerHTML='<div class="ml-v19-empty">⚠️ Đơn nguyên chuyến phải được chọn riêng.</div>';return;}
    for(const s of chosen){const bad=conflictWithChosen(s,chosen);if(bad){box.className='ml-v19-results show';box.innerHTML='<div class="ml-v19-empty">⚠️ Các đơn đã chọn không ghép chung được: '+escV(code(s))+' — '+escV(bad)+'. Hãy bỏ bớt đơn khác ngày/khác tuyến rồi bấm Xong.</div>';box.scrollIntoView({behavior:'smooth',block:'nearest'});return;}}
    const total=chosen.reduce((a,s)=>a+Number(s.weight||0),0);
    box.className='ml-v19-results show';box.innerHTML='<div class="ml-v19-loading">🔎 Đang lọc các chuyến xe đủ điều kiện…</div>';
    setTimeout(()=>{
      const result=[],whyNot=new Set();
      for(const t of trips()){
        if(String(t.user_id||'')===uid()||remain(t)<=0)continue;
        if(full && (Number(t.loaded||0)+Number(t.matched_weight||0)>1e-9 || (typeof tripAllowsMerge==='function'&&tripAllowsMerge(t))))continue;
        if(!full && typeof tripAllowsMerge==='function'&&!tripAllowsMerge(t))continue;
        if(total>remain(t)+1e-9)continue;
        const checks=chosen.map(s=>compat(s,t));
        if(checks.some(c=>!c?.ok)){const r=checks.find(c=>!c?.ok);if(r?.reason)whyNot.add(r.reason);continue;}
        const scores=chosen.map(s=>score(s,t));
        const avg=scores.length?scores.reduce((a,b)=>a+b,0)/scores.length:0;
        const totalPrice=chosen.reduce((a,s)=>a+price(s,t),0);
        const rating=typeof tripRating==='function'?tripRating(t):{avg:0,count:0};
        result.push({...t,remain:remain(t),v19score:Math.round(avg),v19price:totalPrice,v19weight:total,v19rating:rating});
      }
      const sort=$('vehicleSort')?.value||'priceAsc';
      result.sort((a,b)=>sort==='priceAsc'?(a.v19price-b.v19price)||(b.v19score-a.v19score):sort==='ratingDesc'?((b.v19rating.avg||0)-(a.v19rating.avg||0))||(b.v19score-a.v19score):(b.v19score-a.v19score)||(a.v19price-b.v19price));
      const prices=result.map(r=>r.v19price).filter(v=>v>0),minPrice=prices.length?Math.min(...prices):0,maxPrice=prices.length?Math.max(...prices):0;
      box.innerHTML=`<div class="resultHead"><div><span class="badge">🚛 XE PHÙ HỢP</span><h3 style="margin:4px 0">Kết quả tìm xe</h3><div class="small muted">${result.length?'Tìm thấy '+result.length+' chuyến · '+chosen.length+' đơn · tổng '+fmtV(total)+' tấn'+(prices.length>1&&maxPrice>minPrice?' · giá từ '+moneyV(minPrice)+' đ đến '+moneyV(maxPrice)+' đ':''):'Không có chuyến xe đủ điều kiện (cùng ngày, cùng tuyến, đủ tải) cho toàn bộ đơn đã chọn.'+(whyNot.size?' Lý do thường gặp: '+[...whyNot].slice(0,3).map(escV).join('; ')+'.':'')}</div></div><button class="btn ghost" type="button" id="mlV19Back">← Chọn lại đơn</button></div>`+
        (result.length?result.slice(0,20).map(t=>`<div class="ml-v19-result"><div class="ml-v19-result-top"><div><b>${escV(t.trip_code||('CX-'+String(t.id).slice(0,6).toUpperCase()))}</b>${(t.v19price>0&&t.v19price===minPrice&&prices.length>1)?' <span class="badge" style="background:#e8f8ef;color:#087a4d">💰 Giá thấp nhất</span>':''}<div class="small muted">🚛 ${escV(t.vehicle_type||'Xe')} · 🚘 ${escV(t.vehicle_plate||t.plate_number||t.plate||'Chưa cập nhật')}</div><div class="small">📍 ${escV(t.origin||'—')} → ${escV(t.destination||'—')}</div></div><button class="btn green" type="button" data-ml-v19-pick="${escV(String(t.id))}">Chọn xe</button></div><div class="ml-v19-result-grid"><div><small>Ngày / giờ</small><b>${escV(t.departure_date||'—')} · ${escV(t.departure_time||'—')}</b></div><div><small>Còn trống</small><b>${fmtV(t.remain)} tấn</b></div><div><small>Giá chủ xe báo (gồm phí nền tảng)</small><b style="color:#087a4d">${moneyV(t.v19price)} đ</b><div class="small muted">≈ ${moneyV(Math.round(t.v19price/Math.max(.1,t.v19weight)))} đ/tấn${t.v19price>minPrice?' · +'+moneyV(t.v19price-minPrice)+' đ so với rẻ nhất':''}</div></div><div><small>Phù hợp</small><b>★ ${Math.min(100,Math.round(t.v19score))}% ${t.v19rating?.count?'· ⭐ '+Number(t.v19rating.avg).toFixed(1):''}</b></div></div></div>`).join(''):'<div class="ml-v19-empty">⚠️ Không có xe nào đáp ứng đồng thời tuyến, ngày/giờ, tải trọng và điều kiện ghép. Bạn có thể bỏ bớt đơn hoặc chờ thêm chuyến xe.</div>');
      $('mlV19Back')?.addEventListener('click',()=>{box.classList.remove('show');box.innerHTML='';});
      box.querySelectorAll('[data-ml-v19-pick]').forEach(btn=>btn.addEventListener('click',()=>pickVehicle(btn.getAttribute('data-ml-v19-pick'))));
      box.scrollIntoView({behavior:'smooth',block:'nearest'});
    },0);
  }
  window.mlV19RenderVehicleResults=renderVehicleResults;
  function pickVehicle(id){
    const t=trips().find(x=>String(x.id)===String(id)),chosen=selectedOrders();if(!t||!chosen.length)return;
    const total=chosen.reduce((a,s)=>a+Number(s.weight||0),0);if(total>remain(t)+1e-9){alert('Tổng khối lượng vượt công suất còn trống của xe.');return;}
    const bad=chosen.map(s=>({s,c:compat(s,t)})).find(x=>!x.c?.ok);if(bad){alert('Đơn '+code(bad.s)+' chưa đủ điều kiện: '+(bad.c?.reason||'không xác định'));return;}
    if(typeof selected!=='undefined'){selected={};chosen.forEach(s=>selected[String(s.id)]=Number(s.weight||0));}
    if(typeof currentTripId!=='undefined')currentTripId=t.id;if(typeof currentTrip!=='undefined')currentTrip=t;
    if(typeof showSelectedDetail==='function')showSelectedDetail();else if(typeof go==='function')go('detail');
  }
  function init(){if(isOwner())render();}
  // Stop old owner picker/card from becoming the visible source of truth.
  const oldRenderSuitable=window.renderSuitableVehicles;
  if(!window.__mlOwnerV19RenderWrapped){
    window.__mlOwnerV19RenderWrapped=true;
    window.renderSuitableVehicles=function(){if(isOwner()){render();return;}return typeof oldRenderSuitable==='function'?oldRenderSuitable.apply(this,arguments):undefined;};
  }
  const oldLoadMatching=window.loadMatching;
  if(!window.__mlOwnerV19LoadWrapped && typeof oldLoadMatching==='function'){
    window.__mlOwnerV19LoadWrapped=true;
    window.loadMatching=async function(){const r=await oldLoadMatching.apply(this,arguments);if(isOwner())render();return r;};
  }
  const oldGo=window.go;
  if(!window.__mlOwnerV19GoWrapped && typeof oldGo==='function'){
    window.__mlOwnerV19GoWrapped=true;
    window.go=function(page){const r=oldGo.apply(this,arguments);if(page==='matching')setTimeout(()=>{if(isOwner())render();},0);return r;};
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>setTimeout(init,150),{once:true});else setTimeout(init,150);
  window.addEventListener('load',()=>setTimeout(init,300),{once:true});
})();