/** Display-only held-input prediction. Input ACK is a high-water mark, not
 * a simulation count; duplicate heartbeat seq never creates a velocity step.
 * Authority, interaction, damage, inventory, saves and sent input stay intact. */
export const predictionWindowMs=100,predictionRadius=1.2
const quantumMs=50,queueMax=32
export type MotionPoint={x:number,y:number,level?:number,track?:unknown}
export type Control={x:number,y:number}
export type MotionGrant={v:1,tick:number,ack:number,serial:number,life:number,control:Control}
type Command={seq:number,at:number,control?:Control}
type Authority={point:MotionPoint,tick:number,ack?:number,serial:number,life:number,topology:string}
type Basis={meta:Authority,grant:MotionGrant,received:number,anchor:number}
type Advance=(point:MotionPoint,control:Control,ms:number)=>MotionPoint|undefined
const moving=(d?:Control)=>!!(d&&(d.x||d.y))
const same=(a?:Control,b?:Control)=>a===b||!!(a&&b&&a.x===b.x&&a.y===b.y)
const plain=(p:any):Control|undefined=>{
 if(!p||!Number.isFinite(p.x)||!Number.isFinite(p.y)||Math.abs(p.x)+Math.abs(p.y)>10000||p.run||p.slow||p.quiet||p.aiming||p.resist||p.key)return
 return {x:p.x,y:p.y}
}
const distance=(a:MotionPoint,b:MotionPoint)=>Math.hypot(a.x-b.x,a.y-b.y)
export function localPrediction(){
 let queue:Command[]=[],basis:Basis|undefined,previous:Authority|undefined,lastSeq=0,lastAck=0,overflow=0,held:Control|undefined
 let cooldown=-Infinity,cacheAt=-Infinity,cached:MotionPoint|undefined
 function invalidate(){basis=undefined;cached=undefined;cacheAt=-Infinity}
 function reset(){invalidate();queue=[];previous=undefined;lastSeq=lastAck=overflow=0;held=undefined;cooldown=-Infinity}
 function suspend(now:number){invalidate();cooldown=Math.max(cooldown,now+predictionWindowMs)}
 function record(seq:number,packet:object,now:number){
  if(!Number.isSafeInteger(seq)||seq<=lastSeq||!Number.isFinite(now))return false
  lastSeq=seq
  const control=plain(packet),changed=!same(held,control);held=control
  queue.push({seq,at:now,control})
  if(queue.length>queueMax){overflow=queue.shift()!.seq;invalidate()}
  cacheAt=-Infinity;cached=undefined
  if(!control)invalidate()
  return changed
 }
 function accept(meta:Authority,grant:MotionGrant|undefined,now:number){
  const prior=previous;previous={...meta,point:{...meta.point}}
  invalidate()
  if(!Number.isSafeInteger(meta.ack)||meta.ack!<lastAck||meta.ack!>lastSeq)return
  lastAck=meta.ack!
  queue=queue.filter(q=>q.seq>lastAck)
  if(overflow>lastAck||now<cooldown||!grant||grant.v!==1||
    grant.tick!==meta.tick||grant.ack!==meta.ack||grant.life!==meta.life||grant.serial!==meta.serial||
    !plain(grant.control)||!Number.isFinite(meta.point.x)||!Number.isFinite(meta.point.y)||(meta.point.level??0)!==0||meta.point.track)return
  // Server sleep can skip many simulation ticks. Teleports, changed topology,
  // maps, life and surface never interpolate from a previous authority.
  if(prior&&(meta.tick<=prior.tick||meta.tick-prior.tick>3||prior.serial!==meta.serial||prior.life!==meta.life||
    prior.topology!==meta.topology||(prior.point.level??0)!==(meta.point.level??0)||prior.point.track||
    distance(prior.point,meta.point)>3.6*(meta.tick-prior.tick)/20+.18))return
  // Unsupported unacknowledged input suspends prediction until the server
  // has consumed a safe standard input. No invisible replay of a job/action.
  if(queue.some(q=>!q.control))return
  let control=grant.control,anchor=now
  // Older identical heartbeats add no motion and never move the anchor.
  for(const q of queue){if(!same(control,q.control)){anchor=Math.min(anchor,q.at);control=q.control!}}
  anchor=Math.max(now-predictionWindowMs,anchor)
  basis={meta:previous,grant:{...grant,control:{...grant.control}},received:now,anchor}
 }
 function valid(now:number){return !!basis&&now>=basis.received&&now-basis.received<=predictionWindowMs&&now>=cooldown}
 function active(now:number){
  return valid(now)&&!!(moving(basis!.grant.control)||queue.some(q=>moving(q.control)))
 }
 function pose(now:number,advance:Advance):MotionPoint|undefined{
  if(!valid(now)||queue.some(q=>!q.control))return
  if(cacheAt===now)return cached
  cacheAt=now;cached=undefined
  const b=basis!,until=Math.min(now,b.anchor+predictionWindowMs)
  let point={...b.meta.point},at=b.anchor,control=b.grant.control
  function integrate(end:number){
   const stop=Math.max(at,Math.min(end,until))
   while(at<stop-1e-6){
    const dt=Math.min(quantumMs,stop-at)
    if(moving(control)){
     const next=advance(point,control,dt)
     if(!next||next.track||(next.level??0)!==0||distance(b.meta.point,next)>predictionRadius-.41)return false
     point=next
    }
    at+=dt
   }
   return true
  }
  for(const q of queue){
   if(q.at>until)break
   if(!integrate(q.at))return
   if(!q.control)return
   control=q.control
  }
  if(!integrate(until))return
  cached=point;return cached
 }
 return {record,accept,pose,active,invalidate,suspend,reset}
}

