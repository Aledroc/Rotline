import {tickHour,waterTypes} from './catalog.ts'
import type {Thing} from './model.ts'

/** Rotline's fictional GDD balance, not a real-water safety specification.
 * One complete portable portion per manual action; larger reserves must be
 * poured into a small vessel. A future autonomous station is separate. */
export const filterCapacityMl=60000,filterRateMl=4000,filterPortionMl=1000,filterReplaceMs=2000
export const isFilterSupply=(id:string)=>id==='camp_08'||id==='camp_09'
export const conditionResource=(durability:number)=>Math.floor(filterCapacityMl*Math.max(0,Math.min(100,durability))/100)
/** A legacy used tool never receives a better cartridge than its recorded
 * condition. New physical filter issues receive one full internal cartridge.
 * Body repair cannot increase a persisted remaining volume. */
export const filterRemaining=(v:Thing)=>v.filterMl??conditionResource(v.durability)
export const filterDurationMs=(v:Thing,target:Thing)=>v.definitionId==='camp_09'?filterReplaceMs:Math.ceil((target.fluid?.ml??0)*tickHour/filterRateMl)*50
export function filterReason(v:Thing,target:Thing|undefined,collecting=false){
 if(v.durability<=0)return v.definitionId==='camp_09'?'Картридж повреждён':'Корпус фильтра сломан'
 if(v.definitionId==='camp_09'){
  if(!target||target.definitionId!=='camp_08')return 'Выберите свой фильтр для замены картриджа'
  if(target.durability<=0)return 'Сначала почините корпус фильтра'
  if(conditionResource(v.durability)<=filterRemaining(target))return 'Установленный картридж не хуже сменного'
  return ''
 }
 if(filterRemaining(v)===0)return 'Картридж израсходован · замените'
 if(!target?.fluid||!waterTypes.includes(target.fluid.type)||target.fluid.quality>=80)return 'Выберите ёмкость с технической водой'
 if(target.definitionId==='camp_15'||collecting)return 'Перелейте техническую воду из сборника в переносную тару для очистки'
 if(target.fluid.ml>filterPortionMl)return 'Перелейте порцию до 1 л в переносную тару'
 if(filterRemaining(v)<target.fluid.ml)return filterRemaining(v)?'Не хватает ресурса картриджа · уменьшите порцию или замените':'Картридж израсходован · замените'
 return ''
}
export const validFilterResource=(v:Thing)=>v.filterMl===undefined||v.definitionId==='camp_08'&&Number.isSafeInteger(v.filterMl)&&v.filterMl>=0&&v.filterMl<=filterCapacityMl
