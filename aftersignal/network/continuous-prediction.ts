/** Own visual locomotion only. The client clocks held input independently of
 * snapshots; the real server still receives only control, never predicted
 * position or gameplay effects. Bounded replay/reconciliation on authority. */
import type {MotionPoint} from './local-prediction.ts'
import type {VisualMotion} from './visual-history.ts'
export const continuousHorizonMs=750,continuousLead=2.7,pendingGraspHorizonMs=100,pendingGraspLead=.45
const quantum=50,queueMax=128,correctionRate=1.5,maxSpeed=6
export type FootControl={x:number,y:number,run:boolean,slow:boolean,quiet:boolean,aiming?:boolean}
export type FootPose=MotionPoint&{motion:VisualMotion}
type Authority={point:MotionPoint,tick:number,ack?:number,serial:number,life:number,topology:string,eligible:boolean,motion:VisualMotion,pendingGrasp?:string}
type Command={seq:number,at:number,control?:FootControl}
type Advance=(point:MotionPoint,control:FootControl,ms:number)=>(MotionPoint&{sprint?:boolean})|undefined
type Guard=(a:MotionPoint,b:MotionPoint)=>boolean
type Basis={meta:Authority,received:number,at:number,point:MotionPoint,control:FootControl,cursor:number}
const neutral:FootControl={x:0,y:0,run:false,slow:false,quiet:false}
const horizon=(a:Authority)=>a.pendingGrasp?pendingGraspHorizonMs:continuousHorizonMs
const maxLead=(a:Authority)=>a.pendingGrasp?pendingGraspLead:continuousLead
const moving=(d?:FootControl)=>!!(d&&(d.x||d.y))
const same=(a?:FootControl,b?:FootControl)=>a===b||!!(a&&b&&a.x===b.x&&a.y===b.y&&a.run===b.run&&a.slow===b.slow&&a.quiet===b.quiet&&!!a.aiming===!!b.aiming)
const distance=(a:MotionPoint,b:MotionPoint)=>Math.hypot(a.x-b.x,a.y-b.y)
/** The continuous clock may follow a confirmed physical track, never infer
 * one. The native preview additionally validates the actual lane geometry. */
export function motionTrack(value:unknown):{lane:string,deck:number}|undefined{
 if(!value||typeof value!=='object')return
 const q=value as {lane?:unknown,deck?:unknown}
 return typeof q.lane==='string'&&q.lane.length>0&&typeof q.deck==='number'&&Number.isSafeInteger(q.deck)&&q.deck!==0?{lane:q.lane,deck:q.deck}:undefined
}
const validSurface=(p:MotionPoint)=>!p.track||!!motionTrack(p.track)
function sameSurface(a:MotionPoint,b:MotionPoint){
 if((a.level??0)!==(b.level??0))return false
 if(!a.track&&!b.track)return true
 const x=motionTrack(a.track),y=motionTrack(b.track)
 return !!x&&!!y&&x.lane===y.lane&&x.deck===y.deck
}
const pointCopy=(p:MotionPoint):MotionPoint=>({x:p.x,y:p.y,level:p.level,track:motionTrack(p.track)})
const plain=(p:any):FootControl|undefined=>{
 if(!p||!Number.isFinite(p.x)||!Number.isFinite(p.y)||Math.abs(p.x)+Math.abs(p.y)>10000||p.resist||p.key)return
 return {x:p.x,y:p.y,run:!!p.run,slow:!!p.slow,quiet:!!p.quiet,aiming:!!p.aiming}
}
const clamp=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,v))
export function continuousPrediction(){
 let queue:Command[]=[],basis:Basis|undefined,previous:Authority|undefined,lastSeq=0,lastAck=0,fence=0,held:FootControl|undefined,ackControl:FootControl=neutral
 let shown:FootPose|undefined,shownAt=-Infinity,offset={x:0,y:0},rebase=false,cooldown=-Infinity
 let cachedAt=-Infinity,cached:FootPose|undefined
 function invalidate(){basis=undefined;shown=undefined;shownAt=-Infinity;offset={x:0,y:0};rebase=false;cached=undefined;cachedAt=-Infinity}
 function reset(){invalidate();queue=[];previous=undefined;lastSeq=lastAck=fence=0;held=undefined;ackControl=neutral;cooldown=-Infinity}
 function suspend(now:number){
  invalidate();cooldown=Math.max(cooldown,now+100);fence=lastSeq;queue=[];held=undefined;ackControl=neutral
 }
 function record(seq:number,packet:object,now:number){
  if(!Number.isSafeInteger(seq)||seq<=lastSeq||!Number.isFinite(now))return false
  lastSeq=seq
  const control=plain(packet),changed=!same(held,control);held=control
  queue.push({seq,at:now,control})
  if(queue.length>queueMax){fence=Math.max(fence,queue.shift()!.seq);invalidate()}
  cachedAt=-Infinity;cached=undefined
  if(!control)invalidate()
  return changed
 }
 function accept(meta:Authority,now:number){
  const prior=previous
  const {yaw,step,pace,crouch}=meta.motion
  previous={...meta,point:pointCopy(meta.point),motion:{yaw,step,pace,crouch}}
  cachedAt=-Infinity;cached=undefined
  // ACK is accepted held-input high water, NEVER a count of simulated steps.
  if(!Number.isSafeInteger(meta.ack)||meta.ack!<lastAck||meta.ack!>lastSeq){invalidate();return}
  lastAck=meta.ack!
  for(const q of queue)if(q.seq<=lastAck)ackControl=q.control??neutral
  queue=queue.filter(q=>q.seq>lastAck)
  if(lastAck<fence||now<cooldown||!meta.eligible||!validSurface(meta.point)||!Number.isSafeInteger(meta.point.level??0)||
    !Number.isFinite(meta.point.x)||!Number.isFinite(meta.point.y)||![yaw,step,pace,crouch].every(Number.isFinite)||queue.some(q=>!q.control)){invalidate();return}
  const continuous=!!prior&&meta.tick>prior.tick&&meta.serial===prior.serial&&meta.life===prior.life&&meta.topology===prior.topology&&
   sameSurface(meta.point,prior.point)&&prior.eligible&&meta.pendingGrasp===prior.pendingGrasp&&
   distance(meta.point,prior.point)<=maxSpeed*(meta.tick-prior.tick)/20+.35
  if(!continuous){shown=undefined;shownAt=-Infinity;offset={x:0,y:0}}
  // Only replay unacknowledged control EDGES after the known authoritative
  // state; repeated identical heartbeat commands never create extra steps.
  let start=now,control=ackControl
  if(continuous)for(const q of queue)if(!same(control,q.control)){start=Math.min(start,q.at);control=q.control!}
  start=Math.max(now-horizon(meta),start)
  const initial=continuous?ackControl:held??ackControl
  basis={meta:previous,received:now,at:start,point:pointCopy(meta.point),control:initial,cursor:continuous?lastAck:lastSeq}
  rebase=true
 }
 function active(now:number){
  return !!basis&&now>=basis.received&&now<=basis.received+horizon(basis.meta)+250&&(now<=basis.received+horizon(basis.meta)&&moving(held)||Math.hypot(offset.x,offset.y)>.002||!!shown?.motion.pace)
 }
 function pose(now:number,advance:Advance,guard:Guard):FootPose|undefined{
  const b=basis
  if(!b||now<b.received||queue.some(q=>!q.control))return
  if(cachedAt===now)return cached
  cachedAt=now;cached=undefined
  const until=Math.min(now,b.received+horizon(b.meta)),lead=maxLead(b.meta)
  let moved=0,sprinted=false
  function integrate(end:number){
   const stop=Math.max(b!.at,Math.min(end,until))
   while(b!.at<stop-1e-6){
    const dt=Math.min(quantum,stop-b!.at)
    if(moving(b!.control)){
     const next=advance(b!.point,b!.control,dt)
     if(!next||!sameSurface(next,b!.meta.point))return false
     // The short *public pending* budget is a legal stop, not an assumed
     // release or a snap across the attacker when reaching its small cap.
     if(distance(b!.meta.point,next)>lead+.0001){if(!b!.meta.pendingGrasp)return false}
     else {
      const segment=distance(b!.point,next)
      if(segment>0)sprinted=next.sprint??segment/dt*1000>4.5
      moved+=segment;b!.point=pointCopy(next)
     }
    }
    b!.at+=dt
   }
   return true
  }
  for(const q of queue){
   if(q.seq<=b.cursor||q.at>until)continue
   if(!integrate(q.at)){invalidate();return}
   b.control=q.control!;b.cursor=q.seq
  }
  if(!integrate(until)){invalidate();return}
  if(rebase){
   offset=shown?{x:shown.x-b.point.x,y:shown.y-b.point.y}:{x:0,y:0}
   rebase=false
  }
  const elapsed=shown?clamp(now-shownAt,0,100):0
  const error=Math.hypot(offset.x,offset.y)
  if(error){const scale=Math.max(0,1-correctionRate*elapsed/1000/error);offset.x*=scale;offset.y*=scale}
  let next={...b.point,x:b.point.x+offset.x,y:b.point.y+offset.y}
  const ahead=distance(b.meta.point,next)
  if(ahead>lead){const scale=lead/ahead;next={...next,x:b.meta.point.x+(next.x-b.meta.point.x)*scale,y:b.meta.point.y+(next.y-b.meta.point.y)*scale}}
  if(shown){
   // A delayed rAF cannot create a single long visual teleport.
   const d=distance(shown,next),limit=(maxSpeed+correctionRate)*elapsed/1000+.005
   if(d>limit){const scale=limit/d;next={...next,x:shown.x+(next.x-shown.x)*scale,y:shown.y+(next.y-shown.y)*scale}}
   if(!guard(shown,next)){
    // If the authority is now separated by real geometry, never lerp through
    // it. Prefer one legal local step, otherwise stop or reset to authority.
    const fallback=moving(held)&&elapsed>0&&(!b.meta.pendingGrasp||now<=b.received+horizon(b.meta))?advance(shown,held!,Math.min(quantum,elapsed)):shown
    if(fallback&&sameSurface(fallback,b.meta.point)&&distance(b.meta.point,fallback)<=lead&&guard(shown,fallback))next=fallback
    else if(distance(b.meta.point,shown)<=lead&&guard(shown,shown))next=shown
    else {invalidate();return}
   }
  }else if(!guard(b.meta.point,next)&&distance(b.meta.point,next)>.001){next={...b.meta.point}}
  offset={x:next.x-b.point.x,y:next.y-b.point.y}
  const old=shown?.motion??b.meta.motion,dt=elapsed/1000,dx=next.x-(shown?.x??next.x),dy=next.y-(shown?.y??next.y)
  // Corrections don't invent steps: advance phase only by allowed visual
  // displacement from real held-input movement, and stop on release/wall.
  const real=moving(held)&&dt>0?Math.min(moved,Math.hypot(dx,dy)):0,pace=dt?real/dt:0
  const crouch=clamp(old.crouch+(held?.slow||held?.quiet?1:-1)*dt/.28,0,1)
  const stride=sprinted?2.3:held?.quiet||held?.slow?1.008:pace/20>.135?1.904:1.386
  const motion:VisualMotion={yaw:held?.aiming?b.meta.motion.yaw:real>.0001?Math.atan2(dy,dx):old.yaw,step:(old.step+real/stride)%1,pace,crouch}
  shown={...next,motion};shownAt=now;cached=shown;return cached
 }
 return {record,accept,pose,active,invalidate,suspend,reset}
}
