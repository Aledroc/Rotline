import type {World} from '../sim.ts'
import {roadDriver,roadRunning,type RoadVehicle} from '../worldgen/road-vehicle-state.ts'
import {validWheelAngle,validSideSpeed,type VehicleHandling,type VanPose} from '../worldgen/van-dynamics.ts'
import type {VehicleTraction} from '../worldgen/vehicle-traction.ts'
/** Only negotiated, current real driver receives these already-computed
 * motion coefficients and its own public vehicle anchor. No ledger IDs,
 * item contents, input/position command, permissions or persisted state. */
export type RoadMotionBasis={v:1|2|3,tick:number,vehicle:string,revision:number,pose:VanPose,limit:number,brake:number,handling?:VehicleHandling,traction:VehicleTraction,surface:string}
type Drivers={enabled:Set<string>,latest:Map<string,RoadMotionBasis>}
const rooms=new WeakMap<World,Drivers>()
export function roadPreviewRequested(w:World,id:string,enabled:boolean){
 let room=rooms.get(w)
 if(enabled){if(!room)rooms.set(w,room={enabled:new Set(),latest:new Map()});room.enabled.add(id)}
 else if(room){room.enabled.delete(id);room.latest.delete(id);if(!room.enabled.size)rooms.delete(w)}
}
export const wantsRoadPreview=(w:World,id:string)=>rooms.get(w)?.enabled.has(id)??false
export function recordRoadPreview(w:World,id:string,car:RoadVehicle,limit:number,brake:number,handling:VehicleHandling|undefined,traction:VehicleTraction,surface:string|undefined){
 const room=rooms.get(w)
 if(!room?.enabled.has(id)||surface===undefined||car.driver!==id||!roadRunning(car)||car.track||(car.level??0)!==0)return
 const angle=car.wheelAngle,side=car.sideSpeed
 if(angle!==undefined&&!validWheelAngle(angle)||side!==undefined&&(!validWheelAngle(angle)||!validSideSpeed(side,car.speed)))return
 room.latest.set(id,{v:side!==undefined?3:angle===undefined?1:2,tick:w.t,vehicle:car.id,revision:car.revision,pose:{x:car.x,y:car.y,level:0,yaw:car.yaw,speed:car.speed,...(angle!==undefined?{wheelAngle:angle}:{}),...(side!==undefined?{sideSpeed:side}:{})},limit,brake,handling,traction,surface})
}
export function roadMotionRead(w:World,id:string){
 const basis=rooms.get(w)?.latest.get(id)
 if(!basis||basis.tick!==w.t)return
 const p=w.players[id],car=roadDriver(w,id),q=basis.pose
 if(!p?.online||p.hp<=0||p.vital.down||p.vital.deceased||!car||!roadRunning(car)||car.track||p.track||car.id!==basis.vehicle||car.revision!==basis.revision||
  car.x!==q.x||car.y!==q.y||car.yaw!==q.yaw||car.speed!==q.speed||car.wheelAngle!==q.wheelAngle||car.sideSpeed!==q.sideSpeed||p.x!==q.x||p.y!==q.y)return
 return basis
}
