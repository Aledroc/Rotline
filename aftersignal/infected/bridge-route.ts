import type {World,Mob,Point} from '../sim.ts'
import {around,between,distance,grow,type XY} from '../worldgen/spatial.ts'
import {edges,inShape,nearest,segmentDistance2} from '../worldgen/shape.ts'
import {allowed,type Lane,type Travel} from '../worldgen/roads.ts'
import {raised,streetsOf,trackedLane} from '../worldgen/transport.ts'
import {passageRevision,traversable,type Scene,type Position} from '../worldgen/scene.ts'

/** A bounded exception to the existing ground-grid navigator, using exactly
 * the mapped foot-lane graph and the native locomotion transition rules.
 * No unseen target, artificial bridge, new physics, or persisted path. */
const anchorRadius=14,maxNodes=160,maxRoute=120,maxParts=48
const sameTrack=(a:Position,b:Position)=>(a.track?.deck??0)===(b.track?.deck??0)&&(a.track?.lane??'')===(b.track?.lane??'')
const sameTarget=(a:Position,b:Position,margin:number)=>sameTrack(a,b)&&(a.level??0)===(b.level??0)&&distance(a,b)<=margin
const position=(p:Position):Position=>({x:p.x,y:p.y,level:p.level??0,...(p.track?{track:{...p.track}}:{})})
type Path={points:readonly Point[],lanes:readonly Lane[],startTrack?:string}
type Memory={target:Position,until:number,revision:number,stamp:string,path?:Path,next:number,lastX:number,lastY:number,lastTick:number,stalled:number}
type Context={scene:Scene,tick:number,stamp:string,revision:number,policy:Travel,paths:Map<string,Path>}
const memories=new WeakMap<Mob,Memory>(),contexts=new WeakMap<World,Context>()
export const followingDeckRoute=(m:Mob)=>!!memories.get(m)?.path
export const clearDeckRoute=(m:Mob)=>memories.delete(m)
export function possibleWaterRoute(scene:Scene,a:Position,b:Position){return !(a.level??0)&&!(b.level??0)&&scene.water.some(grow(between(a,b),.32),()=>true)}
function waterBetween(scene:Scene,a:Position,b:Position){return scene.water.some(grow(between(a,b),.32),m=>inShape(a,m.shape)||inShape(b,m.shape)||edges(m.shape).some(e=>segmentDistance2(a,b,e.a,e.b)<.32**2))}
function context(w:World,scene:Scene){const blocked=w.geo?.blocked??[],stamp=blocked.length?blocked.join('\0'):'',revision=passageRevision(w),old=contexts.get(w)
 if(old?.scene===scene&&old.tick===w.t&&old.stamp===stamp&&old.revision===revision)return old
 const c:Context={scene,tick:w.t,stamp,revision,policy:{mode:'foot',closed:new Set(blocked)},paths:new Map()};contexts.set(w,c);return c
}
function anchors(w:World,scene:Scene,p:Position,c:Context){
 const graph=streetsOf(scene)
 if(p.track){const lane=trackedLane(scene,p);return lane&&allowed(lane,c.policy)?[lane]:[]}
 // Only actual land approaches which the existing walking capsule can reach.
 // No invisible cross-water snap to the nearest centreline on the other bank.
 return graph.index.query(around(p,anchorRadius)).filter(l=>!raised(l)&&l.level===0&&allowed(l,c.policy)).map(l=>({l,q:nearest(p,l)}))
  .filter(v=>distance(v.q,p)<=anchorRadius).sort((a,b)=>distance(a.q,p)-distance(b.q,p)||a.l.id.localeCompare(b.l.id))
  .slice(0,8).filter(v=>traversable(scene,w,p,v.q)).slice(0,2).map(v=>v.l)
}
function attach(w:World,scene:Scene,p:Position,path:Path){
 if(p.track)return p.track.lane===path.startTrack&&!!trackedLane(scene,p)
 return path.startTrack===undefined&&traversable(scene,w,p,path.points[0])
}
function build(w:World,scene:Scene,m:Mob,target:Position,c:Context):Path|undefined{
 if(distance(m,target)>maxRoute)return
 const graph=streetsOf(scene),first=anchors(w,scene,m,c),last=anchors(w,scene,target,c)
 // The native graph owns actual node/deck adjacency and closed/foot policy.
 // At most four tiny local searches; no whole-region road search per body.
 for(const a of first)for(const b of last){
  const r=graph.betweenPoints(m,target,c.policy,a.level,b.level,anchorRadius,{startLane:a.id,endLane:b.id,maxNodes});if(!r||r.distance>maxRoute||r.lanes.length>maxParts||r.points.length!==r.lanes.length+1)continue
  const lanes=r.lanes.map(id=>graph.byLane.get(id)!);if(lanes.some(l=>!l||!allowed(l,c.policy))||!lanes.some(raised))continue
  const finish=r.points.at(-1)!;if(target.track?!trackedLane(scene,target):!traversable(scene,w,finish,target))continue
  // Ordinary street portions still require the real walking capsule, not
  // just the road graph. Elevated parts are physically traversed later via
  // nextSurface, not by jumping to a deck or walking through water.
  if(lanes.some((l,i)=>!raised(l)&&!traversable(scene,w,r.points[i],r.points[i+1])))continue
  const points=[...r.points,target].filter((p,i,all)=>!i||distance(p,all[i-1])>.015).map(p=>({x:p.x,y:p.y}));if(!points.length)continue
  const answer={points,lanes,...(m.track?{startTrack:m.track.lane}:{})};if(attach(w,scene,m,answer))return answer
 }
}
/** Caller has already tested ordinary traversable and broad-phase water.
 * Path results are local/ephemeral; exact target and current deck retained.
 * Reuse a same-tick route only after checking each body's own first approach. */
export function deckDirection(w:World,scene:Scene,m:Mob,target:Position,period:number):Point|undefined{
 if((m.level??0)!==0||(target.level??0)!==0)return
 const c=context(w,scene);let r=memories.get(m)
 const matching=r&&sameTarget(r.target,target,1)&&r.revision===c.revision&&r.stamp===c.stamp
 if(matching&&r!.path&&r!.lastTick<w.t){if(distance(m,{x:r!.lastX,y:r!.lastY})<.005)r!.stalled++;else r!.stalled=0;r!.lastTick=w.t;r!.lastX=m.x;r!.lastY=m.y
  if(r!.stalled>=20){r!.path=undefined;r!.until=w.t+period;return}}
 if(!matching||!r!.path&&w.t>=r!.until){
  let path:Path|undefined
  if(m.track||target.track||waterBetween(scene,m,target)){
   const key=[Math.floor(m.x/2),Math.floor(m.y/2),m.track?.lane??'',target.x,target.y,target.track?.lane??''].join(','),shared=c.paths.get(key)
   if(shared&&attach(w,scene,m,shared))path=shared
   else{path=build(w,scene,m,target,c);if(path&&c.paths.size<128)c.paths.set(key,path)}
  }
  r={target:position(target),until:w.t+period,revision:c.revision,stamp:c.stamp,path,next:0,lastX:m.x,lastY:m.y,lastTick:w.t,stalled:0};memories.set(m,r)
 }
 if(!r?.path)return
 if(r.path.lanes.some(l=>!allowed(l,c.policy))){r.path=undefined;r.until=w.t;return}
 const points=r.path.points
 // Reach a real junction before choosing the following segment. `move()`
 // will perform nextSurface and on-map/physical collision on each tick.
 while(r.next<points.length&&distance(m,points[r.next])<.115)r.next++
 const q=points[r.next]
 if(!q){memories.delete(m);return}
 return {x:q.x-m.x,y:q.y-m.y}
}
