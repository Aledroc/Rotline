import {settleLegacyRoadFuel} from './road-vehicle-state.ts'
import type {World} from '../sim.ts'
import type {RoadVehicle} from './road-vehicle-state.ts'
import {carObstruction,type Scene} from './scene.ts'
import {touch} from '../inventory/ledger.ts'

/** One saved structural circuit per actual body, not a fictional portable
 * assembly. Pre-existing saves omit the condition and are exactly intact.
 * The leak is bounded in whole ml per game second, even with no driver. */
export const fuelLinePrice={tube:1,fastener:1,condition:95,ms:12000} as const
export const validFuelLine=(condition:unknown)=>condition===undefined||typeof condition==='number'&&Number.isInteger(condition)&&condition>=0&&condition<=100
export const fuelLineCondition=(condition?:number)=>condition??100
export const fuelLineLeakRate=(condition?:number)=>condition!==undefined&&condition<75?Math.ceil((75-condition)/7.5):0
/** The same already-blocked swept nose strip; no extra query on normal
 * movement, reverse, water or map boundary. Severe front contact is
 * distinct from a generic side/body stop. */
export function fuelLineNoseImpact(scene:Scene,pose:{x:number,y:number,yaw:number,speed:number},b:{halfLength:number,halfWidth:number}){
 if(pose.speed<3)return false
 const dir={x:Math.cos(pose.yaw),y:Math.sin(pose.yaw)},depth=.28,front={x:pose.x+dir.x*(b.halfLength-depth),y:pose.y+dir.y*(b.halfLength-depth)}
 return carObstruction(scene,front,dir,depth,b.halfWidth*.83)==='solid'
}
function damageLine(condition:number|undefined,speed:number,bodyDamage:number){
 if(speed<=6||bodyDamage<=0)return condition
 return Math.max(0,fuelLineCondition(condition)-Math.round(bodyDamage*1.15))
}
export function impactRoadFuelLine(v:RoadVehicle,speed:number,bodyDamage:number,frontSolid:boolean){
 if(!frontSolid)return
 const next=damageLine(v.fuelLine,speed,bodyDamage);if(next!==v.fuelLine)v.fuelLine=next
}
export function impactVanFuelLine(w:World,speed:number,bodyDamage:number,frontSolid:boolean){
 const s=w.store;if(!s||!frontSolid)return
 const next=damageLine(s.van.fuelLine,speed,bodyDamage);if(next!==s.van.fuelLine)s.van.fuelLine=next
}
export function advanceRoadFuelLeak(v:RoadVehicle){
 const rate=fuelLineLeakRate(v.fuelLine);if(!rate||!v.fuelMl)return false
 v.fuelMl=Math.max(0,v.fuelMl-rate);settleLegacyRoadFuel(v)
 if(!v.fuelMl){v.fuelRemainder=0;return true}return false
}
export function advanceVanFuelLeak(w:World){
 const s=w.store;if(!w.geo||!s)return false
 const rate=fuelLineLeakRate(s.van.fuelLine);if(!rate||!s.van.fuel)return false
 s.van.fuel=Math.max(0,s.van.fuel-rate)
 if(!s.van.fuel){s.van.fuelRemainder=0;const root=s.roots['van/installed'];if(root)touch(s,root);return true}return false
}
