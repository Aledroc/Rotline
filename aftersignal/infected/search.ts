import {dist,type Mob,type World} from '../sim.ts'
import {localWalls,pointOf,sceneOf,traversable,type Position} from '../worldgen/scene.ts'
import {stream} from '../worldgen/spatial.ts'
import {sameDeck} from '../worldgen/road-vehicle-state.ts'
import {trackedLane} from '../worldgen/transport.ts'
import {nearest,axis,offset} from '../worldgen/shape.ts'

/** Search only around the last position actually seen; never consult the target's
 * current position. Points are real, accessible openings or nearby ground. */
export function search(w:World,m:Mob):Position|undefined{
 const sight=m.sight,last=sight?.last,scene=sceneOf(w)
 if(!sight||!last||!scene)return
 if((last.level??0)!==(m.level??0))return
 if(!sight.search&&(dist(m,last)>.85||!sameDeck(m,last))){
  // Avoid retaining an unreachable memory indefinitely after the original window.
  if(w.t>last.until+1200){delete sight.last;return}
  return last
 }
 if(!sight.search){
  const random=stream(w.store?.seed??w.region,'infected-search',m.uid??`${m.x},${m.y}`,last.until)
  const candidates:Position[]=[]
  const openings=localWalls(w,last,12).filter(e=>e.kind==='door'||e.kind==='arch')
   .sort((a,b)=>dist(last,pointOf(a))-dist(last,pointOf(b))||a.id.localeCompare(b.id))
  for(const opening of openings){
   const mid=pointOf(opening),dx=opening.b.x-opening.a.x,dy=opening.b.y-opening.a.y
   const length=Math.hypot(dx,dy)
   if(!length)continue
   const normal={x:-dy/length,y:dx/length}
   const sides=[-1,1].map(side=>({x:mid.x+normal.x*side*1.1,y:mid.y+normal.y*side*1.1,level:m.level??0}))
    .sort((a,b)=>dist(last,b)-dist(last,a))
   for(const point of sides){
    if(dist(m,point)>.85&&traversable(scene,w,m,point)&&!candidates.some(p=>dist(p,point)<.75)){
     candidates.push(point);break
    }
   }
   if(candidates.length>=6)break
  }
  // Outdoors, or where no exit is reachable, check nearby accessible ground.
  if(!candidates.length&&m.track){const lane=trackedLane(scene,m);if(lane){const u=axis(lane.a,lane.b);for(const d of [-3,3]){const point={...nearest(offset(last,u,d),lane),level:m.level??0,track:{...m.track}};if(dist(m,point)>.85&&traversable(scene,w,m,point))candidates.push(point)}}}
  if(!candidates.length&&!m.track)for(let i=0;i<8;i++){
   const angle=i*Math.PI/4,point={x:last.x+Math.cos(angle)*3,y:last.y+Math.sin(angle)*3,level:m.level??0}
   if(traversable(scene,w,m,point))candidates.push(point)
  }
  sight.search={until:w.t+160+Math.floor(random()*141),points:candidates,next:0}
 }
 const state=sight.search
 if(w.t>=state.until){delete sight.search;delete sight.last;return}
 while(state.next<state.points.length){
  const point=state.points[state.next]
  if(dist(m,point)>.85&&traversable(scene,w,m,point))return point
  state.next++
 }
 // Continue looking while the search interval lasts, even if all exits were checked.
 if(w.t%20===0)sight.yaw+=Math.PI/4
}


/** A completed direct audible destination is not a continuously tracked
 * opponent. Each body checks only a few accessible nearby points, once per
 * sound sequence. Portal/stair memories still use their existing verification
 * and traversal path; visual pursuit and last-seen search remain authoritative.
 * Keep the heard record for the population layer's same-tick acoustic receipt,
 * but suppress its already investigated destination in the local decision. */
export function reachedSound(w:World,m:Mob){
 const sight=m.sight,heard=m.heard
 if(!sight||!heard||m.track||heard.track||heard.gate||heard.steps||heard.finishPortal||heard.nextLevel!==undefined||
  heard.until<=w.t||!Number.isSafeInteger(heard.seq)||heard.seq<=0||heard.seq>w.eventSerial||heard.seq<=(sight.investigatedSeq??0)||(heard.level??0)!==(m.level??0)||dist(m,heard)>.85)return
 const scene=sceneOf(w);if(!scene)return
 sight.investigatedSeq=heard.seq
 delete sight.soundSearch
 // A genuine sight memory retains precedence over an acquired sound location.
 if(sight.last)return
 const random=stream(w.store?.seed??w.region,'infected-sound-search',m.uid??`${m.x},${m.y}`,heard.seq)
 const origin={x:heard.x,y:heard.y,level:heard.level??0},points:Position[]=[]
 const angle=random()*Math.PI*2,reverse=random()>.5?1:-1
 for(const radius of [2.2,1.35]){
  for(let i=0;i<4&&points.length<4;i++){
   const a=angle+reverse*i*Math.PI/2,point={x:origin.x+Math.cos(a)*radius,y:origin.y+Math.sin(a)*radius,level:origin.level}
   if(dist(m,point)<=.85||points.some(p=>dist(p,point)<.85)||!traversable(scene,w,m,point))continue
   points.push(point)
  }
  if(points.length>=2)break
 }
 if(points.length)sight.soundSearch={seq:heard.seq,origin,until:w.t+150+Math.floor(random()*81),points,next:0}
}

/** Recheck the next physical segment rather than recompute a route each tick.
 * A closed door, invalid saved point, remote movement, or elapsed time can only
 * terminate/skip the local search, never bypass collision or reveal a source. */
export function searchHeard(w:World,m:Mob):Position|undefined{
 const sight=m.sight,state=sight?.soundSearch
 if(!sight||!state||sight.last)return
 const scene=sceneOf(w);if(!scene)return
 const valid=state.seq===sight.investigatedSeq&&Number.isSafeInteger(state.until)&&state.until>w.t&&state.until-w.t<=230&&
  Number.isFinite(state.origin?.x+state.origin?.y)&&state.origin.level===(m.level??0)&&!m.track&&dist(m,state.origin)<=5&&
  Array.isArray(state.points)&&state.points.length<=4&&Number.isSafeInteger(state.next)&&state.next>=0
 if(!valid){delete sight.soundSearch;return}
 while(state.next<state.points.length){
  const point=state.points[state.next]
  if(point&&Number.isFinite(point.x+point.y)&&point.level===state.origin.level&&dist(point,state.origin)<=2.21&&
   dist(m,point)>.85&&traversable(scene,w,m,point))return point
  state.next++
 }
 // No route allocation while standing; the sensing cone turns periodically
 // until the short investigation window closes or a new cue/sight interrupts.
 if(w.t%20===0)sight.yaw+=Math.PI/4
}
