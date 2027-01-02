import {gddFuelUse,wholeGddFuel} from './vehicle-fuel.ts'
import type {GripTerrain} from './vehicle-traction.ts'
import {vanClassSpec,usesGddVehicleClasses} from './road-prototypes.ts'
import {bodyMudBand} from './vehicle-mud.ts'
import {legacyTowCable} from './tow-state.ts'
import {hardwareSpeedFactor,storedVanSpare} from './wheel-hardware-state.ts'
import {pressureFactor} from './tyre-pressure-state.ts'
import {vanPayload,payloadFuel,vanShockWeak} from './vehicle-suspension.ts'
import {vanExhaustFactor,originalRunning} from './vehicle-exhaust.ts'
import {fuelLineLeakRate} from './fuel-line.ts'
import {vanIntakeDeficit} from './engine-air.ts'
import {intakeTraction,intakeFuel} from './engine-air-spec.ts'
import {vanFeedRead,vanFeedFactor,vanFeedStalled,type FeedRead} from './engine-feed.ts'
import {vanHeadlightPublic} from './van-headlights.ts'
import type {RoadHeadlightRead} from './road-headlights.ts'
import type {World} from '../sim.ts'
import {vanPhysics,normalizeYaw} from './van-dynamics.ts'
import type {Position} from './scene.ts'
import {vanWindowsStatus,type VanWindowsRead} from './van-windows.ts'
import {bodySpeedFactor,bodyStatus} from './van-body.ts'
import {brakeStatus} from './van-brakes.ts'
import {oilStalled,oilThrottleFactor,oilStatus,type OilFailure} from './van-oil.ts'
import {electricalStalled,electricalStatus,vanCrankGeneration,type BatteryFailure} from './van-electrical.ts'
import {weakestWheelCondition,weakestWheelPressure,vanWheelLooks,type VanWheelLooks} from './van-wheels.ts'
import {vanHoodOpen,vanHoodGeneration} from '../inventory/van-hood.ts'
import {vanLocked,lockGeneration} from '../inventory/van-lock.ts'
import {touch} from '../inventory/ledger.ts'
import {coolingStatus,vanHeatLocked,heatSpeedFactor} from './van-cooling.ts'
export type VanStatus=FeedRead&{bodyMudBand?:1|2,cargoBlocked?:number,legacyTow?:true,legacySpare?:true,payloadPct?:number,shockWeak?:true,exhaustNoise?:number,fuelLeak?:true,airWeak?:true,fanFault?:true,crankGeneration?:number,feedLocked?:true,headlights?:RoadHeadlightRead,locked?:true,lockGeneration?:number,hoodOpen?:true,hoodGeneration?:number,fuelMl:number,oilMl:number,engineCondition?:number,oilFault?:OilFailure,oilLocked?:true,oilLeak?:true,lowOilPressure?:true,coolantMl:number,service:number,tyre?:number,tyrePressureLow?:true,wheelLooks?:VanWheelLooks,brakeCondition?:number,brakeRearCondition?:number,frontBody?:number,windows?:VanWindowsRead,cargoOpen?:true,starterFault?:true,batteryFault?:BatteryFailure,electricalLocked?:true,generatorFault?:true,charging?:true,engineTempC?:number,heatLocked?:true,coolantLeak?:true,low:boolean,lowFluids:boolean}

/** Coarse shared vehicle inspection data, not ledger identities. Ceil fuel
 * display so the last fraction of a liter never masquerades as an empty tank. */
export function vanStatus(w:World):VanStatus|undefined{
 const s=w.store;if(!w.geo||!s)return
 const tyre=weakestWheelCondition(s),wheelLooks=vanWheelLooks(s),headlights=vanHeadlightPublic(w),mud=bodyMudBand(s.van.bodyMud)
 return {...(mud?{bodyMudBand:mud}:{}),...(s.roots['van/trunk']?.cargoBlocked?{cargoBlocked:s.roots['van/trunk'].cargoBlocked}:{}),...(legacyTowCable(s)?{legacyTow:true as const}:{}),...(storedVanSpare(s)?{legacySpare:true as const}:{}),...(vanLocked(w)?{locked:true as const}:{}),...(lockGeneration(w)?{lockGeneration:lockGeneration(w)}:{}),...(vanHoodOpen(w)?{hoodOpen:true as const}:{}),...(vanHoodGeneration(w)?{hoodGeneration:vanHoodGeneration(w)}:{}),...(headlights?{headlights}:{}),...(vanCrankGeneration(w)?{crankGeneration:vanCrankGeneration(w)}:{}),...vanFeedRead(w),...(vanShockWeak(w)?{shockWeak:true as const}:{}),...(Math.round(vanPayload(w)*100)?{payloadPct:Math.round(vanPayload(w)*100)}:{}),...(vanExhaustFactor(w)>1?{exhaustNoise:vanExhaustFactor(w)}:{}),...(fuelLineLeakRate(s.van.fuelLine)?{fuelLeak:true as const}:{}),...(vanIntakeDeficit(w)>0?{airWeak:true as const}:{}),...(vanFeedStalled(w)?{feedLocked:true as const}:{}),...coolingStatus(w),...electricalStatus(w),...oilStatus(w),...brakeStatus(w),...bodyStatus(w),...vanWindowsStatus(w),...(s.roots["van/trunk"]?.opened&&s.roots["van/trunk"].open?{cargoOpen:true as const}:{}),...(starterFailed(w)?{starterFault:true as const}:{}),fuelMl:Math.ceil(s.van.fuel/100)*100,oilMl:Math.ceil(s.van.oil/100)*100,coolantMl:Math.ceil(s.van.coolant/100)*100,service:Math.ceil(s.van.service),tyre:tyre===undefined?undefined:Math.floor(tyre),...(wheelLooks?{wheelLooks}:{}),...(weakestWheelPressure(s)<70?{tyrePressureLow:true as const}:{}),low:s.van.fuel<=500,lowFluids:s.van.oil<300||s.van.coolant<500}
}
export function nearVanHull(w:World,p:Position,reach=.85){const v=w.sites[1];if((p.level??0)!==(v.level??0)||(p.track?.deck??0)!==(v.track?.deck??0))return false;const yaw=normalizeYaw(v.yaw),dx=p.x-v.x,dy=p.y-v.y;const forward=Math.abs(dx*Math.cos(yaw)+dy*Math.sin(yaw)),side=Math.abs(-dx*Math.sin(yaw)+dy*Math.cos(yaw));return Math.hypot(Math.max(0,forward-vanPhysics.halfLength),Math.max(0,side-vanPhysics.halfWidth))<=reach}
/** Nose-only reach. The native art and physics both use local +X as front. */
export function nearVanHood(w:World,p:Position){
 const van=w.sites[1]
 if(!w.geo||w.driver||!nearVanHull(w,p))return false
 const yaw=normalizeYaw(van.yaw),dx=p.x-van.x,dy=p.y-van.y
 return dx*Math.cos(yaw)+dy*Math.sin(yaw)>=vanPhysics.halfLength*.72
}
/** Rear doors and passenger-side cabin have disjoint reach. Work with the
 * current oriented 4.8m hull, not the old centre-radius placeholder. */
export function nearVanRear(w:World,p:Position){
 const van=w.sites[1]
 if(!w.geo||w.driver||Math.abs(van.speed??0)>.05||!nearVanHull(w,p))return false
 const yaw=normalizeYaw(van.yaw)
 return (p.x-van.x)*Math.cos(yaw)+(p.y-van.y)*Math.sin(yaw)<=-vanPhysics.halfLength+.12
}
export function nearVanGlove(w:World,p:Position){
 const van=w.sites[1]
 if(!w.geo||w.driver||Math.abs(van.speed??0)>.05||!nearVanHull(w,p))return false
 const yaw=normalizeYaw(van.yaw),dx=p.x-van.x,dy=p.y-van.y,forward=dx*Math.cos(yaw)+dy*Math.sin(yaw),side=Math.abs(-dx*Math.sin(yaw)+dy*Math.cos(yaw))
 return forward>=-.35&&forward<=1.55&&side>=vanPhysics.halfWidth*.80
}
export function starterFailed(w:World){
 if(!w.geo)return false
 if(!w.store)return !!w.vehicleStatus?.starterFault
 const part=w.store.items[w.store.equipment.auto_04]
 return !!part&&part.durability<15
}
// Once per successful cold start, not per driving tick or passenger.
export function wearStarter(w:World){
 const s=w.store;if(!w.geo||!s)return
 const part=s.items[s.equipment.auto_04];if(!part)return
 part.durability=Math.max(0,part.durability-0.4);touch(s,part)
}
export function vanHasFuel(w:World){return !w.geo||(w.store?.van.fuel??w.vehicleStatus?.fuelMl??1)>0}
/** Preserve legacy routes and the new driving kernel. Physical components
 * affect only the latest geographic vehicle; no change to steering geometry. */
export function vanSpeedLimit(w:World,base:number){
 if(!w.geo||!w.store)return base
 const t=weakestWheelCondition(w.store),s=w.store.van
 const tyre=Math.min(t===undefined?1:Math.max(.22,Math.min(1,t/35)),pressureFactor(weakestWheelPressure(w.store)))
 const fluids=s.coolant<500?.65:1
 return base*tyre*hardwareSpeedFactor(w)*fluids*heatSpeedFactor(w)*oilThrottleFactor(w)*bodySpeedFactor(w)*vanFeedFactor(w)*intakeTraction(vanIntakeDeficit(w))
}
/** Fictional gameplay quantities, in integer ml. Fractional remainder is
 * persisted to prevent losing fuel by stepping or reconnecting at low speed. */
export function burnVanFuel(w:World,meters:number,hz:number,terrain?:GripTerrain){
 const s=w.store;if(!w.geo||!s||!w.driver)return true
 const van=s.van,old=van.fuel,gdd=usesGddVehicleClasses(w)
 if(old<=0||vanHeatLocked(w)||electricalStalled(w)||oilStalled(w)||vanFeedStalled(w)||gdd&&!originalRunning(w))return false
 const remainder=Number.isFinite(van.fuelRemainder)?Math.max(0,van.fuelRemainder!):0
 const air=vanIntakeDeficit(w),idle=.20/hz,rate=vanClassSpec(w).travelMl,load=vanPayload(w),travel=Math.max(0,meters)*rate*payloadFuel(load),mapped=gdd?gddFuelUse(meters,rate,load,terrain,hz):0,use=gdd?remainder+(air?mapped*intakeFuel(air):mapped):air?remainder+(idle+travel)*intakeFuel(air):remainder+idle+travel
 const amount=gdd?wholeGddFuel(use):Math.floor(use);van.fuelRemainder=gdd?Math.max(0,use-amount):use-amount
 if(amount)van.fuel=Math.max(0,old-amount)
 if(van.fuel===0){van.fuelRemainder=0;const root=s.roots['van/installed'];if(root)touch(s,root);return false}
 return true
}
