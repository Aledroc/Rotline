import type {Ledger} from '../inventory/model.ts'
import type {World} from '../sim.ts'
import type {RoadVehicle} from './road-vehicle-state.ts'
import type {WheelSlot} from './van-wheels.ts'
export const rimDefs=['auto_30','auto_17','auto_31'] as const
export const rimDefinition=(size:'S'|'M'|'L')=>rimDefs[['S','M','L'].indexOf(size)]
export type WheelHardware={hubs:Record<WheelSlot,string>,rims:Record<WheelSlot,string>,generation:Record<WheelSlot,number>,hubMin:number,rimMin:number,removed?:{slot:WheelSlot,jack:string},legacyRim?:'fl',legacyRimId?:string}
export const hardwareRoot=(id:string)=>id==='van'?'van/installed':id+'/hardware-installed'
export const wheelHardware=(s:Ledger,id:string)=>id==='van'?s.van.hardware:s.roadHardware?.[id]
export const removedWheel=(s:Ledger|undefined,id:string)=>s&&wheelHardware(s,id)?.removed?.slot
export function wheelStage(s:Ledger,id:string,k:WheelSlot):3|4|undefined{const r=wheelHardware(s,id);return r?.removed?.slot===k?r.rims[k]?4:3:undefined}
export function liftedVehicle(w:World,v?:RoadVehicle){const id=v?.id??'van';if(w.store)return removedWheel(w.store,id);const looks=v?.wheelLooks??(!v?w.vehicleStatus?.wheelLooks:undefined);const k=looks?.findIndex(n=>n===3||n===4)??-1;return k<0?undefined:([ 'fl','fr','rl','rr' ] as const)[k]}
export function hardwareSpeedFactor(w:World,v?:RoadVehicle){const r=w.store&&wheelHardware(w.store,v?.id??'van');return r?Math.max(.22,Math.min(1,Math.min(r.hubMin,r.rimMin)/35)):1}
