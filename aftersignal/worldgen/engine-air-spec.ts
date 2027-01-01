/** Native game-scale airflow and intake. Normal parts preserve existing
 * motion, fuel and cooling formulas exactly. No simulated thermodynamics. */
export const airSlots=['fan','airFilter'] as const
export type AirSlot=typeof airSlots[number]
export const airDef:Record<AirSlot,string>={fan:'auto_06',airFilter:'auto_07'}
export const airLabels:Record<AirSlot,string>={fan:'Вентилятор',airFilter:'Воздушный фильтр'}
export const airHealthy=65
export const airDeficit=(condition:number)=>1-Math.max(0,Math.min(1,condition/airHealthy))
export const lowAirflow=(speed:number)=>Math.max(0,1-Math.abs(speed)/6)
export const fanHeatPenalty=(condition:number,speed:number)=>38*airDeficit(condition)*lowAirflow(speed)
export const intakeTraction=(deficit:number)=>1-.55*deficit
export const intakeFuel=(deficit:number)=>1+.5*deficit
