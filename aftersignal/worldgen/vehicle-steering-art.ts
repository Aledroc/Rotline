/** Pure presentation from confirmed signed travel. No server/input/persistence
 * state and no invented steering for parked, teleported or stale vehicles. */
import {normalizeYaw,validWheelAngle,vanPhysics} from './van-dynamics.ts'
export type SteerLook=-1|0|1
/** Actual native front-wheel state, using the existing three raster
 * bands; old snapshots keep the original confirmed-curvature fallback. */
export function wheelSteerLook(angle:unknown,fallback:SteerLook):SteerLook{
 return validWheelAngle(angle)?Math.abs(angle)>=.035?Math.sign(angle) as SteerLook:0:fallback
}
export type SteeringPose={key:string,x:number,y:number,yaw:number,speed:number,level:number,deck:number,driver?:string,maxSpeed:number,maxYawRate?:number}
export type Captured=SteeringPose & {tick:number,look:SteerLook}
export type ConfirmedTravel={metres:number,longitudinal:number,delta:number}
/** Share exactly the accepted steering validation with ground contact art. */
export function confirmedTravel(old:Captured|undefined,next:SteeringPose,tick:number):ConfirmedTravel|undefined{
 if(!old||tick<=old.tick||old.level!==next.level||old.deck!==next.deck||old.driver!==next.driver||!next.driver)return
 const dt=(tick-old.tick)/20
 if(dt>.4||![old.x,old.y,old.yaw,old.speed,next.x,next.y,next.yaw,next.speed,next.maxSpeed].every(Number.isFinite))return
 if(Math.abs(next.speed)<.04||old.speed*next.speed<0)return
 const dx=next.x-old.x,dy=next.y-old.y,travel=Math.hypot(dx,dy),delta=normalizeYaw(next.yaw-old.yaw),heading=old.yaw+delta/2
 const longitudinal=dx*Math.cos(heading)+dy*Math.sin(heading)
 if(travel<.018||travel>next.maxSpeed*dt+.12||Math.abs(delta)>(next.maxYawRate??vanPhysics.maxYawRate)*dt+.025||Math.abs(longitudinal)<travel*.89||Math.sign(longitudinal)!==Math.sign(next.speed))return
 return {metres:travel,longitudinal,delta}
}
function band(old:Captured|undefined,next:SteeringPose,tick:number,motion:ConfirmedTravel|undefined):SteerLook{
 if(!old||tick<old.tick||old.level!==next.level||old.deck!==next.deck||old.driver!==next.driver||!next.driver)return 0
 if(tick===old.tick)return old.look
 if(!motion)return 0
 // Actual curvature (radians/metre), not a guessed keyboard direction.
 // Backing reverses the equivalent wheel steering sign for the same yaw.
 const curve=motion.delta/motion.longitudinal,sign=Math.sign(curve) as SteerLook
 if(Math.abs(curve)>=.038||old.look===sign&&Math.abs(curve)>=.019)return sign
 return 0
}
export function steerLook(old:Captured|undefined,next:SteeringPose,tick:number):SteerLook{return band(old,next,tick,confirmedTravel(old,next,tick))}
export function vehicleSteering(){
 let prior=new Map<string,Captured>()
 return {
  observe<P extends SteeringPose>(poses:readonly P[],tick:number,visit?:(pose:P,old:Captured|undefined,travel:ConfirmedTravel|undefined)=>void){
   const next=new Map<string,Captured>()
   for(const p of poses){const old=prior.get(p.key),travel=confirmedTravel(old,p,tick);next.set(p.key,{...p,tick,look:band(old,p,tick,travel)});visit?.(p,old,travel)}
   prior=next
  },
  look:(id:string):SteerLook=>prior.get(id)?.look??0,
  reset:()=>prior.clear()
 }
}
