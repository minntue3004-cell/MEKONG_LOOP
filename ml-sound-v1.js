(function(){
  'use strict';
  if(window.__mlSoundV1)return; window.__mlSoundV1=true;
  var OFF_KEY='mekong_sound_off';
  function isOff(){try{return localStorage.getItem(OFF_KEY)==='1';}catch(e){return false;}}
  function ctx(){
    try{
      if(typeof unlockNotificationAudio==='function')unlockNotificationAudio();
      return (typeof notificationAudioContext!=='undefined')?notificationAudioContext:null;
    }catch(e){return null;}
  }
  // Mỗi loại thông báo một âm riêng để nghe là biết việc gì (ding-dong, tăng dần, arpeggio, giảm dần)
  var PATTERNS={
    message:[[880,0,.12,'sine'],[1175,.13,.18,'sine']],
    match:[[660,0,.12,'sine'],[880,.13,.12,'sine'],[1100,.26,.2,'sine']],
    payment:[[784,0,.1,'sine'],[988,.11,.1,'sine'],[1175,.22,.1,'sine'],[1568,.33,.22,'sine']],
    warning:[[520,0,.16,'triangle'],[392,.18,.26,'triangle']],
    success:[[988,0,.1,'sine'],[1319,.11,.2,'sine']]
  };
  function play(kind){
    if(isOff())return;
    var c=ctx(); if(!c||c.state!=='running')return;      // trình duyệt chỉ cho phát sau khi người dùng đã bấm/chạm vào trang
    var pat=PATTERNS[kind]||PATTERNS.message, t0=c.currentTime+0.02;
    pat.forEach(function(n){
      try{
        var o=c.createOscillator(),g=c.createGain();
        o.type=n[3]; o.frequency.value=n[0];
        g.gain.setValueAtTime(0.0001,t0+n[1]);
        g.gain.exponentialRampToValueAtTime(0.16,t0+n[1]+0.02);
        g.gain.exponentialRampToValueAtTime(0.0001,t0+n[1]+n[2]);
        o.connect(g);g.connect(c.destination);o.start(t0+n[1]);o.stop(t0+n[1]+n[2]+0.03);
      }catch(e){}
    });
  }
  window.playNotificationSound=play;          // thay bản cũ (chỉ 1 tiếng bíp nhỏ)
  window.mlPlaySound=play;

  // Mở khóa âm thanh ở mọi kiểu tương tác (điện thoại hay dùng touchstart)
  ['pointerdown','touchstart','keydown','click'].forEach(function(ev){
    document.addEventListener(ev,function(){try{ if(typeof unlockNotificationAudio==='function')unlockNotificationAudio(); }catch(e){}},{passive:true});
  });

  function paintToggle(){
    var b=document.getElementById('mlSoundToggle'); if(!b)return;
    b.textContent=isOff()?'🔕 Âm báo: Tắt':'🔔 Âm báo: Bật';
  }
  window.mlToggleSound=function(){
    try{localStorage.setItem(OFF_KEY,isOff()?'0':'1');}catch(e){}
    paintToggle();
    if(!isOff())play('success');
  };
  document.addEventListener('DOMContentLoaded',paintToggle); window.addEventListener('load',paintToggle); setTimeout(paintToggle,800);

  function me(){try{return String(currentUserId||'');}catch(e){return '';}}
  function load(k){try{var v=JSON.parse(localStorage.getItem(k));return Array.isArray(v)?v:null;}catch(e){return null;}}
  function save(k,arr){try{localStorage.setItem(k,JSON.stringify(arr.slice(-300)));}catch(e){}}
  function kindOf(n){
    var t=String(n&&n.type||''), k=String(n&&(n.notification_key||'')), ti=String(n&&n.title||'');
    if(t==='expiry'||/expir|hết hạn|quá hạn|đã đóng|bị từ chối|hủy/i.test(k+' '+ti))return 'warning';
    if(/pay|thanh toán|giải ngân/i.test(t+' '+k+' '+ti))return 'payment';
    if(t==='match'||/match|ghép|đề nghị/i.test(k+' '+ti))return 'match';
    if(/xác nhận|hoàn tất|đã giao/i.test(ti))return 'success';
    return 'message';
  }
  var RANK={warning:4,payment:3,match:2,success:1,message:0};

  // ---- Thông báo mới (yêu cầu ghép, xác nhận, từ chối, hết hạn, thanh toán, giao hàng...) ----
  var baselineUntil=0;
  window.mlOnNotifications=function(list){
    var uid=me(); if(!uid||!Array.isArray(list))return;
    ensureChatRealtime();
    var K='mekong_notif_alerted_'+uid, stored=load(K);
    var keys=list.map(function(n){return String(n.notification_key||n.id||'');}).filter(Boolean);
    if(stored===null){                       // lần đầu trên máy này: chỉ ghi nhận, không kêu cho đống thông báo cũ
      baselineUntil=Date.now()+6000; save(K,keys); return;
    }
    var seen=new Set(stored);
    var fresh=list.filter(function(n){var k=String(n.notification_key||n.id||'');return k&&!seen.has(k);});
    if(!fresh.length)return;
    keys.forEach(function(k){seen.add(k);}); save(K,Array.from(seen));
    if(Date.now()<baselineUntil)return;     // đang nạp dữ liệu lần đầu
    var best='message';
    fresh.forEach(function(n){var k=kindOf(n);if(RANK[k]>RANK[best])best=k;});
    play(best);
  };

  // ---- Tin nhắn trao đổi mới từ đối tác (realtime, kêu ngay) ----
  function myMatch(matchId){
    try{
      var m=(matchesCache||[]).find(function(x){return String(x.id)===String(matchId);}); if(!m)return null;
      var s=(shipmentsCache||[]).find(function(x){return String(x.id)===String(m.shipment_id);});
      var t=(tripsCache||[]).find(function(x){return String(x.id)===String(m.trip_id);});
      var u=me();
      return (s&&String(s.user_id)===u)||(t&&String(t.user_id)===u)?m:null;
    }catch(e){return null;}
  }
  function ensureChatRealtime(){
    if(window.__mlChatSoundCh||!me()||typeof db==='undefined'||!db.channel)return;
    try{
      window.__mlChatSoundCh=db.channel('ml-chat-sound').on('postgres_changes',{event:'INSERT',schema:'public',table:'bm_chat_messages'},function(p){
        var r=p&&p.new; if(!r||String(r.user_id)===me())return;
        if(!myMatch(r.match_id))return;
        try{ if(Array.isArray(chatMessagesCache)&&!chatMessagesCache.some(function(x){return String(x.id)===String(r.id);}))chatMessagesCache.push(r); }catch(e){}
        play('message');
        try{ if(typeof activeChatMatchId!=='undefined'&&String(activeChatMatchId)===String(r.match_id)&&typeof loadChatMessages==='function')loadChatMessages(activeChatMatchId); else if(typeof renderChat==='function')renderChat(); }catch(e){}
      }).subscribe();
    }catch(e){console.warn('chat sound realtime',e);}
  }
  // Đăng xuất / đổi tài khoản: huỷ kênh cũ để không nhận tin của người khác
  try{ db.auth.onAuthStateChange(function(){ try{ if(window.__mlChatSoundCh){db.removeChannel(window.__mlChatSoundCh);window.__mlChatSoundCh=null;} }catch(e){} setTimeout(ensureChatRealtime,1500); }); }catch(e){}
})();