import assert from 'node:assert/strict'
import test from 'node:test'
import {cookingBatchFixture} from './cooking-batch-fixture.ts'
import {roomOptions,useRoom,workRoom,exactIntentOf} from '../interiors/actions.ts'
import {stoveTicks,stoveDuration,extinguishStove} from '../inventory/stove.ts'
import {cookingHeat} from '../inventory/care.ts'
import {beginInventory,advanceInventory,stopInventory,ref} from '../inventory/commands.ts'
import {bin,verify,rootOf} from '../inventory/ledger.ts'
import {definition} from '../inventory/catalog.ts'
import {recipes,stewBatchVegetableMl,recipePreview,recipeStock} from '../inventory/recipes.ts'
import {view} from '../inventory/access.ts'
import {restore} from '../persistence.ts'
import type {World} from '../sim.ts'
import type {Thing,Request} from '../inventory/model.ts'
let seq=0
const command=(w:World,recipe:string,v:Thing):Request=>({v:1,type:'Craft',option:recipe,itemId:v.id,itemRev:v.rev,from:ref(bin(w.store!,v.parent)!),commandId:'batch-'+(++seq),inputSeq:seq})
function light(w:World,id:string,stove:string){
 const o=roomOptions(w,id).find(x=>x.subject===stove&&x.op==='stove-start')!
 assert.ok(o&&!o.reason);assert.ok(useRoom(w,id,exactIntentOf(o)));w.t=w.players[id].job!.until;workRoom(w,id,false)
 assert.equal(stoveTicks(w,stove),stoveDuration)
}
test('Real level7 large pot: same vegetables/water and meals, less actual stove ticks than two level7 ordinary batches',()=>{
 const {world:w,scene,stove,novice,expert,novicePot,largeOnly,compact,pan,board}=cookingBatchFixture(['n','e']),s=w.store!,p=w.players[expert],n=w.players[novice]
 assert.equal(definition('kitchen_01').liquidMl,3200);assert.equal(stewBatchVegetableMl,1200);assert.ok(definition('fresh_01').stack>=8)
 assert.equal(beginInventory(w,expert,command(w,'stewBatch',pan))!.message,'Нужен очаг или питание базы')
 assert.match(beginInventory(w,novice,command(w,'stewBatch',novicePot))!.message,/Нужна кулинария 7/)
 assert.equal(largeOnly.vegetables.count,6);assert.equal(compact.vegetables.count,12)
 light(w,novice,stove.id);assert.ok(!s.items[board.id]);assert.ok(cookingHeat(w,expert));const until=w.geo!.changes[stove.id].stoveUntil
 // Level6 denies even with heat. A test-fixture level7 actor with the six
 // existing bulky cabbage portions cannot exceed the real 3.2L pot.
 assert.match(beginInventory(w,novice,command(w,'stewBatch',novicePot))!.message,/Нужна кулинария 7/)
 n.skills.cooking.level=7
 const bad=beginInventory(w,novice,command(w,'stewBatch',novicePot))!
 assert.match(bad.message,/Овощи не помещаются/);assert.equal(largeOnly.vegetables.count,6);assert.equal(largeOnly.water.reduce((sum,v)=>sum+(v.fluid?.ml??0),0),2000)
 n.skills.cooking.level=6
 const doCook=(recipe:string,portion:number,waterBefore:number,vegBefore:number)=>{
  const c=command(w,recipe,pan),fuelBefore=stoveTicks(w,stove.id),xp=p.skills.cooking.xp
  assert.equal(compact.water.reduce((sum,v)=>sum+(v.fluid?.ml??0),0),waterBefore);assert.equal(compact.vegetables.count,vegBefore)
  assert.equal(beginInventory(w,expert,c),undefined);const job=p.packing!;assert.ok(job?.craft)
  const ticks=job.until-job.start
  assert.equal(job.craft!.materials.reduce((sum,v)=>sum+v.count,0),portion===8?6:3)
  assert.equal(job.craft!.liquids!.reduce((sum,v)=>sum+v.ml,0),portion===8?2000:1000)
  assert.equal(advanceInventory(w,expert,false),undefined);assert.equal(compact.vegetables.count,vegBefore)
  w.t=job.until;const done=advanceInventory(w,expert,false)!;assert.equal(done.code,'OK')
  const food=s.items[done.itemId!];assert.equal(food.count,portion);assert.equal(food.definitionId,'fresh_01');assert.equal(food.meal,'stew');assert.equal(food.cooked,true);assert.ok(rootOf(s,food).owner===expert)
  assert.equal(stoveTicks(w,stove.id),fuelBefore-ticks);assert.equal(w.geo!.changes[stove.id].stoveUntil,until)
  assert.equal(p.skills.cooking.xp,xp+3);assert.equal(beginInventory(w,expert,c)?.itemId,food.id)
  return {ticks,id:food.id,portion}
 }
 const ordinary1=doCook('stew',4,4000,12),ordinary2=doCook('stew',4,3000,9),batch=doCook('stewBatch',8,2000,6)
 assert.equal(ordinary1.ticks,121);assert.equal(ordinary2.ticks,121);assert.equal(batch.ticks,182);assert.equal(ordinary1.ticks+ordinary2.ticks-batch.ticks,60)
 assert.equal(compact.water.reduce((sum,v)=>sum+(v.fluid?.ml??0),0),0);assert.equal(s.items[compact.vegetables.id],undefined)
 assert.equal(s.items[pan.id].durability,98);assert.equal(recipes.stew.ms,8000);assert.equal(recipes.stew.waterMl,1000);assert.equal(verify(s),true)
 const saved=restore(JSON.parse(JSON.stringify(w)),w.region,scene);assert.equal(saved.players[expert].skills.cooking.level,7)
 for(const o of [ordinary1,ordinary2,batch]){assert.equal(saved.store!.items[o.id].count,o.portion);assert.equal(saved.store!.items[o.id].meal,'stew')}
 assert.equal(saved.store!.items[pan.id].durability,98);assert.equal(saved.geo!.changes[stove.id].stoveUntil,until);assert.ok(verify(saved.store!))
 console.log('ROTLINE_REAL_BATCH '+JSON.stringify({pot:pan.id,capacity:3200,vegetablesMl:600,ordinary:[ordinary1.ticks,ordinary2.ticks],batch:batch.ticks,savedHeatTicks:60,water:4000,ordinaryPortions:[4,4],batchPortions:8,ids:[ordinary1.id,ordinary2.id,batch.id],oneFuel:true,noviceDenied:true,bulkyDenied:true,sameMeal:true,skillXP:9,restart:true}))
})
test('Real heat loss and cancellation preserve actual reserved stock and pot, no fake output',()=>{
 const {world:w,stove,novice,expert,pan,compact}=cookingBatchFixture(['n','e']),s=w.store!,p=w.players[expert]
 light(w,novice,stove.id)
 const snapshot=()=>JSON.stringify([compact.vegetables.count,compact.water.map(v=>v.fluid?.ml),pan.durability,p.skills.cooking.xp,Object.values(s.items).filter(v=>v.meal).map(v=>v.id)])
 const before=snapshot()
 assert.equal(beginInventory(w,expert,command(w,'stewBatch',pan)),undefined);assert.ok(p.packing);stopInventory(w,expert);assert.equal(snapshot(),before)
 assert.equal(beginInventory(w,expert,command(w,'stewBatch',pan)),undefined);w.t+=20
 assert.equal(extinguishStove(w,novice,stove.id),'');assert.equal(stoveTicks(w,stove.id),0);assert.ok(!cookingHeat(w,expert))
 const denied=advanceInventory(w,expert,false)!;assert.match(denied.message,/Нужен очаг/);assert.ok(!p.packing);assert.equal(snapshot(),before);assert.ok(verify(s))
 console.log('ROTLINE_REAL_BATCH_HEAT '+JSON.stringify({cancel:true,actualExtinguish:true,unchangedStock:true,noOutput:true}))
})
