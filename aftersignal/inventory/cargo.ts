/** Coherent contents for existing physical freight packages. Distribution of
 * the exterior item is handled by the existing draw(); this is a separate,
 * deterministic collection made once within the actual container. */
import {definition,fuelTypes} from './catalog.ts'
import {capacity,children,issue,mass,used} from './ledger.ts'
import type {Ledger,Root,Thing} from './model.ts'
import type {Profile,StockContext} from './profiles.ts'
import type {Fixture,Interior} from '../interiors/model.ts'
import {stream} from '../worldgen/spatial.ts'
export type Cargo='food'|'hardware'|'general'|'post'|'travel'
type Part=[id:string,min:number,max:number]
const kits:Record<Cargo,Part[][]>={
 food:[
  [['pantry_01',2,4],['cans_01',2,4],['drink_02',1,1]],
  [['pantry_04',2,3],['cans_07',2,4],['pantry_09',1,2]],
  [['snack_01',3,5],['snack_06',2,4],['drink_01',1,1],['pantry_07',1,3]]
 ],
 hardware:[
  [['build_06',8,16],['build_07',8,16],['tools_02',1,1]],
  [['salvage_10',2,4],['build_16',2,3],['power_06',1,1]],
  [['build_08',2,4],['build_09',1,1],['tools_04',1,1]],
  [['salvage_14',1,3],['salvage_16',1,2],['tools_03',1,1]]
 ],
 general:[
  [['build_06',6,12],['build_14',1,2],['salvage_12',3,6]],
  [['wash_02',1,2],['wash_01',1,2],['wash_08',2,4]],
  [['tools_02',1,1],['salvage_15',2,3],['power_01',1,1]]
 ],
 post:[
  [['paper_06',1,1],['wear_03',1,1],['wear_15',1,1]],
  [['paper_06',1,1],['home_13',1,1],['pocket_07',1,1]],
  [['paper_06',1,1],['wash_02',1,1],['wash_01',1,1]],
  [['paper_06',1,1],['wear_01',1,1],['snack_06',1,2]]
 ],
 travel:[
  [['wear_01',1,1],['wear_12',1,1],['wash_02',1,1],['pantry_07',1,2]],
  [['wear_15',1,1],['wash_01',1,1],['drink_01',1,1],['pocket_13',1,1]],
  [['wear_03',1,1],['paper_01',1,1],['snack_06',1,2]]
 ]
}
const packages:Record<Cargo,Set<string>>={
 food:new Set(['home_05','carry_10']),hardware:new Set(['home_05','carry_09','carry_10']),
 general:new Set(['home_05','carry_09','carry_10']),post:new Set(['home_05','carry_06','carry_04','carry_10']),
 travel:new Set(['carry_01','carry_02','carry_04','carry_06','carry_10'])
}
export function cargoFor(profile:Profile,f:Interior,v:Fixture):Cargo|undefined{
 if(profile==='provisions_bulk')return 'food'
 if(profile==='hardware_bulk')return 'hardware'
 if(profile==='warehouse_bulk')return 'general'
 if(profile==='postal_parcel')return 'post'
 if(profile==='luggage'&&f.program.kind==='station'&&v.kind==='pack')return 'travel'
}
/** A crate (home_05) and a suitcase (carry_06) have fixed exterior dimensions
 * in the existing ledger; the selected other carry-items are flexible.
 * No capacity/mass limits, slots or nested-depth rules are changed. */
function fits(s:Ledger,root:Root,box:Thing,id:string,count:number){
 const d=definition(id),container=definition(box.definitionId)
 if(fuelTypes.includes(id)||d.capacityMl||d.tag==='ranged'||d.tag==='ammo'||d.tag==='melee'||
    count<1||count>d.stack||d.lengthMm>container.insideLength)return false
 const volume=d.volumeMl*count,grams=d.massG*count,flexible=box.definitionId!=='home_05'&&box.definitionId!=='carry_06'
 return used(s,box)+volume<=capacity(box)&&used(s,root)+(flexible?volume:0)<=root.capacityMl&&
  mass(s,root)+grams<=root.maxLoadG
}
export function fillCargo(s:Ledger,roots:Root[],key:string,cargo:Cargo,ctx:StockContext){
 // Never use globally allocated instance IDs as random seeds. Each section
 // and package's original ordinal are stable across discovery order.
 for(const root of roots)for(const [ordinal,box] of children(s,root).entries()){
  if(!packages[cargo].has(box.definitionId)||box.contents.length)continue
  const rand=stream(s.seed,'freight-contents-1',key+'|'+root.id+'|'+box.definitionId,ordinal)
  const probability=ctx.history==='looted'?(ctx.closed?.65:.3):.82
  if(rand()>=probability)continue
  const selected=kits[cargo][Math.floor(rand()*kits[cargo].length)]
  for(const [id,min,max] of selected){
   const wanted=Math.min(definition(id).stack,min+Math.floor(rand()*(max-min+1)))
   // Partial realistic loads, never overfill the actual package or fixture.
   let count=wanted
   while(count&&!fits(s,root,box,id,count))count--
   if(!count)continue
   const thing=issue(s,box,id,count,0)
   thing.source=root.id
   if(box.durability<100)thing.durability=100-Math.floor((100-box.durability)*.5)
  }
 }
}
