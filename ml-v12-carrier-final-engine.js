(function(){
  'use strict';
  if(window.__mlV12CarrierEngine)return;
  window.__mlV12CarrierEngine=true;
  const $=id=>document.getElementById(id);
  const E=v=>typeof esc==='function'?esc(v):String(v??'');
  const F=v=>typeof fmt==='function'?fmt(v):Number(v||0).toLocaleString('vi-VN');
  const carrier=()=>String(typeof currentRole!=='undefined'?(currentRole||''):'')==='carrier';
  const uid=()=>String(typeof currentUserId!=='undefined'?(currentUserId||''):'');
  const terminal=new Set(['Đã ghép','Hoàn tất','Đã hủy','Đã hết hạn']);
  const pending=new Set(['Đề nghị','Chờ thanh toán','Chờ Admin duyệt thanh toán','Chờ chủ hàng xác nhận','Chờ nhà xe xác nhận']);
  let renderTimer=0, refreshTimer=0, refreshing=false;

  function current(){return typeof currentTrip!=='undefined'?currentTrip:null;}
  function cache(){return typeof shipmentsCache!=='undefined'?shipmentsCache:[];}
  function matches(){return typeof matchesCache!=='undefined'?matchesCache:[];}
  function alreadyMatched(id){
    return matches().some(m=>String(m.shipment_id)===String(id) && !['Từ chối','Đã từ chối','Đã hủy','Hoàn tất'].includes(String(m.status||'')));
  }
  function isOpenShipment(s){return s&&!terminal.has(String(s.status||''))&&!alreadyMatched(s.id)&&Number(s.weight||0)>0&&String(s.user_id||'')!==uid();}

  function softScore(s,t){
    try{
      if(typeof scoreBreakdownForShipment==='function'){
        const b=scoreBreakdownForShipment(s,t);
        if(b && b.eligible) return Math.max(0,Math.min(100,Number(b.overall||0)));
      }
    }catch(e){}
    return 0;
  }
  function reason(s,t){
    try{return typeof getShipmentCompatibility==='function'?getShipmentCompatibility(s,t):{ok:false,reason:'Thiếu hàm kiểm tra ghép'};}catch(e){return {ok:false,reason:e.message||'Không kiểm tra được'};}
  }
  function eligible(s,t){return reason(s,t).ok;}

  function eligibleRows(t){
    if(!t)return [];
    const remain=typeof tripAvailableCapacity==='function'?tripAvailableCapacity(t):Math.max(0,Number(t.capacity||0)-Number(t.loaded||0)-Number(t.matched_weight||0));
    return cache().filter(s=>isOpenShipment(s)&&Number(s.weight||0)<=remain+1e-9&&eligible(s,t)).map(s=>({s,score:softScore(s,t),why:reason(s,t)})).sort((a,b)=>b.score-a.score||Number(a.s.weight||0)-Number(b.s.weight||0)||String(a.s.order_code||'').localeCompare(String(b.s.order_code||'')));
  }

  function nearestRows(t){
    if(!t)return [];
    return cache().filter(s=>isOpenShipment(s)).map(s=>{
      const c=reason(s,t); return {s,ok:c.ok,reason:c.reason||'Chưa đủ điều kiện',score:softScore(s,t)};
    }).filter(x=>!x.ok).sort((a,b)=>b.score-a.score||Number(a.s.weight||0)-Number(b.s.weight||0)).slice(0,3);
  }

  // Tìm phương án ghép tự động: duyệt tổ hợp nhỏ (tối đa 12 đơn) và tối ưu điểm phù hợp + mức sử dụng tải.
  function bestCombination(rows,t){
    const remain=typeof tripAvailableCapacity==='function'?tripAvailableCapacity(t):0;
    const list=rows.slice(0,12);
    let best=null;
    const consider=arr=>{
      if(!arr.length)return;
      const total=arr.reduce((a,x)=>a+Number(x.s.weight||0),0);
      if(total>remain+1e-9)return;
      const hasFull=arr.some(x=>x.s.order_type==='Đơn hàng nguyên chuyến'||x.s.allow_merge===false);
      if(hasFull&&arr.length>1)return;
      const avg=arr.reduce((a,x)=>a+x.score,0)/arr.length;
      const util=remain>0?Math.min(1,total/remain):0;
      const comboScore=Math.round(avg*0.75+util*25);
      if(!best||comboScore>best.comboScore||(comboScore===best.comboScore&&total>best.total)){best={arr,total,comboScore,util};}
    };
    function dfs(i,arr,total){
      if(i>=list.length){consider(arr);return;}
      if(arr.length>=6){consider(arr);return;}
      dfs(i+1,arr,total);
      const w=Number(list[i].s.weight||0);
      if(total+w<=remain+1e-9)dfs(i+1,arr.concat(list[i]),total+w);
    }
    dfs(0,[],0);
    return best;
  }

  async function refreshCarrierShipments(){
    if(!carrier()||!current())return;
    if(refreshing)return;
    refreshing=true;
    try{
      if(typeof db!=='undefined'){
        const r=await db.from('bm_shipments').select('*').order('departure_date',{ascending:true}).order('departure_time',{ascending:true}).limit(500);
        if(!r.error&&Array.isArray(r.data)&&typeof shipmentsCache!=='undefined')shipmentsCache=r.data;
        else if(r.error)console.warn('Carrier shipment refresh:',r.error.message);
      }
      if(typeof renderCarrierFinal==='function')renderCarrierFinal();
    }catch(e){console.warn('Carrier shipment refresh:',e);}
    finally{refreshing=false;}
  }

  function renderAuto(){
    if(!carrier())return;
    const box=$('mlCarrierAutoSuggestionBox'); if(!box)return;
    const t=current();
    if(!t){box.innerHTML='<div class="muted">Chọn chuyến xe ở phía trên để hệ thống tự tìm hàng phù hợp.</div>';return;}
    const rows=eligibleRows(t);
    if(!rows.length){
      const near=nearestRows(t);
      box.innerHTML='<div class="ml-auto-empty">⚠️ <b>Chưa có hàng đủ điều kiện để ghép tự động với chuyến xe này.</b><br><span class="small muted">Hệ thống đã kiểm tra tuyến, ngày/giờ, tải trọng, loại xe, nhận ghép và điều kiện xếp hàng.</span></div>'+
        (near.length?'<div class="ml-auto-near"><b>🔎 Các đơn gần phù hợp nhất:</b>'+near.map(x=>`<div class="small" style="margin-top:6px"><b>${E(x.s.order_code||('DH-'+String(x.s.id).slice(0,6).toUpperCase()))}</b> · ${F(x.s.weight)} tấn · ${E(x.reason)}</div>`).join('')+'</div>':'');
      return;
    }
    const best=bestCombination(rows,t);
    const selectedIds=new Set(best?.arr?.map(x=>String(x.s.id))||[]);
    const list=rows.slice(0,5).map((r,i)=>`<div class="ml-auto-row ${selectedIds.has(String(r.s.id))?'is-selected':''}">
      <div class="ml-auto-rank">${i+1}</div><div class="ml-auto-main"><b>${E(r.s.order_code||('DH-'+String(r.s.id).slice(0,6).toUpperCase()))}</b><div class="small muted">${E(r.s.origin||'—')} → ${E(r.s.destination||'—')} · 📅 ${E(r.s.departure_date||'—')} ${E(r.s.departure_time||'')}</div><div class="small">⚖️ ${F(r.s.weight)} tấn · 🎯 <b>${Math.round(r.score)}% phù hợp</b></div></div>
      <button class="btn ${selectedIds.has(String(r.s.id))?'ghost':'green'}" onclick="window.mlCarrierApplyAutoOrder('${E(String(r.s.id))}')">${selectedIds.has(String(r.s.id))?'✓ Trong phương án':'Chọn đề xuất'}</button>
    </div>`).join('');
    const plan=best?`<div class="ml-auto-plan"><div class="ml-auto-plan-head"><b>🚚 Phương án ghép tự động</b><span class="ml-auto-score">${best.comboScore}%</span></div><div class="small muted">Hệ thống chọn tổ hợp có mức phù hợp cao và tận dụng tải trống mà không vượt tải.</div>${best.arr.map(x=>`<div class="ml-auto-combo"><b>${E(x.s.order_code||('DH-'+String(x.s.id).slice(0,6).toUpperCase()))}</b><span>${F(x.s.weight)} tấn</span><span class="small muted">${Math.round(x.score)}%</span></div>`).join('')}<div class="small" style="margin-top:8px"><b>Tổng:</b> ${F(best.total)} / ${F(typeof tripAvailableCapacity==='function'?tripAvailableCapacity(t):0)} tấn</div><div class="ml-auto-actions"><button class="btn primary" onclick="window.mlCarrierApplyAutoPlan()">✓ Áp dụng phương án tự động</button></div></div>`:'';
    box.innerHTML='<div class="ml-auto-list">'+list+'</div>'+plan+'<div class="small muted" style="margin-top:8px">💡 Đây là gợi ý của hệ thống; Chủ xe vẫn có thể bỏ qua và chọn thủ công bên dưới.</div>';
  }

  window.mlCarrierApplyAutoOrder=function(id){
    if(!carrier())return; const t=current(); const s=cache().find(x=>String(x.id)===String(id)); if(!t||!s)return;
    const c=reason(s,t); if(!c.ok){alert('Đơn này chưa đủ điều kiện: '+c.reason);return;}
    const total=Object.keys(typeof selected!=='undefined'?selected:{}).reduce((a,k)=>a+Number(cache().find(x=>String(x.id)===String(k))?.weight||0),0)+Number(s.weight||0);
    const remain=typeof tripAvailableCapacity==='function'?tripAvailableCapacity(t):0;
    if(total>remain+1e-9){alert('Không đủ tải trống để thêm đơn này.');return;}
    selected[String(s.id)]=Number(s.weight||0); if(typeof updateSelectedUI==='function')updateSelectedUI(); renderCarrierFinal();
  };
  window.mlCarrierApplyAutoPlan=function(){
    if(!carrier())return; const t=current(); const best=bestCombination(eligibleRows(t),t); if(!best?.arr?.length){alert('Chưa có phương án tự động đủ điều kiện.');return;}
    selected={}; best.arr.forEach(x=>selected[String(x.s.id)]=Number(x.s.weight||0)); if(typeof updateSelectedUI==='function')updateSelectedUI(); renderCarrierFinal();
    setTimeout(()=>document.getElementById('mlCarrierOrderPicker')?.scrollIntoView({behavior:'smooth',block:'start'}),80);
  };

  function renderManual(){
    const host=$('mlCarrierOrderPicker'); if(!host||!carrier())return;
    const t=current(); if(!t){host.innerHTML='<div class="muted">Chọn chuyến xe ở phía trên để bắt đầu tìm hàng.</div>';return;}
    const rows=eligibleRows(t); const ids=new Set(Object.keys(typeof selected!=='undefined'?selected:{}));
    const remain=typeof tripAvailableCapacity==='function'?tripAvailableCapacity(t):0;
    const total=[...ids].reduce((a,id)=>a+Number(cache().find(s=>String(s.id)===String(id))?.weight||0),0);
    host.innerHTML=''+
      (rows.length?'<div class="ml-cmp-grid">'+rows.map(r=>{const s=r.s,id=String(s.id),checked=ids.has(id);return `<label class="ml-cmp-item ${checked?'selected':''}"><input type="checkbox" ${checked?'checked':''} onchange="window.mlCarrierToggleOrder('${E(id)}',this.checked)"><div style="flex:1;min-width:0"><b>${E(s.order_code||('DH-'+id.slice(0,6).toUpperCase()))}</b><div class="small muted">${E(s.origin||'—')} → ${E(s.destination||'—')}</div><div class="small muted">📅 ${E(s.departure_date||'—')} · 🕐 ${E(s.departure_time||'—')} · ⚖️ ${F(s.weight)} tấn · 🎯 ${Math.round(r.score)}%</div></div></label>`;}).join('')+'</div>':'<div class="muted" style="padding:14px 0">Chưa có đơn nào đủ điều kiện để chọn thủ công.</div>')+
      `<div class="ml-v8-footer"><span><b>Đã chọn:</b> ${ids.size?([...ids].map(id=>cache().find(s=>String(s.id)===String(id))?.order_code||('DH-'+id.slice(0,6).toUpperCase())).join(' + ')):'Chưa chọn đơn'} · <b>Tổng:</b> ${F(total)} / ${F(remain)} tấn</span><button class="btn primary ml-v8-next" onclick="window.mlCarrierFinishSelection()">✓ Xong – xem phương án ghép →</button></div>`;
  }
  window.renderCarrierFinal=function(){if(!carrier())return; const panel=$('carrierMatchingPanel'); if(panel)panel.style.display='block'; if(typeof window.mlCarrierRenderCanonical==='function'){window.mlCarrierRenderCanonical();return;} renderAuto(); renderManual();};

  async function onTripChange(){
    if(!carrier())return;
    setTimeout(async()=>{await refreshCarrierShipments();renderCarrierFinal();},50);
  }
  const oldSelect=window.selectMatchingTrip;
  if(!window.__mlV12SelectWrapped){window.__mlV12SelectWrapped=true;window.selectMatchingTrip=function(id){const r=typeof oldSelect==='function'?oldSelect.apply(this,arguments):undefined;onTripChange();return r;};}
  document.addEventListener('change',e=>{if(carrier()&&e.target?.id==='matchingTripSelect')onTripChange();},true);
  const oldLoad=window.loadMatching;
  if(!window.__mlV12LoadWrapped){window.__mlV12LoadWrapped=true;window.loadMatching=async function(){const r=typeof oldLoad==='function'?await oldLoad.apply(this,arguments):undefined;if(carrier())await onTripChange();return r;};}
  function init(){if(carrier())setTimeout(()=>{window.renderCarrierFinal();refreshCarrierShipments();},150);}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
  window.addEventListener('load',()=>{if(carrier())setTimeout(window.renderCarrierFinal,250);},{once:true});
})();