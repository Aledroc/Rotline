/** Rotline's crops are finite physical stock, with timestamped half-day
 * growth checks. Projection is pure and bounded: a planted crop can have at
 * most 24 successful + 3 adverse checks before reaching a terminal state. */
import type {Position} from '../worldgen/scene.ts'
import {tickHour} from './catalog.ts'
export const halfDay=12*tickHour
export const crops={
 farm_06:{produce:'fresh_02',days:6,name:'Морковь'},
 farm_07:{produce:'fresh_04',days:12,name:'Томат'},
 farm_08:{produce:'fresh_06',days:10,name:'Капуста'},
 farm_09:{produce:'pantry_13',days:8,name:'Фасоль'},
 farm_10:{produce:'fresh_05',days:8,name:'Огурец'}
} as const
export type Seed=keyof typeof crops
export type Plot=Position & {seed?:string,stage:number,water:number,nutrients:number,last:number,
 gardenV?:1,adverse?:number,failed?:boolean}
export function seedOf(id:string|undefined):Seed|undefined{
 if(id==='farm_12')return 'farm_07' // The existing generic seedling is tomato.
 return id&&Object.hasOwn(crops,id)?id as Seed:undefined
}
export function makePlot(here:Position,t:number):Plot{
 return {...here,water:0,nutrients:50,stage:0,last:t,gardenV:1,adverse:0}
}
export const suitableWater=(water:number)=>water>=35&&water<=80
/** Old saves had no growth clock. Preserve their existing stage and resources;
 * initialise the clock on the first new-version touch, never retroactively
 * kill or refill plants for time when growth wasn't implemented. */
export function projectPlot(old:Plot,t:number):Plot{
 const p={...old}
 if(!p.gardenV){
  p.gardenV=1;p.last=t;p.adverse=0
  if(p.seed)p.seed=seedOf(p.seed)
  return p
 }
 const seed=seedOf(p.seed)
 if(!seed||p.failed||p.stage>=100||t<p.last+halfDay)return p
 const cap=crops[seed],checks=Math.max(0,Math.floor((t-p.last)/halfDay))
 // Legitimate crops terminate in <=27 iterations; explicit cap protects even
 // very old saves or malformed timestamps. No scans of sleeping regions.
 for(let i=0;i<Math.min(27,checks);i++){
  p.last+=halfDay
  if(suitableWater(p.water)&&p.nutrients>=20){
   const next=p.stage+100/(2*cap.days)
   p.stage=next>=100-1e-7?100:next
   p.nutrients=Math.max(0,p.nutrients-2)
  }else if((p.adverse=(p.adverse??0)+1)>=3){p.failed=true}
  p.water=Math.max(0,p.water-10)
  if(p.failed||p.stage>=100)break
 }
 return p
}
export function sowPlot(p:Plot,id:string,level:number,t:number):boolean{
 const seed=seedOf(id)
 if(!seed||p.seed||id==='farm_12'&&level<3)return false
 p.seed=seed;p.stage=id==='farm_12'?25:0;p.last=t;p.adverse=0
 p.gardenV=1;delete p.failed
 return true
}
export type Yield={produce:string,count:number,seed?:Seed}
export function yieldOf(p:Plot,level:number):Yield|undefined{
 const seed=seedOf(p.seed)
 if(!seed||p.failed||p.stage<100)return
 const well=suitableWater(p.water)&&p.nutrients>=30&&!(p.adverse??0)
 const count=2+Number(suitableWater(p.water))+Number(p.nutrients>=30)+Number(!(p.adverse??0))
 return {produce:crops[seed].produce,count,...(well&&level>=7?{seed}:{})}
}
export function resetPlot(p:Plot,t:number){
 delete p.seed;delete p.failed;p.stage=0;p.adverse=0;p.last=t;p.water=0;p.gardenV=1
}
