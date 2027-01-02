import {bicycleBlocksPath,bicycleContains,ridingBicycle} from '../worldgen/bicycle-state.ts'
import type {World} from '../sim.ts'
import {clear,visible} from '../sim.ts'
import {traversable,type Scene,type Position} from '../worldgen/scene.ts'
import {inAnyVehicle} from '../worldgen/van-seats.ts'
import {around,SpatialIndex,distance} from '../worldgen/spatial.ts'
import {findRoute,metres} from '../worldgen/route.ts'
import {roadBounds,roadHullContains,sameDeck} from '../worldgen/road-vehicle-state.ts'
import {panelHitsHull,roadDoorBlocksMove,roadDoorNear} from '../worldgen/road-door-geometry.ts'
import {nearVanHull} from '../worldgen/van-resources.ts'
import {vanPhysics} from '../worldgen/van-dynamics.ts'

export const partyThreatRadius=20,partyFallbackRadius=35
const nearRadii=[.9,1.35,1.8,2.4,3.1,4,5]
const farRadii=[...nearRadii,...Array.from({length:30},(_,i)=>6+i)]
const directions=Array.from({length:16},(_,n)=>{const a=(n+.5)*Math.PI/8;return {x:Math.cos(a),y:Math.sin(a)}})
export type PartySpawn={position:Position,fallback:boolean,threatened:boolean,distance:number}
/** Server-derived first entry only. Same-floor living infected are checked
 * even when a wall hides them. Never use a joiner's coordinates or move a
 * saved hero. The fallback is the nearest *sampled* physically reachable
 * safe point within 35m; exhausted work/geometry fails closed. */
export function partySpawn(w:World,scene:Scene|undefined,friends:string[]):PartySpawn|undefined{
 const indexes=(ps:Position[])=>new SpatialIndex(ps.map(p=>({p,bounds:around(p,0)})),20)
 const living=indexes(w.mobs.filter(a=>a.hp>0)),occupied=indexes(Object.values(w.players).filter(a=>a.online&&!a.vital.deceased))
 const threat=(q:Position)=>living.some(around(q,partyThreatRadius),a=>sameDeck(a.p,q)&&distance(a.p,q)<=partyThreatRadius)
 const anchors=friends.flatMap(id=>{
  const a=w.players[id];if(!a?.online||a.hp<=0||a.vital.deceased||a.vital.down||a.track||inAnyVehicle(w,id)||ridingBicycle(w,id))return []
  const p={x:a.x,y:a.y,level:a.level??0}
  return [{p,threatened:threat(p)}]
 })
 const vehicles=w.roadVehicles??[],van=w.sites[1]
 const available=(q:Position)=>!threat(q)&&!occupied.some(around(q,.7),a=>sameDeck(a.p,q)&&distance(a.p,q)<.7)&&
  !bicycleContains(w,q,.32)&&!nearVanHull(w,q,.32)&&!vehicles.some(v=>roadHullContains(v,q)||roadDoorNear(v,q,.385))
 const safe=(q:Position)=>available(q)&&clear(w,q)
 const geometry=(a:Position,b:Position)=>scene?traversable(scene,w,a,b,'walk'):visible(w,a,b,false)
 const vehiclePath=(a:Position,b:Position)=>!bicycleBlocksPath(w,a,b)&&!(!nearVanHull(w,a,.32)&&panelHitsHull({a,b},van,vanPhysics,.32))&&
  !vehicles.some(v=>!roadHullContains(v,a)&&panelHitsHull({a,b},v,roadBounds(v),.32)||roadDoorBlocksMove(v,a,b,.32))
 const direct=(a:Position,b:Position)=>geometry(a,b)&&vehiclePath(a,b)
 const point=(p:Position,d:number,n:typeof directions[number]):Position=>({x:p.x+d*n.x,y:p.y+d*n.y,level:p.level})
 const result=(q:Position,anchor:typeof anchors[number],fallback:boolean):PartySpawn=>({position:q,fallback,threatened:anchor.threatened,distance:distance(q,anchor.p)})
 // Preserve leader/member priority and the ordinary old 0.9–5m search for
 // safe friends, but a safer different live friend wins over a risky leader.
 for(const a of anchors)if(!a.threatened)for(const d of nearRadii)for(const n of directions){
  const q=point(a.p,d,n);if(safe(q)&&direct(a.p,q))return result(q,a,false)
 }
 // A join-time only bounded search; no new simulation work per tick or per
 // infected. All candidate points remain on the actual friend's floor.
 // First check direct paths across the radius; allow a few native A* paths
 // around walls for otherwise safe close candidates. Never exceed a real
 // traversable 60m path or place on another deck/closed portal.
 let candidates=0,routes=0,geometryChecks=0
 for(const d of farRadii){
  const aroundWalls:{q:Position,a:typeof anchors[number]}[]=[]
  for(const a of anchors)for(const n of directions){
   if(++candidates>4096||geometryChecks>=512)return
   const q=point(a.p,d,n);if(!available(q))continue
   geometryChecks++;if(!clear(w,q))continue
   if(direct(a.p,q))return result(q,a,true)
   if(scene&&routes<6&&aroundWalls.length<6-routes)aroundWalls.push({q,a})
  }
  if(scene)for(const {q,a} of aroundWalls){
   if(routes++>=6)break
   const path=findRoute(scene,w,a.p,q,'walk',1,160)
   if(!path||metres(path)>60)continue
   if(path.every((p,i)=>!i||vehiclePath({...path[i-1],level:q.level},{...p,level:q.level})))return result(q,a,true)
  }
 }
}
