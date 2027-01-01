/** Near/far columns are opt-in. The advertised radius is a nondecreasing
 * maximum legal zoom-out viewport for this connection, not today's zoom. */
export const nearFarMaxRadius=512,nearFarMinRadius=256,nearFarPadding=64
export type NearFarAck={epoch:number,radius:number,mode:'exact'|'group'}
const isAck=(a:unknown):a is NearFarAck=>{
 if(!a||typeof a!=='object')return false
 const v=a as NearFarAck
 return Number.isSafeInteger(v.epoch)&&v.epoch>=0&&Number.isFinite(v.radius)&&v.radius>=nearFarMinRadius&&v.radius<=2048&&(v.mode==='exact'||v.mode==='group')
}
export function nearFarViewRadius(width:number,height:number,screenWidth=width,screenHeight=height){
 if(![width,height,screenWidth,screenHeight].every(v=>Number.isFinite(v)&&v>0))return 2048
 return Math.max(nearFarMinRadius,Math.min(2048,Math.SQRT2*Math.hypot(Math.max(width,screenWidth)/2,Math.max(height,screenHeight))/11+5))
}
export function nearFarViewport(initial:number){
 let radius=initial,epoch=1,support:boolean|undefined,waiting=false
 function reset(next:number){radius=next;epoch=1;support=undefined;waiting=false}
 function expand(next:number){
  if(!(next>radius))return false
  radius=next;epoch++
  if(support===true)waiting=true
  return true
 }
 /** Only successful decoded FULL packets can establish support or change
  * the safe region. An old server's initial full without metadata is exact.
  * Missing later markers, stale/wrong epochs and deltas never unblock. */
 function observe(full:boolean,ack:unknown){
  if(!full)return false
  if(support===undefined){support=isAck(ack)}
  if(support!==true||!isAck(ack)||ack.epoch!==epoch||ack.radius<radius||waiting&&ack.mode!=='exact')return false
  const was=waiting;waiting=false;return was
 }
 return {get radius(){return radius},get epoch(){return epoch},get waiting(){return waiting},get supported(){return support},reset,expand,observe}
}
export type NearFarView={epoch:number,radius:number,valid:boolean}
export function readNearFarView(old:NearFarView,epoch:unknown,radius:unknown):NearFarView{
 if(!Number.isSafeInteger(epoch)||Number(epoch)<1||typeof radius!=='number'||!Number.isFinite(radius)||radius<nearFarMinRadius||radius>2048||
  Number(epoch)<old.epoch||Number(epoch)===old.epoch&&radius!==old.radius||old.epoch>0&&radius<old.radius)return old.valid?{...old,valid:false}:old
 if(old.valid&&old.epoch===epoch&&old.radius===radius)return old
 return {epoch:Number(epoch),radius,valid:true}
}
