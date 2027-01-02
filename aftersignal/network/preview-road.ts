import {bicycleBlocksHull} from '../worldgen/bicycle-state.ts'
import {roadClassPrototype,roadWheelbase,usesGddVehicleClasses} from '../worldgen/road-prototypes.ts'
import type {World} from '../sim.ts'
import {carObstruction,onMap,type Scene} from '../worldgen/scene.ts'
import {nextSurface} from '../worldgen/transport.ts'
import {roadGroundSurface} from '../worldgen/vehicle-tread-surface.ts'
import {roadDoorBlocksHull} from '../worldgen/road-door-geometry.ts'
import {hullOverlap,roadBounds,roadDriver,roadPrototype,roadRunning,type RoadVehicle} from '../worldgen/road-vehicle-state.ts'
import {liftedVehicle} from '../worldgen/wheel-hardware-state.ts'
import {advanceVan,normalizeYaw,validWheelAngle,validSideSpeed,vanPhysics,type VanPose} from '../worldgen/van-dynamics.ts'
import type {RoadMotionBasis} from './road-driver-basis.ts'

export const roadPreviewHorizon=200,roadPreviewLead=2.7
export type RoadControl={x:number,y:number,resist:boolean}
const finite=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v)
const validScale=(v:unknown)=>finite(v)&&v>0&&v<=1.65
const deltaYaw=(a:number,b:number)=>normalizeYaw(b-a)
const distance=(a:VanPose,b:VanPose)=>Math.hypot(a.x-b.x,a.y-b.y)
function finitePose(p:VanPose|undefined){return !!p&&!p.track&&(p.level??0)===0&&[p.x,p.y,p.yaw,p.speed].every(finite)}
export function ownRoadBasis(w:World,id:string,scene:Scene|undefined,raw:RoadMotionBasis|undefined){
 if(!scene?.warm||!w.geo||!raw||(raw.v!==1&&raw.v!==2&&raw.v!==3)||raw.tick!==w.t||!finitePose(raw.pose)||typeof raw.surface!=='string'||
  !finite(raw.limit)||raw.limit<=0||raw.limit>30||!finite(raw.brake)||raw.brake<.28||raw.brake>1)return
 const p=w.players[id],car=roadDriver(w,id),t=raw.traction,h=raw.handling
 if(!p?.online||p.hp<=0||p.vital.deceased||p.vital.down||p.track||p.job||p.packing||p.vital.job||p.vehicleBeltWork||p.vital.drag||p.vital.crateGrip||
  !car||car.id!==raw.vehicle||car.revision!==raw.revision||!roadRunning(car)||car.track||car.cargoOpen||car.serviceOpen||car.openDoors?.length||liftedVehicle(w,car)||w.towLinks?.length||
  car.x!==raw.pose.x||car.y!==raw.pose.y||car.yaw!==raw.pose.yaw||car.speed!==raw.pose.speed||car.wheelAngle!==raw.pose.wheelAngle||car.sideSpeed!==raw.pose.sideSpeed||
  (raw.v>=2?(!usesGddVehicleClasses(w)||!validWheelAngle(raw.pose.wheelAngle)):raw.pose.wheelAngle!==undefined)||
  (raw.v===3?!validSideSpeed(raw.pose.sideSpeed,raw.pose.speed):raw.pose.sideSpeed!==undefined)||p.x!==car.x||p.y!==car.y||raw.limit>roadClassPrototype(w,car.kind).speed+.0001||
  !t||!['paved','gravel','earth','ice'].includes(t.terrain)||typeof t.wet!=='boolean'||![t.accel,t.brake,t.speed,t.coast].every(validScale)||!finite(t.lateral)||t.lateral<=0||t.lateral>10||
  h&&![h.accel,h.brake,h.targetSpeed,h.steer].every(validScale))return
 if(!knownPose(scene,w,car,raw,raw.pose,raw.pose))return
 return {car,basis:raw}
}
/** Same actual native ground sweep, rail/deck/portal gate, vehicle shells
 * and open door leaves. A known road material is needed for each sample;
 * no guessed grip when crossing a map/surface boundary. */
function knownPose(scene:Scene,w:World,car:RoadVehicle,basis:RoadMotionBasis,from:VanPose,to:VanPose){
 const bounds=roadBounds(car),r=Math.hypot(bounds.halfLength,bounds.halfWidth)+.09
 if(!finitePose(to)||(basis.v>=2?!validWheelAngle(to.wheelAngle):to.wheelAngle!==undefined)||(basis.v===3?!validSideSpeed(to.sideSpeed,to.speed):to.sideSpeed!==undefined)||distance(basis.pose,to)>roadPreviewLead+.0001||Math.abs(deltaYaw(basis.pose.yaw,to.yaw))>.56||
  !onMap(scene,to,r)||roadGroundSurface(scene,to)!==basis.surface||nextSurface(scene,w,from,to,true,bounds.halfWidth)!==undefined||
  carObstruction(scene,to,{x:Math.cos(to.yaw),y:Math.sin(to.yaw)},bounds.halfLength,bounds.halfWidth)||
  bicycleBlocksHull(w,to,bounds)||hullOverlap(to,bounds,w.sites[1],vanPhysics)||w.roadVehicles?.some(v=>v!==car&&v.id!==car.id&&(hullOverlap(to,bounds,v,roadBounds(v))||roadDoorBlocksHull(v,to,bounds))))return false
 return true
}
export function previewRoad(scene:Scene,w:World,car:RoadVehicle,basis:RoadMotionBasis,from:VanPose,control:RoadControl,ms:number):VanPose|undefined{
 if(!finite(ms)||ms<0||ms>50||!knownPose(scene,w,car,basis,from,from))return
 if(ms===0)return {...from}
 const model=roadPrototype(car.kind)
 return advanceVan(from,control,(a,b)=>knownPose(scene,w,car,basis,a,b)?{level:0}:undefined,basis.limit,1000/ms,basis.brake,undefined,model.physics,basis.handling,basis.traction,control.resist,car.kind==='sedan',false,basis.v>=2?roadWheelbase(car.kind):undefined,basis.v===3)
}
/** Corrections are presentation only, with the same .12m corner sweep
 * bound as the real native kernel. Never blend across an occupied hull or
 * road transition even when both endpoint positions happen to be legal. */
export function roadCorrectionSafe(scene:Scene,w:World,car:RoadVehicle,basis:RoadMotionBasis,from:VanPose,to:VanPose){
 if(!knownPose(scene,w,car,basis,from,from))return false
 const bounds=roadBounds(car),yaw=deltaYaw(from.yaw,to.yaw)
 const n=Math.max(1,Math.ceil((distance(from,to)+Math.hypot(bounds.halfLength,bounds.halfWidth)*Math.abs(yaw))/.12))
 if(n>64)return false
 let p=from
 for(let i=1;i<=n;i++){
  const t=i/n,q:VanPose={x:from.x+(to.x-from.x)*t,y:from.y+(to.y-from.y)*t,yaw:normalizeYaw(from.yaw+yaw*t),speed:to.speed,level:0,...(basis.v>=2?{wheelAngle:to.wheelAngle}:{}),...(basis.v===3?{sideSpeed:to.sideSpeed}:{})}
  if(!knownPose(scene,w,car,basis,p,q))return false
  p=q
 }
 return true
}
