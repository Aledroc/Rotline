/** Q2.2a directional arcade vehicle dynamics, fixed server tick.
 * Optional GDD native wheel-angle and bounded local lateral inertia; no client authority.
 * The caller validates every small swept pose against the existing world. */
import type {Position} from './scene.ts'
import type {Track} from './transport.ts'
import type {XY} from './spatial.ts'
import type {GripTerrain,VehicleTraction} from './vehicle-traction.ts'
import {gddSedanCeiling} from './vehicle-driving-spec.ts'
export const vanPhysics={halfLength:2.4,halfWidth:1.04,maxReverse:5,accel:8,brake:20,idleBrake:24,minTurnRadius:2.6,maxYawRate:2.1,sweep:.12} as const
const tau=2*Math.PI
type VehiclePhysics={ [K in keyof typeof vanPhysics]:number }
const clamp=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,v))
export const normalizeYaw=(value:unknown)=>typeof value==='number'&&Number.isFinite(value)?((value+Math.PI)%tau+tau)%tau-Math.PI:0
const approach=(value:number,target:number,delta:number)=>value+clamp(target-value,-delta,delta)
export type VehicleHandling={accel:number,brake:number,targetSpeed:number,steer:number}
// GDD §11: a real front axle angle, capped by current longitudinal
// speed, with a full-lock return in .35s. Legacy callers omit wheelbase.
export const gddWheelLock=34*Math.PI/180,gddWheelReturn=.35
export const gddWheelLimit=(speed:number)=>gddWheelLock-(23*Math.PI/180)*clamp(Math.abs(speed)*3.6/80,0,1)
export const validWheelAngle=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<=gddWheelLock+1e-9
// GDD local lateral damping (1/sec). The .45 rear-grip handbrake
// factor, 25% longitudinal and 3m/s absolute caps are bounded game tuning.
const damping:Readonly<Record<GripTerrain,number>>={paved:12,gravel:7,earth:4,ice:1.6}
export const gddLateralDamping=(terrain:GripTerrain)=>damping[terrain]
export const gddRearGrip=.45
export const gddSideLimit=(speed:number)=>Math.min(3,Math.abs(speed)*.25)
export const validSideSpeed=(v:unknown,speed:unknown):v is number=>typeof v==='number'&&Number.isFinite(v)&&typeof speed==='number'&&Number.isFinite(speed)&&Math.abs(v)<=gddSideLimit(speed)+1e-9
export type VanMotion={yaw?:number,speed?:number,wheelAngle?:number,sideSpeed?:number}
export type VanPose=Position&{yaw:number,speed:number,wheelAngle?:number,sideSpeed?:number}
export type VanSurface={level:number,track?:Track}
/** Return only the validated deck. The kernel itself owns x/y/yaw and will
 * never accept a position supplied by a callback. */
export type VanGuard=(from:VanPose,to:VanPose)=>VanSurface|undefined
/** Lateral support of the oriented footprint on an existing lane strip.
 * Longitudinal ends/deck transitions remain owned by nextSurface. */
export function vanFitsLane(p:VanPose,lane:{a:XY,b:XY,width:number},physics:VehiclePhysics=vanPhysics){
 const dx=lane.b.x-lane.a.x,dy=lane.b.y-lane.a.y,l=Math.hypot(dx,dy)
 if(!l)return false
 const nx=-dy/l,ny=dx/l,forward=Math.cos(p.yaw)*nx+Math.sin(p.yaw)*ny,
  side=-Math.sin(p.yaw)*nx+Math.cos(p.yaw)*ny
 const lateral=Math.abs((p.x-lane.a.x)*nx+(p.y-lane.a.y)*ny)
 return lateral+physics.halfLength*Math.abs(forward)+physics.halfWidth*Math.abs(side)<=lane.width/2+1e-7
}
export function vanVelocity(v:VanMotion):XY{
 const yaw=normalizeYaw(v.yaw),speed=Number.isFinite(v.speed)?v.speed!:0
 const side=validSideSpeed(v.sideSpeed,speed)?v.sideSpeed:0
 return side?{x:Math.cos(yaw)*speed-Math.sin(yaw)*side,y:Math.sin(yaw)*speed+Math.cos(yaw)*side}:{x:Math.cos(yaw)*speed,y:Math.sin(yaw)*speed}
}
export function advanceVan(state:Position&VanMotion,input:XY,guard:VanGuard,maxSpeed=12,hz=20,brakeFactor=1,onBraking?:(energy:number)=>void,physics:VehiclePhysics=vanPhysics,handling?:VehicleHandling,traction?:VehicleTraction,explicitBrake=false,freeCoast=false,forwardOnly=false,wheelbase?:number,localLateral=false):VanPose{
 const corner=Math.hypot(physics.halfLength,physics.halfWidth)
 const dt=1/hz,maxReverse=Math.min(physics.maxReverse,maxSpeed*.45)
 let current:VanPose={x:state.x,y:state.y,level:state.level??0,track:state.track,
  yaw:normalizeYaw(state.yaw),speed:clamp(Number.isFinite(state.speed)?state.speed!:0,traction?-physics.maxReverse:-maxReverse,traction?Math.max(maxSpeed,gddSedanCeiling):maxSpeed)}
 // A changing surface/condition sets a new target, not an instantaneous
 // velocity teleport. Only the authoritative swept step can change it.
 const direction=Number.isFinite(input.x)&&Number.isFinite(input.y)&&Math.hypot(input.x,input.y)>1e-8,hasInput=!explicitBrake&&direction
 let turn=0,target=0
 if(hasInput){
  const bearing=Math.atan2(input.y,input.x),error=normalizeYaw(bearing-current.yaw)
  const reverse=!forwardOnly&&Math.abs(error)>Math.PI*.60
  turn=normalizeYaw(bearing+(reverse?Math.PI:0)-current.yaw)
  // Slow into a strong turn instead of strafing. Holding the reverse
  // direction brakes to zero first, then backs up with a lower limit.
  const alignment=.35+.65*Math.max(0,Math.cos(turn))
  target=(reverse?-maxReverse:maxSpeed)*alignment*(handling?.targetSpeed??1)
 }
 const changingGear=current.speed*target<0
 if(changingGear)target=0
 const braking=!hasInput||changingGear||Math.abs(target)<Math.abs(current.speed),coasting=!hasInput&&!explicitBrake
 const grip=clamp(Number.isFinite(brakeFactor)?brakeFactor:1,.28,1)
 // Space is the normal service brake. Releasing gas on the calibrated
 // sedan uses rolling drag, not brake pads; other legacy idle handling is
 // retained until their GDD class calibration.
 const deceleration=coasting&&freeCoast?physics.idleBrake*(traction?.coast??1):((coasting?physics.idleBrake:physics.brake)*grip*(traction?.brake??1))
 const acceleration=braking?deceleration*(handling?.brake??1):physics.accel*(handling?.accel??1)*(traction?.accel??1)
 const previous=current.speed
 let speed=approach(current.speed,target,acceleration*dt)
 if(Math.abs(speed)<1e-7)speed=0
 const metres=(current.speed+speed)*dt*.5
 // Stationary cars cannot rotate in place; signed travel and real axle
 // separation couple yaw to front-wheel angle, including reverse.
 const lateral=traction?traction.lateral*dt/Math.max(.3,Math.abs(current.speed),Math.abs(speed)):Infinity
 const limit=Math.min(physics.maxYawRate*dt,Math.abs(metres)/physics.minTurnRadius,lateral)*(handling?.steer??1)
 let delta=hasInput&&!changingGear?clamp(turn,-limit,limit):0,sideMetres=0
 if(wheelbase!==undefined&&Number.isFinite(wheelbase)&&wheelbase>0){
  const maxAngle=gddWheelLimit(Math.max(Math.abs(current.speed),Math.abs(speed)))
  const old=validWheelAngle(state.wheelAngle)?state.wheelAngle:0
  // Existing input is a world direction, not a steering axis. Aim for
  // the curvature that would close its angular error; the wheels take
  // time to reach that angle. During gear change/release they centre.
  // During a true moving Space turn, the existing service brake still
  // targets zero longitudinal speed. It may keep steering only with
  // the current gear's direction, never accelerate or reverse the car.
  let steer=hasInput&&!changingGear
  if(localLateral&&explicitBrake&&direction&&Math.abs(current.speed)>.001){
   const bearing=Math.atan2(input.y,input.x),error=normalizeYaw(bearing-current.yaw),reverse=!forwardOnly&&Math.abs(error)>Math.PI*.60
   if(reverse===(current.speed<0)){turn=normalizeYaw(bearing+(reverse?Math.PI:0)-current.yaw);steer=true}
  }
  const goal=steer?clamp(Math.atan(turn*wheelbase/Math.max(1e-8,Math.abs(metres)))*Math.sign(metres),-maxAngle,maxAngle):0
  const wheelAngle=clamp(approach(old,goal,gddWheelLock*dt/gddWheelReturn),-maxAngle,maxAngle)
  current.wheelAngle=Math.abs(wheelAngle)<1e-10?0:wheelAngle
  const yawLimit=Math.min(physics.maxYawRate*dt,lateral)*(handling?.steer??1)
  delta=clamp(metres/wheelbase*Math.tan(current.wheelAngle),-yawLimit,yawLimit)
  if(localLateral&&traction){
   const oldSide=validSideSpeed(state.sideSpeed,current.speed)?state.sideSpeed:0
   // Transform the actual velocity into the new body axes, then damp
   // its lateral component over this fixed dt. Keep longitudinal drive
   // and pad/fuel laws unchanged. No sideways acceleration from rest.
   const k=gddLateralDamping(traction.terrain)*(explicitBrake&&steer&&direction&&Math.abs(current.wheelAngle)>.035&&Math.abs(metres)>1e-8?gddRearGrip:1)
   const bound=gddSideLimit(speed),side=clamp((oldSide*Math.cos(delta)-(current.speed+speed)*.5*Math.sin(delta))*Math.exp(-k*dt),-bound,bound)
   current.sideSpeed=speed===0||Math.abs(side)<1e-10?0:side
   sideMetres=(oldSide+current.sideSpeed)*dt*.5
  }
 }
 if(Math.abs(metres)<1e-8&&Math.abs(delta)<1e-8&&Math.abs(sideMetres)<1e-8)return {...current,speed}
 // The existing wall clearance is .09m. Bound the maximum travel of any
 // hull corner to .12m per sampled pose (<= .06m from one neighbouring
 // endpoint); stop at the last verified position on any geometry/tile block.
 const count=Math.max(1,Math.ceil(((sideMetres?Math.hypot(metres,sideMetres):Math.abs(metres))+corner*Math.abs(delta))/physics.sweep))
 for(let i=0;i<count;i++){
  const half=current.yaw+delta/(2*count),step=metres/count
  const next:VanPose={...current,x:current.x+Math.cos(half)*step,y:current.y+Math.sin(half)*step,
   yaw:normalizeYaw(current.yaw+delta/count),speed}
  if(sideMetres){const side=sideMetres/count;next.x-=Math.sin(half)*side;next.y+=Math.cos(half)*side}
  const surface=guard(current,next)
  if(!surface)return {...current,speed:0,...(current.wheelAngle!==undefined?{wheelAngle:0}:{}),...(current.sideSpeed!==undefined?{sideSpeed:0}:{})}
  current={...next,level:surface.level,track:surface.track}
 }
 // Apply pad wear only for a completed, deliberately braked sweep. Hard
 // geometry/stream stops return above and never impersonate a normal brake.
 if(braking&&onBraking&&!(coasting&&freeCoast)){const energy=previous*previous-speed*speed;if(energy>0)onBraking(energy)}
 return current
}
