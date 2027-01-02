import {tickHour} from './catalog.ts'
import type {Thing} from './model.ts'

/** Fictional gameplay temperature only; no real food-safety recommendation.
 * One elapsed cooling sample for existing actual cooked food, not age reset
 * or passive reheating. The rim of the hot-meal bonus is a stable threshold. */
export const hotMealMin=40
export const cookedHalfLife=tickHour/4
export const cookedSolid=(v:Thing)=>v.cooked===true&&!v.fluid
export const hotMealReady=(v:Thing)=>cookedSolid(v)&&Number.isFinite(v.tempC)&&v.tempC>=hotMealMin
export function coolCooked(current:number,ambient:number,ticks:number){
 if(ticks<=0||current<=ambient)return current
 const left=(current-ambient)*Math.pow(.5,Math.min(64,ticks/cookedHalfLife))
 return left<.01?ambient:ambient+left
}
