import {advancePickupCargoWeather} from './pickup-weather.ts'
import {leakTyrePressure} from '../worldgen/tyre-pressure.ts'
import {definition,shelfLife,tickHour} from './catalog.ts'
import {children,isItem,line,rootOf,touch} from './ledger.ts'
import type {World} from '../sim.ts'
import type {Root,Thing} from './model.ts'
import {collectRain} from './rain-collector.ts'
import {advanceSolar} from './solar-panel.ts'
import {advanceLocalFridges,localColdRunning} from './refrigerator.ts'
import {driedHours} from './preservation.ts'
import {cookedSolid,coolCooked,hotMealReady} from './cooked-heat.ts'

export const lifeOf=(v:Thing)=>v.preserved==='dried'?driedHours:v.cooked?30:definition(v.fluid?.type??v.definitionId).life
export function freshness(v:Thing){
 const life=lifeOf(v)
 if(!life)return 'stable'
 const fraction=(v.fluid?.warm??v.warm)/(life*tickHour)
 return fraction>=1?'spoiled':fraction>=.7?'warning':'fresh'
}
export function coldSource(w:World,b:Root){
 return (b.kind==='fridge'&&localColdRunning(w,b.object))||((b.kind==='fridge'&&b.slot==='base'||b.id==='home/fridge')&&w.power&&w.fridge&&w.charge>0)
}
export function setLid(w:World,b:Root,open:boolean){
 if(b.kind==='fridge'&&!b.open&&open)b.cold=Math.max(0,(b.cold??0)-tickHour/6)
 b.open=open
 touch(w.store!,b)
}
function chill(w:World,v:Thing){
 const s=w.store!,path=line(s,v),box=path.find(a=>isItem(a)&&a.sealed&&a.definitionId==='clinic_05') as Thing|undefined
 if(box){
  const cell=children(s,box).find(c=>c.definitionId==='clinic_06'&&c.charge>0)
  if(cell)return cell
 }
}
export function closeCase(w:World,v:Thing){
 if(v.definitionId!=='clinic_05')return 'INCOMPATIBLE'
 v.sealed=!v.sealed
 // Inventory completion already decays through this exact latch tick
 // before changing the lid. Starting the next interval here prevents
 // the old open interval from draining the finite ordinary cold cell.
 // The campaign sample still follows its own w.cold clock.
 if(v.bound!=='lamp')v.cooled=w.t
 touch(w.store!,v)
 return ''
}
function age(v:Thing,temp:number,ticks:number){
 if(ticks<=0)return
 v.tempC=cookedSolid(v)?coolCooked(v.tempC,temp,ticks):temp
 const warm=ticks*shelfLife(temp)
 if(v.fluid){
  v.fluid.tempC=temp
  if(lifeOf(v))v.fluid.warm+=warm
 }
 if(lifeOf(v))v.warm+=warm
 v.aged+=ticks
}
export function roomTemp(w:World){
 return w.region.endsWith('~polar')?-8:w.region.endsWith('~island')?32:20
}
/** Charge cold stores for elapsed game time, including unobserved, unopened supplies. */
export function ageStock(w:World,b:Root,to=w.t,temp=roomTemp(w),forcePowered?:boolean){
 const s=w.store!,from=b.lastCold??0,dt=Math.max(0,to-from)
 const powered=forcePowered??coldSource(w,b)
 const cooling=powered?dt:Math.min(dt,Math.floor((b.cold??0)/(b.open?3:1)))
 const update=(v:Thing)=>{
  const ticks=to-v.aged
  if(ticks<=0)return
  const old=freshness(v),wasHot=hotMealReady(v)
  const cold=Math.min(ticks,Math.max(0,from+cooling-v.aged))
  const portable=v.definitionId==='clinic_12'||lifeOf(v)?chill(w,v):undefined
  const protectedLot=v.bound==='lamp/sample'
  const cooled=portable?Math.max(cold,Math.min(ticks,portable.charge*180)):cold
  age(v,4,cooled);age(v,temp,ticks-cooled)
  if(protectedLot){
   v.warm=w.spoiled?6*tickHour:w.caseTaken?Math.max(0,6*tickHour-w.cold):0
   if(!w.caseTaken||cold===ticks||portable)v.tempC=4
  }
  if(old!==freshness(v)||wasHot!==hotMealReady(v))touch(s,v)
  for(const child of children(s,v))update(child)
 }
 for(const v of children(s,b))update(v)
 if(b.cold!==undefined)b.cold=powered?2*tickHour:Math.max(0,b.cold-dt*(b.open?3:1))
 b.lastCold=to
}
/** The tutorial indicator follows the actual delivered lot. A separated vial loses cold faster. */
export function coldLoss(w:World){
 const s=w.store
 if(!s)return 1
 const sample=s.items[s.equipment.sample]
 if(!sample)return 1
 return chill(w,sample)?1:6
}
export function decay(w:World){
 const s=w.store
 if(!s)return
 if(s.spots?.some(q=>q.until<=w.t))s.spots=s.spots.filter(q=>q.until>w.t)
 advancePickupCargoWeather(w)
 const handled=advanceLocalFridges(w)
 for(const b of Object.values(s.roots))if(b.contents.length||b.cold!==undefined){if(!handled.has(b.id))ageStock(w,b);if(b.rain)collectRain(w,b);if(b.solar)advanceSolar(w,b)}
 for(const box of Object.values(s.items)){
  if(box.tyrePunctured)leakTyrePressure(w,box)
  if(box.definitionId!=='clinic_05'||!box.sealed)continue
  const b=rootOf(s,box)
  if(coldSource(w,b)||b.id==='site/4/case'){box.cooled=w.t;continue}
  const dt=w.t-(box.cooled??w.t)
  box.cooled=w.t
  const ice=children(s,box).find(c=>c.definitionId==='clinic_06'&&c.charge>0)
  if(!ice)continue
  ice.charge=box.bound==='lamp'?Math.max(0,w.cold/180):Math.max(0,ice.charge-dt/180)
  if(!ice.charge)touch(s,ice)
 }
 const installed=s.items[s.equipment.power_05]
 if(installed)installed.charge=w.charge
}
