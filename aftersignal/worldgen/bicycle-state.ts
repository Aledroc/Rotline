import {panelHitsHull} from './road-door-geometry.ts'
import {hullOverlap,localVehiclePoint,sameDeck} from './road-vehicle-state.ts'
import type {Position} from './scene.ts'
/** One actual outdoor pedal-powered body, never an enclosed motor cabin. */
export const bicycleId='bike/1',bicycleCargo='bike/1/cargo'
export const bicycleCapacity={capacityMl:30000,maxLoadG:25000,lengthMm:600} as const
export const bicyclePhysics={halfLength:.91,halfWidth:.32,maxReverse:0,accel:3.2,brake:5,idleBrake:2.6,minTurnRadius:.75,maxYawRate:3,sweep:.12} as const
export const bicycleSpeed=24/3.6
export type Bicycle=Position&{id:typeof bicycleId,level:0,yaw:number,speed:number,rider:string,revision:number}
export type BicycleWorld={bicycle?:Bicycle}
export const ridingBicycle=(w:BicycleWorld,id:string)=>!!id&&w.bicycle?.rider===id
export function bicycleContains(w:BicycleWorld,p:Position,padding=.32){const b=w.bicycle;if(!b||!sameDeck(b,p))return false;const q=localVehiclePoint(b,p);return Math.abs(q.x)<bicyclePhysics.halfLength+padding&&Math.abs(q.y)<bicyclePhysics.halfWidth+padding}
export function bicycleBlocksFoot(w:BicycleWorld,a:Position,b:Position,padding=.32){const q=w.bicycle;return !!q&&bicycleContains(w,b,padding)&&(!bicycleContains(w,a,padding)||Math.hypot(b.x-q.x,b.y-q.y)<=Math.hypot(a.x-q.x,a.y-q.y))}
export function bicycleBlocksHull(w:BicycleWorld,p:Position&{yaw?:number},bounds:{halfLength:number,halfWidth:number}){return !!w.bicycle&&hullOverlap(p,bounds,w.bicycle,bicyclePhysics)}

export function bicycleBlocksPath(w:BicycleWorld,a:Position,b:Position,padding=.32){const q=w.bicycle;return !!q&&panelHitsHull({a,b},q,bicyclePhysics,padding)&&(!bicycleContains(w,a,padding)||Math.hypot(b.x-q.x,b.y-q.y)<=Math.hypot(a.x-q.x,a.y-q.y))}
