(function(){
  'use strict';
  if(window.__ML_FINAL_HARD_LOCK)return; window.__ML_FINAL_HARD_LOCK=true;
  const ACTIVE=new Set(['Đề nghị','Chờ nhà xe xác nhận','Chờ chủ hàng xác nhận','Đã xác nhận']);
  const S=v=>String(v==null?'':v);
  function cachedLocked(id){
    const rows=Array.isArray(window.matchesCache)?window.matchesCache:[];
    return rows.some(m=>S(m.shipment_id)===S(id)&&ACTIVE.has(S(m.status)));
  }
  window.mlShipmentIsLocked=function(id){return cachedLocked(id);};
  window.mlShipmentLockReason=function(id){
    const rows=Array.isArray(window.matchesCache)?window.matchesCache:[];
    const m=rows.find(x=>S(x.shipment_id)===S(id)&&ACTIVE.has(S(x.status)));
    if(!m)return '';
    return S(m.status)==='Đã xác nhận'?'Đơn đã được ghép và xác nhận.':'Đơn đang có yêu cầu ghép và đang chờ xác nhận.';
  };
  window.mlRefreshShipmentLocks=async function(ids){
    ids=(ids||[]).map(S).filter(Boolean);
    if(!ids.length)return {ok:true,locked:[]};
    try{
      const r=await db.from('bm_matches').select('id,shipment_id,trip_id,status,created_at,merge_group_id').in('shipment_id',ids).in('status',[...ACTIVE]);
      if(r.error) return {ok:false,error:r.error,locked:[]};
      return {ok:true,locked:(r.data||[])};
    }catch(e){return {ok:false,error:e,locked:[]};}
  };
  function addFilterToCandidates(){
    // Không cho renderer cũ đưa đơn đã khóa vào danh sách lựa chọn.
    const cache=Array.isArray(window.shipmentsCache)?window.shipmentsCache:[];
    cache.forEach(s=>{
      if(s && cachedLocked(s.id)) s.__mlLocked=true;
      else if(s) delete s.__mlLocked;
    });
  }
  // Cập nhật cờ khóa sau mỗi lần dữ liệu được tải, không render lại toàn trang.
  const oldLoad=window.loadAllData;
  if(typeof oldLoad==='function'&&!window.__ML_HARD_LOCK_LOAD){
    window.__ML_HARD_LOCK_LOAD=true;
    window.loadAllData=async function(){
      const r=await oldLoad.apply(this,arguments);
      addFilterToCandidates();
      return r;
    };
  }
  // Handler chọn thủ công: kiểm tra cache trước, sau đó kiểm tra database để tránh click vào đơn vừa bị giữ.
  const originalToggle=window.mlCarrierToggleOrder;
  window.mlCarrierToggleOrder=async function(id,checked){
    if(!checked){
      if(typeof originalToggle==='function')return originalToggle.apply(this,arguments);
      if(window.selected)delete window.selected[S(id)];
      return;
    }
    addFilterToCandidates();
    if(cachedLocked(id)){
      alert('🔒 Đơn này đang trong quá trình ghép với người khác và đã được khóa. Vui lòng chọn đơn khác.');
      try{if(typeof window.renderCarrierFinal==='function')window.renderCarrierFinal();}catch(e){}
      return;
    }
    const fresh=await window.mlRefreshShipmentLocks([id]);
    if(!fresh.ok){alert('Không thể kiểm tra trạng thái đơn hàng. Hệ thống không cho chọn để tránh ghép trùng.');return;}
    if(fresh.locked.length){
      alert('🔒 Đơn này vừa được người khác giữ để ghép. Hệ thống đã khóa đơn, vui lòng chọn đơn khác.');
      try{if(typeof window.loadAllData==='function')await window.loadAllData();}catch(e){}
      return;
    }
    if(typeof originalToggle==='function')return originalToggle.apply(this,arguments);
  };
  // Một số renderer cuối dùng tên khác.
  const oldFinalToggle=window.mlFinalCarrierToggle;
  window.mlFinalCarrierToggle=async function(id,checked){
    if(!checked){if(typeof oldFinalToggle==='function')return oldFinalToggle.apply(this,arguments);return;}
    if(cachedLocked(id)){alert('🔒 Đơn này đang trong quá trình ghép và đã được khóa.');return;}
    const fresh=await window.mlRefreshShipmentLocks([id]);
    if(!fresh.ok){alert('Không thể kiểm tra trạng thái đơn hàng. Không thể tiếp tục để tránh ghép trùng.');return;}
    if(fresh.locked.length){alert('🔒 Đơn này vừa được người khác giữ. Vui lòng chọn đơn khác.');try{await window.loadAllData?.();}catch(e){}return;}
    if(typeof oldFinalToggle==='function')return oldFinalToggle.apply(this,arguments);
  };
  // Chặn bước Xong nếu bất kỳ đơn đã chọn vừa bị khóa.
  const oldFinish=window.mlCarrierFinishSelection;
  window.mlCarrierFinishSelection=async function(){
    const ids=Object.keys(window.selected&&typeof window.selected==='object'?window.selected:{}).map(S);
    if(!ids.length){alert('Vui lòng tick chọn ít nhất một đơn hàng trước khi sang bước tiếp theo.');return;}
    const fresh=await window.mlRefreshShipmentLocks(ids);
    if(!fresh.ok){alert('Không thể kiểm tra trạng thái các đơn đã chọn. Hệ thống dừng bước tiếp theo để tránh ghép trùng.');return;}
    if(fresh.locked.length){
      const locked=[...new Set(fresh.locked.map(m=>S(m.shipment_id)))];
      locked.forEach(id=>{if(window.selected)delete window.selected[id];});
      alert('🔒 Có đơn vừa được người khác giữ để ghép. Các đơn đó đã được bỏ chọn; vui lòng chọn lại các đơn còn trống.');
      try{if(typeof window.loadAllData==='function')await window.loadAllData();}catch(e){}
      return;
    }
    if(typeof oldFinish==='function')return oldFinish.apply(this,arguments);
  };
  // Khi tải cache xong, đánh dấu khóa để các renderer hiện tại có thể loại ra.
  setTimeout(addFilterToCandidates,200);
})();