import type {Mob,Point,World} from '../sim.ts'
import {distance,stream} from '../worldgen/spatial.ts'
import {passageRevision,sceneOf,traversable,type Position,type Scene} from '../worldgen/scene.ts'
import {findRoute} from '../worldgen/route.ts'
import {clearDeckRoute,deckDirection,possibleWaterRoute} from './bridge-route.ts'
export {followingDeckRoute} from './bridge-route.ts'

type Route={target:Position,points:Point[],next:number,until:number}
const routes=new WeakMap<Mob,Route>()
const sharedRoutes=new WeakMap<World,{scene:Scene,tick:number,revision:number,edges:Map<string,boolean>,paths:Map<string,{target:Position,points:Point[]}>}>()
const periods=new WeakMap<Mob,number>()

/** Spread refreshes around the original two-second interval. A blocked next
 * segment and a changed target still force an immediate recheck. */
function routePeriod(w:World,m:Mob){
 let period=periods.get(m)
 if(period===undefined){
  period=34+Math.floor(stream(w.store?.seed??w.region,'infected-route',m.uid??`${m.x},${m.y}`)()*13)
  periods.set(m,period)
 }
 return period
}

/** Local routes are disposable. Position and remembered sound are persisted in the world. */
export function direction(w:World,m:Mob,target:Position):Point|undefined{
 const scene=sceneOf(w)
 if(!scene)return {x:target.x-m.x,y:target.y-m.y}
 if((target.level??0)!==(m.level??0))return
 if(!m.track&&!target.track&&traversable(scene,w,m,target)){clearDeckRoute(m);return {x:target.x-m.x,y:target.y-m.y}}
 // Direct tracked XY visibility is not an actual connected lane route.
 // Reuse the native foot graph only for genuine decks or obstructing water.
 if(m.track||target.track||possibleWaterRoute(scene,m,target)){
  const heading=deckDirection(w,scene,m,target,routePeriod(w,m));if(heading)return heading
  if(m.track||target.track)return
 }
 // A heard opening can lie inside the wall itself. Prefer the closest
 // reachable point on the listener's side when the straight approach is clear.
 if(!traversable(scene,w,target,target)){
  const d=distance(m,target)
  if(d)for(const radius of [.5,.75]){
   const p={x:target.x+(m.x-target.x)*radius/d,y:target.y+(m.y-target.y)*radius/d,level:m.level}
   if(traversable(scene,w,m,p))return {x:p.x-m.x,y:p.y-m.y}
  }
 }
 let route=routes.get(m)
 if(!route||w.t>=route.until||distance(route.target,target)>1||
    (route.target.level??0)!==(target.level??0)){
  let shared=sharedRoutes.get(w)
  const revision=passageRevision(w)
  if(!shared||shared.scene!==scene||shared.revision!==revision||scene.warm&&shared.tick!==w.t){
   shared={scene,tick:w.t,revision,edges:new Map(),paths:new Map()};sharedRoutes.set(w,shared)
  }else if(shared.tick!==w.t){
   // The server's complete scene is immutable between geometry revisions.
   // Reuse only grid-edge results; actor-specific paths still expire each tick.
   // Streamed scenes may replace their warm cells, so they never reuse edges.
   shared.tick=w.t;shared.paths.clear()
  }
  const quantize=(n:number)=>Math.round(n*10)
  // Nearby actors may use a route built earlier this tick, but only after
  // verifying their own continuous segment to the shared first waypoint.
  const key=[m.level??0,Math.floor(m.x/4),Math.floor(m.y/4),quantize(target.x),quantize(target.y)].join(',')
  const previous=shared.paths.get(key)
  if(previous?.points[1]&&(distance(previous.target,target)<1e-6||traversable(scene,w,previous.target,target))&&
    traversable(scene,w,m,{...previous.points[1],level:m.level})){
   route={target:{...target},points:previous.points,next:1,until:w.t+routePeriod(w,m)}
   routes.set(m,route)
  }else{
  // Sound often arrives at the wall plane. Find a reachable point on this side.
  const candidates:Position[]=[target]
  for(const radius of [.5,1])for(let i=0;i<8;i++)candidates.push({
   x:target.x+Math.cos(i*Math.PI/4)*radius,y:target.y+Math.sin(i*Math.PI/4)*radius,level:target.level
  })
  const valid=candidates.filter(p=>traversable(scene,w,p,p)).map(point=>({
   point,direct:traversable(scene,w,m,point),targetDistance:distance(point,target),actorDistance:distance(point,m)
  })).sort((a,b)=>Number(b.direct)-Number(a.direct)||
    a.targetDistance-b.targetDistance||a.actorDistance-b.actorDistance)
  let points:Point[]=[]
  for(const {point} of valid.slice(0,2)){
   const found=findRoute(scene,w,m,point,'walk',.5,1000,shared.edges)
   if(found){points=found;break}
  }
  route={target:{...target},points,next:1,until:w.t+routePeriod(w,m)}
  routes.set(m,route)
  if(points.length>1)shared.paths.set(key,{target:{...target},points})
  }
 }
 while(route.next<route.points.length&&distance(m,route.points[route.next])<.17)route.next++
 const next=route.points[route.next]
 if(!next)return
 if(!traversable(scene,w,m,{...next,level:m.level})){route.until=w.t;return}
 return {x:next.x-m.x,y:next.y-m.y}
}
