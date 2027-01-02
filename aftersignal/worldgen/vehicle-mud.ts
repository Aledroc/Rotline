import type {VehicleTraction} from './vehicle-traction.ts'
/** Cosmetic only. Actual accepted movement already supplies the exact
 * cached native traction row. No terrain query, physics, condition, wear,
 * item, revision or additional checkpoint is created by mud. */
export const mudLimit=8
export type BodyMudBand=1|2
export type BodyMudStore={bodyMud?:number}
export function validBodyMud(value:unknown){return value===undefined||typeof value==='number'&&Number.isFinite(value)&&value>=0&&value<=mudLimit}
export function bodyMudBand(value:unknown):BodyMudBand|undefined{
 return typeof value==='number'&&validBodyMud(value)?value>=4?2:value>=1?1:undefined:undefined
}
export function advanceBodyMud(state:BodyMudStore,metres:number,traction:Pick<VehicleTraction,'terrain'|'wet'>,weather:{tempC:number,snow?:boolean},ground:boolean){
 if(!ground||!Number.isFinite(metres)||metres<=0||!traction.wet||weather.snow===true||!Number.isFinite(weather.tempC)||weather.tempC<=0||!validBodyMud(state.bodyMud))return
 const old=state.bodyMud??0
 // This is a finite visual tuning: one band after 1m and another
 // after 4m of real wet soft terrain; rain on paved travel washes
 // only .18 units/metre. No idle/dry-time or collision changes.
 const next=traction.terrain==='earth'||traction.terrain==='gravel'?Math.min(mudLimit,old+metres):traction.terrain==='paved'?Math.max(0,old-metres*.18):old
 if(next===old)return
 if(next)state.bodyMud=next;else delete state.bodyMud
}
