/** Conditional gameplay power numbers, not instructions for real machinery. */
import type {GeoWorld,Position} from '../worldgen/scene.ts'
export const generatorKey='base/generator'
export const blockWh=600,chargerWatts=300,generatorWatts=2000,tankMl=20000,powerHour=3000
const efficiency=.9
const clamp=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,v))
/** Public projection of one physically installed item at the shared base.
 * No private item IDs, no new packet. Fuel and condition are coarse UI values. */
export type GeneratorPublic={
 where:Position,running:boolean,fuelMl:number,condition:number,ceiling:number,outputW:number
}
export const generatorPublic=(w:Pick<GeoWorld,'geo'>)=>w.geo?.changes[generatorKey]?.generator
export function generatorEnergy(charge:number,fuel:number,durability:number,load:number,rain=0){
 charge=clamp(charge,0,blockWh);fuel=clamp(fuel,0,tankMl);durability=Math.max(0,durability);load=Math.max(0,load)
 const wants=Math.min(chargerWatts,(blockWh-charge)*powerHour/efficiency)
 const output=Math.min(generatorWatts,load+wants)
 // ml / game hour at idle + a fraction of actual output. Conversion and
 // charging follow the existing reserve block's 90% efficiency.
 const fuelStep=(250+350*output/generatorWatts)/powerHour
 const wearStep=(.5+(output/generatorWatts>.85?.5:0)+.2*clamp(rain,0,1))/powerHour
 const fraction=clamp(Math.min(fuel/fuelStep,durability/wearStep),0,1)
 const surplus=Math.max(0,output-load),deficit=Math.max(0,load-output)
 const delta=(fraction*(surplus*efficiency-deficit/efficiency)-(1-fraction)*load/efficiency)/powerHour
 const remaining=Math.max(0,fuel-fuelStep*fraction),condition=Math.max(0,durability-wearStep*fraction)
 return {charge:clamp(charge+delta,0,blockWh),fuel:remaining<1e-8?0:remaining,
  durability:condition<1e-8?0:condition,outputW:remaining>1e-8&&condition>1e-8?output:0,
  running:remaining>1e-8&&condition>1e-8}
}
