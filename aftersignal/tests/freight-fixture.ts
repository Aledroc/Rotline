import assert from 'node:assert/strict'
import type {World} from '../sim.ts'
import type {Scene} from '../worldgen/scene.ts'
import type {Fixture,Interior} from '../interiors/model.ts'
import {floorOf} from '../interiors/layout.ts'
import {fixtureStockContext,searchable,sections,rolledItem} from '../interiors/supplies.ts'
import {cargoFor,fillCargo} from '../inventory/cargo.ts'
import {draw,profileOf,type Profile} from '../inventory/profiles.ts'
import {addRoot,ledger,children} from '../inventory/ledger.ts'
import {definition} from '../inventory/catalog.ts'
export type Spot={f:Interior,v:Fixture}
function find(scene:Scene,profile:Profile,kind:string,building:string):Spot{
 for(const plan of scene.map.plans){
  if(plan.level!==0)continue
  const f=floorOf(scene,plan);if(!f||f.program.kind!==building)continue
  const v=f.fixtures.find(v=>v.kind===kind&&!v.key&&!v.grants&&searchable(v)&&profileOf(f,v)===profile)
  if(v)return {f,v}
 }
 throw Error('Training layout has no '+profile+' '+kind)
}
/** Pick a reproducibly stocked actual storage section, not injected loot. */
export function freightFixture(w:World,scene:Scene){
 const cargo=find(scene,'warehouse_bulk','pallet','warehouse'),counter=find(scene,'shop_counter','till','convenience'),pharmacy=find(scene,'pharmacy_counter','till','pharmacy')
 const ctx=fixtureStockContext(w,cargo.f,cargo.v),cctx=fixtureStockContext(w,counter.f,counter.v)
 assert.equal(sections(cargo.v).length,1);assert.equal(sections(counter.v).length,2)
 let seed='',expected:string[]=[]
 for(let i=0;i<1024;i++){
  const attempt='freight-regression-'+i,rows=draw(attempt,counter.v.id,'shop_counter',cctx)
  if(rows.length!==2||rows.some(x=>!x))continue
  const temp=ledger(attempt),r=addRoot(temp,'sec/'+cargo.v.id+'/0','furniture','Cargo',{capacityMl:ctx.volume,maxLoadG:ctx.maxMass,lengthMm:ctx.maxLength})
  for(const row of draw(attempt,cargo.v.id,'warehouse_bulk',ctx))if(row)rolledItem(temp,r,row,0)
  fillCargo(temp,[r],cargo.v.id,cargoFor('warehouse_bulk',cargo.f,cargo.v)!,ctx)
  const box=children(temp,r).find(x=>['carry_09','carry_10'].includes(x.definitionId)&&x.contents.length&&children(temp,x).some(c=>definition(c.definitionId).value>=4))
  if(box){seed=attempt;expected=[box.definitionId,...children(temp,box).map(v=>v.definitionId+'='+v.count)];break}
 }
 assert.ok(seed,'A real finite shipment and two counter sections must exist')
 w.store!.seed=seed
 return {cargo,counter,pharmacy,expected}
}
