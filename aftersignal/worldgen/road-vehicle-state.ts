/** Independent, saved civilian road vehicles. The campaign van keeps its
 * existing mission identity and physical ledger. No borrowed van state. */
import type {Position} from './scene.ts'
export const roadVehicleLimit=12
export const sedanBounds={halfLength:2.20,halfWidth:.92,height:1.46} as const
export const sedanPhysics={halfLength:sedanBounds.halfLength,halfWidth:sedanBounds.halfWidth,maxReverse:4.7,accel:8.6,brake:21,idleBrake:24,minTurnRadius:2.5,maxYawRate:2.1,sweep:.12} as const
export const sedanTank=45000,sedanMaxSpeed=12
export type RoadVehicle=Position&{id:string,kind:'sedan',yaw:number,speed:number,driver:string,passenger:string,revision:number,fuelMl:number,fuelRemainder?:number,condition:number}
export type RoadVehicleWorld={roadVehicles?:readonly RoadVehicle[]}
export function roadSeat(w:RoadVehicleWorld,id:string):{vehicle:RoadVehicle,seat:0|1}|undefined{
 if(!id)return
 for(const vehicle of w.roadVehicles??[]){if(vehicle.driver===id)return {vehicle,seat:0};if(vehicle.passenger===id)return {vehicle,seat:1}}
}
export function roadDriver(w:RoadVehicleWorld,id:string){const s=roadSeat(w,id);return s?.seat===0?s.vehicle:undefined}
export const roadVehicleNumber=(v:RoadVehicle)=>v.id.split('/').at(-1)!.padStart(2,'0')
export const roadVehicleLabel=(v:RoadVehicle)=>'Седан '+roadVehicleNumber(v)
export const roadCount=(v:RoadVehicle)=>Number(!!v.driver)+Number(!!v.passenger)
export const roadRunning=(v:RoadVehicle)=>!!v.driver&&v.fuelMl>0&&v.condition>0
export const sameDeck=(a:Position,b:Position)=>(a.level??0)===(b.level??0)&&(a.track?.deck??0)===(b.track?.deck??0)
/** OBB separating-axis test with broadphase. Ground-car and bridge-car
 * can overlap in projection but must not collide on different decks. */
type Hull=Position&{yaw?:number}
type Extent={halfLength:number,halfWidth:number}
export function hullOverlap(a:Hull,as:Extent,b:Hull,bs:Extent){
 if(!sameDeck(a,b))return false
 const dx=b.x-a.x,dy=b.y-a.y,limit=Math.hypot(as.halfLength,as.halfWidth)+Math.hypot(bs.halfLength,bs.halfWidth)+.09
 if(dx*dx+dy*dy>limit*limit)return false
 const ay=a.yaw??0,by=b.yaw??0,ac=Math.cos(ay),an=Math.sin(ay),bc=Math.cos(by),bn=Math.sin(by)
 for(const [x,y] of [[ac,an],[-an,ac],[bc,bn],[-bn,bc]]){
  const ra=as.halfLength*Math.abs(ac*x+an*y)+as.halfWidth*Math.abs(-an*x+ac*y)
  const rb=bs.halfLength*Math.abs(bc*x+bn*y)+bs.halfWidth*Math.abs(-bn*x+bc*y)
  if(Math.abs(dx*x+dy*y)>=ra+rb+.09)return false
 }
 return true
}
export function localVehiclePoint(v:Hull,p:Position){const c=Math.cos(v.yaw??0),s=Math.sin(v.yaw??0),dx=p.x-v.x,dy=p.y-v.y;return {x:dx*c+dy*s,y:-dx*s+dy*c}}
export function roadHullContains(v:RoadVehicle,p:Position,padding=.32){
 if(!sameDeck(v,p))return false
 const q=localVehiclePoint(v,p)
 return Math.abs(q.x)<sedanBounds.halfLength+padding&&Math.abs(q.y)<sedanBounds.halfWidth+padding
}
export function nearRoadHull(v:RoadVehicle,p:Position,padding=1.1){
 if(!sameDeck(v,p))return false
 const q=localVehiclePoint(v,p),dx=Math.max(0,Math.abs(q.x)-sedanBounds.halfLength),dy=Math.max(0,Math.abs(q.y)-sedanBounds.halfWidth)
 return Math.hypot(dx,dy)<=padding
}
