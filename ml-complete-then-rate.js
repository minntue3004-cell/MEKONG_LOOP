(function(){
  'use strict';
  if(window.__mlCompleteThenRate)return; window.__mlCompleteThenRate=true;
  const dir=()=>currentRole==='owner'?'owner_to_carrier':'carrier_to_owner';
  const rkey=id=>`${String(id)}_${String(currentUserId||'')}_${dir()}`;
  const who=()=>currentRole==='owner'?'nhà vận tải':'chủ hàng';

  // Khối đánh giá hiển thị ngay trong thẻ "Đơn đã hoàn tất"
  window.mlCompletedRatingHtml=function(matchId){
    try{
      if(currentRole!=='owner'&&currentRole!=='carrier')return '';
      const rr=getRatings()[rkey(matchId)];
      const id=esc(String(matchId));
      if(rr){
        return `<div class="subtleCard" style="margin-top:10px;border-color:#abefc6;background:#f6fef9"><div><b>Bạn đã đánh giá ${who()}:</b> <span class="ratingStars">${'★'.repeat(rr.stars)}${'☆'.repeat(5-rr.stars)}</span></div>${rr.comment?`<div class="small muted" style="margin-top:4px">${esc(rr.comment)}</div>`:''}<button class="btn ghost" type="button" style="margin-top:8px" onclick="openRatingModal('${id}')">✏️ Sửa đánh giá</button></div>`;
      }
      return `<div class="subtleCard" style="margin-top:10px;border-color:#fedf89;background:#fffcf5"><div><b>⭐ Hãy đánh giá ${who()}</b></div><div class="small muted" style="margin:4px 0 8px">Đơn đã hoàn tất. Đánh giá của bạn giúp những người dùng sau chọn đối tác tin cậy hơn.</div><button class="btn green" type="button" onclick="openRatingModal('${id}')">⭐ Đánh giá ${who()}</button></div>`;
    }catch(e){console.warn('mlCompletedRatingHtml:',e);return '';}
  };

  const refreshViews=()=>{
    try{renderDeliveryTracking();}catch(e){}
    try{renderReviews();}catch(e){}
    try{window.renderAutoNotifications&&window.renderAutoNotifications();}catch(e){}
    try{renderDashboardTable&&renderDashboardTable();}catch(e){}
  };

  // Sau khi lưu đánh giá -> cập nhật lại thẻ hoàn tất ngay
  if(typeof window.saveRating==='function'&&!window.saveRating.__mlRate){
    const origRate=window.saveRating;
    const w=function(){const r=origRate.apply(this,arguments);setTimeout(refreshViews,50);return r;};
    w.__mlRate=true; window.saveRating=w;
  }

  // Chủ hàng bấm "Xác nhận hoàn tất" xong -> bật luôn hộp đánh giá
  if(typeof window.saveDeliveryUpdate==='function'&&!window.saveDeliveryUpdate.__mlRateOpen){
    const origSave=window.saveDeliveryUpdate;
    const wrapped=async function(matchId){
      const wasDone=(()=>{try{return latestDeliveryUpdate(matchId)?.status==='Hoàn tất';}catch(e){return false;}})();
      const chosen=document.getElementById('deliveryStatus_'+matchId)?.value||'';
      const res=await origSave.apply(this,arguments);
      try{
        if(!wasDone&&chosen==='Hoàn tất'&&currentRole==='owner'){
          // bảng giao hàng được tải nền -> đợi tải xong để chắc chắn đã thấy bước "Hoàn tất"
          if(typeof loadOptionalData==='function'){try{await loadOptionalData(null,currentRole);}catch(e){}}
          if(latestDeliveryUpdate(matchId)?.status==='Hoàn tất'){
            refreshViews();
            if(!getRatings()[rkey(matchId)])setTimeout(()=>openRatingModal(String(matchId)),150);
          }
        }
      }catch(e){console.warn('auto-rate:',e);}
      return res;
    };
    wrapped.__mlRateOpen=true;
    // giữ cờ đồng bộ thanh toán của bản vá trước (nếu có)
    wrapped.__mlSync=window.saveDeliveryUpdate.__mlSync;
    window.saveDeliveryUpdate=wrapped;
  }
})();
// MEKONG LOOP PERF v15.6: gộp các lớp bọc chồng nhau -->

(function(){
  'use strict';
  if(window.__mlPerfCoalesce)return; window.__mlPerfCoalesce=true;

  /* 1) loadAllData từng bị bọc ~10 lớp và được gọi dồn dập (realtime, polling, thao tác).
        Giữ đúng dữ liệu mới nhất nhưng chỉ cho tối đa 1 lần đang chạy + 1 lần chờ. */
  const origLoad=window.loadAllData;
  if(typeof origLoad==='function'&&!origLoad.__mlPerf){
    let running=null, again=null;
    const run=function(self,args){
      const p=Promise.resolve().then(()=>origLoad.apply(self,args));
      running=p;
      p.catch(()=>{}).then(()=>{if(running===p)running=null;});
      return p;
    };
    const wrapped=function(){
      if(!running)return run(this,arguments);
      if(!again){
        const self=this,args=arguments;
        again=running.catch(()=>{}).then(()=>{again=null;return run(self,args);});
      }
      return again;
    };
    wrapped.__mlPerf=true;
    window.loadAllData=wrapped;
  }

  /* 2) Các hàm vẽ lại thông báo / thanh toán được gọi nhiều lần liên tiếp (mỗi lớp bọc gọi thêm một lần).
        Gom lại: nhiều lần gọi trong ~90ms chỉ vẽ một lần. */
  function coalesce(name,delay){
    const orig=window[name];
    if(typeof orig!=='function'||orig.__mlPerf)return;
    let timer=null, waiters=[];
    const w=function(){
      const self=this,args=arguments;
      return new Promise(resolve=>{
        waiters.push(resolve);
        clearTimeout(timer);
        timer=setTimeout(()=>{
          timer=null; const ws=waiters; waiters=[];
          let r; try{r=orig.apply(self,args);}catch(e){console.warn('[perf] '+name,e);}
          Promise.resolve(r).catch(()=>{}).then(v=>ws.forEach(f=>f(v)));
        },delay);
      });
    };
    w.__mlPerf=true;
    window[name]=w;
  }
  coalesce('renderAutoNotifications',90);
  coalesce('renderPayments',120);
})();