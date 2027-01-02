import assert from 'node:assert/strict'
import {stoveFixture} from './stove-fixture.ts'
import {grant,owned,refresh,rollDrops,ground} from '../inventory/actors.ts'
import {addRoot,move,rootOf,issue,verify,bin} from '../inventory/ledger.ts'
import {definition,waterTypes} from '../inventory/catalog.ts'
import {drain} from '../inventory/care.ts'
import {roomOptions,useRoom,workRoom,exactIntentOf} from '../interiors/actions.ts'
import {extinguishStove,stoveTicks,stoveDuration} from '../inventory/stove.ts'
import {beginInventory,advanceInventory,ref} from '../inventory/commands.ts'
import {decay} from '../inventory/climate.ts'
import {cookedHalfLife,hotMealReady} from '../inventory/cooked-heat.ts'
import {visible,type World} from '../sim.ts'
import type {Request,Thing} from '../inventory/model.ts'
let seq=0
export const mealCommand=(w:World,type:Request['type'],v:Thing,option?:string):Request=>({v:1,type,option,itemId:v.id,itemRev:v.rev,from:ref(bin(w.store!,v.parent)!),commandId:'hot-meal-'+(++seq),inputSeq:seq})
export function igniteMealStove(w:World,id:string,stove:string){
 const o=roomOptions(w,id).find(x=>x.subject===stove&&x.op==='stove-start')!
 assert.ok(o&&!o.reason);assert.ok(useRoom(w,id,exactIntentOf(o)));w.t=w.players[id].job!.until;workRoom(w,id,false);assert.equal(stoveTicks(w,stove),stoveDuration)
}
export function completeMeal(w:World,id:string,pot:Thing){
 assert.equal(beginInventory(w,id,mealCommand(w,'Craft',pot,'stew')),undefined);w.t=w.players[id].packing!.until
 const receipt=advanceInventory(w,id,false)!;assert.equal(receipt.code,'OK')
 const v=w.store!.items[receipt.itemId!];assert.equal(v.count,4);assert.ok(hotMealReady(v));return v
}
export function allotMeal(w:World,id:string){
 const s=w.store!,vegetables=grant(w,id,'fresh_03',3),water=grant(w,id,'drink_02')
 assert.ok(drain(s,water,500));assert.equal(water.fluid!.ml,1000);assert.ok([vegetables,water].every(v=>rootOf(s,v).owner===id))
 return {vegetables,water}
}
/** Prepared real saved cold meals deliberately made by the original stove
 * and ordinary recipe before this isolated scenario. The native players
 * eat them, light a new finite fuel lot and cook fresh hot meals themselves. */
export function hotMealFixture(ids:string[]){
 const setup=stoveFixture(ids),{world:w,stove,owner,partner,pan,board}=setup,s=w.store!
 const reserve=addRoot(s,'fixture/hot-meal-reserve','site','Изолированный запас проверки',{unavailable:true})
 for(const id of ids){
  for(const v of owned(s,id).filter(v=>definition(v.definitionId).tag==='fresh'||v.fluid&&waterTypes.includes(v.fluid.type)))assert.equal(move(s,v,reserve,v.count,{internal:true}).code,'')
  refresh(w,id);w.players[id].food=10;w.players[id].morale=50
 }
 const pots=[grant(w,owner,'kitchen_01'),pan]
 assert.ok(pots.every((v,i)=>rootOf(s,v).owner===ids[i]));assert.ok(visible(w,w.players[owner],w.players[partner],false))
 ids.forEach(id=>allotMeal(w,id));igniteMealStove(w,owner,stove.id)
 const cold=ids.map((id,i)=>completeMeal(w,id,pots[i]))
 assert.ok(!s.items[board.id]);assert.equal(extinguishStove(w,owner,stove.id),'')
 w.t+=2*cookedHalfLife;decay(w)
 assert.ok(cold.every(v=>!hotMealReady(v)&&v.tempC<40&&v.count===4))
 // Existing physical future ingredients, match and one more board. The
 // second finite stove ignition remains an actual user action.
 const ingredients=ids.map(id=>allotMeal(w,id)),nextBoard=issue(s,ground(s,w.players[owner]),'build_01',1,w.t),nextMatch=grant(w,owner,'camp_11')
 ids.forEach(id=>refresh(w,id));rollDrops(w);assert.ok(verify(s))
 return {...setup,pots,cold,ingredients,nextBoard,nextMatch}
}
