(function(){
  'use strict';
  const W=(typeof window!=='undefined')?window:globalThis;
  const n=v=>Number(v)||0;
  const r1000=v=>Math.round(Math.max(0,n(v))/1000)*1000;
  const rate=()=>n(W.mlCommissionRate)||0.025;         // phí nền tảng 2,5% phía Chủ hàng (trả thêm); Chủ xe bị trừ 2,5% riêng
  const isFull=s=>!!s&&(s.order_type==='Đơn hàng nguyên chuyến'||s.allow_merge===false);
  // Tải trọng chiều về do chủ xe ĐĂNG (ổn định) — KHÔNG trừ hàng đã ghép, để đơn giá/tấn không đổi theo thứ tự ghép.
  const cap0=t=>Math.max(0.5,n(t&&t.capacity)-n(t&&t.loaded));
  const vol=s=>{try{return n(W.volumeOfDims(W.readCargoDims(s)));}catch(e){return 0;}};
  const meta=t=>{try{return W.mlPricing(t);}catch(e){return {method:'per_km',value:n(t&&t.base_cost),detourRate:0,minimum:0};}};
  const dist=(a,b)=>{try{return n(W.routeDistanceKm(a,b));}catch(e){return 0;}};
  const handling=s=>{try{return n(W.handlingFeeForShipment(s));}catch(e){return 0;}};

  /* ===== PHẦN LỆCH TUYẾN (ghép nhiều điểm lấy/giao) =====
     - Tuyến ghép = tuyến NGẮN NHẤT đi qua mọi điểm (lấy hết rồi mới giao), không phụ thuộc thứ tự giờ.
     - Km lệch = tuyến ghép − tuyến gốc của chuyến (cùng một thước đo tọa độ).
     - Trừ ngưỡng miễn phí, phần còn lại × đơn giá lệch tuyến, chia theo "lệch riêng" của từng đơn.
     - Thiếu tọa độ của chuyến hoặc của đơn: không thu phí lệch (không đoán). */
  W.ML_DETOUR_FREE_KM=(W.ML_DETOUR_FREE_KM!=null)?W.ML_DETOUR_FREE_KM:5;
  const ROAD=1.22;                       // hệ số đường bộ / đường chim bay (cùng hệ số bảng cự ly hiện có)
  const rad=x=>x*Math.PI/180;
  const hav=(a,b)=>{const R=6371,dla=rad(b[0]-a[0]),dlo=rad(b[1]-a[1]);const h=Math.sin(dla/2)**2+Math.cos(rad(a[0]))*Math.cos(rad(b[0]))*Math.sin(dlo/2)**2;return R*2*Math.atan2(Math.sqrt(h),Math.sqrt(1-h));};
  const gk=(a,b)=>hav(a,b)*ROAD;
  const pt=(lat,lng)=>{lat=Number(lat);lng=Number(lng);return Number.isFinite(lat)&&Number.isFinite(lng)&&Math.abs(lat)>1e-4&&Math.abs(lng)>1e-4?[lat,lng]:null;};
  const tripPts=t=>{const s=pt(t&&t.origin_lat,t&&t.origin_lng),e=pt(t&&t.destination_lat,t&&t.destination_lng);return s&&e?{s,e}:null;};
  const shipPts=x=>{const p=pt(x&&x.origin_lat,x&&x.origin_lng),d=pt(x&&x.destination_lat,x&&x.destination_lng);return p&&d?{p,d}:null;};
  function perms(a){if(a.length<=1)return [a.slice()];const out=[];a.forEach((x,i)=>{perms(a.slice(0,i).concat(a.slice(i+1))).forEach(r=>out.push([x].concat(r)));});return out;}
  // Km ngắn nhất: xuất phát → lấy tất cả → giao tất cả → điểm cuối chuyến
  function shortest(tp,list){
    const k=list.length; if(!k)return gk(tp.s,tp.e);
    const P=list.map(x=>x.p),D=list.map(x=>x.d),idx=[...Array(k).keys()];
    if(k<=5){
      const bestDel=idx.map(()=>Infinity);
      perms(idx).forEach(q=>{let c=0;for(let i=0;i<k-1;i++)c+=gk(D[q[i]],D[q[i+1]]);c+=gk(D[q[k-1]],tp.e);idx.forEach(lp=>{const t=gk(P[lp],D[q[0]])+c;if(t<bestDel[lp])bestDel[lp]=t;});});
      let best=Infinity;
      perms(idx).forEach(o=>{let c=gk(tp.s,P[o[0]]);for(let i=0;i<k-1;i++)c+=gk(P[o[i]],P[o[i+1]]);c+=bestDel[o[k-1]];if(c<best)best=c;});
      return best;
    }
    const nn=(from,pts)=>{const rest=idx.slice();let cur=from,c=0,last=null;while(rest.length){let bi=0,bd=Infinity;rest.forEach((j,i)=>{const d=gk(cur,pts[j]);if(d<bd){bd=d;bi=i;}});last=rest.splice(bi,1)[0];c+=bd;cur=pts[last];}return {c,cur};};
    const a=nn(tp.s,P),b=nn(a.cur,D);return a.c+b.c+gk(b.cur,tp.e);
  }
  function detourInfo(trip,list){
    const tp=tripPts(trip); if(!tp)return null;
    const base=gk(tp.s,tp.e), geo=(list||[]).map(s=>({s,g:shipPts(s)})), ok=geo.filter(x=>x.g);
    const total=Math.max(0,shortest(tp,ok.map(x=>x.g))-base), solo={};
    geo.forEach(x=>{solo[String(x.s.id)]=x.g?Math.max(0,shortest(tp,[x.g])-base):0;});
    return {base,total,solo,missing:geo.filter(x=>!x.g).map(x=>String(x.s.id))};
  }
  const freeKm=()=>Math.max(0,n(W.ML_DETOUR_FREE_KM));
  // Đơn giá lệch tuyến đã KHAI RÕ trong ML_PRICING (số, kể cả 0); ô trống => null => tự quy đổi
  function explicitDetourRate(trip){
    const m=String((trip&&trip.notes)||'').match(/\[ML_PRICING\](.*?)\[\/ML_PRICING\]/s); if(!m)return null;
    try{const o=JSON.parse(m[1]);return (typeof o.detourRate==='number'&&isFinite(o.detourRate))?o.detourRate:null;}catch(e){return null;}
  }
  function detourRate(trip,p,C0,D0){
    if(p.method==='per_km')return n(p.value);                       // giá/km của chính chủ xe
    const ex=explicitDetourRate(trip); if(ex!==null)return Math.max(0,ex); // chủ xe tự khai (0 = không thu)
    if(D0<=0)return 0;                                              // để trống: quy đổi từ cước đủ tải
    if(p.method==='per_ton')return n(p.value)*C0/D0;
    if(p.method==='per_m3'){let v=0;try{v=n(W.volumeOfDims({...W.readVehicleDims(trip),packages:1}));}catch(e){}return v>0?n(p.value)*v*0.9/D0:0;}
    return n(p.value)/D0;                                           // per_trip / route_fixed
  }
  W.mlDetourCore={shortest,detourInfo,detourRate,gk};

  /* ===== LÕI: cước vận chuyển (chưa gồm phí nền tảng) của 1 đơn trên 1 chuyến =====
     p   = {method,value,minimum}   cách báo giá của chủ xe
     ctx = {D: km tuyến của chuyến, C0: tấn chiều về chủ xe đăng}
     o   = {w: tấn, v: m³, full: đơn nguyên chuyến}                                   */
  function baseTransport(p,ctx,o){
    const val=n(p.value); if(val<=0) return 0;
    const share=o.full?1:Math.min(1,o.w/ctx.C0);                 // tỷ lệ tải đơn chiếm
    let t;
    switch(p.method){
      case 'per_ton': t=val*(o.full?Math.max(o.w,ctx.C0):o.w); break;  // nguyên chuyến trả theo cả sức chứa
      case 'per_m3' : t=val*o.v; break;
      case 'per_km' : t=val*ctx.D*share; break;                        // cước cả tuyến × tỷ lệ tải
      default       : t=val*share;                                     // per_trip / route_fixed
    }
    return Math.max(t,n(p.minimum));
  }
  function quoteStandalone(shipment,trip,weight){
    const p=meta(trip), w=n(weight||shipment.weight);
    const D=dist(trip.origin||shipment.origin,trip.destination||shipment.destination);
    const C0=cap0(trip);
    const basePart=r1000(baseTransport(p,{D,C0},{w,v:vol(shipment),full:isFull(shipment)}));
    const info=detourInfo(trip,[shipment]);
    const soloKm=info?n(info.solo[String(shipment.id)]):0, billable=Math.max(0,soloKm-freeKm());
    const detourPart=r1000(billable*detourRate(trip,p,C0,D));
    const transport=basePart+detourPart;
    const commission=r1000(transport*rate()), loading=handling(shipment);
    return {distance:D,rate:n(p.value),method:p.method,transport,commission,loading,total:transport+commission+loading,detourKm:Math.round(billable*10)/10,detourPart,basePart,geoMissing:!info||!shipPts(shipment)};
  }
  W.mlPricingCore={baseTransport,quoteStandalone,cap0};

  /* ===== Ghép nhiều đơn =====
     Cước theo tải: mỗi đơn theo tỷ lệ tải của chính nó. Phí lệch tuyến: tính 1 lần cho cả tuyến ghép,
     chia theo "lệch riêng" của từng đơn (đơn nằm sẵn trên đường không phải trả). */
  const oldMerged=W.mlMergedPricing;
  if(typeof oldMerged==='function'){
    W.mlMergedPricing=function(trip,list,selection){
      const old=oldMerged.apply(this,arguments);
      try{
        const p=old.pricing||meta(trip), items=(list||[]).filter(Boolean);
        const D0=n(old.route&&old.route.baseDistance)||dist(trip.origin,trip.destination), C0=cap0(trip);
        const wOf=s=>Math.max(0,n(selection&&selection[String(s.id)]!=null?selection[String(s.id)]:s.weight));
        const info=detourInfo(trip,items), free=freeKm();
        const billable=info?Math.max(0,info.total-free):0;
        const rateKm=detourRate(trip,p,C0,D0);
        const feeTotal=r1000(billable*rateKm);
        const solos=items.map(s=>info?n(info.solo[String(s.id)]):0), eff=solos.map(x=>x>free?x:0), sumSolo=eff.reduce((a,b)=>a+b,0);
        const sumW=items.reduce((a,s)=>a+wOf(s),0);
        const shares=items.map((s,i)=>sumSolo>0?eff[i]/sumSolo:(sumW>0?wOf(s)/sumW:(items.length?1/items.length:0)));
        const alloc={}; let base=0, feeSum=0;
        items.forEach((s,i)=>{
          const id=String(s.id), a0=(old.alloc&&old.alloc[id])||{};
          const bp=r1000(baseTransport(p,{D:D0,C0},{w:wOf(s),v:vol(s),full:isFull(s)}));
          const dp=feeTotal>0?Math.round(feeTotal*shares[i]/1000)*1000:0;
          alloc[id]={...a0,basePart:bp,detourPart:dp,transport:bp+dp,share:isFull(s)?1:Math.min(1,wOf(s)/C0),
            detourKm:Math.round(billable*shares[i]*10)/10,soloKm:Math.round(solos[i]*10)/10,mergedKm:Math.round(D0+(info?info.total:0)),baseKm:D0};
          base+=bp; feeSum+=dp;
        });
        // sai số làm tròn: dồn vào đơn gánh nhiều phần lệch nhất để tổng = phí lệch tuyến
        const diff=feeTotal-feeSum;
        if(diff&&items.length){const k=String(items[shares.indexOf(Math.max(...shares))].id);alloc[k].detourPart+=diff;alloc[k].transport+=diff;}
        const trans=base+feeTotal, commission=r1000(trans*rate());
        const route={...(old.route||{}),baseDistance:D0,distance:Math.round(D0+(info?info.total:0)),detour:Math.round((info?info.total:0)*10)/10,freeKm:free,billableKm:Math.round(billable*10)/10};
        return {...old,route,baseFare:base,detourFare:feeTotal,totalTransport:trans,commission,alloc,total:trans+commission,detourRate:rateKm,geoMissing:!info||info.missing.length>0};
      }catch(e){console.warn('[ML v33] merged pricing fallback',e);return old;}
    };
  }

  /* ===== Điểm vào chung cho MỌI màn hình (danh sách xe, chi tiết, hợp đồng, thanh toán) ===== */
  function costBreakdownBase(shipment,trip,weight){
    const empty={distance:0,rate:0,transport:0,commission:0,loading:0,total:0};
    if(!shipment||!trip) return empty;
    try{
      const ct=(typeof currentTrip!=='undefined')?currentTrip:null, sel=(typeof selected!=='undefined')?selected:null;
      if(ct&&String(ct.id)===String(trip.id)&&sel&&Object.keys(sel).length&&typeof W.mergedTripCost==='function'){
        const c=W.mergedTripCost(trip,sel), a=c&&c.alloc&&c.alloc[String(shipment.id)];
        if(a) return {distance:a.mergedKm,rate:c.pricing.value,method:c.pricing.method,transport:a.transport,commission:a.commission,loading:a.loading,total:a.total,detourKm:a.detourKm,detourPart:a.detourPart,basePart:a.basePart};
      }
      return quoteStandalone(shipment,trip,weight);
    }catch(e){console.warn('[ML v33] cost',e);return empty;}
  }
  /* [gộp v8] đã hấp thụ lớp v34: gắn nhãn chiều đi/về và ghi chú nguyên chuyến vào kết quả */
  W.costBreakdownByWeight=function(s,t,w){
    const c=costBreakdownBase(s,t,w)||{};
    try{c.dirLabel=W.mlDirLabel(s,t);c.fullNote=W.mlFullTruckNote(s,t);}catch(e){}
    return c;
  };
  W.costBreakdown=(s,t)=>W.costBreakdownByWeight(s,t,n(s&&s.weight));
  W.finalMatchCost=(s,t,w)=>n(W.costBreakdownByWeight(s,t,w).total);
  W.estimateShipmentCost=(s,t)=>W.finalMatchCost(s,t,n(s&&s.weight));
  W.mlTransportForShipment=(s,t,d)=>quoteStandalone(s,t,n(s&&s.weight)).transport;

  /* ===== Chủ hàng đăng đơn: CHƯA có chi phí — mỗi xe báo cước khác nhau ===== */
  W.updateShipmentEstimatedCost=function(){
    const el=document.getElementById('sEstimatedCost'); if(!el) return;
    el.value='Chưa có — hiển thị khi bạn chọn chuyến xe';
  };
  /* ===== Chủ xe đăng chuyến: cho thấy giá quy đổi theo tấn mà chủ hàng sẽ thấy ===== */
  function updateTripEstimatedCostBase(){
    const out=document.getElementById('tEstimatedCost'); if(!out) return;
    const g=id=>document.getElementById(id);
    const p=(typeof W.mlPricingForm==='function')?W.mlPricingForm('trip'):{method:'per_km',value:n(g('tBaseCost')&&g('tBaseCost').value)};
    if(n(p.value)<=0){out.value='Nhập giá cước để xem';return;}
    const C0=Math.max(0,n(g('tCapacity')&&g('tCapacity').value)-n(g('tLoaded')&&g('tLoaded').value));
    const D=dist((g('tOriginCity')&&g('tOriginCity').value)||'',(g('tDestCity')&&g('tDestCity').value)||'');
    const fm=v=>typeof W.fmtMoney==='function'?W.fmtMoney(Math.round(v)):Math.round(v).toLocaleString('vi-VN');
    if(p.method==='per_ton'){out.value=fm(p.value)+' đ/tấn · chủ hàng trả thêm '+String(+(rate()*100).toFixed(1)).replace('.',',')+'% phí nền tảng';return;}
    if(p.method==='per_m3'){out.value=fm(p.value)+' đ/m³ · tổng theo thể tích từng đơn (+'+String(+(rate()*100).toFixed(1)).replace('.',',')+'% phí nền tảng)';return;}
    const full=p.method==='per_km'?p.value*D:p.value;
    if(full<=0||C0<=0){out.value=fm(p.value)+' đ · nhập đủ tuyến và tải trống để quy đổi';return;}
    out.value='Đủ tải ≈ '+fm(full)+' đ ≈ '+fm(full/C0)+' đ/tấn · chủ hàng trả thêm '+String(+(rate()*100).toFixed(1)).replace('.',',')+'% phí nền tảng';
  }
  /* [gộp v8] đã hấp thụ lớp v34: sau khi cập nhật ô dự toán thì chạy cảnh báo giá tham chiếu */
  W.updateTripEstimatedCost=function(){ updateTripEstimatedCostBase.apply(this,arguments); try{guard();}catch(e){console.warn('[ML v34]',e);} };
  function tweakForm(){
    const el=document.getElementById('sEstimatedCost'); if(!el) return;
    const wrap=el.closest('.full')||el.parentElement;
    const lb=wrap&&wrap.querySelector('label'); if(lb) lb.textContent='Chi phí vận chuyển';
    const hint=wrap&&wrap.querySelector('.privateHint');
    if(hint) hint.innerHTML='Chưa tính chi phí khi đăng đơn. Mỗi chuyến xe có cước riêng do Chủ xe báo; khi bạn chọn chuyến, hệ thống quy đổi <b>theo đúng số tấn của đơn</b> và cộng phí nền tảng 2,5% (cùng phí xếp hàng nếu có).';
    W.updateShipmentEstimatedCost();
  }

  /* Ô "Phí lệch tuyến": logic để trống / nhập 0 nằm trong W.mlPricingForm (058) */
  function fixDetourHint(){
    ['t','e'].forEach(id=>{
      const el=document.getElementById(id+'DetourRate'); if(!el||el.dataset.mlV33)return; el.dataset.mlV33='1';
      el.placeholder='Để trống = tự quy đổi từ cước; nhập 0 = không thu';
      const h=el.nextElementSibling; if(h&&h.classList.contains('privateHint'))
        h.innerHTML='Chỉ thu cho <b>phần đường đi thêm</b> khi ghép nhiều đơn (sau <b>'+freeKm()+' km</b> miễn phí). Đơn nằm sẵn trên tuyến không phải trả. Để trống: hệ thống quy đổi từ cước đủ tải của chuyến. (Theo km: dùng luôn giá/km.)';
    });
  }
  [700,1800,3500].forEach(t=>setTimeout(fixDetourHint,t));
  document.addEventListener('focusin',e=>{if(e.target&&/DetourRate$/.test(e.target.id||''))fixDetourHint();});
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',tweakForm,{once:true}); else tweakForm();

  /* ===== [gộp v8] từ lớp v34: cảnh báo giá tham chiếu + nhãn chiều ===== */
  const HCM='TP. Hồ Chí Minh';
  const fm=v=>typeof W.fmtMoney==='function'?W.fmtMoney(Math.round(n(v))):Math.round(n(v)).toLocaleString('vi-VN');
  W.ML_REF_WARN_RATIO=W.ML_REF_WARN_RATIO||1.5;
  W.mlDirLabel=function(s,t){
    if(!s||!t)return '';
    const same=s.origin===t.origin&&s.destination===t.destination, rev=s.origin===t.destination&&s.destination===t.origin;
    return same?'Chiều đi':(rev?'Chiều về có hàng':'');
  };
  W.mlFullTruckNote=function(s,t){
    if(!isFull(s)||!t)return '';
    const cap=Math.max(.5,n(t.capacity)-n(t.loaded));
    return 'Nguyên chuyến: tính theo cả xe ('+cap+' tấn), dù hàng của bạn '+n(s.weight)+' tấn';
  };
  function guard(){
    const g=id=>document.getElementById(id), out=g('tEstimatedCost'); if(!out)return;
    let box=g('mlRefWarn');
    if(!box){box=document.createElement('div');box.id='mlRefWarn';box.className='privateHint';box.style.marginTop='6px';out.insertAdjacentElement('afterend',box);}
    box.textContent='';
    const p=typeof W.mlPricingForm==='function'?W.mlPricingForm('trip'):null, val=n(p&&p.value);
    const o=(g('tOriginCity')&&g('tOriginCity').value)||HCM, d=(g('tDestCity')&&g('tDestCity').value)||'';
    const cap=Math.max(0,n(g('tCapacity')&&g('tCapacity').value)-n(g('tLoaded')&&g('tLoaded').value));
    const veh=(g('tType')&&g('tType').value)||'Xe tải', dist=n(W.routeDistanceKm&&W.routeDistanceKm(o,d));
    if(!p||!d||cap<=0||!dist||typeof W.mlPlatformFullTripFare!=='function')return;
    const ref=n(W.mlPlatformFullTripFare(o,d,veh,cap)); if(ref<=0)return;
    const dir=(o===HCM)?'Chiều đi (HCM → ĐBSCL)':'Chiều về (ĐBSCL → HCM)';
    let html='<b>'+dir+'</b> · Giá tham chiếu ≈ '+fm(ref)+' đ/chuyến (≈ '+fm(ref/cap)+' đ/tấn). Đây chỉ là gợi ý.';
    let full=0;
    if(val>0){
      if(p.method==='per_km')full=val*dist; else if(p.method==='per_ton')full=val*cap;
      else if(p.method==='per_trip'||p.method==='route_fixed')full=val;
    }
    if(full>0&&full>ref*W.ML_REF_WARN_RATIO){
      html+='<br><b style="color:#b45309">⚠ Giá bạn nhập quy ra ≈ '+fm(full)+' đ, gấp '+(full/ref).toFixed(1)+' lần mức tham chiếu. Kiểm tra lại đơn vị (đ/km, đ/tấn hay đ/chuyến).</b>';
    }
    box.innerHTML=html;
  }
  ['input','change'].forEach(ev=>document.addEventListener(ev,e=>{if(e.target&&/^t[A-Z]/.test(e.target.id||''))setTimeout(()=>{try{guard();}catch(_){}},60);}));
})();