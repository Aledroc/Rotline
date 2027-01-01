import {airHealthy,fanHeatPenalty} from './engine-air-spec.ts'
import {vanAirPart,wearFan} from './engine-air.ts'
import type {World} from '../sim.ts'
import {touch} from '../inventory/ledger.ts'

/** Deliberately game-scale values, not a simulation of automotive engineering.
 * One vehicle, one second, constant work. No per-player or entity search. */
const room=20,derate=100,stop=115,restart=95
const approach=(v:number,to:number,step:number)=>v<to?Math.min(v+step,to):Math.max(v-step,to)
export const coolingTemperature=(w:World)=>w.store?.van.engineTemp??w.vehicleStatus?.engineTempC??room
export const vanHeatLocked=(w:World)=>!!w.geo&&(w.store?!!w.store.van.heatLocked:!!w.vehicleStatus?.heatLocked)
export function radiatorLeakRate(w:World){
 const s=w.store;if(!s)return 0
 const radiator=s.items[s.equipment.auto_05];if(!radiator)return 0
 return Math.ceil(Math.max(0,35-radiator.durability)*1.2)
}
export function coolingStatus(w:World){
 const s=w.store;if(!s)return {}
 return {engineTempC:Math.round(coolingTemperature(w)/5)*5,...(s.van.heatLocked?{heatLocked:true as const}:{}),
  ...((vanAirPart(s,'fan')?.durability??100)<airHealthy?{fanFault:true as const}:{}),...(radiatorLeakRate(w)>0&&s.van.coolant>0?{coolantLeak:true as const}:{})}
}
export function heatSpeedFactor(w:World){
 if(vanHeatLocked(w))return 0
 const temperature=coolingTemperature(w)
 return temperature<derate?1:.55
}
/** Returns true when the driver must remain parked. A stall is latched until
 * the vehicle is sufficiently cool AND the driver has left the seat. Losing
 * or replacing a part must never refill the fluid tank. */
export function advanceVanCooling(w:World){
 const s=w.store;if(!s||!w.geo)return false
 const v=s.van,rad=s.items[s.equipment.auto_05],fan=vanAirPart(s,'fan')
 const running=!!w.driver&&v.fuel>0&&!v.heatLocked&&!v.electricalLocked&&!v.oilLocked&&!v.feedLocked
 const t=Number.isFinite(v.engineTemp)?Math.max(room,Math.min(130,v.engineTemp!)):room
 if(!running){
  if(t>room)v.engineTemp=approach(t,room,t>=85?2.5:1.0)
  else if(v.engineTemp!==undefined)v.engineTemp=room
  if(v.heatLocked&&!w.driver&&(v.engineTemp??room)<=restart){delete v.heatLocked}
  return !!v.heatLocked
 }
 const speed=Math.max(0,Math.abs(w.sites[1].speed??0))
 const previous=v.coolant
 // A faulty radiator leaks only while the engine is operating, not every time
 // a player approaches it or while the world is unloaded.
 if(previous>0)v.coolant=Math.max(0,previous-radiatorLeakRate(w))
 const coolant=Math.max(0,Math.min(1,v.coolant/1200))
 const target=82+Math.min(6,speed*.5)+(1-coolant)*48+fanHeatPenalty(fan?.durability??100,speed)
 v.engineTemp=approach(t,target,coolant>=1?1.7:4.5-2.5*coolant)
 // Physical wear from driving and the overheated operating interval.
 // Publish a ledger revision only on whole condition point crossings.
 if(rad&&rad.durability>0){
  const bucket=Math.floor(rad.durability)
  rad.durability=Math.max(0,rad.durability-speed*.001-(v.engineTemp>=derate?.12:0))
  if(Math.floor(rad.durability)!==bucket)touch(s,rad)
 }
 wearFan(s,fan,speed,v.engineTemp)
 if(v.engineTemp>=stop){v.heatLocked=true;return true}
 return false
}
