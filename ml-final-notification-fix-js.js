(function(){
  const DELETED_KEY='mekong_loop_deleted_notifications_v1';

  function readDeleted(){
    try{
      const a=JSON.parse(localStorage.getItem(DELETED_KEY)||'[]');
      return new Set(Array.isArray(a)?a.map(String):[]);
    }catch(e){return new Set();}
  }
  window.readDeletedNotificationKeys=readDeleted;

  function saveDeleted(set){
    try{
      localStorage.setItem(DELETED_KEY,JSON.stringify([...set].slice(-300)));
    }catch(e){}
  }

  // Xóa thông báo hết hạn khỏi giao diện + giảm số đếm ngay lập tức.
  window.deleteDashboardNotification=async function(key){
    key=String(key||'');
    if(!key)return;
    const deleted=readDeleted();
    deleted.add(key);
    saveDeleted(deleted);

    // Xóa bản local.
    try{
      const list=readExpiryNotifications().filter(n=>String(n.notification_key||n.id||'')!==key);
      saveExpiryNotifications(list);
    }catch(e){}

    // Xóa khỏi cache ngay để giao diện phản hồi tức thời.
    try{
      notificationsCache=(notificationsCache||[]).filter(n=>String(n.notification_key||n.id||'')!==key);
    }catch(e){}

    renderAutoNotifications();
    updateNotificationCount();

    // Đồng bộ xóa trên Supabase nếu đây là thông báo thật.
    // Các thông báo sinh từ bm_matches dùng key local (match-pending / match-confirmed),
    // nên chỉ cần lưu trạng thái đã xóa trên trình duyệt.
    if(!/^match-(pending|confirmed):/.test(key)){
      try{
        let err=null;
        if(/^[0-9a-f]{8}-[0-9a-f-]{27,}$/i.test(key)){
          const r=await db.from('bm_notifications').delete().eq('id',key);
          err=r.error;
        }else{
          const r=await db.from('bm_notifications').delete().eq('notification_key',key);
          err=r.error;
        }
        if(err) console.warn('Không thể xóa notification trên Supabase:',err.message);
      }catch(e){
        console.warn('Xóa notification Supabase:',e);
      }
    }
  };

  window.deleteAllDashboardNotifications=async function(){
    const uid=String(currentUserId||'');
    if(!uid)return;
    const keys=new Set();
    [...readExpiryNotifications(),...(notificationsCache||[])].forEach(n=>{
      if(String(n.user_id)===uid && (n.type==='expiry'||!n.type)){
        const k=String(n.notification_key||n.id||'');
        if(k)keys.add(k);
      }
    });
    const deleted=readDeleted();
    keys.forEach(k=>deleted.add(k));
    saveDeleted(deleted);
    try{saveExpiryNotifications(readExpiryNotifications().filter(n=>String(n.user_id)!==uid));}catch(e){}
    notificationsCache=(notificationsCache||[]).filter(n=>String(n.user_id)!==uid || n.type!=='expiry');
    renderAutoNotifications();
    updateNotificationCount();
    try{await db.from('bm_notifications').delete().eq('user_id',uid).eq('type','expiry');}
    catch(e){console.warn('Xóa toàn bộ notification Supabase:',e);}
  };

  // Loại bỏ ngay phần cost explanation dư nếu script cũ vừa chèn lại.
  function removeExtraCostUI(){
    document.querySelectorAll('.costExplainCard,.uxMicrocopy').forEach(el=>el.remove());
  }
  removeExtraCostUI();

  // Không quan sát toàn bộ body; việc này gây nhiều vòng callback khi trang render.
  // Các hàm render chi phí hiện tại tự cập nhật vùng chi phí cần thiết.
})();