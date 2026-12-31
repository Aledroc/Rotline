import {around} from './spatial.ts'
import {visible,type World,type Point} from '../sim.ts'
import {contextId,type PrimaryTicket} from '../interiors/context.ts'
import {carObstruction,onMap,sceneOf,traversable,type Position,type Scene} from './scene.ts'
import {nextSurface,streetsOf} from './transport.ts'
import {canAdvance,type RegionStream} from './sync.ts'
import {advanceVan,normalizeYaw,vanFitsLane,vanPhysics,type VanPose} from './van-dynamics.ts'
import {inAnyVehicle} from './van-seats.ts'
import {hullOverlap,localVehiclePoint,nearRoadHull,roadCount,roadHullContains,roadRunning,roadSeat,roadVehicleLimit,sameDeck,sedanBounds,sedanMaxSpeed,sedanPhysics,sedanTank,type RoadVehicle} from './road-vehicle-state.ts'
const radius=Math.hypot(sedanBounds.halfLength,sedanBounds.halfWidth)+.09
const position=(p:Position)=>({x:p.x,y:p.y,level:p.level??0,track:p.track?{...p.track}:undefined})
const at=(q:RoadVehicle,x:number,y:number):Position=>({x:q.x+Math.cos(q.yaw)*x-Math.sin(q.yaw)*y,y:q.y+Math.sin(q.yaw)*x+Math.cos(q.yaw)*y,level:q.level??0,track:q.track})
export const roadDoorPoint=(v:RoadVehicle,seat:0|1)=>at(v,.38,(seat===0?1:-1)*(sedanBounds.halfWidth+.52))
export function roadDoorSeat(v:RoadVehicle,p:Position):0|1|undefined{
 if(!sameDeck(v,p))return
 const q=localVehiclePoint(v,p),side=Math.abs(q.y)
 if(q.x>=-.25&&q.x<=1.05&&side>=sedanBounds.halfWidth*.86&&side<=sedanBounds.halfWidth+1.1)return q.y>0?0:1
}
/** Only new geographic worlds get a parked native sedan on an actual road.
 * No spawned vehicle on empty/water land and no retroactive save injection. */
export function spawnRoadVehicles(w:World,scene:Scene){
 const origin=scene.map.spawn[0]??w.sites[0],choices:{vehicle:RoadVehicle,score:number}[]=[]
 for(const r of scene.roads.query(around(origin,110))){
  const dx=r.b.x-r.a.x,dy=r.b.y-r.a.y,length=Math.hypot(dx,dy)
  if(!r.vehicle||r.bridge||r.tunnel||r.link||r.level||r.width<5||length<8||r.kind.includes('motorway'))continue
  const c=dx/length,s=dy/length,yaw=Math.atan2(dy,dx),along=((origin.x-r.a.x)*c+(origin.y-r.a.y)*s)/length
  for(const fraction of [Math.min(.8,Math.max(.2,along)),.35,.65])for(const side of [-1,1]){
   const u=length*fraction;if(u<3||u>length-3)continue
   const offset=(r.width/2-sedanBounds.halfWidth-.19)*side
   const vehicle:RoadVehicle={id:'road/sedan/1',kind:'sedan',x:r.a.x+c*u-s*offset,y:r.a.y+s*u+c*offset,level:0,yaw,speed:0,driver:'',passenger:'',revision:0,fuelMl:12000,fuelRemainder:0,condition:83}
   const score=Math.hypot(vehicle.x-origin.x,vehicle.y-origin.y)
   if(score<9||score>100||Math.hypot(vehicle.x-w.sites[1].x,vehicle.y-w.sites[1].y)<10||carObstruction(scene,vehicle,{x:c,y:s},sedanBounds.halfLength,sedanBounds.halfWidth))continue
   if(!([0,1] as const).every(seat=>{const q=roadDoorPoint(vehicle,seat);return onMap(scene,q,.41)&&traversable(scene,w,vehicle,q,'walk')}))continue
   choices.push({vehicle,score})
  }
 }
 choices.sort((a,b)=>a.score-b.score||a.vehicle.x-b.vehicle.x||a.vehicle.y-b.vehicle.y)
 if(choices[0])w.roadVehicles=[choices[0].vehicle]
}
export function nearRoadVehicle(w:World,id:string){
 const p=w.players[id],seat=roadSeat(w,id);if(seat)return seat.vehicle
 if(!p||inAnyVehicle(w,id))return
 return (w.roadVehicles??[]).filter(v=>nearRoadHull(v,p)&&visible(w,p,v,false)).sort((a,b)=>Math.hypot(a.x-p.x,a.y-p.y)-Math.hypot(b.x-p.x,b.y-p.y)||a.id.localeCompare(b.id))[0]
}
function boardingReason(w:World,id:string,v:RoadVehicle,seat:0|1|undefined){
 const p=w.players[id]
 if(!p?.online||p.hp<=0||p.vital.down||p.vital.deceased||p.vital.drag||p.wake||p.job||p.packing||p.reloading||p.clearJam||p.cycleWeapon||p.singleLoad||p.longReload||p.magPrep||p.push||p.swing||inAnyVehicle(w,id))return 'Действие недоступно'
 if(p.carry.cart)return 'Сначала оставьте тележку'
 if(seat===undefined||roadDoorSeat(v,p)!==seat||!visible(w,p,v,false))return 'Подойдите к передней боковой двери'
 if(Math.abs(v.speed)>.05)return 'Дождитесь остановки машины'
 if(seat===0?v.driver:v.passenger)return 'Это место занято'
 if(seat===0&&!v.fuelMl)return 'Нет топлива'
 if(seat===0&&!v.condition)return 'Двигатель не работает'
 return ''
}
export function boardRoad(w:World,id:string,v:RoadVehicle,seat:0|1,revision:number){
 if(!w.roadVehicles?.includes(v)||v.revision!==revision||boardingReason(w,id,v,seat))return false
 if(seat===0){v.driver=id;v.speed=0}else v.passenger=id
 v.revision++;const p=w.players[id];Object.assign(p,position(v));p.aiming=false;p.motion.pace=0;p.motion.quiet=false
 return true
}
function outsideClear(w:World,id:string,v:RoadVehicle,q:Position){
 if((w.roadVehicles??[]).some(a=>roadHullContains(a,q,.32)))return false
 if(hullOverlap({...q,yaw:0},{halfLength:.35,halfWidth:.35},w.sites[1],vanPhysics))return false
 const touching=(a:Position)=>sameDeck(a,q)&&Math.hypot(a.x-q.x,a.y-q.y)<.7
 return !Object.entries(w.players).some(([key,p])=>id!==key&&p.online&&!p.vital.deceased&&!inAnyVehicle(w,key)&&touching(p))&&!w.mobs.some(touching)
}
export function roadExitPoint(w:World,id:string){
 const scene=sceneOf(w),seat=roadSeat(w,id);if(!scene||!seat)return
 const v=seat.vehicle,side=seat.seat===0?1:-1,d=sedanBounds.halfWidth+.52,l=sedanBounds.halfLength+.52
 for(const [x,y] of [[.38,d*side],[.38,-d*side],[-.65,d*side],[-.65,-d*side],[l,0],[-l,0]]){
  const q=at(v,x,y),track=nextSurface(scene,w,v,q)
  if(track===null||(track?.deck??0)!==(v.track?.deck??0))continue
  q.track=track
  if(onMap(scene,q,.41)&&traversable(scene,w,v,q,'walk')&&outsideClear(w,id,v,q))return q
 }
}
export function parkRoad(v:RoadVehicle){v.speed=0}
export function leaveRoad(w:World,id:string,forced=false){
 const seat=roadSeat(w,id);if(!seat)return false
 const v=seat.vehicle;if(!forced&&Math.abs(v.speed)>.05)return false
 const p=w.players[id],q=roadExitPoint(w,id);if(!forced&&(!q||!p))return false
 parkRoad(v);if(p)Object.assign(p,q??position(v));if(seat.seat===0)v.driver='';else v.passenger='';v.revision++
 return true
}
export function roadInteraction(w:World,id:string):(PrimaryTicket&{run:()=>unknown})|undefined{
 const seat=roadSeat(w,id),v=seat?.vehicle??nearRoadVehicle(w,id),p=w.players[id]
 if(!v||!p)return
 if(seat){const rolling=Math.abs(v.speed)>.05,exit=rolling?undefined:roadExitPoint(w,id),reason=rolling?'Дождитесь полной остановки':exit?undefined:'Нет свободного прохода';return {context:contextId('road-exit',v.id,v.revision,seat.seat,reason),label:reason??'Выйти из седана',reason,run:()=>leaveRoad(w,id)}}
 const target=roadDoorSeat(v,p),reason=boardingReason(w,id,v,target),rev=v.revision
 return {context:contextId('road-board',v.id,rev,target,reason),label:reason||(target===0?'Сесть за руль · седан':'Сесть пассажиром · седан'),reason:reason||undefined,run:()=>target!==undefined&&boardRoad(w,id,v,target,rev)}
}
export function roadBlocksVan(w:World,pose:VanPose){return !!w.roadVehicles?.some(v=>hullOverlap(pose,vanPhysics,v,sedanBounds))}
/** Reuse the fixed swept directional integrator; independent geometry,
 * finite tank, condition and seat ownership. No campaign ledger mutation. */
export function driveRoad(w:World,id:string,v:RoadVehicle,d:Point,tiles:RegionStream|undefined,hz:number){
 const scene=sceneOf(w),p=w.players[id];if(!scene||!p||v.driver!==id)return
 if(!roadRunning(v)){parkRoad(v);return}
 const start={x:v.x,y:v.y};let impact=0
 const next=advanceVan(v,d,(from,to)=>{
  if(tiles&&!canAdvance(tiles,to,radius))return
  const track=nextSurface(scene,w,from,to,true,sedanBounds.halfWidth);if(track===null)return
  if(track){const lane=streetsOf(scene).byLane.get(track.lane);if(!lane||!onMap(scene,to,radius)||!vanFitsLane(to,lane,sedanPhysics))return}
  else {const blocked=carObstruction(scene,to,{x:Math.cos(to.yaw),y:Math.sin(to.yaw)},sedanBounds.halfLength,sedanBounds.halfWidth);if(blocked){if(blocked==='solid')impact=to.speed;return}}
  const checked={...to,track};if(hullOverlap(checked,sedanBounds,w.sites[1],vanPhysics)||(w.roadVehicles??[]).some(q=>q!==v&&hullOverlap(checked,sedanBounds,q,sedanBounds))){impact=to.speed;return}
  return {level:from.level??0,track}
 },sedanMaxSpeed*Math.max(.28,v.condition/100),hz,1,undefined,sedanPhysics)
 Object.assign(v,next);Object.assign(p,position(v))
 if(v.passenger&&w.players[v.passenger]?.online){const q=w.players[v.passenger];Object.assign(q,position(v));q.motion.pace=0;q.aiming=false}
 if(Math.abs(impact)>=3){v.condition=Math.max(0,v.condition-Math.max(1,Math.round(impact*impact*.24)));v.revision++}
 const use=(v.fuelRemainder??0)+.20/hz+Math.hypot(v.x-start.x,v.y-start.y)*.65,amount=Math.floor(use)
 v.fuelRemainder=use-amount;v.fuelMl=Math.max(0,v.fuelMl-amount)
 if(!v.fuelMl||!v.condition){parkRoad(v);if(!v.fuelMl)v.fuelRemainder=0}
}
/** The save contains plain per-ID data. Legacy worlds have no array and
 * keep the original van only. A restart releases all operators and parks. */
export function restoreRoadVehicles(w:World,scene?:Scene){
 if(w.roadVehicles===undefined)return
 if(!scene||!Array.isArray(w.roadVehicles)||w.roadVehicles.length>roadVehicleLimit)throw Error('Повреждены дорожные машины')
 const ids=new Set<string>(),actors=new Set<string>()
 for(const v of w.roadVehicles){
  if(typeof v.id!=='string'||!/^road\/sedan\/[1-9][0-9]?$/.test(v.id)||ids.has(v.id)||v.kind!=='sedan'||![v.x,v.y,v.yaw,v.speed,v.condition,v.fuelMl,v.revision].every(Number.isFinite)||!onMap(scene,v,radius)||v.level!==0||!Number.isSafeInteger(v.revision)||v.revision<0||!Number.isInteger(v.condition)||v.condition<0||v.condition>100||!Number.isInteger(v.fuelMl)||v.fuelMl<0||v.fuelMl>sedanTank||v.fuelRemainder!==undefined&&(!Number.isFinite(v.fuelRemainder)||v.fuelRemainder<0||v.fuelRemainder>=1)||typeof v.driver!=='string'||typeof v.passenger!=='string')throw Error('Повреждён транспорт '+v.id)
  if(v.track){const lane=streetsOf(scene).byLane.get(v.track.lane);if(!lane||!Number.isFinite(v.track.deck)||!vanFitsLane(v,lane,sedanPhysics))throw Error('Повреждён уровень автомобиля')}
  else if(carObstruction(scene,v,{x:Math.cos(v.yaw),y:Math.sin(v.yaw)},sedanBounds.halfLength,sedanBounds.halfWidth))throw Error('Автомобиль внутри препятствия')
  ids.add(v.id);v.yaw=normalizeYaw(v.yaw);parkRoad(v)
  for(const id of [v.driver,v.passenger])if(id){if(!Object.hasOwn(w.players,id)||actors.has(id)||w.driver===id||w.vanPassengers?.includes(id))throw Error('Повреждены места автомобиля');actors.add(id)}
 }
 for(const id of actors)leaveRoad(w,id,true)
}
