(function(){
  'use strict';
  const $=id=>document.getElementById(id);
  const E=v=>typeof esc==='function'?esc(v):String(v??'');
  const F=v=>typeof fmt==='function'?fmt(v):Number(v||0).toLocaleString('vi-VN');
  const uid=()=>String(typeof currentUserId!=='undefined'?(currentUserId||''):'');
  const isOwner=()=>String(typeof currentRole!=='undefined'?(currentRole||''):'')==='owner';
  const open=s=>!['Đã ghép','Hoàn tất','Đã hủy','Đã hết hạn'].includes(String(s?.status||''));
  const orders=()=>{
    const cache=(typeof shipmentsCache!=='undefined'?shipmentsCache:[]);
    return cache.filter(s=>String(s?.user_id||'')===uid()&&open(s)).sort((a,b)=>{
      const d=String(a.departure_date||'9999-12-31').localeCompare(String(b.departure_date||'9999-12-31'));
      return d||(String(a.departure_time||'99:99').localeCompare(String(b.departure_time||'99:99')));
    });
  };
  const ids=()=>{
    let a=Array.isArray(window.ownerSelectedShipmentIds)?window.ownerSelectedShipmentIds.map(String):[];
    if(!a.length&&typeof ownerSelectedShipmentId!=='undefined'&&ownerSelectedShipmentId)a=[String(ownerSelectedShipmentId)];
    const valid=new Set(orders().map(x=>String(x.id)));
    a=a.filter(x=>valid.has(x));
    window.ownerSelectedShipmentIds=a;
    if(typeof ownerSelectedShipmentId!=='undefined')ownerSelectedShipmentId=a[0]||'';
    return a;
  };
  function render(){
    if(!isOwner())return;
    const host=$('suitableVehiclesCard'); if(!host)return;
    // Hide old duplicated picker so only one selection UI remains.
    $('mlOwnerOrderPicker')?.classList.add('ml-owner-hide');
    let box=$('mlFinalOwnerPicker');
    if(!box){box=document.createElement('div');box.id='mlFinalOwnerPicker';box.className='card';host.parentNode.insertBefore(box,host);}
    const os=orders(), selected=new Set(ids());
    if(!os.length){
      box.innerHTML='<div class="resultHead"><div><h3>📦 Đơn hàng cần tìm xe</h3><p class="muted">Bạn chưa có đơn hàng đang chờ tìm xe.</p></div><button class="btn ghost" onclick="go(\'shipment\')">+ Đăng đơn</button></div>';
      return;
    }
    // Group by departure date, ascending.
    const groups={};
    os.forEach(s=>{const k=String(s.departure_date||'Chưa xác định');(groups[k]??=[]).push(s);});
    const groupHtml=Object.entries(groups).map(([date,list])=>`
      <div class="ml-final-date-group">
        <div class="ml-final-date-title">📅 ${E(date)}</div>
        <div class="ml-final-order-grid">
          ${list.map(s=>{
            const id=String(s.id), full=s.order_type==='Đơn hàng nguyên chuyến'||s.allow_merge===false, checked=selected.has(id);
            return `<label class="ml-final-order ${checked?'selected':''}">
              <input type="checkbox" ${checked?'checked':''} onchange="window.mlFinalToggleOwnerOrder('${E(id)}',this.checked)">
              <div class="ml-final-order-main"><div class="ml-final-order-top"><div><b>${E(s.order_code||('DH-'+id.slice(0,6).toUpperCase()))}</b><br><span class="small muted">${E(s.origin||'—')} → ${E(s.destination||'—')}</span></div><span class="matchTag ${full?'full':'merge'}">${full?'🚛 Nguyên chuyến':'🤝 Ghép hàng'}</span></div><div class="small" style="margin-top:4px">🕐 ${E(s.departure_time||'—')} · ⚖️ <b>${F(s.weight)} tấn</b></div></div>
            </label>`;
          }).join('')}
        </div>
      </div>`).join('');
    const chosen=os.filter(s=>selected.has(String(s.id))), total=chosen.reduce((a,s)=>a+Number(s.weight||0),0);
    const hasFull=chosen.some(s=>s.order_type==='Đơn hàng nguyên chuyến'||s.allow_merge===false);
    box.innerHTML=`<div class="resultHead"><div><h3>📦 Đơn hàng cần tìm xe</h3><p class="muted">Chọn <b>một hoặc nhiều đơn cần ghép</b>. Đơn nguyên chuyến phải chọn riêng.</p></div><button class="btn ghost" onclick="go('shipment')">+ Đăng đơn</button></div>
      ${groupHtml}
      <div class="ml-final-summary"><b>Đã chọn:</b> ${chosen.length?chosen.map(s=>E(s.order_code||('DH-'+String(s.id).slice(0,6).toUpperCase()))).join(' + '):'Chưa chọn đơn'} · <b>Tổng:</b> ${F(total)} tấn${chosen.length>1?' · '+chosen.length+' đơn':''}${hasFull&&chosen.length>1?' · ⚠️ Đơn nguyên chuyến phải chọn riêng':''}</div>
      <div class="ml-final-footer"><span class="small muted">${chosen.length?'Bước 1/3 hoàn tất. Bấm “Xong” để chuyển sang danh sách xe phù hợp.':'Hãy tick ít nhất một đơn hàng.'}</span><button type="button" class="btn primary ml-final-next" onclick="window.mlFinalFinishOwnerSelection()">✓ Xong – Tìm xe phù hợp →</button></div>`;
  }
  window.mlFinalFinishOwnerSelection=async function(){
    if(!isOwner())return;
    const os=orders(), chosen=os.filter(s=>ids().includes(String(s.id)));
    if(!chosen.length){alert('Vui lòng tick ít nhất một đơn hàng trước khi sang bước tiếp theo.');return;}
    const full=chosen.some(s=>s.order_type==='Đơn hàng nguyên chuyến'||s.allow_merge===false);
    if(full&&chosen.length>1){alert('Đơn nguyên chuyến phải được chọn riêng, không ghép chung với đơn khác.');return;}
    // Refresh all trips once so newly posted carrier trips are available.
    try{
      if(typeof db!=='undefined'){
        const r=await db.from('bm_trips').select('*').order('created_at',{ascending:false}).limit(300);
        if(!r.error&&Array.isArray(r.data)&&typeof tripsCache!=='undefined')tripsCache=r.data;
      }
    }catch(e){console.warn('Owner trip refresh before matching:',e);}
    const card=$('suitableVehiclesCard');
    card?.classList.remove('ml-owner-hide');
    try{if(typeof renderOwnerMultiVehicles==='function')renderOwnerMultiVehicles();else if(typeof window.renderSuitableVehicles==='function')window.renderSuitableVehicles();}catch(e){console.error('Owner matching render failed:',e);alert('Không thể tải danh sách xe. Vui lòng thử lại.');return;}
    const c=$('vehicleResultCount');if(c)c.textContent='Bước 2/3 · Đang tìm xe phù hợp cho '+chosen.length+' đơn · Tổng '+F(chosen.reduce((a,s)=>a+Number(s.weight||0),0))+' tấn';
    card?.scrollIntoView({behavior:'smooth',block:'start'});
  };
  // Replace the final toggle with a deterministic version that always redraws the picker.
  window.mlFinalToggleOwnerOrder=function(id,checked){
    id=String(id);const os=orders();let a=ids();
    const s=os.find(x=>String(x.id)===id);if(!s)return;
    const full=s.order_type==='Đơn hàng nguyên chuyến'||s.allow_merge===false;
    if(checked){
      if(full)a=[id];
      else{
        a=a.filter(x=>{const q=os.find(z=>String(z.id)===x);return q&&!((q.order_type==='Đơn hàng nguyên chuyến')||q.allow_merge===false);});
        if(!a.includes(id))a.push(id);
      }
    }else a=a.filter(x=>x!==id);
    window.ownerSelectedShipmentIds=a;
    if(typeof ownerSelectedShipmentId!=='undefined')ownerSelectedShipmentId=a[0]||'';
    const first=os.find(x=>String(x.id)===String(a[0]||''));
    if(first){
      const vals={vehicleSearchOrigin:first.origin||'',vehicleSearchDest:first.destination||'',vehicleSearchDate:first.departure_date||'',vehicleSearchType:typeof vehicleCategory==='function'?vehicleCategory(first.vehicle_type):''};
      Object.entries(vals).forEach(([k,v])=>{const e=$(k);if(e)e.value=v;});
    }
    render();
  };
  let timer=0;
  function boot(){if(!isOwner())return;clearTimeout(timer);timer=setTimeout(render,60);}
  // Keep the canonical picker after older patches rerender their own picker.
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
  window.addEventListener('load',boot,{once:true});
  const mo=new MutationObserver(()=>{if(isOwner()&&!$('mlFinalOwnerPicker')?.querySelector('.ml-final-footer'))boot();});
  /* performance: removed broad body observer; explicit render hooks handle updates */
})();