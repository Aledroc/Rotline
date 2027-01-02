import type {World} from '../sim.ts'
import {onMap,type Scene} from '../worldgen/scene.ts'
import {bicyclePhysics,bicycleSpeed,ridingBicycle,type Bicycle} from '../worldgen/bicycle-state.ts'
import {advanceBicyclePose,bicycleRadius,bicycleSurface} from '../worldgen/bicycle-control.ts'
import {normalizeYaw,type VanPose} from '../worldgen/van-dynamics.ts'
import {publicFootGrasp,type FootGraspMode} from './preview-foot.ts'
import type {RoadControl} from './preview-road.ts'
import type {VisualVehicleBasis} from './road-prediction.ts'
/** Display only. No new packet or simulated owner state; exact current
 * public mounted actor and same native bicycle law. Healthy-only margin
 * ensures energy cannot approach the actual winded threshold within lead. */
export const bicyclePreviewLead=1.35
export type BikeVisualPose=VanPose&{pedal?:number}
export type BikeBasis=VisualVehicleBasis&{pose:BikeVisualPose,surface:'bike-ground-healthy'}
const finite=(x:unknown):x is number=>typeof x==='number'&&Number.isFinite(x)
const gap=(a:VanPose,b:VanPose)=>Math.hypot(a.x-b.x,a.y-b.y)
function known(w:World,scene:Scene,car:Bicycle,basis:BikeBasis,from:VanPose,to:VanPose){
 if(!scene.warm||w.bicycle!==car||basis.tick!==w.t||car.id!==basis.vehicle||car.revision!==basis.revision||car.x!==basis.pose.x||car.y!==basis.pose.y||car.yaw!==basis.pose.yaw||car.speed!==basis.pose.speed||!car.rider||car.track||!ridingBicycle(w,car.rider)||
  ![to.x,to.y,to.yaw,to.speed].every(finite)||to.track||(to.level??0)!==0||to.speed<0||to.speed>bicycleSpeed+.00001||gap(basis.pose,to)>bicyclePreviewLead+.00001||Math.abs(normalizeYaw(to.yaw-basis.pose.yaw))>.68||!onMap(scene,to,bicycleRadius))return false
 return !!bicycleSurface(w,scene,from,to)
}
export function ownBikeBasis(w:World,id:string,scene:Scene|undefined,grasp:FootGraspMode=publicFootGrasp(w,id)){
 const p=w.players[id],car=w.bicycle
 if(!scene?.warm||!w.geo||!p?.online||p.hp<=0||p.vital.deceased||p.vital.down||p.track||(p.level??0)!==0||p.wake||p.job||p.packing||p.vital.job||p.vital.drag||p.vital.crateGrip||p.push||p.swing||p.reloading||p.weaponLoad||p.weaponFault==='clearing'||p.weaponCycle==='cycling'||p.carry.cart||p.carry.hands||
  p.winded!==false||!finite(p.energy)||p.energy<32||!finite(p.water)||p.water<1||grasp.mode!=='none'||p.body.length<12||p.body.some(z=>!finite(z.trauma)||!finite(z.loss)||z.loss>0)||p.body.slice(6).some(z=>z.trauma>=45)||!finite(p.motion.step)||p.motion.step<0||p.motion.step>=1||
  !car||car.rider!==id||car.track||car.level!==0||p.x!==car.x||p.y!==car.y||!Number.isSafeInteger(car.revision)||car.revision<0||!Number.isSafeInteger(w.t))return
 const pose:BikeVisualPose={x:car.x,y:car.y,level:0,yaw:car.yaw,speed:car.speed,pedal:p.motion.step},basis:BikeBasis={v:1,tick:w.t,vehicle:car.id,revision:car.revision,pose,surface:'bike-ground-healthy'}
 if(!known(w,scene,car,basis,pose,pose))return
 return {bike:true as const,car,basis}
}
export function previewBicycle(scene:Scene,w:World,car:Bicycle,basis:BikeBasis,from:BikeVisualPose,control:RoadControl,ms:number):BikeVisualPose|undefined{
 if(!finite(ms)||ms<0||ms>50||!finite(control.x)||!finite(control.y)||Math.abs(control.x)+Math.abs(control.y)>=10000||!known(w,scene,car,basis,from,from))return
 if(!ms)return {...from}
 const pedalling=!!(control.x||control.y)&&!control.resist
 // Same native forward-only law and actual terrain sweep; the extra local
 // lead cap is an additional stop, never an alternate physical movement.
 const next=advanceBicyclePose(w,scene,from,control,pedalling,false,undefined,1000/ms)
 if(!known(w,scene,car,basis,from,next))return {...from,speed:0}
 const metres=gap(from,next),phase=from.pedal??basis.pose.pedal??0
 return {...next,pedal:pedalling&&metres>0?(phase+metres/1.7)%1:phase}
}
/** Use actual existing projected body sweep during visual reconciliation;
 * no interpolation through a solid corner, door or actual parked vehicle. */
export function bicycleCorrectionSafe(scene:Scene,w:World,car:Bicycle,basis:BikeBasis,from:VanPose,to:VanPose){
 if(!known(w,scene,car,basis,from,from))return false
 const yaw=normalizeYaw(to.yaw-from.yaw),n=Math.max(1,Math.ceil((gap(from,to)+Math.hypot(bicyclePhysics.halfLength,bicyclePhysics.halfWidth)*Math.abs(yaw))/bicyclePhysics.sweep));if(n>64)return false
 let p=from
 for(let i=1;i<=n;i++){const f=i/n,q:VanPose={x:from.x+(to.x-from.x)*f,y:from.y+(to.y-from.y)*f,yaw:normalizeYaw(from.yaw+yaw*f),level:0,speed:to.speed};if(!known(w,scene,car,basis,p,q))return false;p=q}
 return true
}
