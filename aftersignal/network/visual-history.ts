/** Display-only history for the existing 20 Hz Rotline snapshots.
 * Uses project's geometry helpers, not a second simulation. Never mutates
 * World, input ACKs, inventory, authoritative collision or visibility. */
import {lerp} from '../worldgen/shape.ts'
import {clamp} from '../worldgen/spatial.ts'
export const remoteDelayMs=100,localDelayMs=35,maxExtrapolationMs=150
const historyLimit=8,horizon=420,teleportGap=250,tau=Math.PI*2
export type VisualPoint={x:number,y:number,level?:number,track?:{lane:string,deck:number}}
export type VisualMotion={yaw:number,step:number,pace:number,crouch:number}
export type VisualKind='walk'|'cart'|'mob'|'vehicle'
export type VisualEntity={key:string,entity:VisualPoint,kind:VisualKind,identity:string,local?:boolean,maxSpeed:number,motion?:VisualMotion,allowExtra?:boolean}
type Sample=VisualPoint&{at:number,motion?:VisualMotion}
type Track={spec:VisualEntity,samples:Sample[],extra?:VisualPoint,until:number,cachedAt?:number,cached?:VisualPose}
export type VisualPose={x:number,y:number,motion?:VisualMotion}
export type SegmentGuard=(a:VisualPoint,b:VisualPoint,spec:VisualEntity,extrapolating:boolean)=>boolean
const finite=(n:number)=>Number.isFinite(n)
const d=(a:VisualPoint,b:VisualPoint)=>Math.hypot(a.x-b.x,a.y-b.y)
const cycle=(a:number,b:number,q:number,p:number)=>a+((((b-a+p/2)%p+p)%p)-p/2)*q
const mix=(a:number,b:number,q:number)=>a+(b-a)*q
const sample=(e:VisualEntity,at:number):Sample=>({
 x:e.entity.x,y:e.entity.y,level:e.entity.level??0,track:e.entity.track?{...e.entity.track}:undefined,at,motion:e.motion?{...e.motion}:undefined
})
const sameSurface=(a:VisualPoint,b:VisualPoint)=>(a.level??0)===(b.level??0)&&(a.track?.deck??0)===(b.track?.deck??0)&&(a.track?.lane??'')===(b.track?.lane??'')
function changed(a:Sample,b:Sample){
 if(d(a,b)>.0005)return true
 const m=a.motion,n=b.motion
 return !!(m&&n&&(Math.abs(cycle(m.yaw,n.yaw,1,tau)-m.yaw)>.005||
  Math.abs(cycle(m.step,n.step,1,1)-m.step)>.001||Math.abs(m.crouch-n.crouch)>.005||Math.abs(m.pace-n.pace)>.05))
}
function between(a:Sample,b:Sample,t:number):VisualPose{
 const q=clamp((t-a.at)/Math.max(.001,b.at-a.at),0,1),p=lerp(a,b,q),m=a.motion,n=b.motion
 if(!m||!n)return {...p,motion:n}
 return {...p,motion:{yaw:cycle(m.yaw,n.yaw,q,tau),step:((cycle(m.step,n.step,q,1)%1)+1)%1,pace:mix(m.pace,n.pace,q),crouch:mix(m.crouch,n.crouch,q)}}
}
export function visualHistory(){
 let tracks=new Map<string,Track>(),bindings=new WeakMap<object,Track>(),topology='',lastCapture=-Infinity,activeUntil=-Infinity
 function reset(){tracks.clear();bindings=new WeakMap();topology='';lastCapture=activeUntil=-Infinity}
 function capture(items:VisualEntity[],now:number,revision:string,guard:SegmentGuard=(_,__,___,extra)=>!extra){
  // Use arrival-time monotonic clock: simulation t can jump during sleep.
  const globalSnap=lastCapture===-Infinity||revision!==topology||now<=lastCapture||now-lastCapture>teleportGap
  const next=new Map<string,Track>();const map=new WeakMap<object,Track>();let live=-Infinity
  for(const spec of items){
   if(!spec.key||!finite(spec.entity.x)||!finite(spec.entity.y))continue
   const current=sample(spec,now),old=tracks.get(spec.key),prev=old?.samples.at(-1),dt=prev?now-prev.at:0
   const delta=prev?d(prev,current):0
   const continuous=!globalSnap&&!!old&&!!prev&&old.spec.identity===spec.identity&&old.spec.kind===spec.kind&&
    sameSurface(prev,current)&&dt>0&&dt<=teleportGap&&delta<=spec.maxSpeed*Math.max(.05,dt/1000)+.16&&
    (delta<.0005||guard(prev,current,spec,false))
   if(!continuous){
    const t:Track={spec,samples:[current],until:-Infinity};next.set(spec.key,t);map.set(spec.entity,t);continue
   }
   const oldTrack=old!,a=prev!,delay=spec.local?localDelayMs:remoteDelayMs
   const samples=oldTrack.samples.filter(p=>now-p.at<=horizon).slice(-(historyLimit-1));samples.push(current)
   let extra:VisualPoint|undefined
   // Extrapolate only remote confirmed walk trajectories with an exact client
   // geometry guard. No car/local prediction, and no new motion from input.
   if(!spec.local&&spec.allowExtra!==false&&(spec.kind==='walk'||spec.kind==='mob')&&!current.track&&delta>.002&&dt>=10&&dt<=100){
    const vx=(current.x-a.x)/dt,vy=(current.y-a.y)/dt,velocity=Math.hypot(vx,vy)
    const cap=Math.min(1,spec.maxSpeed/(1000*velocity||1))
    const candidate={...current,x:current.x+vx*maxExtrapolationMs*cap,y:current.y+vy*maxExtrapolationMs*cap}
    if(guard(current,candidate,spec,true))extra=candidate
   }
   const until=changed(a,current)?now+delay+(extra?maxExtrapolationMs:0):Math.min(oldTrack.until,now+delay)
   const t:Track={spec,samples,extra,until};next.set(spec.key,t);map.set(spec.entity,t);live=Math.max(live,until)
  }
  tracks=next;bindings=map;lastCapture=now;topology=revision;activeUntil=live
 }
 function pose(entity:VisualPoint,now:number,snap=false):VisualPose{
  const tr=bindings.get(entity)
  if(!tr)return entity
  const latest=tr.samples.at(-1)!
  if(snap)return {x:latest.x,y:latest.y,motion:latest.motion}
  if(tr.cachedAt===now&&tr.cached)return tr.cached
  const at=now-(tr.spec.local?localDelayMs:remoteDelayMs)
  const points=tr.samples
  let p:VisualPose={x:latest.x,y:latest.y,motion:latest.motion}
  if(at<=points[0].at){const first=points[0];p={x:first.x,y:first.y,motion:first.motion}}
  else if(at<latest.at){
   for(let i=1;i<points.length;i++)if(at<=points[i].at){p=between(points[i-1],points[i],at);break}
  }else if(tr.extra&&at>latest.at){
   p={...lerp(latest,tr.extra,clamp((at-latest.at)/maxExtrapolationMs,0,1)),motion:latest.motion}
  }
  tr.cachedAt=now;tr.cached=p;return p
 }
 return {capture,pose,reset,active:(now:number)=>now<activeUntil}
}

