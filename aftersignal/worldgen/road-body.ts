import {fuelLineNoseImpact,impactRoadFuelLine,fuelLineLeakRate} from './fuel-line.ts'
import type {World} from '../sim.ts'
import type {Scene} from './scene.ts'
import {roadBounds,roadPrototype,type RoadVehicle} from './road-vehicle-state.ts'
import {roadServiceAccess} from './road-prototypes.ts'
import {roadRadiator} from './road-cooling.ts'
import {touch} from '../inventory/ledger.ts'
import {notify} from '../inventory/actors.ts'
import {emit} from '../sound/events.ts'
/** Actual front portion of the already-blocked swept hull, narrowed to the
 * mounted nose radiator's protection region. No extra collision query on
 * free movement, terrain, reverse or cab-over service bodies. */
export function roadRadiatorImpact(scene:Scene,v:RoadVehicle,pose:{x:number,y:number,yaw:number,speed:number}){
 return roadServiceAccess(v.kind)==='nose'&&fuelLineNoseImpact(scene,pose,roadBounds(v))
}
/** Retain the native per-body existing kinetic damage exactly. A real front
 * solid contact can also harm its independently mounted nose radiator. */
export function impactRoadBody(w:World,v:RoadVehicle,speed:number,frontSolid:boolean){
 if(!Number.isFinite(speed)||Math.abs(speed)<3)return 0
 const before=v.condition,damage=Math.max(1,Math.round(speed*speed*roadPrototype(v.kind).impact)),after=Math.max(0,before-damage);v.condition=after;v.revision++
 if(after===before)return 0
 impactRoadFuelLine(v,speed,before-after,frontSolid)
 const s=w.store,rad=s&&speed>=3&&frontSolid&&roadServiceAccess(v.kind)==='nose'?roadRadiator(s,v):undefined
 if(s&&rad){const old=rad.durability;rad.durability=Math.max(0,old-Math.round((before-after)*(.45+.4*(1-after/100))));if(rad.durability!==old)touch(s,rad)}
 emit(w,{x:v.x,y:v.y,level:v.level,t:w.t,type:'bash',action:'vehicle-impact',radius:Math.min(28,8+Math.round(Math.abs(speed)*1.6))})
 if(v.driver)notify(w,v.driver,'Удар · кузов '+after+'%'+(rad?' · радиатор '+Math.floor(rad.durability)+'%':'')+(fuelLineLeakRate(v.fuelLine)?' · течь топлива':''),7)
 return before-after
}
