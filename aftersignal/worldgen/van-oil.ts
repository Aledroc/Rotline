import type {Ledger} from '../inventory/model.ts'
import type {World} from '../sim.ts'
import {touch} from '../inventory/ledger.ts'
export const engineServicePrice={gasket:1,lubricant:1,oilMl:250,restore:14,cap:85} as const
export type OilFailure='oil'|'engine'
export function validOilState(s:Ledger){const v=s.van;return (v.engineCondition===undefined||Number.isFinite(v.engineCondition)&&v.engineCondition>=0&&v.engineCondition<=100&&Number.isSafeInteger(v.oil)&&v.oil>=0&&v.oil<=4500)&&(v.oilRemainder===undefined||Number.isFinite(v.oilRemainder)&&v.oilRemainder>=0&&v.oilRemainder<1)&&(v.oilLocked===undefined||typeof v.oilLocked==='boolean')}
const low=150,healthy=1200
export function oilFilter(w:World){
 const s=w.store;if(!s)return
 const filter=s.items[s.equipment.auto_08]
 return filter?.definitionId==='auto_08'&&filter.parent==='van/installed'?filter:undefined
}
export const engineHealth=(w:World)=>w.store?.van.engineCondition??w.vehicleStatus?.engineCondition??100
export function oilPressure(w:World){
 const s=w.store;if(!s)return w.vehicleStatus?.lowOilPressure?.5:1
 const condition=oilFilter(w)?.durability??100
 return Math.min(1,s.van.oil/healthy)*Math.max(.25,Math.min(1,condition/35))
}
export function oilLeakRate(w:World){
 const part=oilFilter(w)
 return part?Math.max(0,35-part.durability)*.8:0
}
export function oilFailure(w:World):OilFailure|undefined{
 if(!w.geo)return
 if(!w.store)return w.vehicleStatus?.oilFault
 if(engineHealth(w)<10)return 'engine'
 if(w.store.van.oil<low)return 'oil'
}
export function oilStalled(w:World){return !!w.geo&&(w.store?!!w.store.van.oilLocked:!!w.vehicleStatus?.oilLocked)}
export function clearOilStall(w:World){if(w.store&&!w.driver)delete w.store.van.oilLocked}
export function oilStatus(w:World){
 const fail=oilFailure(w)
 return {engineCondition:Math.floor(engineHealth(w)),...(fail?{oilFault:fail}:{}),...(oilStalled(w)?{oilLocked:true as const}:{}),
  ...(oilPressure(w)<.6?{lowOilPressure:true as const}:{}),...(oilLeakRate(w)>0?{oilLeak:true as const}:{})}
}
export function oilThrottleFactor(w:World){
 if(oilStalled(w)||oilFailure(w))return 0
 return Math.max(.25,Math.min(1,engineHealth(w)/65))*(.4+.6*oilPressure(w))
}
/** Game-scale lubricant consumption, damage and protective stall. Exactly
 * one update per engine second. Never consumes oil while parked or stopped.
 * The original finite integer oil tank is still the source of every ml. */
export function advanceVanOil(w:World){
 const s=w.store;if(!s||!w.geo)return false
 const v=s.van
 if(!w.driver){clearOilStall(w);return false}
 if(v.oilLocked)return true
 if(v.fuel<=0||v.heatLocked||v.electricalLocked||v.feedLocked)return false
 const filter=oilFilter(w),speed=Math.abs(w.sites[1].speed??0)
 const previous=Math.max(0,Number.isFinite(v.oilRemainder)?v.oilRemainder!:0)
 const usage=previous+.12+speed*.035+oilLeakRate(w)
 const amount=Math.min(v.oil,Math.floor(usage))
 v.oil=Math.max(0,v.oil-amount);v.oilRemainder=v.oil>0?usage-Math.floor(usage):0
 const pressure=oilPressure(w)
 const wear=(1-pressure)*1.0+speed*.002+(v.engineTemp!==undefined&&v.engineTemp>=100?.08:0)
 v.engineCondition=Math.max(0,Math.min(100,engineHealth(w)-wear))
 if(filter&&filter.durability>0){
  const bucket=Math.floor(filter.durability)
  filter.durability=Math.max(0,filter.durability-.003-speed*.001-(1-pressure)*.04)
  if(Math.floor(filter.durability)!==bucket)touch(s,filter)
 }
 if(oilFailure(w)){v.oilLocked=true;return true}
 return false
}
