import {dist,type Mob,type World} from '../sim.ts'
import {localWalls,pointOf,sceneOf,traversable,type Position} from '../worldgen/scene.ts'
import {stream} from '../worldgen/spatial.ts'

/** Search only around the last position actually seen; never consult the target's
 * current position. Points are real, accessible openings or nearby ground. */
export function search(w:World,m:Mob):Position|undefined{
 const sight=m.sight,last=sight?.last,scene=sceneOf(w)
 if(!sight||!last||!scene)return
 if((last.level??0)!==(m.level??0))return
 if(!sight.search&&dist(m,last)>.85){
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
  if(!candidates.length)for(let i=0;i<8;i++){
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
