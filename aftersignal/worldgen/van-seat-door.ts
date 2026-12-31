import type {World} from '../sim.ts'
import type {Position} from './scene.ts'
import {normalizeYaw,vanPhysics} from './van-dynamics.ts'
import type {VanSeat} from './van-seats.ts'

/** A door is a strip beside the oriented hull, not a circle around the
 * centre. Front left drives, front right is passenger 1, sliding side
 * doors both lead to the single rear seat 2. Hood and cargo are excluded. */
export function vanDoorSeat(w:World,p:Position):VanSeat|undefined{
 const van=w.sites[1]
 if(!w.geo||(p.level??0)!==(van.level??0)||(p.track?.deck??0)!==(van.track?.deck??0))return
 const yaw=normalizeYaw(van.yaw),dx=p.x-van.x,dy=p.y-van.y,u=dx*Math.cos(yaw)+dy*Math.sin(yaw),v=-dx*Math.sin(yaw)+dy*Math.cos(yaw)
 if(Math.abs(v)<vanPhysics.halfWidth*.86||Math.abs(v)>vanPhysics.halfWidth+1.10)return
 if(u>=-.30&&u<=1.65)return v>0?0:1
 if(u>=-1.70&&u<-.30)return 2
}
export function vanSeatDoorOffset(seat:VanSeat):[number,number]{
 return seat===0?[.65,1]:seat===1?[.65,-1]:[-1.15,-1]
}
