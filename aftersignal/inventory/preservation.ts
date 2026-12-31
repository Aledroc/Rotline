import {definition,tickHour} from './catalog.ts'
import type {Thing} from './model.ts'
/** Fictional preservation using the same weighted game-age clock. Deliberately
 * retain all existing mass/volume/nutrition; this is not food-safety advice. */
export const driedHours=240
const names:Record<string,string>={fresh_02:'Сушёная морковь',fresh_04:'Сушёный томат',fresh_07:'Сушёное яблоко',fresh_08:'Сушёная груша'}
export const driedName=(id:string)=>Object.hasOwn(names,id)?names[id]:undefined
export const dryable=(v:Thing)=>!!driedName(v.definitionId)&&!v.preserved&&!v.cooked&&!v.meal&&!v.prepared&&!v.fluid&&!v.ration&&v.durability>0&&v.warm<definition(v.definitionId).life*tickHour
/** No reset to pristine food: 40% raw age remains 40% of dried life. */
export const driedWarm=(v:Thing)=>v.warm*driedHours/definition(v.definitionId).life
export const projectedDryHours=(v:Thing)=>Math.max(0,driedHours-driedWarm(v)/tickHour)
export const validPreserved=(v:Thing)=>v.preserved==='dried'&&!!driedName(v.definitionId)&&!v.cooked&&!v.meal&&!v.fluid&&!v.ration
