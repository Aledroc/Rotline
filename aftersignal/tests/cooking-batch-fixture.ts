import assert from 'node:assert/strict'
import {stoveFixture} from './stove-fixture.ts'
import {grant,owned,refresh,rollDrops} from '../inventory/actors.ts'
import {addRoot,move,rootOf,verify} from '../inventory/ledger.ts'
import {definition,waterTypes} from '../inventory/catalog.ts'
import {drain} from '../inventory/care.ts'
import type {World} from '../sim.ts'
/** Isolated saved actors with a genuine Vaduz stove, exact existing food
 * and bottle IDs. Level/stock are explicit test prerequisites, not grants
 * made by production gameplay. All later cooking/ignition use real actions. */
export function cookingBatchFixture(ids:string[]){
 const setup=stoveFixture(ids),{world:w,owner:novice,partner:expert,pan}=setup,s=w.store!
 const reserve=addRoot(s,'fixture/cooking-reserve','site','Изолированный запас проверки',{unavailable:true})
 for(const id of [novice,expert]){
  for(const v of owned(s,id).filter(v=>definition(v.definitionId).tag==='fresh'||v.fluid&&waterTypes.includes(v.fluid.type)))
   assert.equal(move(s,v,reserve,v.count,{internal:true}).code,'')
  refresh(w,id)
 }
 w.players[novice].skills.cooking.level=6;w.players[expert].skills.cooking.level=7
 w.players[novice].skills.cooking.xp=0;w.players[expert].skills.cooking.xp=0
 const novicePot=grant(w,novice,'kitchen_01')
 const allot=(id:string,vegetable:string,n:number,ml:number)=>{
  const vegetables=grant(w,id,vegetable,n),water=[]
  for(let left=ml;left>0;){const bottle=grant(w,id,left===500?'drink_01':'drink_02'),need=Math.min(left,bottle.fluid!.ml)
   if(bottle.fluid!.ml>need)assert.ok(drain(s,bottle,bottle.fluid!.ml-need))
   water.push(bottle);left-=need
  }
  assert.ok([vegetables,...water].every(v=>rootOf(s,v).owner===id),'actual personal ingredients fit')
  return {vegetables,water}
 }
 const largeOnly=allot(novice,'fresh_06',6,2000),compact=allot(expert,'fresh_03',12,4000)
 assert.ok(rootOf(s,novicePot).owner===novice&&rootOf(s,pan).owner===expert)
 refresh(w,novice);refresh(w,expert);rollDrops(w);assert.ok(verify(s))
 return {...setup,novice,expert,novicePot,largeOnly,compact,reserve}
}
