/** Pure presentation from confirmed signed travel. No server/input/persistence
 * state and no invented steering for parked, teleported or stale vehicles. */
import {normalizeYaw,vanPhysics} from './van-dynamics.ts'
export type SteerLook=-1|0|1
export type SteeringPose={key:string,x:number,y:number,yaw:number,speed:number,level:number,deck:number,driver?:string,maxSpeed:number,maxYawRate?:number}
type Captured=SteeringPose & {tick:number,look:SteerLook}
export function steerLook(old:Captured|undefined,next:SteeringPose,tick:number):SteerLook{
 if(!old||tick<old.tick||old.level!==next.level||old.deck!==next.deck||old.driver!==next.driver||!next.driver)return 0
 if(tick===old.tick)return old.look
 const dt=(tick-old.tick)/20
 if(dt>.4||![old.x,old.y,old.yaw,old.speed,next.x,next.y,next.yaw,next.speed,next.maxSpeed].every(Number.isFinite))return 0
 if(Math.abs(next.speed)<.04||old.speed*next.speed<0)return 0
 const dx=next.x-old.x,dy=next.y-old.y,travel=Math.hypot(dx,dy),delta=normalizeYaw(next.yaw-old.yaw),heading=old.yaw+delta/2
 const longitudinal=dx*Math.cos(heading)+dy*Math.sin(heading)
 if(travel<.018||travel>next.maxSpeed*dt+.12||Math.abs(delta)>(next.maxYawRate??vanPhysics.maxYawRate)*dt+.025||Math.abs(longitudinal)<travel*.89||Math.sign(longitudinal)!==Math.sign(next.speed))return 0
 // Actual curvature (radians/metre), not a guessed keyboard direction.
 // Backing reverses the equivalent wheel steering sign for the same yaw.
 const curve=delta/longitudinal,sign=Math.sign(curve) as SteerLook
 if(Math.abs(curve)>=.038||old.look===sign&&Math.abs(curve)>=.019)return sign
 return 0
}
export function vehicleSteering(){
 let prior=new Map<string,Captured>()
 return {
  observe(poses:readonly SteeringPose[],tick:number){
   const next=new Map<string,Captured>()
   for(const p of poses)next.set(p.key,{...p,tick,look:steerLook(prior.get(p.key),p,tick)})
   prior=next
  },
  look:(id:string):SteerLook=>prior.get(id)?.look??0,
  reset:()=>prior.clear()
 }
}
