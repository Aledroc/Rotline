import type {Ledger,Thing} from '../inventory/model.ts'
import type {World} from '../sim.ts'
import type {RoadVehicle} from './road-vehicle-state.ts'
import type {WheelSlot,WheelLook} from './van-wheels.ts'
export const rimDefs=['auto_30','auto_17','auto_31'] as const
export const rimDefinition=(size:'S'|'M'|'L')=>rimDefs[['S','M','L'].indexOf(size)]
export const spareDefinition='auto_18' as const
export const isSpare=(p:Thing|undefined)=>p?.definitionId===spareDefinition
/** One physical complete M assembly: tyre durability and pressure remain
 * native. The rim has its own condition on the same unique item. Historical
 * loose spare omitted this field, so its physical condition is the default. */
export const rimCondition=(p:Thing|undefined)=>p?(isSpare(p)?p.spareRimCondition??p.durability:p.durability):undefined
export function setRimCondition(p:Thing,n:number){if(isSpare(p))p.spareRimCondition=n;else p.durability=n}
export function validSpareCondition(p:Thing){return p.spareRimCondition===undefined||isSpare(p)&&p.count===1&&Number.isFinite(p.spareRimCondition)&&p.spareRimCondition>=0&&p.spareRimCondition<=100}
export type JackPhase='prepared'|'fitted' // absent phase = historical/actual stripped
export type WheelHardware={hubs:Record<WheelSlot,string>,rims:Record<WheelSlot,string>,generation:Record<WheelSlot,number>,hubMin:number,rimMin:number,removed?:{slot:WheelSlot,jack:string,phase?:JackPhase,operator?:string},legacyRim?:'fl',legacyRimId?:string}
export const hardwareRoot=(id:string)=>id==='van'?'van/installed':id+'/hardware-installed'
export const wheelHardware=(s:Ledger,id:string)=>id==='van'?s.van.hardware:s.roadHardware?.[id]
export const liftedWheel=(s:Ledger|undefined,id:string)=>s&&wheelHardware(s,id)?.removed?.slot
export const removedWheel=(s:Ledger|undefined,id:string)=>{const a=s&&wheelHardware(s,id)?.removed;return a&&!a.phase?a.slot:undefined}
export function wheelStage(s:Ledger,id:string,k:WheelSlot):3|4|undefined{const r=wheelHardware(s,id);return r?.removed?.slot===k&&!r.removed.phase?r.rims[k]?4:3:undefined}
/** 0–4 are the exact accepted historical appearance. Intact/worn/flat
 * wheel on a real mounted jack is 5/6/7; never fake a removed wheel. */
export function wheelVisualStage(s:Ledger,id:string,k:WheelSlot,base:0|1|2):WheelLook{
 const r=wheelHardware(s,id);if(r?.removed?.slot!==k)return base
 return r.removed.phase?(base+5) as WheelLook:r.rims[k]?4:3
}
export function liftedVehicle(w:World,v?:RoadVehicle){const id=v?.id??'van';if(w.store)return liftedWheel(w.store,id);const looks=v?.wheelLooks??(!v?w.vehicleStatus?.wheelLooks:undefined);const k=looks?.findIndex(n=>n>=3)??-1;return k<0?undefined:([ 'fl','fr','rl','rr' ] as const)[k]}
export function hardwareSpeedFactor(w:World,v?:RoadVehicle){const r=w.store&&wheelHardware(w.store,v?.id??'van');return r?Math.max(.22,Math.min(1,Math.min(r.hubMin,r.rimMin)/35)):1}
/** Prior generic install of auto_18 represented one unused stored spare.
 * Keep its exact physical ID in place until the player retrieves it. */
export function storedVanSpare(s:Ledger|undefined){const p=s&&s.items[s.equipment.auto_18];return p&&p.parent==='van/installed'&&isSpare(p)&&p.count===1?p:undefined}
