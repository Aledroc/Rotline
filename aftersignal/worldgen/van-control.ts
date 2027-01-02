import {bicycleBlocksHull,ridingBicycle} from './bicycle-state.ts'
import {advanceBodyMud} from './vehicle-mud.ts'
import {conditions} from '../survival/conditions.ts'
import {impactCargoRear} from '../inventory/cargo-damage.ts'
import {clearVehicleBelt,beltExitReason} from './vehicle-belts.ts'
import {solidOccupantLoss,vehicleOccupantLoss,impactOccupants} from './vehicle-occupant-impact.ts'
import {vehicleTraction,type GripTerrain} from './vehicle-traction.ts'
import {towFollower,towLeader,towSpeedCap} from './tow-state.ts'
import {beginTowMotion,towInput,otherCableBlocks} from './towing.ts'
import {wearFlatHardware} from './wheel-hardware.ts'
import {liftedVehicle} from './wheel-hardware-state.ts'
import {stressWornTyres,impactTyreCorners} from './tyre-pressure.ts'
import {vanPayload,roughVehicleSurface,suspensionHandling,accumulateShockTravel,impactShocks,flushShockWear} from './vehicle-suspension.ts'
import {exhaustRearImpact,impactVanExhaust} from './vehicle-exhaust.ts'
import {fuelLineNoseImpact} from './fuel-line.ts'
import {feedReason} from './engine-feed-spec.ts'
import {contextId,type PrimaryTicket} from '../interiors/context.ts'
import {notify} from '../inventory/actors.ts'
import {emit} from '../sound/events.ts'
import {vanFeedRead,vanFeedStalled,clearVanFeedStall} from './engine-feed.ts'
import {roadDoorNear} from './road-door-geometry.ts'
/** Authoritative van adapter for geographic districts. The archived flat
 * district keeps its old movement/reach behaviour for saved routes. */
import {closeVanHood,vanHoodOpen} from '../inventory/van-hood.ts'
import {visible} from '../sim.ts'
import type {World,Point} from '../sim.ts'
import {carObstruction,onMap,sceneOf,traversable,type Position,type Scene} from './scene.ts'
import {nextSurface,streetsOf,type Track} from './transport.ts'
import {canAdvance,type RegionStream} from './sync.ts'
import {vanHasFuel,vanSpeedLimit,nearVanHull,starterFailed,wearStarter} from './van-resources.ts'
import {oilFailure,oilStalled,clearOilStall} from './van-oil.ts'
import {batteryFailure,electricalStalled,drawStartup,clearElectricalStall,drawVanFailedCrank,vanCrankGeneration} from './van-electrical.ts'
import {impactVanFront} from './van-body.ts'
import {brakeFactor,flushBrakeWear,wearBrakes} from './van-brakes.ts'
import {vanLocked,lockGeneration} from '../inventory/van-lock.ts'
import {closeVehicleCargo} from '../inventory/van-cargo.ts'
import {flushWheelWear,vanWheelAxles} from './van-wheels.ts'
import {usesGddVehicleClasses} from './road-prototypes.ts'
import {vanHeatLocked} from './van-cooling.ts'
import {vanDoorSeat,vanSeatDoorOffset} from './van-seat-door.ts'
import {inAnyVehicle,inVan,passengerSeat,vanSeat,vanSeatLabel,seatOccupant,seatRevision,seatChanged,type VanSeat} from './van-seats.ts'
import {advanceVan,normalizeYaw,vanFitsLane,vanPhysics,type VanPose,type VanSurface} from './van-dynamics.ts'
import {roadHullContains} from './road-vehicle-state.ts'
import {roadBlocksVan} from './road-control.ts'
const radius=Math.hypot(vanPhysics.halfLength,vanPhysics.halfWidth)+.09
const position=(p:Position)=>({x:p.x,y:p.y,level:p.level??0,track:p.track?{...p.track}:undefined})
export function parkVan(w:World){
 if(w.geo&&w.store){if(w.store.van.wheelWear)flushWheelWear(w.store);if(w.store.van.brakeWear||w.store.van.rearBrake?.wear)flushBrakeWear(w.store);flushShockWear(w.store,w.store.van.shocks,'van/installed')}
 const van=w.sites[1];let yaw=van.yaw
 // Old raised-road saves had only a centre/deck, no physical facing. Initialise
 // their missing angle along the saved lane, not across the railing.
 if(!Number.isFinite(yaw)&&van.track){const scene=sceneOf(w),lane=scene&&streetsOf(scene).byLane.get(van.track.lane);if(lane)yaw=Math.atan2(lane.b.y-lane.a.y,lane.b.x-lane.a.x)}
 van.yaw=normalizeYaw(yaw);van.speed=0;delete van.wheelAngle;delete van.sideSpeed
}
function railFits(scene:Scene,p:VanPose,track:Track){
 const lane=streetsOf(scene).byLane.get(track.lane)
 if(!lane)return false
 return vanFitsLane(p,lane)
}
function surface(scene:Scene,w:World,from:VanPose,next:VanPose,tiles?:RegionStream,solid?:(speed:number,frontSolid:boolean,rearSolid:boolean,pose?:VanPose,loss?:number)=>void,exclude?:string):VanSurface|undefined{
 if(tiles&&!canAdvance(tiles,next,radius))return
 const track=nextSurface(scene,w,from,next,true)
 if(track===null)return
 if(track){if(!onMap(scene,next,radius)||!railFits(scene,next,track))return}
 else {const blocked=carObstruction(scene,next,{x:Math.cos(next.yaw),y:Math.sin(next.yaw)});if(blocked){if(blocked==='solid')solid?.(next.speed,next.speed>6&&fuelLineNoseImpact(scene,next,vanPhysics),exhaustRearImpact(scene,next,vanPhysics),next,Math.abs(next.speed)>6?solidOccupantLoss(scene,from,next,vanPhysics):0);return}}
 if(bicycleBlocksHull(w,{...next,track},vanPhysics))return
 if(roadBlocksVan(w,{...next,track},exclude)){solid?.(next.speed,false,false,undefined,Math.abs(next.speed)>6?vehicleOccupantLoss(w,'van',from,{...next,track},vanPhysics,exclude):0);return}
 if(otherCableBlocks(w,'van',{...next,track},vanPhysics))return
 return {level:from.level??0,track}
}
export function driveVan(w:World,id:string,d:Point&{resist?:boolean},tiles:RegionStream|undefined,maxSpeed:number,hz:number):GripTerrain|undefined{
 const scene=sceneOf(w),van=w.sites[1],p=w.players[id]
 if(!p||w.driver!==id)return
 if(!scene||liftedVehicle(w)||towFollower(w,'van')||!vanHasFuel(w)||vanHeatLocked(w)||electricalStalled(w)||oilStalled(w)||vanFeedStalled(w)){parkVan(w);return}
 const tow=beginTowMotion(w,'van',id,tiles,hz);if(towLeader(w,'van')&&!tow){parkVan(w);return}if(tow&&!tow.ready){parkVan(w);tow.finish(0);return}
 const load=vanPayload(w),shocks=w.store?.van.shocks,rough=roughVehicleSurface(scene,van),traction=vehicleTraction(w,scene,van),handling=suspensionHandling(load,shocks?.min??100,rough),start=position(van)
 let impact=0,occupantLoss=0,frontSolid=false,rearSolid=false,tyreImpact:VanPose|undefined
 const collided=(speed:number,front:boolean,rear:boolean,pose?:VanPose,loss=0)=>{impact=speed;frontSolid=front;rearSolid=rear;tyreImpact=pose;occupantLoss=loss}
 const limit=vanSpeedLimit(w,maxSpeed)*traction.speed,wheelbase=usesGddVehicleClasses(w)&&!tow&&!van.track?vanWheelAxles[1]-vanWheelAxles[0]:undefined
 const next=advanceVan(van,towInput(d,normalizeYaw(van.yaw),!!tow),(from,to)=>{const a=surface(scene,w,from,to,tiles,collided,tow?.follow.id);if(!a||tow&&!tow.step(from,{...to,level:a.level,track:a.track}))return;return a},tow?Math.min(limit,towSpeedCap):limit,hz,brakeFactor(w),w.geo&&w.store?energy=>wearBrakes(w.store!,energy):undefined,vanPhysics,handling,traction,!!d.resist,false,false,wheelbase,wheelbase!==undefined)
 Object.assign(van,next);if(wheelbase===undefined||van.track){delete van.wheelAngle;delete van.sideSpeed}if(tow)tow.finish(van.speed??0);Object.assign(p,position(next));syncVanPassengers(w)
 if(impact>=3)impactVanFront(w,impact,frontSolid)
 if(impact<=-3){impactVanExhaust(w,impact,rearSolid);impactCargoRear(w,undefined,impact,rearSolid)}
 if(Math.abs(impact)>6)impactShocks(w,shocks,'van/installed',impact,frontSolid,rearSolid)
 impactTyreCorners(w,scene,tyreImpact)
 if(occupantLoss>6)impactOccupants(w,undefined,occupantLoss)
 const metres=Math.hypot(van.x-start.x,van.y-start.y);if(w.geo&&w.store&&metres>0&&!tow&&start.level===0&&!start.track&&(van.level??0)===0&&!van.track)advanceBodyMud(w.store.van,metres,traction,conditions(w),true);accumulateShockTravel(w,van,shocks,'van/installed',metres,rough,load,id);stressWornTyres(w,scene,van,metres);wearFlatHardware(w,van,metres)
 // This immutable already-computed actual terrain is consumed once by
 // the caller in the same fixed tick, not sampled from a stale after-pose.
 return traction.terrain
}
function driverReady(w:World){return !liftedVehicle(w)&&!towFollower(w,'van')&&!(w.geo?batteryFailure(w):!w.fixed)&&vanHasFuel(w)&&!starterFailed(w)&&!vanHeatLocked(w)&&!electricalStalled(w)&&!oilFailure(w)&&!oilStalled(w)&&!vanFeedRead(w).feedFault&&!vanFeedStalled(w)}
function takeDriver(w:World,id:string){
 if(!driverReady(w)||!drawStartup(w))return false
 parkVan(w);closeVehicleCargo(w);closeVanHood(w);wearStarter(w);clearVehicleBelt(w,id);w.driver=id;w.fixed=true
 const p=w.players[id];Object.assign(p,position(w.sites[1]));p.aiming=false;p.motion.pace=0;p.motion.quiet=false
 return true
}
export const vanCrankToken=(v:unknown)=>typeof v==='string'&&v.startsWith('["van-crank",')
export function vanCrankPrompt(w:World,id:string):(PrimaryTicket&{run:()=>unknown})|undefined{
 const p=w.players[id],van=w.sites[1],fault=vanFeedRead(w).feedFault
 if(!w.geo||liftedVehicle(w)||towFollower(w,'van')||!p?.online||p.hp<=0||p.vital.down||p.vital.deceased||p.vital.drag||p.vital.job||p.carry.cart||p.wake||p.job||p.packing||p.reloading||p.clearJam||p.cycleWeapon||p.singleLoad||p.longReload||p.magPrep||p.push||p.swing||inAnyVehicle(w,id)||w.driver||vanLocked(w)||vanHoodOpen(w)||Math.abs(van.speed??0)>.05||vanDoorSeat(w,p)!==0||!visible(w,p,van,false)||!fault||!vanHasFuel(w)||batteryFailure(w)||starterFailed(w)||vanHeatLocked(w)||electricalStalled(w)||oilFailure(w)||oilStalled(w)||vanFeedStalled(w))return
 const reason=feedReason(fault),context=contextId('van-crank',van.id,seatRevision(w),lockGeneration(w),vanCrankGeneration(w),fault)
 return {context,label:'Попробовать завести · −2%',detail:reason+' · стартер прокрутится, заряд уйдёт',run:()=>{
  if(vanCrankPrompt(w,id)?.context!==context||!drawVanFailedCrank(w))return false
  w.store!.van.crankGeneration=vanCrankGeneration(w)+1;emit(w,{x:van.x,y:van.y,level:van.level,track:van.track,t:w.t,type:'motorStall',radius:12});notify(w,id,reason+' · потрачено 2% АКБ');return true
 }}
}
export function boardVan(w:World,id:string){
 const p=w.players[id],van=w.sites[1]
 if(!p||!p.online||p.hp<=0||p.vital.down||p.vital.deceased||w.driver||vanLocked(w)||inAnyVehicle(w,id)||ridingBicycle(w,id)||p.carry.cart)return false
 if(w.geo&&(Math.abs(van.speed??0)>.05||vanDoorSeat(w,p)!==0||!visible(w,p,van,false)))return false
 if(!takeDriver(w,id))return false
 seatChanged(w);return true
}
/** A cold/engine-less vehicle can still be occupied from the matching
 * passenger door. A driver need not already be present. */
export function passengerReason(w:World,id:string,target?:1|2){
 if(towFollower(w,'van'))return 'Фургон на буксире · отсоедините трос'
 if(liftedVehicle(w))return 'Фургон на домкрате · завершите работу'
 const p=w.players[id],van=w.sites[1],seat=p&&vanDoorSeat(w,p)
 if(!w.geo||!p?.online||p.hp<=0||p.vital.down||p.vital.deceased||inAnyVehicle(w,id)||ridingBicycle(w,id)||!nearVanHull(w,p,1.1)||!visible(w,p,van,false))return 'Подойдите к фургону'
 if(vanLocked(w))return 'Фургон заперт'
 if(Math.abs(van.speed??0)>.05)return 'Дождитесь остановки фургона'
 if(p.carry.cart)return 'Сначала оставьте тележку'
 if(seat!==1&&seat!==2||target!==undefined&&seat!==target)return 'Подойдите к соответствующей пассажирской двери'
 if(seatOccupant(w,seat))return 'Это место занято'
 return ''
}
export function boardPassenger(w:World,id:string,target?:1|2){
 if(passengerReason(w,id,target))return false
 const p=w.players[id],seat=vanDoorSeat(w,p) as 1|2
 clearVehicleBelt(w,id);(w.vanPassengers??=['',''])[seat-1]=id
 closeVehicleCargo(w);closeVanHood(w);Object.assign(p,position(w.sites[1]));p.aiming=false;p.motion.pace=0;p.motion.quiet=false
 seatChanged(w);return true
}
function vanSeatMoveReason(w:World,id:string,target:VanSeat,occupied=false){
 const p=w.players[id],seat=vanSeat(w,id)
 if(!w.geo||seat===undefined||!p?.online||p.hp<=0||p.vital.down||p.vital.deceased)return 'Сначала сядьте в фургон'
 if(seat===target)return 'Ваше место'
 if(!occupied&&seatOccupant(w,target))return 'Место занято'
 if(Math.abs(w.sites[1].speed??0)>.05)return 'Остановите фургон'
 const belt=beltExitReason(w,id);if(belt)return belt
 if(vanLocked(w))return 'Фургон заперт'
 if(target===0&&!driverReady(w))return 'Двигатель не готов к запуску'
 return ''
}
export function switchVanSeatReason(w:World,id:string,target:VanSeat){return vanSeatMoveReason(w,id,target)}
export function vanSeatSwapReason(w:World,a:string,from:VanSeat,b:string,to:VanSeat){
 if(!a||!b||a===b||!([0,1,2].includes(from)&&[0,1,2].includes(to))||seatOccupant(w,from)!==a||seatOccupant(w,to)!==b)return 'Места изменились'
 if(liftedVehicle(w)||towFollower(w,'van')||!Number.isFinite(w.sites[1].speed??0))return 'Смена места недоступна'
 return vanSeatMoveReason(w,a,to,true)||vanSeatMoveReason(w,b,from,true)
}
export function commitVanSeatSwap(w:World,a:string,from:VanSeat,b:string,to:VanSeat,expected:number){
 if(seatRevision(w)!==expected||vanSeatSwapReason(w,a,from,b,to))return false
 if(from===0||to===0){
  const next=from===0?b:a,old=from===0?a:b,target=from===0?to:from
  if(!takeDriver(w,next))return false
  w.vanPassengers![target-1]=old
 }else{w.vanPassengers![from-1]=b;w.vanPassengers![to-1]=a}
 for(const id of [a,b]){const p=w.players[id];Object.assign(p,position(w.sites[1]));p.aiming=false;p.motion.pace=0;p.motion.quiet=false}
 seatChanged(w);return true
}
/** One authoritative transition; stale tickets cannot take a newly occupied
 * seat. Starting from a passenger seat uses the same real battery/fuel path. */
export function switchVanSeat(w:World,id:string,target:VanSeat,expected:number){
 if(seatRevision(w)!==expected||switchVanSeatReason(w,id,target))return false
 const from=vanSeat(w,id)!
 if(target===0){if(!takeDriver(w,id))return false;w.vanPassengers![from-1]=''}
 else {
  if(from===0){parkVan(w);w.driver='';clearElectricalStall(w);clearOilStall(w);clearVanFeedStall(w)}
  else w.vanPassengers![from-1]=''
  ;(w.vanPassengers??=['',''])[target-1]=id
 }
 const p=w.players[id];p.aiming=false;p.motion.pace=0
 seatChanged(w);return true
}
function syncVanPassengers(w:World){
 const van=w.sites[1]
 for(const id of w.vanPassengers??[]){const p=w.players[id];if(id&&p?.online){Object.assign(p,position(van));p.motion.pace=0;p.aiming=false}}
}
function occupied(w:World,id:string,q:Position){
 const touches=(b:Position)=>(b.level??0)===(q.level??0)&&(b.track?.deck??0)===(q.track?.deck??0)&&Math.hypot(b.x-q.x,b.y-q.y)<.7
 return Object.entries(w.players).some(([key,p])=>key!==id&&p.online&&!p.vital.deceased&&!inAnyVehicle(w,key)&&touches(p))||w.mobs.some(touches)
}
export function vanExitPoint(w:World,id:string):Position|undefined{
 const van=w.sites[1],scene=sceneOf(w)
 if(!w.geo)return position(van) // archived geometry/old controller
 if(!scene)return
 const yaw=normalizeYaw(van.yaw),front={x:Math.cos(yaw),y:Math.sin(yaw)},side={x:-front.y,y:front.x}
 // Side doors first; front/back and diagonal clear spots are fallbacks
 // for narrow raised roads. All exits lie just outside the original hull.
 const l=vanPhysics.halfLength+.48,r=vanPhysics.halfWidth+.48
 const seat=vanSeat(w,id),prefer=vanSeatDoorOffset(seat??0),preferred:[number,number]=[prefer[0],prefer[1]*r]
 for(const [a,b] of [preferred,[prefer[0],-prefer[1]*r] as [number,number],[0,r],[0,-r],[-l*.5,r],[-l*.5,-r],[-l,0],[l,0],[l*.5,r],[l*.5,-r]]){
  const point:Position={x:van.x+front.x*a+side.x*b,y:van.y+front.y*a+side.y*b,level:van.level??0}
  const track=nextSurface(scene,w,van,point,false)
  if(track===null||(track?.deck??0)!==(van.track?.deck??0))continue
  point.track=track
  if(onMap(scene,point,.41)&&traversable(scene,w,van,point,'walk')&&!occupied(w,id,point)&&!(w.roadVehicles??[]).some(v=>roadHullContains(v,point)||roadDoorNear(v,point,.385)))return point
 }
}
/** Requested exit never crosses an obstacle or places the operator in
 * another body. Forced disconnect/restore parks and releases the seat even
 * if every side is blocked; the old centre position is the safe fallback,
 * not a teleport through geometry. */
export function leaveVan(w:World,id:string,forced=false){
 const seat=passengerSeat(w,id)
 if(w.driver!==id&&seat===undefined)return false
 if(!forced&&(beltExitReason(w,id)||seat!==undefined&&Math.abs(w.sites[1].speed??0)>.05))return false
 // A forced passenger release stops the vehicle as a safety fallback.
 parkVan(w)
 const p=w.players[id],point=vanExitPoint(w,id)
 if(!forced&&(!p||!point))return false
 if(p&&w.geo)Object.assign(p,point??position(w.sites[1]))
 clearVehicleBelt(w,id)
 if(seat!==undefined)w.vanPassengers![seat-1]=''
 else {w.driver='';clearElectricalStall(w);clearOilStall(w);clearVanFeedStall(w)}
 seatChanged(w);return true
}
