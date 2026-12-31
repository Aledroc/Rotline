/** Authoritative van adapter for geographic districts. The archived flat
 * district keeps its old movement/reach behaviour for saved routes. */
import type {World,Point} from '../sim.ts'
import {carObstruction,onMap,sceneOf,traversable,type Position,type Scene} from './scene.ts'
import {nextSurface,streetsOf,type Track} from './transport.ts'
import {canAdvance,type RegionStream} from './sync.ts'
import {vanHasFuel,vanSpeedLimit,nearVanHull,starterFailed,wearStarter} from './van-resources.ts'
import {oilFailure,oilStalled,clearOilStall} from './van-oil.ts'
import {batteryFailure,electricalStalled,drawStartup,clearElectricalStall} from './van-electrical.ts'
import {impactVanFront} from './van-body.ts'
import {brakeFactor,flushBrakeWear,wearBrakes} from './van-brakes.ts'
import {vanLocked} from '../inventory/van-lock.ts'
import {closeVehicleCargo} from '../inventory/van-cargo.ts'
import {flushWheelWear} from './van-wheels.ts'
import {vanHeatLocked} from './van-cooling.ts'
import {freePassengerSeat,inVan,passengerSeat} from './van-seats.ts'
import {advanceVan,normalizeYaw,vanFitsLane,vanPhysics,type VanPose,type VanSurface} from './van-dynamics.ts'
const radius=Math.hypot(vanPhysics.halfLength,vanPhysics.halfWidth)+.09
const position=(p:Position)=>({x:p.x,y:p.y,level:p.level??0,track:p.track?{...p.track}:undefined})
export function parkVan(w:World){
 if(w.geo&&w.store){if(w.store.van.wheelWear)flushWheelWear(w.store);if(w.store.van.brakeWear)flushBrakeWear(w.store)}
 const van=w.sites[1];let yaw=van.yaw
 // Old raised-road saves had only a centre/deck, no physical facing. Initialise
 // their missing angle along the saved lane, not across the railing.
 if(!Number.isFinite(yaw)&&van.track){const scene=sceneOf(w),lane=scene&&streetsOf(scene).byLane.get(van.track.lane);if(lane)yaw=Math.atan2(lane.b.y-lane.a.y,lane.b.x-lane.a.x)}
 van.yaw=normalizeYaw(yaw);van.speed=0
}
function railFits(scene:Scene,p:VanPose,track:Track){
 const lane=streetsOf(scene).byLane.get(track.lane)
 if(!lane)return false
 return vanFitsLane(p,lane)
}
function surface(scene:Scene,w:World,from:VanPose,next:VanPose,tiles?:RegionStream,solid?:(speed:number)=>void):VanSurface|undefined{
 if(tiles&&!canAdvance(tiles,next,radius))return
 const track=nextSurface(scene,w,from,next,true)
 if(track===null)return
 if(track){if(!onMap(scene,next,radius)||!railFits(scene,next,track))return}
 else {const blocked=carObstruction(scene,next,{x:Math.cos(next.yaw),y:Math.sin(next.yaw)});if(blocked){if(blocked==='solid')solid?.(next.speed);return}}
 return {level:from.level??0,track}
}
export function driveVan(w:World,id:string,d:Point,tiles:RegionStream|undefined,maxSpeed:number,hz:number){
 const scene=sceneOf(w),van=w.sites[1],p=w.players[id]
 if(!p||w.driver!==id)return
 if(!scene||!vanHasFuel(w)||vanHeatLocked(w)||electricalStalled(w)||oilStalled(w)){parkVan(w);return}
 let impact=0
 const collided=(speed:number)=>{impact=speed}
 const next=advanceVan(van,d,(from,to)=>surface(scene,w,from,to,tiles,collided),vanSpeedLimit(w,maxSpeed),hz,brakeFactor(w),w.geo&&w.store?energy=>wearBrakes(w.store!,energy):undefined)
 Object.assign(van,next);Object.assign(p,position(next));syncVanPassengers(w)
 if(impact>=3)impactVanFront(w,impact)
}
export function boardVan(w:World,id:string){
 const p=w.players[id]
 if(!p||w.driver||vanLocked(w)||inVan(w,id)||(w.geo?!!batteryFailure(w):!w.fixed)||!vanHasFuel(w)||starterFailed(w)||vanHeatLocked(w)||electricalStalled(w)||oilFailure(w)||oilStalled(w))return false
 if(!drawStartup(w))return false
 parkVan(w);closeVehicleCargo(w);wearStarter(w);w.driver=id;w.fixed=true
 Object.assign(p,position(w.sites[1]))
 return true
}
/** Passengers board only during a genuine stop, with a free seat and physical
 * reach of this hull. The driver owns steering/throttle/fuel exactly as before. */
export function passengerReason(w:World,id:string){
 const p=w.players[id],van=w.sites[1]
 if(!w.geo||!w.driver||!p?.online||p.hp<=0||inVan(w,id)||!nearVanHull(w,p,1.1))return 'Подойдите к фургону'
 if(Math.abs(van.speed??0)>.05)return 'Дождитесь остановки фургона'
 if(p.carry.cart)return 'Сначала оставьте тележку'
 if(!freePassengerSeat(w))return 'Все 3 места заняты'
 return ''
}
export function boardPassenger(w:World,id:string){
 if(passengerReason(w,id))return false
 const seat=freePassengerSeat(w)!,p=w.players[id]
 ;(w.vanPassengers??=['',''])[seat-1]=id
 Object.assign(p,position(w.sites[1]));p.aiming=false;p.motion.pace=0;p.motion.quiet=false
 return true
}
function syncVanPassengers(w:World){
 const van=w.sites[1]
 for(const id of w.vanPassengers??[]){const p=w.players[id];if(id&&p?.online){Object.assign(p,position(van));p.motion.pace=0;p.aiming=false}}
}
function occupied(w:World,id:string,q:Position){
 const touches=(b:Position)=>(b.level??0)===(q.level??0)&&(b.track?.deck??0)===(q.track?.deck??0)&&Math.hypot(b.x-q.x,b.y-q.y)<.7
 return Object.entries(w.players).some(([key,p])=>key!==id&&p.online&&!p.vital.deceased&&!inVan(w,key)&&touches(p))||w.mobs.some(touches)
}
export function vanExitPoint(w:World,id:string):Position|undefined{
 const van=w.sites[1],scene=sceneOf(w)
 if(!w.geo)return position(van) // archived geometry/old controller
 if(!scene)return
 const yaw=normalizeYaw(van.yaw),front={x:Math.cos(yaw),y:Math.sin(yaw)},side={x:-front.y,y:front.x}
 // Side doors first; front/back and diagonal clear spots are fallbacks
 // for narrow raised roads. All exits lie just outside the original hull.
 const l=vanPhysics.halfLength+.48,r=vanPhysics.halfWidth+.48
 for(const [a,b] of [[0,r],[0,-r],[-l,0],[l,0],[-l*.5,r],[-l*.5,-r],[l*.5,r],[l*.5,-r]]){
  const point:Position={x:van.x+front.x*a+side.x*b,y:van.y+front.y*a+side.y*b,level:van.level??0}
  const track=nextSurface(scene,w,van,point,false)
  if(track===null||(track?.deck??0)!==(van.track?.deck??0))continue
  point.track=track
  if(onMap(scene,point,.41)&&traversable(scene,w,van,point,'walk')&&!occupied(w,id,point))return point
 }
}
/** Requested exit never crosses an obstacle or places the operator in
 * another body. Forced disconnect/restore parks and releases the seat even
 * if every side is blocked; the old centre position is the safe fallback,
 * not a teleport through geometry. */
export function leaveVan(w:World,id:string,forced=false){
 const seat=passengerSeat(w,id)
 if(w.driver!==id&&seat===undefined)return false
 if(seat!==undefined&&!forced&&Math.abs(w.sites[1].speed??0)>.05)return false
 // A forced passenger release stops the vehicle as a safety fallback.
 parkVan(w)
 const p=w.players[id],point=vanExitPoint(w,id)
 if(!forced&&(!p||!point))return false
 if(p&&w.geo)Object.assign(p,point??position(w.sites[1]))
 if(seat!==undefined)w.vanPassengers![seat-1]=''
 else {w.driver='';clearElectricalStall(w);clearOilStall(w)}
 return true
}
