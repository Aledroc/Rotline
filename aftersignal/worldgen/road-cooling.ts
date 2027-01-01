import {airDef,airHealthy,fanHeatPenalty} from './engine-air-spec.ts'
import {wearFan} from './engine-air.ts'
import type {World} from '../sim.ts'
import type {Ledger,Thing} from '../inventory/model.ts'
import {addRoot,issue,touch} from '../inventory/ledger.ts'
import {roadVehicleLabel,roadRunning,type RoadVehicle,validRoadKind,type RoadVehicleKind} from './road-vehicle-state.ts'
/** Native game-scale cooling system, distinct finite capacity by road body.
 * Same existing van thresholds/rates; not automobile engineering claims. */
const capacities:Record<RoadVehicleKind,number>={sedan:5500,hatchback:4500,coupe:5000,pickup:7500,wagon:6000,suv:8000,minivan:6500,minibus:8000,ambulance:8500,boxtruck:10500,flatbed:11000}
export const roadCoolantCapacity=(kind:RoadVehicleKind)=>capacities[kind]
const room=20,derate=100,stop=115,restart=95
const approach=(v:number,to:number,step:number)=>v<to?Math.min(v+step,to):Math.max(v-step,to)
export type RoadCoolingMounted={part:string,fan?:string,generation:number,coolant:number,temp:number}
export type RoadCoolingRead={tempC:number,fanFault?:true,radiatorFault?:true,coolantLeak?:true,lowCoolant?:true}
export const roadCoolingKey=(id:string)=>id+'/cooling-installed'
export function roadRadiator(s:Ledger,v:Pick<RoadVehicle,'id'>):Thing|undefined{
 const key=s.roadCooling?.[v.id]?.part,p=key?s.items[key]:undefined
 return p?.definitionId==='auto_05'&&p.parent===roadCoolingKey(v.id)?p:undefined
}
export function roadFan(s:Ledger,v:Pick<RoadVehicle,'id'>):Thing|undefined{
 const key=s.roadCooling?.[v.id]?.fan,p=key?s.items[key]:undefined
 return p?.definitionId===airDef.fan&&p.parent===roadCoolingKey(v.id)?p:undefined
}
export function validRoadCooling(s:Ledger){
 if(s.roadCooling!==undefined&&(!s.roadCooling||typeof s.roadCooling!=='object'||Array.isArray(s.roadCooling)))return false
 const shared=new Set(Object.values(s.equipment))
 for(const [id,r] of Object.entries(s.roadCooling??{})){
  const [prefix,kind,num,...extra]=id.split('/'),root=s.roots[roadCoolingKey(id)],p=roadRadiator(s,{id})
  if(prefix!=='road'||!validRoadKind(kind)||!num||!(/^[1-9][0-9]?$/).test(num)||extra.length||!r||root?.kind!=='installed'||root.owner||root.where||root.contents.length!==(r.fan===undefined?1:2)||!p||p.count!==1||!root.contents.includes(p.id)||shared.has(p.id)||!Number.isSafeInteger(r.generation)||r.generation<0||!Number.isInteger(r.coolant)||r.coolant<0||r.coolant>roadCoolantCapacity(kind)||!Number.isFinite(r.temp)||r.temp<room||r.temp>130)return false
  if(r.fan!==undefined){const fan=roadFan(s,{id});if(!fan||fan.count!==1||!root.contents.includes(fan.id)||shared.has(fan.id))return false}
 }
 for(const b of Object.values(s.roots))if(b.id.endsWith('/cooling-installed')&&!Object.hasOwn(s.roadCooling??{},b.id.slice(0,-'/cooling-installed'.length)))return false
 return true
}
export function initializeRoadCooling(w:World){
 const s=w.store;if(!s||!w.roadVehicles?.length)return
 const mounted=s.roadCooling??={}
 for(const v of w.roadVehicles){const key=roadCoolingKey(v.id)
  if(mounted[v.id]){if(!s.roots[key])throw Error('Потерян радиатор '+v.id);continue}
  if(s.roots[key]||v.heatLocked)throw Error('Потеряно охлаждение '+v.id)
  const root=addRoot(s,key,'installed',roadVehicleLabel(v)+' · установленный радиатор'),p=issue(s,root,'auto_05');mounted[v.id]={part:p.id,generation:0,coolant:roadCoolantCapacity(v.kind),temp:room}
 }
}
export function initializeRoadFans(w:World){
 const s=w.store;if(!s||!w.roadVehicles?.length)return
 for(const v of w.roadVehicles){const r=s.roadCooling?.[v.id],root=s.roots[roadCoolingKey(v.id)];if(!r||!root)throw Error('Нет охлаждения '+v.id)
  if(r.fan!==undefined){if(!roadFan(s,v))throw Error('Потерян вентилятор '+v.id);continue}r.fan=issue(s,root,airDef.fan).id
 }
}
export function roadCoolingTemperature(w:World,v:RoadVehicle){return w.store?.roadCooling?.[v.id]?.temp??v.cooling?.tempC??room}
export function roadRadiatorLeakRate(s:Ledger,v:RoadVehicle){const p=roadRadiator(s,v);return p?Math.ceil(Math.max(0,35-p.durability)*1.2):0}
export function roadCoolingFactor(w:World,v:RoadVehicle){
 if(v.heatLocked)return 0
 const r=w.store?.roadCooling?.[v.id];if(!r)return 1
 return (r.temp<derate?1:.55)*(r.coolant<roadCoolantCapacity(v.kind)/12?.65:1)
}
/** Healthy historical public frame shape unchanged: only actual fault/heat
 * or low-coolant state gets a coarse readout. Exact liters and part are
 * private, available at the corresponding physically opened panel. */
export function roadCoolingRead(w:World,v:RoadVehicle):RoadCoolingRead|undefined{
 const s=w.store;if(!s)return v.cooling
 const r=s.roadCooling?.[v.id];if(!r)return
 const fanFault=(roadFan(s,v)?.durability??100)<airHealthy,fault=roadRadiatorLeakRate(s,v)>0,low=r.coolant<roadCoolantCapacity(v.kind)/12
 if(!fanFault&&!fault&&!low&&!v.heatLocked&&r.temp<derate)return
 return {tempC:Math.round(r.temp/5)*5,...(fanFault?{fanFault:true as const}:{}),...(fault?{radiatorFault:true as const}:{}),...(fault&&r.coolant>0?{coolantLeak:true as const}:{}),...(low?{lowCoolant:true as const}:{})}
}
/** Exactly once per engine second. A parked, already-cool car is constant
 * and early-out. Actual running leak/heat/wear; real stall latched until
 * sufficiently cooled and driver has left the seat. No part magically
 * replenishes fluid. */
export function advanceRoadCooling(w:World,v:RoadVehicle){
 const s=w.store,r=s?.roadCooling?.[v.id];if(!s||!r)return false
 const running=roadRunning(v),t=r.temp
 if(!running){
  if(t>room)r.temp=approach(t,room,t>=85?2.5:1)
  if(v.heatLocked&&!v.driver&&r.temp<=restart)delete v.heatLocked
  return !!v.heatLocked
 }
 const speed=Math.max(0,Math.abs(v.speed)),rad=roadRadiator(s,v),fan=roadFan(s,v)
 if(r.coolant>0)r.coolant=Math.max(0,r.coolant-roadRadiatorLeakRate(s,v))
 const fluid=Math.max(0,Math.min(1,r.coolant/(roadCoolantCapacity(v.kind)/5))),target=82+Math.min(6,speed*.5)+(1-fluid)*48+fanHeatPenalty(fan?.durability??100,speed)
 r.temp=approach(t,target,fluid>=1?1.7:4.5-2.5*fluid)
 if(rad&&rad.durability>0){const before=Math.floor(rad.durability);rad.durability=Math.max(0,rad.durability-speed*.001-(r.temp>=derate?.12:0));if(Math.floor(rad.durability)!==before)touch(s,rad)}
 wearFan(s,fan,speed,r.temp)
 if(r.temp>=stop){v.heatLocked=true;return true}
 return false
}
