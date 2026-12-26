/* =========================================================
   MEKONG LOOP – CÔNG THỨC CƯỚC DỰ TOÁN 2026
   - Phân biệt theo tải trọng / loại xe.
   - Phân biệt chiều HCM → ĐBSCL (tận dụng tải trống) và chiều ngược lại.
   - Dùng cùng một công thức cho Chủ hàng và Chủ xe.
   - Đây là giá dự toán nền tảng, không phải báo giá bắt buộc.
   ========================================================= */
const ML_RETURN_FACTOR = 0.68; // chiều HCM → ĐBSCL: mức nền thấp hơn thuê nguyên chuyến bên ngoài
const ML_FORWARD_FACTOR = 0.98; // chiều ĐBSCL → HCM: gần mức tham chiếu thị trường
const ML_REFRIGERATED_FACTOR = 1.15;
const ML_CONTAINER_FACTOR = 1.08;
const ML_PLATFORM_FEE_RATE = 0.025; // Phí nền tảng 2,5% CỘNG THÊM vào Chủ hàng (tính trên cước vận chuyển).
const ML_PLATFORM_FEE_RATE_CARRIER = 0.025; // Phí nền tảng 2,5% TRỪ vào cước Chủ xe nhận. Tổng doanh thu nền tảng = 2,5% + 2,5% = 5%.

/* Bảng nền theo tải trọng. Các mức km được hiệu chỉnh theo các bảng giá công khai 2026;
   khi chưa có báo giá riêng, hệ thống dùng giá mở cửa + cước/km. */
const ML_TRUCK_PRICE = {
  0.5:{open:700000,r1:11000,r2:10000,r3:9000},
  1:{open:800000,r1:12000,r2:11000,r3:10000},
  1.25:{open:900000,r1:13000,r2:12000,r3:10500},
  1.5:{open:1000000,r1:14000,r2:12500,r3:11000},
  2:{open:1100000,r1:15000,r2:13500,r3:11500},
  2.5:{open:1300000,r1:17000,r2:15000,r3:12500},
  3.5:{open:1600000,r1:19000,r2:17000,r3:14000},
  5:{open:2000000,r1:22000,r2:19500,r3:15500},
  7:{open:2300000,r1:24000,r2:21500,r3:17000},
  8:{open:2500000,r1:25000,r2:22500,r3:18000},
  10:{open:2800000,r1:28000,r2:25000,r3:19500},
  15:{open:3500000,r1:32000,r2:28500,r3:22000},
  20:{open:4200000,r1:35000,r2:31000,r3:24000}
};

const ML_ROUTE_ADJUST = {
  'Tây Ninh':0.95,
  'Đồng Tháp':0.98,
  'Vĩnh Long':0.98,
  'Cần Thơ':1.00,
  'An Giang':1.02,
  'Cà Mau':1.08
};

function mlMoney(v){return Number(String(v??0).replace(/[^0-9.-]/g,''))||0;}
function mlRound(v){return Math.round(Math.max(0,v)/10000)*10000;}
function mlCapacityFromVehicle(vehicle,fallback){
  if(/container/i.test(String(vehicle||''))) return Number(/40\s*feet/i.test(String(vehicle||''))?25:20);
  return Number(fallback||vehicleTruckCapacity(vehicle)||1);
}
function mlDestinationKey(origin,destination){
  if(destination==='TP. Hồ Chí Minh' && origin && origin!=='TP. Hồ Chí Minh') return origin;
  return destination;
}
function mlDirectionFactor(origin,destination){
  // HCM → ĐBSCL là chiều nền tảng ưu tiên tận dụng tải trống.
  if(origin==='TP. Hồ Chí Minh' && destination!=='TP. Hồ Chí Minh') return ML_RETURN_FACTOR;
  return ML_FORWARD_FACTOR;
}
function mlVehicleFactor(vehicle){
  const s=String(vehicle||'');
  if(/container\s*lạnh|xe\s*tải\s*lạnh/i.test(s)) return ML_REFRIGERATED_FACTOR;
  if(/container/i.test(s)) return ML_CONTAINER_FACTOR;
  return 1;
}
function mlBaseMarketFare(distance,capacity){
  const d=Math.max(0,Number(distance||0));
  const cap=Math.max(.5,Number(capacity||1));
  const keys=Object.keys(ML_TRUCK_PRICE).map(Number).sort((a,b)=>a-b);
  const key=keys.find(k=>k>=cap)||keys[keys.length-1];
  const row=ML_TRUCK_PRICE[key];
  const rate=d<=100?row.r1:d<=200?row.r2:row.r3;
  return row.open+d*rate;
}
function mlPlatformFullTripFare(origin,destination,vehicle,capacity){
  const d=routeDistanceKm(origin,destination);
  if(!d)return 0;
  const cap=mlCapacityFromVehicle(vehicle,capacity);
  const base=mlBaseMarketFare(d,cap);
  const routeAdj=ML_ROUTE_ADJUST[mlDestinationKey(origin,destination)]||1;
  return mlRound(base*mlDirectionFactor(origin,destination)*mlVehicleFactor(vehicle)*routeAdj);
}
function mlPlatformSharedFare(origin,destination,vehicle,weight,capacity){
  const w=Math.max(0,Number(weight||0));
  if(w<=0)return 0;
  const cap=Math.max(.5,Number(capacity||w));
  const full=mlPlatformFullTripFare(origin,destination,vehicle,cap);
  if(!full)return 0;
  const share=full*Math.min(1,w/cap);
  // Đơn ghép không tính cao hơn 95% giá nguyên chuyến cho cùng phần tải.
  return mlRound(Math.min(full*.95,share));
}
function mlLoadingFee(shipment,weight){
  if(String(shipment?.loading_requirement||'').includes('Tự xếp')) return 0;
  const w=Math.max(0,Number(weight||shipment?.weight||0));
  if(/container\s*lạnh/i.test(String(shipment?.vehicle_type||''))) return 0;
  if(/container/i.test(String(shipment?.vehicle_type||''))){
    const size=vehicleContainerSize(shipment.vehicle_type)||20;
    return size===40?(w<=10?2600000:3200000):(w<=10?1700000:2200000);
  }
  // Bảng bốc xếp của đề án: 130.000 đ/tấn khi chọn “Cần người xếp”.
  return mlRound(w*130000);
}
/* [gộp v8] bỏ mlTripPostedFare (không còn nơi nào gọi sau khi dọn) */
function mlShipmentCost(shipment,trip,weightOverride){
  if(!shipment)return 0;
  const w=Math.max(0,Number(weightOverride??shipment.weight??0));
  if(w<=0)return 0;
  const full=shipment.order_type==='Đơn hàng nguyên chuyến'||shipment.allow_merge===false;
  let base=0;
  if(trip){
    const cap=Math.max(.5,Number(trip.capacity||0)-Number(trip.loaded||0));
    base=full?mlPlatformFullTripFare(trip.origin,trip.destination,trip.vehicle_type,cap):mlPlatformSharedFare(trip.origin,trip.destination,trip.vehicle_type,w,cap);
  }else{
    const cap=mlCapacityFromVehicle(shipment.vehicle_type,w);
    base=full?mlPlatformFullTripFare(shipment.origin,shipment.destination,shipment.vehicle_type,cap):mlPlatformSharedFare(shipment.origin,shipment.destination,shipment.vehicle_type,w,cap);
  }
  const handling=mlLoadingFee(shipment,w);
  const platformFee=mlRound(base*ML_PLATFORM_FEE_RATE);
  // Chủ hàng trả: cước vận chuyển + bốc xếp + phí nền tảng.
  // Chủ xe nhận phần cước vận chuyển; phí nền tảng là doanh thu của web.
  return mlRound(base+handling+platformFee);
}
function mlPlatformFee(transportFare){return mlRound(Math.max(0,Number(transportFare||0))*ML_PLATFORM_FEE_RATE);}
function mlCustomerTotal(transportFare,handlingFee){return mlRound(Number(transportFare||0)+Number(handlingFee||0)+mlPlatformFee(transportFare));}
/* Phí nền tảng phía Chủ xe (trừ vào cước) và số tiền Chủ xe thực nhận */
function mlCarrierPlatformFee(transportFare){return mlRound(Math.max(0,Number(transportFare||0))*ML_PLATFORM_FEE_RATE_CARRIER);}
function mlCarrierNet(transportFare){const f=Math.max(0,Number(transportFare||0));return Math.max(0,f-mlCarrierPlatformFee(f));}
window.mlCarrierPlatformFee=mlCarrierPlatformFee; window.mlCarrierNet=mlCarrierNet;
/* [gộp v8] bỏ định nghĩa cũ của carrierPostedTripCost (đã bị ghi đè ở lớp sau) */
function estimateFullTruckCost(shipment,trip){
  if(!shipment)return 0;
  return mlShipmentCost({...shipment,order_type:'Đơn hàng nguyên chuyến',allow_merge:false},trip,Number(shipment.weight||0));
}
function estimateSharedCost(shipment,trip){return mlShipmentCost(shipment,trip,Number(shipment?.weight||0));}
/* [gộp v8] bỏ định nghĩa cũ của finalMatchCost (đã bị ghi đè ở lớp sau) */
/* [gộp v8] bỏ định nghĩa cũ của estimateShipmentCost (đã bị ghi đè ở lớp sau) */
function canonicalShipmentEstimate(shipment,tripLike){return mlShipmentCost(shipment,tripLike||null,Number(shipment?.weight||0));}

/* [gộp v8] bỏ định nghĩa cũ của updateShipmentEstimatedCost (đã bị ghi đè ở lớp sau) */
/* [gộp v8] bỏ định nghĩa cũ của updateTripEstimatedCost (đã bị ghi đè ở lớp sau) */
/* [gộp v8] bỏ định nghĩa cũ của updateEditEstimatedCost (đã bị ghi đè ở lớp sau) */

function openPolicySection(id){
  go('policy');
  setTimeout(()=>{const el=document.getElementById(id);if(el)el.scrollIntoView({behavior:'smooth',block:'start'});},80);
}

/* Âm thanh thông báo giữ nguyên: Chủ hàng nhận xe -> “Có xe có xe”; Nhà vận tải nhận đơn -> “Có đơn có đơn”. */