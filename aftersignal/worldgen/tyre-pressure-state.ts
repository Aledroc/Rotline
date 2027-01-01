import type {Thing} from '../inventory/model.ts'
/** Abstract gameplay pressure in percent of the tyre's normal inflation;
 * not real engineering PSI. Missing fields are the exact old full tyre. */
export const pressureDefs=['auto_14','auto_15','auto_16','auto_18'] as const
export const tyrePressure=(p:Thing|undefined)=>p?.tyrePressure??100
export const pressureFactor=(p:number)=>p>=70?1:.22+.78*Math.max(0,p/70)
export const tyrePressureBand=(n:number)=>n===0?'Спущена':n<30?'Критически низкое':n<70?'Низкое':n<100?'Ниже нормы':'Норма'
export const pressureLook=(p:Thing|undefined):0|1|2=>tyrePressure(p)===0?2:tyrePressure(p)<45?1:0
export const tyreStressLimit=4
export function setTyrePressure(p:Thing,n:number){const value=Math.round(Math.max(0,Math.min(100,n)));if(value===100&&!p.tyrePunctured)delete p.tyrePressure;else p.tyrePressure=value}
export function validTyrePressure(p:Thing){
 if(p.tyrePressure===undefined&&p.tyrePunctured===undefined&&p.tyreStress===undefined)return true
 return pressureDefs.some(d=>d===p.definitionId)&&p.count===1&&(p.tyrePressure===undefined||Number.isInteger(p.tyrePressure)&&p.tyrePressure>=0&&p.tyrePressure<=100)&&
  (p.tyrePunctured===undefined||p.tyrePunctured===true&&p.tyrePressure!==undefined&&p.tyrePressure<=65&&p.tyreStress===undefined)&&
  (p.tyreStress===undefined||Number.isFinite(p.tyreStress)&&p.tyreStress>0&&p.tyreStress<tyreStressLimit)
}
