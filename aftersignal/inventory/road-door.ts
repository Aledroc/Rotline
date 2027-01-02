import {bicyclePhysics} from '../worldgen/bicycle-state.ts'
import {visible,type World} from '../sim.ts'
import type {Position} from '../worldgen/scene.ts'
import {sceneOf,traversable,onMap} from '../worldgen/scene.ts'
import {roadDoorCandidates,roadDoorPoint,nearRoadVehicle} from '../worldgen/road-control.ts'
import {roadDoor,roadDoors,roadDoorOpen,roadDoorPanel,panelDistance2,panelHitsHull,type RoadDoor} from '../worldgen/road-door-geometry.ts'
import {roadBounds,roadCount,roadPrototype,sameDeck,type RoadVehicle} from '../worldgen/road-vehicle-state.ts'
import {roadServiceAccess} from '../worldgen/road-prototypes.ts'
import {vanPhysics} from '../worldgen/van-dynamics.ts'
import {inAnyVehicle} from '../worldgen/van-seats.ts'
import {segmentDistance2} from '../worldgen/shape.ts'
import {emit} from '../sound/events.ts'
import {notify} from './actors.ts'
/** Real outside door or actual open leaf, not its fixed rear glass.
 * Parked empty cars only for this coherent opening/closing delivery. */
export function roadDoorReach(w:World,id:string):{vehicle:RoadVehicle,door:RoadDoor,point:Position}|undefined{
 const p=w.players[id],v=nearRoadVehicle(w,id)
 if(!v||!p?.online||p.hp<=0||p.vital.down||p.vital.deceased||p.carry.cart||inAnyVehicle(w,id)||roadCount(v)||Math.abs(v.speed)>.05||!sameDeck(v,p))return
 const seat=roadDoorCandidates(v,p)[0],d=seat===undefined?undefined:roadDoor(v.kind,seat),point=d?roadDoorPoint(v,seat):undefined,handle=point&&visible(w,p,point,false)?point:undefined
 // Extended actual leaf can be closed from its free edge. A nearer actual
 // open panel must not be silently retargeted to a neighboring closed door.
 const open=v.openDoors?.map(k=>{const door=roadDoor(v.kind,k)!,s=roadDoorPanel(v,door);return {door,s,d:panelDistance2(p,s)}}).filter(x=>x.d<=.95**2&&visible(w,p,x.s.b,false)).sort((a,b)=>a.d-b.d||a.door.slot-b.door.slot)[0]
 if(open&&(!handle||d?.slot===open.door.slot||open.d<Math.hypot(p.x-handle.x,p.y-handle.y)**2))return {vehicle:v,door:open.door,point:open.s.b}
 return d&&handle?{vehicle:v,door:d,point:handle}:undefined
}
export function roadDoorReason(v:RoadVehicle,d:RoadDoor){
 if(v.locked)return 'Автомобиль заперт'
 if(roadCount(v)||Math.abs(v.speed)>.05)return 'Остановите автомобиль и выйдите'
 if(v.serviceOpen&&roadServiceAccess(v.kind)==='cab-side'&&d.row===0&&d.side===1)return 'Сначала закройте сервисный лючок кабины'
 return ''
}
/** Check one real panel sweep only on explicit action, not every frame or
 * tick. Ground/collision geometry uses existing continuous scene predicate;
 * other same-deck bodies and people never get clipped through. The actor
 * operating the latch may reach through the swing, but must be clear of its
 * final opened position; all other actors/mobs stay out of the whole sweep. */
export function roadDoorSweepReason(w:World,v:RoadVehicle,d:RoadDoor,opening:boolean,operator?:string,boarding=false){
 const scene=sceneOf(w);if(!scene)return 'Нет данных о проходе'
 const steps=d.mode==='slide'?6:8,van=w.sites[1]
 for(let i=0;i<=steps;i++){
  const t=opening?i/steps:1-i/steps,s=roadDoorPanel(v,d,t)
  if(!onMap(scene,s.a,.11)||!onMap(scene,s.b,.11)||!traversable(scene,w,s.a,s.b,'walk'))return 'Двери мешает стена или препятствие'
  if(w.bicycle&&panelHitsHull(s,w.bicycle,bicyclePhysics))return 'Двери мешает велосипед'
  if(panelHitsHull(s,van,vanPhysics)||(w.roadVehicles??[]).some(a=>a!==v&&(panelHitsHull(s,a,roadBounds(a))||(a.openDoors??[]).some(k=>{const q=roadDoorPanel(a,roadDoor(a.kind,k)!);return sameDeck(q.a,s.a)&&segmentDistance2(s.a,s.b,q.a,q.b)<.10**2}))))return 'Двери мешает другой автомобиль'
  if((v.openDoors??[]).some(k=>k!==d.slot&&(()=>{const q=roadDoorPanel(v,roadDoor(v.kind,k)!);return segmentDistance2(s.a,s.b,q.a,q.b)<.08**2})()))return 'Двери мешает другая открытая дверь'
  const body=(p:Position)=>sameDeck(p,v)&&panelDistance2(p,s)<.28**2
  if(Object.entries(w.players).some(([id,p])=>p.online&&!p.vital.deceased&&!inAnyVehicle(w,id)&&body(p)&&(id!==operator||!boarding&&opening&&i===steps))||w.mobs.some(body))return 'Отойдите от створки двери'
 }
 return ''
}
function change(w:World,v:RoadVehicle,d:RoadDoor,open:boolean){
 const set=new Set(v.openDoors??[]);if(open)set.add(d.slot);else set.delete(d.slot)
 if(set.size)v.openDoors=[...set].sort((a,b)=>a-b);else delete v.openDoors
 v.revision++;const point=roadDoorPoint(v,d.slot);emit(w,{...point,t:w.t,type:'use',action:open?'open':'close',radius:2.5})
}
export function setRoadDoor(w:World,id:string,v:RoadVehicle,slot:number,revision:number,open:boolean){
 const a=roadDoorReach(w,id);if(!w.store||!a||a.vehicle!==v||a.door.slot!==slot||v.revision!==revision||roadDoorOpen(v,slot)===open)return false
 const reason=roadDoorReason(v,a.door)||roadDoorSweepReason(w,v,a.door,open,id)
 if(reason){notify(w,id,reason);return false}
 change(w,v,a.door,open);return true
}
/** Closing all actual doors is atomic. If anybody/geometry blocks them,
 * boarding/locking must wait instead of teleporting through the panel. */
export function closeRoadDoors(w:World,v:RoadVehicle,operator:string,boarding=false){
 if(!v.openDoors?.length)return true
 const doors=v.openDoors.map(k=>roadDoor(v.kind,k)!)
 for(const d of doors){const reason=roadDoorSweepReason(w,v,d,false,operator,boarding);if(reason){notify(w,operator,reason);return false}}
 for(const d of doors)change(w,v,d,false)
 return true
}
