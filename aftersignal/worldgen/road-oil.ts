import type {World} from '../sim.ts'
import type {Ledger,Thing} from '../inventory/model.ts'
import {addRoot,issue,touch} from '../inventory/ledger.ts'
import {roadVehicleLabel,roadRunning,type RoadVehicle,validRoadKind,type RoadVehicleKind} from './road-vehicle-state.ts'
import {roadCoolingTemperature} from './road-cooling.ts'
import type {OilFailure} from './van-oil.ts'
/** Native game-scale lubrication; physical mounted filter/finite tank,
 * shared van thresholds scaled by each genuine road body. */
const capacities:Record<RoadVehicleKind,number>={sedan:4000,hatchback:3500,coupe:4000,pickup:6000,wagon:4500,suv:6500,minivan:5000,minibus:6500,ambulance:7000,boxtruck:8500,flatbed:9500}
export const roadOilCapacity=(k:RoadVehicleKind)=>capacities[k]
export const roadOilHealthy=(k:RoadVehicleKind)=>Math.ceil(roadOilCapacity(k)*4/15)
export const roadOilLow=(k:RoadVehicleKind)=>Math.ceil(roadOilCapacity(k)/30)
export type RoadOilMounted={part:string,generation:number,oil:number,remainder:number,engine:number}
export type RoadOilRead={engine:number,filterFault?:true,lowPressure?:true,fault?:OilFailure}
export const roadOilKey=(id:string)=>id+'/oil-installed'
export function roadOilFilter(s:Ledger,v:Pick<RoadVehicle,'id'>):Thing|undefined{
 const key=s.roadOil?.[v.id]?.part,p=key?s.items[key]:undefined
 return p?.definitionId==='auto_08'&&p.parent===roadOilKey(v.id)?p:undefined
}
export function validRoadOil(s:Ledger){
 if(s.roadOil!==undefined&&(!s.roadOil||typeof s.roadOil!=='object'||Array.isArray(s.roadOil)))return false
 const shared=new Set(Object.values(s.equipment))
 for(const [id,r] of Object.entries(s.roadOil??{})){
  const [prefix,kind,num,...extra]=id.split('/'),root=s.roots[roadOilKey(id)],p=roadOilFilter(s,{id})
  if(prefix!=='road'||!validRoadKind(kind)||!num||!(/^[1-9][0-9]?$/).test(num)||extra.length||!r||root?.kind!=='installed'||root.owner||root.where||root.contents.length!==1||!p||p.count!==1||root.contents[0]!==p.id||shared.has(p.id)||!Number.isSafeInteger(r.generation)||r.generation<0||!Number.isInteger(r.oil)||r.oil<0||r.oil>roadOilCapacity(kind)||!Number.isFinite(r.remainder)||r.remainder<0||r.remainder>=1||!Number.isFinite(r.engine)||r.engine<0||r.engine>100)return false
 }
 for(const b of Object.values(s.roots))if(b.id.endsWith('/oil-installed')&&!Object.hasOwn(s.roadOil??{},b.id.slice(0,-'/oil-installed'.length)))return false
 return true
}
export function initializeRoadOil(w:World){
 const s=w.store;if(!s||!w.roadVehicles?.length)return
 const mounted=s.roadOil??={}
 for(const v of w.roadVehicles){const key=roadOilKey(v.id)
  if(mounted[v.id]){if(!s.roots[key])throw Error('Потерян масляный фильтр '+v.id);continue}
  if(s.roots[key]||v.oilLocked)throw Error('Потеряна система смазки '+v.id)
  const root=addRoot(s,key,'installed',roadVehicleLabel(v)+' · установленный масляный фильтр'),p=issue(s,root,'auto_08');mounted[v.id]={part:p.id,generation:0,oil:roadOilCapacity(v.kind),remainder:0,engine:100}
 }
}
export function roadOilPressure(w:World,v:RoadVehicle){
 const s=w.store,r=s?.roadOil?.[v.id];if(!s||!r)return v.oil?.lowPressure?.5:1
 return Math.min(1,r.oil/roadOilHealthy(v.kind))*Math.max(.25,Math.min(1,(roadOilFilter(s,v)?.durability??100)/35))
}
export function roadOilLeakRate(s:Ledger,v:RoadVehicle){const p=roadOilFilter(s,v);return p?Math.max(0,35-p.durability)*.8:0}
export function roadOilFailure(w:World,v:RoadVehicle):OilFailure|undefined{
 const r=w.store?.roadOil?.[v.id];if(!r)return v.oil?.fault
 if(r.engine<10)return 'engine'
 if(r.oil<roadOilLow(v.kind))return 'oil'
}
export function roadOilFactor(w:World,v:RoadVehicle){
 if(v.oilLocked||roadOilFailure(w,v))return 0
 const r=w.store?.roadOil?.[v.id];if(!r)return 1
 return Math.max(.25,Math.min(1,r.engine/65))*(.4+.6*roadOilPressure(w,v))
}
export function roadOilRead(w:World,v:RoadVehicle):RoadOilRead|undefined{
 const s=w.store,r=s?.roadOil?.[v.id];if(!s||!r)return v.oil
 const fault=roadOilFailure(w,v),filterFault=roadOilLeakRate(s,v)>0,low=roadOilPressure(w,v)<.6
 if(!fault&&!filterFault&&!low&&r.engine>=65&&!v.oilLocked)return
 return {engine:Math.floor(r.engine/5)*5,...(filterFault?{filterFault:true as const}:{}),...(low?{lowPressure:true as const}:{}),...(fault?{fault}:{})}
}
/** Exactly once per actually running engine second. True ml and persisted
 * fractional carry; oil loss cannot repair wear, parked time is free. */
export function advanceRoadOil(w:World,v:RoadVehicle){
 const s=w.store,r=s?.roadOil?.[v.id];if(!s||!r)return false
 if(!v.driver){delete v.oilLocked;return false}
 if(v.oilLocked)return true
 if(!roadRunning(v))return false
 const filter=roadOilFilter(s,v),speed=Math.abs(v.speed),usage=r.remainder+.12+speed*.035+roadOilLeakRate(s,v),amount=Math.min(r.oil,Math.floor(usage))
 r.oil=Math.max(0,r.oil-amount);r.remainder=r.oil>0?usage-Math.floor(usage):0
 const pressure=roadOilPressure(w,v),wear=(1-pressure)+speed*.002+(roadCoolingTemperature(w,v)>=100?.08:0)
 r.engine=Math.max(0,Math.min(100,r.engine-wear))
 if(filter&&filter.durability>0){const bucket=Math.floor(filter.durability);filter.durability=Math.max(0,filter.durability-.003-speed*.001-(1-pressure)*.04);if(Math.floor(filter.durability)!==bucket)touch(s,filter)}
 if(roadOilFailure(w,v)){v.oilLocked=true;return true}
 return false
}
