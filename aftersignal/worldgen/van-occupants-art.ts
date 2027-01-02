import {roadFrontGlassAlpha,roadFrontGlassLook,type RoadFrontGlassRead} from './road-front-glass.ts'
import type {RoadRearGlassRead} from './road-rear-glass.ts'
import {roadWindowLook,roadWindowSlot,type RoadWindowsRead} from './road-windows.ts'
import {paintPerson,cameraTurn} from '../characters/rig.ts'
import type {Look,Clothing} from '../characters/catalog.ts'
import type {VanWindowsRead} from './van-windows.ts'
import type {VanSeat} from './van-seats.ts'
import type {SteerLook} from './vehicle-steering-art.ts'
type V=[number,number,number]
type S=[number,number]
export type OccupantArt={look:Look,clothing:Clothing,belt?:-1|1}
export type VanOccupants=Partial<Record<VanSeat,OccupantArt>>
/** Shared seated native body, not the standing idle silhouette. The exterior
 * emitters retain their original actual glazing clips and seat selection. */
export function paintSeatedPerson(c:CanvasRenderingContext2D,x:number,y:number,height:number,actor:OccupantArt,turn:number,driver:boolean,steer:SteerLook=0){
 paintPerson(c,x,y+height*.69,height,actor.look,{...actor.clothing,back:''},{turn,time:0,step:0,walk:0,crouch:0,vehicleSeat:driver?'driver':'passenger',vehicleSteer:driver?steer:0,vehicleBelt:actor.belt})
}
/** Native character rig, clipped to actual window surfaces, never standing on
 * the vehicle roof. Fixed rear passenger glass is not an operable door pane. */
export function paintVanOccupants(c:CanvasRenderingContext2D,zoom:number,viewAngle:number,yaw:number,camera:number,occupants:VanOccupants,windows:VanWindowsRead|undefined,cargoOpen:boolean,steer:SteerLook=0){
 const s=Math.sin(viewAngle),v=Math.cos(viewAngle),vx=v-s,vy=-(v+s),side=vy>0?1:-1
 const project=([x,y,z]:V):S=>[zoom*((v+s)*x+(v-s)*y),zoom*((vx*x+vy*y)*.5-z)]
 const turn=cameraTurn(yaw,camera)
 const pane=(side:number,points:[number,number][])=>points.map(([x,z])=>[x,side*1.006,z] as V)
 const sideFront=(sign:number)=>pane(sign,[[.12,1.34],[.12,1.81],[.56,1.82],[.76,1.72],[1.15,1.34]])
 const sideRear=(sign:number)=>pane(sign,[[-1.26,1.34],[-1.29,1.75],[-.46,1.78],[-.43,1.34]])
 const front=(sign:number)=>[[1.18,sign*.10,1.80],[1.18,sign*.73,1.80],[1.57,sign*.72,1.38],[1.57,sign*.10,1.38]] as V[]
 const back=(sign:number)=>[[-2.366,sign*.26,1.26],[-2.366,sign*.66,1.26],[-2.366,sign*.66,1.64],[-2.366,sign*.26,1.64]] as V[]
 function bust(seat:VanSeat,poly:V[],alpha:number){
  const actor=occupants[seat];if(!actor)return
  const pts=poly.map(project),cent=pts.reduce((p,q)=>[p[0]+q[0]/pts.length,p[1]+q[1]/pts.length] as S,[0,0] as S)
  c.save();c.beginPath();pts.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();c.clip()
  c.globalAlpha=alpha
  const h=zoom*1.65
  paintSeatedPerson(c,cent[0],cent[1],h,actor,turn,seat===0,steer)
  c.globalAlpha=1
  // Subdued glass tint; no false light or character silhouette on opaque metal.
  if(alpha<.95){c.fillStyle='#365d6038';c.fillRect(cent[0]-zoom*1.4,cent[1]-zoom,zoom*2.8,zoom*2)}
  c.restore()
 }
 if(vx>.27){
  bust(0,front(1),.87);bust(1,front(-1),.87)
 }else if(Math.abs(vy)>.18){
  const row=side===1?windows?.left:windows?.right
  bust(side===1?0:1,sideFront(side),(row?.open||row?.condition===0) ? .98 : .85)
 }
 if(Math.abs(vy)>.20&&Math.abs(vy)>=-vx*.75)bust(2,sideRear(side),.86)
 else if(vx<-.20&&!cargoOpen)bust(2,back(side),.86)
}

/** Separate lower sedan glazing; reuse the native rig and clip to the
 * actual, sloped windshield/side glass. No standing avatar on a car roof. */
export function paintSedanOccupants(c:CanvasRenderingContext2D,zoom:number,viewAngle:number,yaw:number,camera:number,occupants:Partial<Record<number,OccupantArt>>,steer:SteerLook=0,windows?:RoadWindowsRead,frontGlass?:RoadFrontGlassRead,rearGlass?:RoadRearGlassRead){
 const s=Math.sin(viewAngle),v=Math.cos(viewAngle),vx=v-s,vy=-(v+s),side=vy>0?1:-1
 const project=([x,y,z]:V):S=>[zoom*((v+s)*x+(v-s)*y),zoom*((vx*x+vy*y)*.5-z)]
 const turn=cameraTurn(yaw,camera)
 const sideGlass=(sign:number)=>[[.03,.96],[.01,1.34],[.49,1.34],[.64,1.29],[.98,.96]].map(([x,z])=>[x,sign*(.884-(z-.86)*.245),z] as V)
 const windshield=(sign:number)=>[[.90,.12*sign,1.29],[.90,.58*sign,1.29],[1.17,.66*sign,.98],[1.17,.12*sign,.98]] as V[]
 const sideRear=(sign:number)=>[[-1.12,.95],[-.77,1.32],[-.65,1.35],[-.22,1.35],[-.21,.95]].map(([x,z])=>[x,sign*(.884-(z-.86)*.245),z] as V)
 const rear=(sign:number)=>[[-1.01,sign*.08,1.286],[-1.01,sign*.59,1.286],[-1.25,sign*.68,1.01],[-1.25,sign*.08,1.01]] as V[]
 function bust(seat:0|1|2|3,poly:V[],alpha=.88){
  const actor=occupants[seat];if(!actor)return
  const pts=poly.map(project),cent=pts.reduce((p,q)=>[p[0]+q[0]/pts.length,p[1]+q[1]/pts.length] as S,[0,0] as S),h=zoom*1.35
  c.save();c.beginPath();pts.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();c.clip();c.globalAlpha=alpha
  paintSeatedPerson(c,cent[0],cent[1],h,actor,turn,seat===0,steer)
  c.globalAlpha=1;if(alpha<.95){c.fillStyle='#365d6038';c.fillRect(cent[0]-zoom,cent[1]-zoom,zoom*2,zoom*2)}c.restore()
 }
 if(vx>.27){const alpha=roadFrontGlassAlpha(frontGlass)??.88;bust(0,windshield(1),alpha);bust(1,windshield(-1),alpha)}
 else if(Math.abs(vy)>.18)bust(side===1?0:1,sideGlass(side),roadWindowLook(windows,roadWindowSlot(0,side))>=2?.98:.88)
 // Rear occupants are clipped to their actual own side pane; the far row
 // is never painted over opaque body/roof. A real missing/broken back
 // window permits a rearward view of both physical seats.
 if(vx<-.27&&-vx>=Math.abs(vy)*.8&&roadFrontGlassLook(rearGlass?.center)>=3){bust(2,rear(1),.98);bust(3,rear(-1),.98)}
 else if(Math.abs(vy)>.18)bust(side===1?2:3,sideRear(side),roadWindowLook(windows,roadWindowSlot(1,side))>=2?.98:.88)
}
