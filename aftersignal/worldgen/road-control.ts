import {bicycleBlocksHull,ridingBicycle} from './bicycle-state.ts'
import {followRescueTransport,validateRescueTransport} from '../community/fourth-bed.ts'
import {roadClassPrototype,roadWheelbase,usesGddVehicleClasses,usesGddRoadFuel,type RoadPrototype} from './road-prototypes.ts'
import {settleLegacyRoadFuel} from './road-vehicle-state.ts'
import {followStretcher,stretcherReady,validateStretchers} from '../survival/stretcher.ts'
import {advanceBodyMud,validBodyMud} from './vehicle-mud.ts'
import {conditions} from '../survival/conditions.ts'
import {recordRoadPreview,wantsRoadPreview} from '../network/road-driver-basis.ts'
import {recordConvoyDrive} from '../community/convoy.ts'
import {impactCargoRear} from '../inventory/cargo-damage.ts'
import {clearVehicleBelt,beltExitReason} from './vehicle-belts.ts'
import {solidOccupantLoss,vehicleOccupantLoss,impactOccupants} from './vehicle-occupant-impact.ts'
import {vehicleTraction,type GripTerrain} from './vehicle-traction.ts'
import {gddFuelUse,wholeGddFuel} from './vehicle-fuel.ts'
import {towFollower,towLeader,towSpeedCap} from './tow-state.ts'
import {beginTowMotion,towInput,otherCableBlocks} from './towing.ts'
import {initializeRoadHardware,wearFlatHardware} from './wheel-hardware.ts'
import {hardwareSpeedFactor,liftedVehicle} from './wheel-hardware-state.ts'
import {stressWornTyres,impactTyreCorners} from './tyre-pressure.ts'
import {initializeRoadShocks,roadPayload,payloadFuel,roughVehicleSurface,vehicleGroundSurface,suspensionHandling,accumulateShockTravel,impactShocks,flushShockWear,shockKey} from './vehicle-suspension.ts'
import {initializeRoadMufflers,exhaustRearImpact,impactRoadExhaust} from './vehicle-exhaust.ts'
import {fuelLineNoseImpact,validFuelLine} from './fuel-line.ts'
import {intakeTraction,intakeFuel} from './engine-air-spec.ts'
import {initializeRoadFans} from './road-cooling.ts'
import {feedReason} from './engine-feed-spec.ts'
import {notify} from '../inventory/actors.ts'
import {emit} from '../sound/events.ts'
import {initializeRoadHeadlights} from './road-headlights.ts'
import {initializeRoadRearGlass} from './road-rear-glass.ts'
import {initializeRoadFrontGlass} from './road-front-glass.ts'
import {roadDoorNear,roadDoorBlocksHull,validRoadDoorState,roadDoorPanel,roadDoor,panelHitsHull} from './road-door-geometry.ts'
import {closeRoadDoors} from '../inventory/road-door.ts'
import {initializeRoadLocks,closeRoadGlove,roadLockedPrompt} from '../inventory/road-lock.ts'
import {initializeRoadWindows} from './road-windows.ts'
import {impactRoadBody} from './road-body.ts'
import {initializeRoadOil,roadOilFailure,roadOilFactor} from './road-oil.ts'
import {initializeRoadCooling,roadCoolingFactor} from './road-cooling.ts'
import {initializeRoadBrakes,roadBrakeFactor,wearRoadBrakes,flushRoadBrakeWear} from './road-brakes.ts'
import {initializeRoadWheels,roadWheelFactor,accumulateRoadWheelWear,flushRoadWheelWear} from './road-wheels.ts'
import {closeRoadServicePanel} from '../inventory/road-service-panel.ts'
import {initializeRoadElectrical,initializeRoadFeed,initializeRoadIntake,roadIntakeDeficit,roadFeedFactor,roadFeedRead,roadStartupReason,drawRoadStartup,drawRoadFailedCrank} from './road-electrical.ts'
import {closeRoadCargo,roadCargoRear} from '../inventory/road-cargo.ts'
import {around,stream,byId} from './spatial.ts'
import type {Road} from './roads.ts'
import {visible,type World,type Point} from '../sim.ts'
import {contextId,type PrimaryTicket} from '../interiors/context.ts'
import {carObstruction,onMap,sceneOf,traversable,type Position,type Scene} from './scene.ts'
import {nextSurface,streetsOf} from './transport.ts'
import {canAdvance,type RegionStream} from './sync.ts'
import {advanceVan,normalizeYaw,validWheelAngle,validSideSpeed,vanFitsLane,vanPhysics,type VanPose} from './van-dynamics.ts'
import {inAnyVehicle} from './van-seats.ts'
import {hullOverlap,localVehiclePoint,nearRoadHull,roadBounds,roadCount,roadHullContains,roadRunning,roadSeat,roadVehicleLabel,roadVehicleNumber,roadVehicleLimit,sameDeck,roadPrototype,roadKinds,validRoadKind,roadSeats,roadSeatOccupant,roadSeatTaken,roadSeatCount,setRoadSeat,type RoadVehicle,type RoadVehicleKind} from './road-vehicle-state.ts'
const radius=(v:RoadVehicle)=>Math.hypot(roadBounds(v).halfLength,roadBounds(v).halfWidth)+.09
const position=(p:Position)=>({x:p.x,y:p.y,level:p.level??0,track:p.track?{...p.track}:undefined})
const at=(q:RoadVehicle,x:number,y:number):Position=>({x:q.x+Math.cos(q.yaw)*x-Math.sin(q.yaw)*y,y:q.y+Math.sin(q.yaw)*x+Math.cos(q.yaw)*y,level:q.level??0,track:q.track})
export function roadDoorPoint(v:RoadVehicle,seat:number){
 const spec=roadPrototype(v.kind).seats[seat];if(!spec)throw Error('Несуществующая дверь автомобиля')
 return at(v,spec.doorX,spec.side*(roadBounds(v).halfWidth+.52))
}
/** Match the actual nearest physical door, then the first free seat assigned
 * to that same door. Never use a window as a fake entry point or jump to
 * another door when the selected one is full. */
export function roadDoorCandidates(v:RoadVehicle,p:Position):number[]{
 if(!sameDeck(v,p))return []
 const q=localVehiclePoint(v,p),side=Math.abs(q.y),bounds=roadBounds(v)
 if(side<bounds.halfWidth*.86||side>bounds.halfWidth+1.1)return []
 const seats=roadPrototype(v.kind).seats;let best=Infinity,door:typeof seats[number]|undefined
 for(const seat of seats){const delta=q.x-seat.doorX;if(seat.side===(q.y>0?1:-1)&&delta>=-.63&&delta<=.67&&Math.abs(delta)<best){door=seat;best=Math.abs(delta)}}
 const selected=door
 return selected?seats.flatMap((s,n)=>s.doorX===selected.doorX&&s.side===selected.side?[n]:[]):[]
}
export function roadDoorSeat(v:RoadVehicle,p:Position):number|undefined{
 // A centre bench position is reached by moving inside through the actual
 // outer seat (Z), never by climbing through a seated passenger at E.
 const candidates=roadDoorCandidates(v,p).filter(n=>!roadPrototype(v.kind).seats[n].center)
 return candidates.find(n=>!roadSeatTaken(v,n))??candidates[0]
}
/** Game-density target, not a claim about a real city's vehicle count.
 * Count physical ground footprints rather than levels. Small rural maps
 * remain sparse; a real urban district may host up to eleven road vehicles
 * alongside its original campaign van. */
export function roadParkingTarget(scene:Scene){
 const buildings=new Set(scene.map.plans.filter(p=>p.level===0).map(p=>p.building)).size
 return Math.min(roadVehicleLimit-1,Math.ceil(Math.sqrt(buildings)*.75))
}
const parkingRoad=(r:Road)=>r.vehicle&&!r.bridge&&!r.tunnel&&!r.link&&!r.level&&r.width>=5&&!/motorway|trunk/.test(r.kind)&&Math.hypot(r.b.x-r.a.x,r.b.y-r.a.y)>=8
function parkingPose(r:Road,fraction:number,side:number,id:string,fuelMl:number,condition:number,kind:RoadVehicleKind='sedan'):RoadVehicle|undefined{
 const dx=r.b.x-r.a.x,dy=r.b.y-r.a.y,length=Math.hypot(dx,dy),u=length*fraction
 const model=roadPrototype(kind),bounds=model.bounds,end=bounds.halfLength+.80
 if(u<end||u>length-end||r.width<model.minRoadWidth)return
 const c=dx/length,s=dy/length,offset=(r.width/2-bounds.halfWidth-.19)*side
 return {id,kind,x:r.a.x+c*u-s*offset,y:r.a.y+s*u+c*offset,level:0,yaw:Math.atan2(dy,dx),speed:0,driver:'',passenger:'',...(model.seats.length>2?{rearPassengers:Array(model.seats.length-2).fill('')}:{}),revision:0,fuelMl,fuelRemainder:0,condition}
}
/** Only new worlds. A bounded, seeded pass selects actual valid road-edge
 * poses and side access near built places, not decorative off-map cars.
 * `requested` is an isolated developer stress-fixture target, never a
 * client request or a save migration; even that must pass real geometry. */
export function spawnRoadVehicles(w:World,scene:Scene,requested=roadParkingTarget(scene),kinds:readonly RoadVehicleKind[]=roadKinds){
 if(!kinds.length||!kinds.every(validRoadKind))throw Error('Неверный состав дорожных машин')
 if(!Number.isInteger(requested)||requested<0||requested>=roadVehicleLimit)throw Error('Неверная плотность дорожных машин')
 if(w.roadVehicles?.some(v=>roadCount(v)||v.speed))throw Error('Нельзя переставлять занятые автомобили')
 if(!requested)return
 const origin=scene.map.spawn[0]??w.sites[0],choices:{vehicle:RoadVehicle,score:number}[]=[],parked:RoadVehicle[]=[]
 const valid=(v:RoadVehicle)=>Math.hypot(v.x-w.sites[1].x,v.y-w.sites[1].y)>=10&&Math.hypot(v.x-origin.x,v.y-origin.y)>=9&&
  !bicycleBlocksHull(w,v,roadBounds(v))&&!parked.some(q=>Math.hypot(q.x-v.x,q.y-v.y)<22||hullOverlap(q,roadBounds(q),v,roadBounds(v)))&&
  carObstruction(scene,v,{x:Math.cos(v.yaw),y:Math.sin(v.yaw)},roadBounds(v).halfLength,roadBounds(v).halfWidth)===undefined&&
  roadPrototype(v.kind).seats.every((_,seat)=>{const p=roadDoorPoint(v,seat);return onMap(scene,p,.41)&&traversable(scene,w,v,p,'walk')})&&
  onMap(scene,roadCargoRear(v),.41)&&traversable(scene,w,v,roadCargoRear(v),'walk')&&
  [-1,1].some(sign=>(roadBounds(v).halfLength>2.65?[.35,.70,1.05,1.4,1.75,2.1]:[.35,.70,1.05]).every(m=>{const q={...at(v,m*sign,0),yaw:v.yaw};return carObstruction(scene,q,{x:Math.cos(v.yaw),y:Math.sin(v.yaw)},roadBounds(v).halfLength,roadBounds(v).halfWidth)===undefined&&!parked.some(a=>hullOverlap(a,roadBounds(a),q,roadBounds(v)))&&!hullOverlap(q,roadBounds(v),w.sites[1],vanPhysics)}))
 // Preserve the known useful nearest starter, when a real valid lane exists.
 for(const r of scene.roads.query(around(origin,110))){
  if(!parkingRoad(r))continue
  const dx=r.b.x-r.a.x,dy=r.b.y-r.a.y,length=Math.hypot(dx,dy),along=((origin.x-r.a.x)*dx+(origin.y-r.a.y)*dy)/(length*length)
  for(const fraction of [Math.min(.8,Math.max(.2,along)),.35,.65])for(const side of [-1,1]){
   const kind=kinds[0],v=parkingPose(r,fraction,side,'road/'+kind+'/1',Math.min(12000,roadPrototype(kind).tank),83,kind);if(!v)continue
   const score=Math.hypot(v.x-origin.x,v.y-origin.y)
   if(score<=100&&valid(v))choices.push({vehicle:v,score})
  }
 }
 choices.sort((a,b)=>a.score-b.score||a.vehicle.x-b.vehicle.x||a.vehicle.y-b.vehicle.y||a.vehicle.yaw-b.vehicle.yaw)
 if(choices[0])parked.push(choices[0].vehicle)
 // Each actual body is entitled to a bounded scan of compatible roads.
 // A long late truck must not lose all wider roads just because earlier
 // sedans passed them. Seeded ordering remains stable; role proximity is a
 // real OSM footprint preference only, never invented facilities/vehicles.
 const seed=scene.map.header.seed,roads=scene.map.roads.filter(parkingRoad).map(r=>({r,score:stream(seed,'road-parking',r.id)()}))
 roads.sort((a,b)=>a.score-b.score||byId(a.r,b.r))
 const nearRole=(r:Road,k:RoadVehicleKind)=>{
  const roles=k==='ambulance'?['hospital','clinic','pharmacy']:k==='boxtruck'||k==='flatbed'?['warehouse','industrial','garage','car_repair','hardware','factory']:undefined
  if(!roles)return 0
  const p={x:(r.a.x+r.b.x)/2,y:(r.a.y+r.b.y)/2}
  return scene.index.query(around(p,85)).some(b=>b.level===0&&(roles.includes(b.kind)||b.uses.some(u=>roles.includes(u.kind))))?0:1
 }
 // Quota is a per-district density budget. Try every selected model once
 // even if an earlier type has no legal position; never fake a fit or turn
 // a failed model into another colour of sedan. Old saved poses aren't run.
 const offset=parked.length
 for(let slot=offset;slot<requested;slot++){
  const kind=kinds[slot%kinds.length],model=roadPrototype(kind),n=slot+1,id='road/'+kind+'/'+n
  const eligible=roads.filter(({r})=>r.width>=model.minRoadWidth&&Math.hypot(r.b.x-r.a.x,r.b.y-r.a.y)>=2*(model.bounds.halfLength+.80))
   .map(({r,score})=>({r,score,role:nearRole(r,kind)})).sort((a,b)=>a.role-b.role||a.score-b.score||byId(a.r,b.r))
  let found=false
  outer:for(const {r} of eligible.slice(0,320)){
   const random=stream(seed,'road-pose',r.id),side=random()<.5?1:-1
   for(const fraction of [.25+random()*.12,.48+random()*.12,.70+random()*.12]){
    const stock=stream(seed,'road-stock',id)
    for(const sign of [side,-side]){
     const v=parkingPose(r,fraction,sign,id,n===1?12000:3000+Math.floor(stock()*15000),n===1?83:55+Math.floor(stock()*41),kind);if(!v)continue
     if(!scene.index.query(around(v,45)).some(b=>b.level===0)||!valid(v))continue
     parked.push(v);found=true;break outer
    }
   }
  }
  if(!found&&kinds.length===1)break
 }
 if(parked.length){w.roadVehicles=parked;if(w.store){initializeRoadElectrical(w);initializeRoadWheels(w);initializeRoadBrakes(w);initializeRoadCooling(w);initializeRoadOil(w);initializeRoadWindows(w);initializeRoadLocks(w);initializeRoadFrontGlass(w);initializeRoadRearGlass(w);initializeRoadHeadlights(w);initializeRoadFeed(w);initializeRoadFans(w);initializeRoadIntake(w);initializeRoadMufflers(w);initializeRoadShocks(w);initializeRoadHardware(w)}}
}
export function nearRoadVehicle(w:World,id:string){
 const p=w.players[id],seat=roadSeat(w,id);if(seat)return seat.vehicle
 if(!p||inAnyVehicle(w,id)||ridingBicycle(w,id))return
 return (w.roadVehicles??[]).filter(v=>(nearRoadHull(v,p)||roadDoorNear(v,p))&&visible(w,p,v,false)).sort((a,b)=>Math.hypot(a.x-p.x,a.y-p.y)-Math.hypot(b.x-p.x,b.y-p.y)||a.id.localeCompare(b.id))[0]
}
function boardingReason(w:World,id:string,v:RoadVehicle,seat:number|undefined){
 const p=w.players[id]
 if(!p?.online||p.hp<=0||p.vital.down||p.vital.deceased||p.vital.drag||p.wake||p.job||p.packing||p.reloading||p.clearJam||p.cycleWeapon||p.singleLoad||p.longReload||p.magPrep||p.push||p.swing||inAnyVehicle(w,id)||ridingBicycle(w,id))return 'Действие недоступно'
 if(towFollower(w,v.id))return 'Машина на буксире · отсоедините трос'
 if(v.locked)return 'Автомобиль заперт'
 if(liftedVehicle(w,v))return 'Машина на домкрате · завершите работу'
 if(p.carry.cart)return 'Сначала оставьте тележку'
 if(seat===undefined||roadDoorSeat(v,p)!==seat||!visible(w,p,v,false))return 'Подойдите к боковой двери нужного места'
 if(v.rearFolded&&seat>=2)return 'Задний ряд сложен · разложите через багажник'
 if(Math.abs(v.speed)>.05)return 'Дождитесь остановки машины'
 if(roadSeatTaken(v,seat))return v.kind==='ambulance'&&seat===1&&!roadSeatOccupant(v,2)?'Переднее место занято · пассажир может пересесть на среднее через Z':'Это место занято'
 return seat===0?roadDriverStartReason(w,v):''
}
function roadDriverStartReason(w:World,v:RoadVehicle){
 if(v.burned&&!v.condition)return 'Выгоревший кузов · двигатель не работает'
 if(!v.fuelMl)return 'Нет топлива'
 if(!v.condition)return 'Двигатель не работает'
 if(v.heatLocked)return 'Двигатель перегрет · дайте остыть'
 const oil=roadOilFailure(w,v);if(oil||v.oilLocked)return oil==='engine'?'Двигатель изношен · требуется обслуживание':'Низкий уровень масла · долейте масло'
 return roadStartupReason(w,v)
}
export const roadCrankToken=(v:unknown)=>typeof v==='string'&&v.startsWith('["road-crank",')
/** Explicit retry from the same real driver-door context as boarding.
 * Access/lock/fuel/battery/starter/other fault checks all precede draw. */
export function roadCrankPrompt(w:World,id:string):(PrimaryTicket&{run:()=>unknown})|undefined{
 const v=nearRoadVehicle(w,id),p=w.players[id],fault=v&&roadFeedRead(w,v).feedFault;if(!w.geo||!v||!p||!fault||v.serviceOpen)return
 const reason=feedReason(fault);if(boardingReason(w,id,v,0)!==reason)return
 const context=contextId('road-crank',v.id,v.revision,fault)
 return {context,label:'Попробовать завести · −2%',detail:reason+' · стартер прокрутится, заряд уйдёт',run:()=>{
  if(roadCrankPrompt(w,id)?.context!==context||!drawRoadFailedCrank(w,v))return false
  v.revision++;emit(w,{x:v.x,y:v.y,level:v.level,track:v.track,t:w.t,type:'motorStall',radius:12});notify(w,id,reason+' · потрачено 2% АКБ');return true
 }}
}
export function boardRoad(w:World,id:string,v:RoadVehicle,seat:number,revision:number){
 if(!w.roadVehicles?.includes(v)||v.revision!==revision||boardingReason(w,id,v,seat))return false
 if(!closeRoadDoors(w,v,id,true))return false
 if(seat===0){if(!drawRoadStartup(w,v))return false;delete v.electricalLocked;delete v.feedLocked;closeRoadCargo(w,v)}
 closeRoadGlove(w,v);closeRoadServicePanel(w,v);clearVehicleBelt(w,id);setRoadSeat(v,seat,id);if(seat===0)parkRoad(v)
 v.revision++;const p=w.players[id];Object.assign(p,position(v));p.aiming=false;p.motion.pace=0;p.motion.quiet=false
 return true
}
function releaseRoadDriver(w:World,v:RoadVehicle){
 delete v.electricalLocked;delete v.oilLocked;delete v.feedLocked;flushRoadWheelWear(w,v);flushRoadBrakeWear(w,v);if(w.store)flushShockWear(w.store,w.store.roadShocks?.[v.id],shockKey(v.id))
}
/** A genuine free place inside the same stopped cabin, never a remote
 * seat claim or a swap with an occupied rider. Exact source and target
 * identities and the shared vehicle revision are checked on commit. */
function roadSeatMoveReason(w:World,id:string,v:RoadVehicle,from:number,target:number,occupied=false){
 const p=w.players[id],n=roadSeatCount(v)
 if(!w.geo||!w.roadVehicles?.includes(v)||!Number.isInteger(from)||from<0||from>=n||roadSeatOccupant(v,from)!==id||!p?.online||p.hp<=0||p.vital.down||p.vital.deceased||p.vital.drag||p.vital.job||p.wake||p.job||p.packing||p.reloading||p.clearJam||p.cycleWeapon||p.singleLoad||p.longReload||p.magPrep||p.push||p.swing||p.carry.cart)return 'Смена места недоступна'
 if(!Number.isInteger(target)||target<0||target>=n||target>=2&&(!Array.isArray(v.rearPassengers)||v.rearPassengers.length!==n-2))return 'Несуществующее место'
 if(from===target)return 'Ваше место'
 if(v.rearFolded&&target>=2)return 'Задний ряд сложен · разложите через багажник'
 if(!occupied&&roadSeatTaken(v,target))return 'Место занято'
 if(!Number.isFinite(v.speed)||Math.abs(v.speed)>.05)return 'Дождитесь полной остановки'
 const belt=beltExitReason(w,id);if(belt)return belt
 if(v.locked)return 'Автомобиль заперт'
 if(towFollower(w,v.id))return 'Машина на буксире · отсоедините трос'
 if(liftedVehicle(w,v))return 'Машина на домкрате · завершите работу'
 return target===0?roadDriverStartReason(w,v):''
}
export function switchRoadSeatReason(w:World,id:string,v:RoadVehicle,from:number,target:number){return roadSeatMoveReason(w,id,v,from,target)}
export function roadSeatSwapReason(w:World,v:RoadVehicle,a:string,from:number,b:string,to:number){
 if(!a||!b||a===b||roadSeatOccupant(v,from)!==a||roadSeatOccupant(v,to)!==b)return 'Места изменились'
 return roadSeatMoveReason(w,a,v,from,to,true)||roadSeatMoveReason(w,b,v,to,from,true)
}
/** Both actual riders already consented to the same current revision. Never
 * clear the old driver before the real new driver's successful startup. */
export function commitRoadSeatSwap(w:World,v:RoadVehicle,a:string,from:number,b:string,to:number,expected:number){
 if(v.revision!==expected||roadSeatSwapReason(w,v,a,from,b,to))return false
 if(from===0||to===0){if(!drawRoadStartup(w,v))return false;releaseRoadDriver(w,v);closeRoadCargo(w,v)}
 parkRoad(v);setRoadSeat(v,from,b);setRoadSeat(v,to,a);v.revision++
 for(const id of [a,b]){const p=w.players[id];Object.assign(p,position(v));p.aiming=false;p.motion.pace=0;p.motion.quiet=false}
 return true
}
export function switchRoadSeat(w:World,id:string,v:RoadVehicle,from:number,target:number,expected:number){
 if(v.revision!==expected||switchRoadSeatReason(w,id,v,from,target))return false
 // All checks precede any physical debit/assignment. Gaining the only
 // driver seat uses the existing real ignition, not a free motor start.
 if(target===0){if(!drawRoadStartup(w,v))return false;delete v.electricalLocked;delete v.feedLocked;closeRoadCargo(w,v)}
 parkRoad(v);setRoadSeat(v,from,'');if(from===0)releaseRoadDriver(w,v);setRoadSeat(v,target,id);v.revision++
 const p=w.players[id];Object.assign(p,position(v));p.aiming=false;p.motion.pace=0;p.motion.quiet=false
 return true
}
function outsideClear(w:World,id:string,v:RoadVehicle,q:Position){
 if((w.roadVehicles??[]).some(a=>roadHullContains(a,q,.32)||roadDoorNear(a,q,.385)))return false
 if(hullOverlap({...q,yaw:0},{halfLength:.35,halfWidth:.35},w.sites[1],vanPhysics))return false
 const touching=(a:Position)=>sameDeck(a,q)&&Math.hypot(a.x-q.x,a.y-q.y)<.7
 return !Object.entries(w.players).some(([key,p])=>id!==key&&p.online&&!p.vital.deceased&&!inAnyVehicle(w,key)&&touching(p))&&!w.mobs.some(touching)
}
export function roadExitPoint(w:World,id:string,forced=false){
 const scene=sceneOf(w),seat=roadSeat(w,id);if(!scene||!seat)return
 const v=seat.vehicle,bounds=roadBounds(v),seats=roadPrototype(v.kind).seats,spec=seats[seat.seat],side=spec.side,d=bounds.halfWidth+.52
 // Exit through actual registered doors, own first; never through a
 // trunk, nose or decorative window, with genuine swept outdoor clearance.
 // Only voluntary centre-seat exit requires a vacant outer seat on that
 // side. Forced lifecycle cleanup retains the existing physically clear
 // exterior placement and never displaces a different occupant.
 const actual=spec.center&&!forced?[seats[1],seats[0]].filter(s=>!roadSeatOccupant(v,seats.indexOf(s))):[spec,...seats.filter(s=>s!==spec).sort((a,b)=>Number(b.side===side)-Number(a.side===side)||Math.abs(a.doorX-spec.doorX)-Math.abs(b.doorX-spec.doorX))],doors=[...new Map(actual.map(s=>[s.doorX+'/'+s.side,s])).values()]
 const candidates=doors.flatMap(s=>[0,.45,.90].map(extra=>[s.doorX,s.side*(d+extra)]))
 return findRoadExitPoint(w,scene,id,v,candidates)
}
function findRoadExitPoint(w:World,scene:Scene,id:string,v:RoadVehicle,candidates:readonly (readonly number[])[]){
 for(const [x,y] of candidates){
  const q=at(v,x,y),track=nextSurface(scene,w,v,q)
  if(track===null||(track?.deck??0)!==(v.track?.deck??0))continue
  q.track=track
  if(onMap(scene,q,.41)&&traversable(scene,w,v,q,'walk')&&outsideClear(w,id,v,q))return q
 }
}
/** Same existing native exit capsule and physical rear slider only; no
 * player is ignored in the clear destination check, no nose/roof fallback. */
export function rescueRearExitPoint(w:World,v:RoadVehicle,seat:number){
 const scene=sceneOf(w),spec=roadPrototype(v.kind).seats[seat]
 if(!scene||v.kind!=='minibus'||v.track||v.level!==0||seat<2||!spec||spec.side!==-1)return
 return findRoadExitPoint(w,scene,'',v,[0,.45,.90].map(extra=>[spec.doorX,spec.side*(roadBounds(v).halfWidth+.52+extra)]))
}
export function parkRoad(v:RoadVehicle){v.speed=0;delete v.wheelAngle;delete v.sideSpeed}
export function leaveRoad(w:World,id:string,forced=false){
 const seat=roadSeat(w,id);if(!seat)return false
 const v=seat.vehicle;if(!forced&&(Math.abs(v.speed)>.05||beltExitReason(w,id)))return false
 const p=w.players[id],q=roadExitPoint(w,id,forced);if(!forced&&(!q||!p))return false
 parkRoad(v);if(p)Object.assign(p,q??position(v));clearVehicleBelt(w,id);setRoadSeat(v,seat.seat,'');if(seat.seat===0)releaseRoadDriver(w,v);v.revision++
 return true
}
export function roadInteraction(w:World,id:string):(PrimaryTicket&{run:()=>unknown})|undefined{
 const seat=roadSeat(w,id),v=seat?.vehicle??nearRoadVehicle(w,id),p=w.players[id]
 if(!v||!p)return
 if(seat){const rolling=Math.abs(v.speed)>.05,belt=beltExitReason(w,id),exit=rolling||belt?undefined:roadExitPoint(w,id),reason=belt??(rolling?'Дождитесь полной остановки':exit?undefined:v.kind==='ambulance'&&seat.seat===2&&v.driver&&v.passenger?'Освободите одно переднее боковое место · среднее место':'Нет свободного прохода');return {context:contextId('road-exit',v.id,v.revision,seat.seat,reason),label:reason??(v.kind==='sedan'?'Выйти из седана '+roadVehicleNumber(v):'Выйти · '+roadVehicleLabel(v)),reason,run:()=>leaveRoad(w,id)}}
 const locked=!towFollower(w,v.id)&&roadLockedPrompt(w,id,v);if(locked)return locked
 const target=roadDoorSeat(v,p),reason=boardingReason(w,id,v,target),rev=v.revision
 return {context:contextId('road-board',v.id,rev,target,reason),label:reason||((target===0?'Сесть за руль · ':'Сесть пассажиром · ')+roadVehicleLabel(v).toLocaleLowerCase('ru')+(target!==undefined&&target>1?' · место '+(target+1):'')),reason:reason||undefined,run:()=>target!==undefined&&boardRoad(w,id,v,target,rev)}
}
export function roadBlocksVan(w:World,pose:VanPose,exclude?:string){return !!w.roadVehicles?.some(v=>v.id!==exclude&&(hullOverlap(pose,vanPhysics,v,roadBounds(v))||roadDoorBlocksHull(v,pose,vanPhysics)))}
/** Exactly one actual engine-tick fuel debit after native movement. Keep
 * the old extra/training arithmetic byte-for-byte, including idle plus
 * travel and fractional rounding. Nothing new is stored or broadcast. */
function burnRoadFuel(w:World,v:RoadVehicle,model:RoadPrototype,meters:number,load:number,air:number,terrain:GripTerrain|undefined,hz:number){
 const remainder=v.fuelRemainder??0,idle=model.idleMl/hz,travel=meters*model.travelMl*payloadFuel(load),gdd=usesGddRoadFuel(w,v.kind)
 const mapped=gdd?gddFuelUse(meters,model.travelMl,load,terrain,hz):0,use=gdd?remainder+(air?mapped*intakeFuel(air):mapped):air?remainder+(idle+travel)*intakeFuel(air):remainder+idle+travel
 const amount=gdd?wholeGddFuel(use):Math.floor(use)
 v.fuelRemainder=gdd?Math.max(0,use-amount):use-amount;v.fuelMl=Math.max(0,v.fuelMl-amount);settleLegacyRoadFuel(v)
 if(!v.fuelMl||!v.condition){parkRoad(v);if(!v.fuelMl)v.fuelRemainder=0}
}
function parkedTowFuel(w:World,v:RoadVehicle,hz:number){if(usesGddRoadFuel(w,v.kind)&&roadRunning(v))burnRoadFuel(w,v,roadClassPrototype(w,v.kind),0,0,roadIntakeDeficit(w,v),undefined,hz)}
/** Reuse the fixed swept directional integrator; independent geometry,
 * finite tank, condition and seat ownership. No campaign ledger mutation. */
export function driveRoad(w:World,id:string,v:RoadVehicle,d:Point&{resist?:boolean},tiles:RegionStream|undefined,hz:number){
 const scene=sceneOf(w),p=w.players[id];if(!scene||!p||v.driver!==id)return
 if(!roadRunning(v)||liftedVehicle(w,v)||towFollower(w,v.id)||!stretcherReady(w,v)){parkRoad(v);return}
 const tow=beginTowMotion(w,v.id,id,tiles,hz);if(towLeader(w,v.id)&&!tow){parkRoad(v);parkedTowFuel(w,v,hz);notify(w,id,'Буксируемая машина недоступна · остановка');return}if(tow&&!tow.ready){parkRoad(v);tow.finish(0);parkedTowFuel(w,v,hz);return}
 const model=roadClassPrototype(w,v.kind),bounds=model.bounds,reach=radius(v),start=position(v),air=roadIntakeDeficit(w,v),load=roadPayload(w,v),shocks=w.store?.roadShocks?.[v.id],rough=roughVehicleSurface(scene,v),traction=vehicleTraction(w,scene,v,v.kind),handling=suspensionHandling(load,shocks?.min??100,rough);let impact=0,occupantLoss=0,frontSolid=false,rearSolid=false,tyreImpact:VanPose|undefined
 const limit=model.speed*Math.max(.28,v.condition/100)*roadWheelFactor(w,v)*hardwareSpeedFactor(w,v)*roadCoolingFactor(w,v)*roadOilFactor(w,v)*roadFeedFactor(w,v)*intakeTraction(air)*traction.speed
 // The existing exact coefficients are reused for a short own-driver
 // display basis only where the actual native sweep is ordinary ground.
 const preview=wantsRoadPreview(w,id)&&!tow&&!v.track&&(!w.store?.tows||!Object.keys(w.store.tows).length)
 const surface=preview?vehicleGroundSurface(scene,v):undefined,brake=roadBrakeFactor(w,v)
 let blocked=false,tracked=false
 const stop=()=>{blocked=true;return undefined}
 const wheelbase=usesGddVehicleClasses(w)&&!tow&&!v.track?roadWheelbase(v.kind):undefined
 const next=advanceVan(v,towInput(d,v.yaw,!!tow),(from,to)=>{
  if(tiles&&!canAdvance(tiles,to,reach))return stop()
  const track=nextSurface(scene,w,from,to,true,bounds.halfWidth);if(track===null)return stop()
  if(track){tracked=true;const lane=streetsOf(scene).byLane.get(track.lane);if(!lane||!onMap(scene,to,reach)||!vanFitsLane(to,lane,model.physics))return stop()}
  else {const blocked=carObstruction(scene,to,{x:Math.cos(to.yaw),y:Math.sin(to.yaw)},roadBounds(v).halfLength,roadBounds(v).halfWidth);if(blocked){if(blocked==='solid'){tyreImpact=to;impact=to.speed;frontSolid=fuelLineNoseImpact(scene,to,bounds);rearSolid=exhaustRearImpact(scene,to,bounds);if(Math.abs(to.speed)>6)occupantLoss=solidOccupantLoss(scene,from,to,bounds)}return stop()}}
  const checked={...to,track};if(bicycleBlocksHull(w,checked,bounds))return stop();if((tow?.follow.id!=='van'&&hullOverlap(checked,bounds,w.sites[1],vanPhysics))||(w.roadVehicles??[]).some(q=>q!==v&&q.id!==tow?.follow.id&&(hullOverlap(checked,bounds,q,roadBounds(q))||roadDoorBlocksHull(q,checked,bounds)))){impact=to.speed;if(Math.abs(to.speed)>6)occupantLoss=vehicleOccupantLoss(w,v.id,from,checked,bounds,tow?.follow.id);return stop()}
  if(otherCableBlocks(w,v.id,checked,bounds)||tow&&!tow.step(from,checked))return stop()
  return {level:from.level??0,track}
 },tow?Math.min(limit,towSpeedCap):limit,hz,brake,energy=>wearRoadBrakes(w,v,energy),model.physics,handling,traction,!!d.resist,v.kind==='sedan',false,wheelbase,wheelbase!==undefined)
 Object.assign(v,next);if(wheelbase===undefined||v.track){delete v.wheelAngle;delete v.sideSpeed}recordConvoyDrive(w,v,start,!!tow);if(tow)tow.finish(v.speed);Object.assign(p,position(v));if(v.stretcher)followStretcher(w,v);if(v.rescueSeat!==undefined)followRescueTransport(w,v)
 for(let seat=1;seat<model.seats.length;seat++){const rider=roadSeatOccupant(v,seat);if(rider&&w.players[rider]?.online){const q=w.players[rider];Object.assign(q,position(v));q.motion.pace=0;q.aiming=false}}
 if(Math.abs(impact)>=3){impactRoadBody(w,v,impact,frontSolid);impactRoadExhaust(w,v,impact,rearSolid);impactCargoRear(w,v,impact,rearSolid);impactShocks(w,shocks,shockKey(v.id),impact,frontSolid,rearSolid);impactTyreCorners(w,scene,tyreImpact,v)}
 if(occupantLoss>6)impactOccupants(w,v,occupantLoss)
 const meters=Math.hypot(v.x-start.x,v.y-start.y);if(meters>0&&!tow&&start.level===0&&!start.track&&v.level===0&&!v.track)advanceBodyMud(v,meters,traction,conditions(w),true);accumulateRoadWheelWear(w,v,meters);accumulateShockTravel(w,v,shocks,shockKey(v.id),meters,rough,load,id);stressWornTyres(w,scene,v,meters,v);wearFlatHardware(w,v,meters,v)
 burnRoadFuel(w,v,model,meters,load,air,traction.terrain,hz)
 if(preview&&!blocked&&!tracked&&!v.track&&roadRunning(v))recordRoadPreview(w,id,v,limit,brake,handling,traction,surface)
}
/** The save contains plain per-ID data. Legacy worlds have no array and
 * keep the original van only. A restart releases all operators and parks. */
export function restoreRoadVehicles(w:World,scene?:Scene){
 if(w.roadVehicles===undefined){validateStretchers(w);validateRescueTransport(w);return}
 if(!scene||!Array.isArray(w.roadVehicles)||w.roadVehicles.length>roadVehicleLimit)throw Error('Повреждены дорожные машины')
 const ids=new Set<string>(),actors=new Set<string>(),checked:RoadVehicle[]=[],legacySedans=new Set<string>(),legacyAmbulances=new Set<string>(),mappedClasses=usesGddVehicleClasses(w),oldClasses=mappedClasses&&w.store?.vehicleClassVersion===undefined
 for(const v of w.roadVehicles){
  if(!validRoadKind(v.kind)||v.rearFolded!==undefined&&(v.rearFolded!==true||v.kind!=='wagon')||v.locked!==undefined&&v.locked!==true||v.gloveOpen!==undefined&&v.gloveOpen!==true||v.cargoOpen!==undefined&&v.cargoOpen!==true||v.serviceOpen!==undefined&&v.serviceOpen!==true)throw Error('Неизвестный тип автомобиля '+v.kind)
  const model=roadClassPrototype(w,v.kind),bounds=model.bounds,rear=model.seats.length-2,oldTank=roadPrototype(v.kind,true).tank
  // Strict old one-time tank migration. Only the exact former SUV 70L
  // may retain real surplus above its new 65L; no new refill above cap.
  const surplus=v.fuelMl>model.tank,permittedSurplus=surplus&&mappedClasses&&v.kind==='suv'&&v.fuelMl<=oldTank
  if(oldClasses){if(v.legacyFuelOverflow!==undefined||v.fuelMl>oldTank)throw Error('Повреждён прежний бак '+v.id);if(permittedSurplus)v.legacyFuelOverflow=true}
  else if(v.legacyFuelOverflow!==undefined&&(v.legacyFuelOverflow!==true||!permittedSurplus)||surplus&&!v.legacyFuelOverflow)throw Error('Повреждён бак '+v.id)
  // Only the former exact two-seat sedan shape is an additive migration.
  // An existing rear array (including malformed arrays) must validate normally.
  if(v.kind==='sedan'){
   if(v.rearPassengers===undefined){
    if(v.openDoors!==undefined&&(!Array.isArray(v.openDoors)||v.openDoors.some(slot=>slot!==0&&slot!==1)))throw Error('Повреждены старые боковые двери '+v.id)
    v.rearPassengers=['',''];legacySedans.add(v.id)
   }else if(!w.store?.roadWindows?.[v.id])throw Error('Потеряны пассажирские стёкла четырёхместного седана '+v.id)
  }
  // Former two-seat ambulance already had precisely the same two side
  // panes/doors. Its third empty centre seat requires no physical parts.
  if(v.kind==='ambulance'){
   if(v.rearPassengers===undefined){
    if(w.store?.roadWindows!==undefined&&!w.store.roadWindows[v.id])throw Error('Потеряны пассажирские стёкла скорой '+v.id)
    v.rearPassengers=[''];legacyAmbulances.add(v.id)
   }else if(!w.store?.roadWindows?.[v.id])throw Error('Потеряны пассажирские стёкла трёхместной скорой '+v.id)
  }
  if(typeof v.id!=='string'||!new RegExp('^road/'+v.kind+'/[1-9][0-9]?$').test(v.id)||ids.has(v.id)||![v.x,v.y,v.yaw,v.speed,v.condition,v.fuelMl,v.revision].every(Number.isFinite)||!onMap(scene,v,radius(v))||v.level!==0||!Number.isSafeInteger(v.revision)||v.revision<0||!Number.isInteger(v.condition)||v.condition<0||v.condition>100||!Number.isInteger(v.fuelMl)||v.fuelMl<0||v.fuelMl>model.tank&&!permittedSurplus||v.fuelRemainder!==undefined&&(!Number.isFinite(v.fuelRemainder)||v.fuelRemainder<0||v.fuelRemainder>=1)||v.feedLocked!==undefined&&v.feedLocked!==true||v.electricalLocked!==undefined&&v.electricalLocked!==true||v.heatLocked!==undefined&&v.heatLocked!==true||v.oilLocked!==undefined&&v.oilLocked!==true||typeof v.driver!=='string'||typeof v.passenger!=='string'||rear>0&&(!Array.isArray(v.rearPassengers)||v.rearPassengers.length!==rear||!v.rearPassengers.every(id=>typeof id==='string'))||rear===0&&v.rearPassengers!==undefined)throw Error('Повреждён транспорт '+v.id)
  if(v.rearFolded&&v.rearPassengers?.some(Boolean))throw Error('Пассажиры в сложенном ряду '+v.id)
  if(!validFuelLine(v.fuelLine))throw Error('Некорректная топливная линия '+v.id)
  if(v.burned!==undefined&&(v.burned!==true||!mappedClasses))throw Error('Некорректный след пожара '+v.id)
  if(!validBodyMud(v.bodyMud))throw Error('Некорректная грязь кузова '+v.id)
  if(v.wheelAngle!==undefined&&(!mappedClasses||!validWheelAngle(v.wheelAngle)))throw Error('Некорректный угол колёс '+v.id)
  if(v.sideSpeed!==undefined&&(!mappedClasses||!validWheelAngle(v.wheelAngle)||!validSideSpeed(v.sideSpeed,v.speed)))throw Error('Некорректная боковая скорость '+v.id)
  if(w.store&&liftedVehicle(w,v)&&(roadCount(v)||Math.abs(v.speed)>.05))throw Error('Автомобиль на домкрате не может двигаться '+v.id)
  if(!validRoadDoorState(v))throw Error('Повреждены боковые двери '+v.id)
  if(towFollower(w,v.id)&&roadCount(v))throw Error('Пассажиры в буксируемой машине '+v.id)
  if(v.locked&&(roadCount(v)||Math.abs(v.speed)>.05&&!towFollower(w,v.id)||v.serviceOpen||v.gloveOpen||v.cargoOpen&&model.cargo.bedEnd===undefined))throw Error('Повреждён запертый автомобиль '+v.id)
  if(v.gloveOpen&&(roadCount(v)||Math.abs(v.speed)>.05))throw Error('Повреждён открытый бардачок '+v.id)
  if(v.serviceOpen&&(roadCount(v)||Math.abs(v.speed)>.05))throw Error('Повреждён открытый сервисный лючок '+v.id)
  if(v.track){const lane=streetsOf(scene).byLane.get(v.track.lane);if(!lane||!Number.isFinite(v.track.deck)||!vanFitsLane(v,lane,model.physics))throw Error('Повреждён уровень автомобиля')}
  else if(carObstruction(scene,v,{x:Math.cos(v.yaw),y:Math.sin(v.yaw)},roadBounds(v).halfLength,roadBounds(v).halfWidth))throw Error('Автомобиль внутри препятствия')
  if(hullOverlap(v,bounds,w.sites[1],vanPhysics)||checked.some(a=>hullOverlap(v,bounds,a,roadBounds(a))))throw Error('Перекрываются сохранённые автомобили')
  checked.push(v);ids.add(v.id);if(v.yaw< -Math.PI||v.yaw>Math.PI)v.yaw=normalizeYaw(v.yaw);parkRoad(v);delete v.feedLocked;delete v.electricalLocked;delete v.electrical;delete v.wheelLooks;delete v.brakeWeak;delete v.cooling;delete v.oil;delete v.windows;delete v.frontGlass;delete v.rearGlass;delete v.headlights;delete v.exhaustNoise;delete v.payloadPct;delete v.shockWeak;delete v.tyrePressureLow;delete v.cargoRevision;delete v.rearFoldBlock;delete v.bodyMudBand
  for(const id of roadSeats(v))if(id){if(!Object.hasOwn(w.players,id)||actors.has(id)||w.driver===id||w.vanPassengers?.includes(id))throw Error('Повреждены места автомобиля');actors.add(id)}
 }
 // Only explicitly saved open leaves need validation. Static geometry and
 // other parked hulls must still admit the actual final thin panel.
 for(const v of checked)for(const slot of v.openDoors??[]){const s=roadDoorPanel(v,roadDoor(v.kind,slot)!);if(!onMap(scene,s.a,.11)||!onMap(scene,s.b,.11)||!traversable(scene,w,s.a,s.b,'walk')||panelHitsHull(s,w.sites[1],vanPhysics)||checked.some(a=>a!==v&&panelHitsHull(s,a,roadBounds(a))))throw Error('Сохранённая дверь внутри препятствия '+v.id)}
 // Reject an impossible saved rear restraint in a genuinely former
 // two-seat car before releasing actors or clearing their saved belt work.
 const folded=new Set(checked.filter(v=>v.rearFolded).map(v=>v.id))
 if(legacySedans.size||legacyAmbulances.size||folded.size)for(const p of Object.values(w.players))for(const b of [p.vehicleBelt,p.vehicleBeltWork])if(b&&(legacySedans.has(b.vehicle)||legacyAmbulances.has(b.vehicle)||folded.has(b.vehicle))&&b.seat!==0&&b.seat!==1)throw Error('Повреждены недоступные места автомобиля '+b.vehicle)
 validateStretchers(w);validateRescueTransport(w)
 for(const id of actors)leaveRoad(w,id,true)
 return legacySedans
}
