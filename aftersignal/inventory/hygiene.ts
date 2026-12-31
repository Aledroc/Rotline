import {definition} from './catalog.ts'
import type {Thing} from './model.ts'
/** Fictional Rotline balancing: actual native object volume determines
 * water spent. These are not real hygiene or disinfection instructions. */
const wetWash=new Set(['wash_01','wash_03','wash_04','wash_06','wash_10'])
const reusable=new Set(['wash_03','wash_04'])
const dryClean=new Set(['wash_05','wash_07'])
const gear=new Set(['wear','guard','carry','home','camp','kitchen','tools','wash','clinic'])
export const washable=(v:Thing)=>gear.has(definition(v.definitionId).tag)
export const washItemMl=(v:Thing)=>Math.max(150,Math.min(600,100+50*Math.ceil(definition(v.definitionId).volumeMl*v.count/1000)))
export const needsWashWater=(id:string)=>wetWash.has(id)
export const reusableWash=(id:string)=>reusable.has(id)
export const bodyWash=(id:string)=>id==='wash_01'?65:id==='wash_07'?35:id==='wash_05'?12:0
export const itemWash=(id:string)=>id==='wash_07'?35:id==='wash_05'?12:45
export function hygieneHint(id:string){
 if(id==='wash_01')return ['Грязь тела · 100 мл чистой игровой воды; грязные вещи · 150–600 мл в зависимости от объёма.']
 if(needsWashWater(id))return ['Грязные вещи · 150–600 мл игровой воды в зависимости от объёма. Подходит техническая вода или запас крана.']
 if(dryClean.has(id))return ['Одноразовая сухая/готовая салфетка · удаляет часть грязи, не расходует воду.']
 if(id==='wash_02')return ['Снижает промокание выбранной вещи или героя, не смывает грязь.']
 return []
}
