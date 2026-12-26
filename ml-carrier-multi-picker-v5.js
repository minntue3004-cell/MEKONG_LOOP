(function(){
  'use strict';
  const S=id=>document.getElementById(id);
  const E=v=>typeof esc==='function'?esc(v):String(v??'');
  const F=v=>typeof fmt==='function'?fmt(v):Number(v||0).toLocaleString('vi-VN');
  function mineCandidates(){
    if(typeof currentRole==='undefined'||currentRole!=='carrier')return [];
    const trip=typeof currentTrip!=='undefined'?currentTrip:null;
    if(!trip)return [];
    return (typeof shipmentsCache!=='undefined'?shipmentsCache:[]).filter(s=>{
      if(!s||Number(s.weight||0)<=0)return false;
      if(String(s.user_id||'')===String(typeof currentUserId!=='undefined'?currentUserId:''))return false;
      // Đơn đang trong quy trình ghép phải biến mất khỏi Tìm hàng ngay lập tức.
      if(typeof shipmentAvailableForMatching==='function' && !shipmentAvailableForMatching(s))return false;
      try{return typeof getShipmentCompatibility==='function'&&getShipmentCompatibility(s,trip).ok;}catch(e){return false;}
    });
  }
  function renderCarrierPicker(){
    if(typeof currentRole==='undefined'||currentRole!=='carrier')return;
    const host=S('mergeSuggestionCard'); if(!host)return;
    let box=S('mlCarrierOrderPicker');
    if(!box){box=document.createElement('div');box.id='mlCarrierOrderPicker';host.insertBefore(box,host.querySelector('#mergeSuggestionBox')||host.lastElementChild);}
    const trip=typeof currentTrip!=='undefined'?currentTrip:null;
    const candidates=mineCandidates();
    const selectedIds=new Set(Object.keys(typeof selected!=='undefined'?selected:{}).map(String));
    const total=[...selectedIds].reduce((sum,id)=>{const s=(typeof shipmentsCache!=='undefined'?shipmentsCache:[]).find(x=>String(x.id)===id);return sum+Number(s?.weight||0)},0);
    const remain=trip&&typeof tripAvailableCapacity==='function'?tripAvailableCapacity(trip):0;
    if(!trip){box.innerHTML='<h3 style="margin:0">📦 Chọn nhiều đơn hàng</h3><p class="muted" style="margin:6px 0 0">Hãy chọn chuyến xe của bạn ở phía trên, sau đó tick các đơn muốn ghép.</p>';return;}
    box.innerHTML=`<div><h3 style="margin:0">📦 Chọn nhiều đơn hàng để ghép</h3><p class="muted" style="margin:6px 0 0">Tick các đơn phù hợp để ghép chung vào chuyến xe. Bạn có thể chọn nhiều đơn miễn là đủ tải trọng và thỏa điều kiện tuyến/thời gian.</p></div>`+
      (candidates.length?`<div class="ml-cmp-grid">${candidates.map(s=>{
        const id=String(s.id), checked=selectedIds.has(id), code=s.order_code||('DH-'+id.slice(0,6).toUpperCase());
        return `<label class="ml-cmp-item ${checked?'selected':''}"><input type="checkbox" ${checked?'checked':''} onchange="window.mlCarrierToggleOrder('${E(id)}',this.checked)"><div><b>${E(code)}</b><div class="small muted">${E(s.origin||'—')} → ${E(s.destination||'—')}</div><div class="small muted">📅 ${E(s.departure_date||'—')} · 🕐 ${E(s.departure_time||'—')} · ⚖️ ${F(s.weight)} tấn</div></div></label>`;
      }).join('')}</div>`:'<div class="muted" style="margin-top:12px">Chưa có đơn phù hợp với chuyến xe này.</div>')+
      `<div class="ml-cmp-summary"><b>Đã chọn:</b> ${selectedIds.size?([...selectedIds].map(id=>{const s=(typeof shipmentsCache!=='undefined'?shipmentsCache:[]).find(x=>String(x.id)===id);return s?.order_code||('DH-'+id.slice(0,6).toUpperCase())}).join(' + ')):'Chưa chọn đơn'} · <b>Tổng:</b> ${F(total)} / ${F(remain)} tấn</div>`;
  }
  window.mlCarrierToggleOrder=function(id,checked){
    if(typeof currentRole==='undefined'||currentRole!=='carrier')return;
    id=String(id); const s=(typeof shipmentsCache!=='undefined'?shipmentsCache:[]).find(x=>String(x.id)===id); if(!s)return;
    const trip=typeof currentTrip!=='undefined'?currentTrip:null;
    if(!trip){alert('Vui lòng chọn chuyến xe trước.');return;}
    if(checked){
      const remain=typeof tripAvailableCapacity==='function'?tripAvailableCapacity(trip):0;
      const total=Object.keys(typeof selected!=='undefined'?selected:{}).reduce((sum,k)=>sum+Number((shipmentsCache||[]).find(x=>String(x.id)===String(k))?.weight||0),0)+Number(s.weight||0);
      const c=typeof getShipmentCompatibility==='function'?getShipmentCompatibility(s,trip):{ok:false,reason:'Thiếu dữ liệu'};
      if(!c.ok){alert('Đơn này chưa đủ điều kiện: '+c.reason+'.');renderCarrierPicker();return;}
      if(total>remain+1e-9){alert('Tổng khối lượng các đơn đã chọn vượt tải trọng còn trống của chuyến xe.');renderCarrierPicker();return;}
      selected[String(id)]=Number(s.weight||0);
    }else delete selected[String(id)];
    if(typeof updateSelectedUI==='function')updateSelectedUI();
    renderCarrierPicker();
    if(typeof renderMergeSuggestions==='function')renderMergeSuggestions(trip);
  };
  const oldRenderShipmentResults=window.renderShipmentResults;
  window.renderShipmentResults=function(){
    const r=typeof oldRenderShipmentResults==='function'?oldRenderShipmentResults.apply(this,arguments):undefined;
    setTimeout(renderCarrierPicker,0); return r;
  };
  const oldSelectMatchingTrip=window.selectMatchingTrip;
  window.selectMatchingTrip=function(id){
    const r=typeof oldSelectMatchingTrip==='function'?oldSelectMatchingTrip.apply(this,arguments):undefined;
    setTimeout(renderCarrierPicker,0); return r;
  };
  const oldLoadMatching=window.loadMatching;
  window.loadMatching=async function(){
    const r=typeof oldLoadMatching==='function'?await oldLoadMatching.apply(this,arguments):undefined;
    renderCarrierPicker(); return r;
  };
  function init(){setTimeout(renderCarrierPicker,200);}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
  window.addEventListener('load',()=>setTimeout(renderCarrierPicker,500),{once:true});
})();