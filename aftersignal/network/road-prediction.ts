import {normalizeYaw,type VanPose} from '../worldgen/van-dynamics.ts'
import type {RoadMotionBasis} from './road-driver-basis.ts'
import {roadPreviewHorizon,roadPreviewLead,type RoadControl} from './preview-road.ts'
/** Short own-car display clock. The real server receives controls only.
 * A release runs the same native coast/brake law, not an instant stop. */
// The display clock only consumes these shared anchor fields; the motor's
// private coefficients stay in its existing preview adapter.
export type VisualVehicleBasis=Pick<RoadMotionBasis,'v'|'tick'|'vehicle'|'revision'|'pose'|'surface'>
type Authority={basis:VisualVehicleBasis,serial:number,life:number,topology:string}
type Command={seq:number,at:number,control?:RoadControl}
type Basis={meta:Authority,received:number,at:number,point:VanPose,control:RoadControl,cursor:number}
type Advance=(p:VanPose,c:RoadControl,ms:number)=>VanPose|undefined
type Guard=(a:VanPose,b:VanPose)=>boolean
const neutral:RoadControl={x:0,y:0,resist:false},queueMax=64
const same=(a?:RoadControl,b?:RoadControl)=>a===b||!!(a&&b&&a.x===b.x&&a.y===b.y&&a.resist===b.resist)
const moving=(d?:RoadControl)=>!!(d&&(d.x||d.y||d.resist))
const distance=(a:VanPose,b:VanPose)=>Math.hypot(a.x-b.x,a.y-b.y)
const yawDelta=(a:number,b:number)=>normalizeYaw(b-a)
const plain=(p:any):RoadControl|undefined=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&Math.abs(p.x)+Math.abs(p.y)<10000&&!p.key?{x:p.x,y:p.y,resist:!!p.resist}:undefined
const sameAuthority=(a:Authority,b:Authority)=>a.serial===b.serial&&a.life===b.life&&a.topology===b.topology&&a.basis.v===b.basis.v&&a.basis.vehicle===b.basis.vehicle&&a.basis.revision===b.basis.revision&&a.basis.surface===b.basis.surface
export function roadPrediction(){
 let queue:Command[]=[],basis:Basis|undefined,previous:Authority|undefined,lastSeq=0,lastAck=0,fence=0,held:RoadControl|undefined,ackControl:RoadControl=neutral
 let shown:VanPose|undefined,shownAt=-Infinity,offset={x:0,y:0,yaw:0},rebase=false,cooldown=-Infinity,cachedAt=-Infinity,cached:VanPose|undefined
 function invalidate(){basis=undefined;shown=undefined;shownAt=-Infinity;offset={x:0,y:0,yaw:0};rebase=false;cached=undefined;cachedAt=-Infinity}
 function reset(){invalidate();queue=[];previous=undefined;lastSeq=lastAck=fence=0;held=undefined;ackControl=neutral;cooldown=-Infinity}
 function suspend(now:number){invalidate();previous=undefined;cooldown=now+100;fence=lastSeq;queue=[];held=undefined;ackControl=neutral}
 function record(seq:number,packet:object,now:number){
  if(!Number.isSafeInteger(seq)||seq<=lastSeq||!Number.isFinite(now))return false
  lastSeq=seq;const control=plain(packet),changed=!same(held,control);held=control
  queue.push({seq,at:now,control});if(queue.length>queueMax){fence=Math.max(fence,queue.shift()!.seq);invalidate()}
  cachedAt=-Infinity;cached=undefined;if(!control)invalidate()
  return changed
 }
 function accept(meta:Authority|undefined,ack:number|undefined,now:number){
  const prior=previous;previous=meta;cachedAt=-Infinity;cached=undefined
  if(!Number.isSafeInteger(ack)||ack!<lastAck||ack!>lastSeq){invalidate();return}
  lastAck=ack!;for(const q of queue)if(q.seq<=lastAck)ackControl=q.control??neutral
  queue=queue.filter(q=>q.seq>lastAck)
  if(!meta||lastAck<fence||now<cooldown||queue.some(q=>!q.control)){invalidate();return}
  const a=meta.basis,b=prior?.basis,dt=b?a.tick-b.tick:0
  const continuous=!!prior&&!!b&&sameAuthority(meta,prior)&&dt>0&&dt<=6&&distance(a.pose,b.pose)<=Math.max(2,Math.abs(a.pose.speed),Math.abs(b.pose.speed))*dt/20+.45&&Math.abs(yawDelta(b.pose.yaw,a.pose.yaw))<=dt*.16+.12
  if(!continuous){shown=undefined;shownAt=-Infinity;offset={x:0,y:0,yaw:0}}
  // Only actual unacknowledged input edges, never an extra heartbeat step.
  let start=now,control=ackControl
  if(continuous)for(const q of queue)if(!same(control,q.control)){start=Math.min(start,q.at);control=q.control!}
  start=Math.max(now-roadPreviewHorizon,start)
  basis={meta,received:now,at:start,point:{...a.pose},control:continuous?ackControl:held??ackControl,cursor:continuous?lastAck:lastSeq}
  rebase=true
 }
 function active(now:number){
  return !!basis&&now>=basis.received&&now<=basis.received+roadPreviewHorizon&&(moving(held)||Math.abs(basis.point.speed)>.001||Math.abs(basis.point.wheelAngle??0)>.001||Math.hypot(offset.x,offset.y)>.002||Math.abs(offset.yaw)>.002)
 }
 function pose(now:number,advance:Advance,guard:Guard):VanPose|undefined{
  const b=basis
  if(!b||now<b.received||queue.some(q=>!q.control))return
  if(cachedAt===now)return cached
  cachedAt=now;cached=undefined
  const until=Math.min(now,b.received+roadPreviewHorizon)
  // After the short witness horizon, hold the last safe art pose; don't
  // snap backwards or integrate indefinitely on a stalled connection.
  if(shown&&b.at>=b.received+roadPreviewHorizon&&now>until&&!rebase)return cached=shown
  function integrate(end:number){
   const stop=Math.max(b!.at,Math.min(end,until))
   while(b!.at<stop-1e-6){
    const dt=Math.min(50,stop-b!.at)
    if(moving(b!.control)||Math.abs(b!.point.speed)>.001||Math.abs(b!.point.wheelAngle??0)>.001){
     const n=advance(b!.point,b!.control,dt)
     if(!n||n.track||distance(b!.meta.basis.pose,n)>roadPreviewLead+.0001)return false
     b!.point=n
    }
    b!.at+=dt
   }
   return true
  }
  for(const q of queue){if(q.seq<=b.cursor||q.at>until)continue;if(!integrate(q.at)){invalidate();return}b.control=q.control!;b.cursor=q.seq}
  if(!integrate(until)){invalidate();return}
  if(rebase){offset=shown?{x:shown.x-b.point.x,y:shown.y-b.point.y,yaw:yawDelta(b.point.yaw,shown.yaw)}:{x:0,y:0,yaw:0};rebase=false}
  const elapsed=shown?Math.max(0,Math.min(50,now-shownAt)):0,decay=elapsed/1000,d=Math.hypot(offset.x,offset.y)
  if(d){const f=Math.max(0,1-4*decay/d);offset.x*=f;offset.y*=f}
  offset.yaw=Math.sign(offset.yaw)*Math.max(0,Math.abs(offset.yaw)-2*decay)
  let next={...b.point,x:b.point.x+offset.x,y:b.point.y+offset.y,yaw:normalizeYaw(b.point.yaw+offset.yaw)}
  const base=b.meta.basis.pose,lead=distance(base,next)
  if(lead>roadPreviewLead){const k=roadPreviewLead/lead;next={...next,x:base.x+(next.x-base.x)*k,y:base.y+(next.y-base.y)*k}}
  // Same actual swept hull before showing any correction. Unsafe topology
  // is a hard authority reset, never a visual crossing or invented impact.
  if(shown){if(!guard(shown,next)){if(guard(shown,shown))next=shown;else {invalidate();return}}}
  else if(!guard(base,next))next={...base}
  offset={x:next.x-b.point.x,y:next.y-b.point.y,yaw:yawDelta(b.point.yaw,next.yaw)}
  shown=next;shownAt=now;cached=next;return cached
 }
 return {record,accept,pose,active,invalidate,suspend,reset}
}
