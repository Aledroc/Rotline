import assert from 'node:assert/strict'
import test from 'node:test'
import {hotMealFixture,igniteMealStove,mealCommand} from './hot-meal-fixture.ts'
import {move,mass,volume,bin,verify,pour,rootOf,touch} from '../inventory/ledger.ts'
import {refresh} from '../inventory/actors.ts'
import {beginInventory,advanceInventory,stopInventory} from '../inventory/commands.ts'
import {extinguishStove,stoveTicks} from '../inventory/stove.ts'
import {cookingHeat} from '../inventory/care.ts'
import {hotMealReady} from '../inventory/cooked-heat.ts'
import {decay,lifeOf} from '../inventory/climate.ts'
import {definition,tickHour} from '../inventory/catalog.ts'
import {reheatMealId,recipes,reheatable} from '../inventory/recipes.ts'
import {workTime} from '../characters/growth.ts'
import {restore} from '../persistence.ts'
import type {Thing} from '../inventory/model.ts'
const details=(v:Thing)=>({definitionId:v.definitionId,born:v.born,aged:v.aged,warm:v.warm,durability:v.durability,dirt:v.dirt,wet:v.wet,charge:v.charge,cooked:v.cooked,meal:v.meal,prepared:v.prepared,food:definition(v.definitionId).food,life:lifeOf(v)})
test('Native reheating preserves actual food lot, age, physical quantity and cooking XP; exact cold/occupied pot/heat loss/cancel and restore',()=>{
 const {world:w,scene,stove,owner,partner,cold,pots,ingredients,nextBoard,nextMatch}=hotMealFixture(['a','b']),s=w.store!,[a,b]=cold
 const ids=[owner,partner],originalMass=mass(s,a)+mass(s,b),originalVolume=volume(s,a)+volume(s,b),originalBorn=cold.map(v=>v.born)
 const recipe=(id:string,v:Thing)=>beginInventory(w,id,mealCommand(w,'Craft',v,reheatMealId))
 assert.ok(cold.every(reheatable));assert.ok(!reheatable(ingredients[0].vegetables));assert.ok(recipe(owner,ingredients[0].vegetables));assert.match(recipe(owner,a)!.message,/очаг/);assert.equal(recipes.reheatMeal.ms,4000)
 igniteMealStove(w,owner,stove.id);assert.ok(!s.items[nextBoard.id]&&!s.items[nextMatch.id]);assert.ok(cookingHeat(w,partner))
 // Actual water occupies the pot; no liquid magically disappears on denial.
 assert.equal(pour(s,ingredients[0].water,pots[0],100),'');assert.equal(pots[0].fluid!.ml,100)
 assert.match(recipe(owner,a)!.message,/пустой/);assert.equal(pots[0].fluid!.ml,100)
 assert.equal(pour(s,pots[0],ingredients[0].water,100),'');assert.equal(ingredients[0].water.fluid!.ml,1000)
 // The partner has one actual serving in the original lot and a separate cold remainder.
 const rest=move(s,b,bin(s,b.parent)!,3);assert.equal(rest.code,'');const remainder=s.items[rest.id!]!;assert.equal(b.count,1);refresh(w,partner)
 const health=ids.map(id=>({food:w.players[id].food,morale:w.players[id].morale,xp:w.players[id].skills.cooking.xp,journal:JSON.stringify(w.players[id].book.recent)}))
 const tools=pots.map(v=>v.durability),before=a.count,coldA=a.tempC
 assert.equal(recipe(owner,a),undefined);assert.equal(stopInventory(w,owner)!.code,'INTERRUPTED');assert.equal(a.count,before);assert.equal(a.tempC,coldA);assert.equal(pots[0].durability,tools[0])
 const act=(id:string,v:Thing,i:number)=>{
  const c=mealCommand(w,'Craft',v,reheatMealId),time=stoveTicks(w,stove.id),n=v.count,age=v.warm
  assert.equal(beginInventory(w,id,c),undefined);const job=w.players[id].packing!,ticks=job.until-job.start
  assert.equal(ticks,Math.ceil(workTime(w.players[id],'cooking',4000)/50));assert.equal(job.craft!.materials.length,0);assert.equal(job.craft!.liquids,undefined)
  assert.equal(advanceInventory(w,id,false),undefined);w.t=job.until;decay(w);const expected=details(v);assert.ok(expected.warm>age)
  const r=advanceInventory(w,id,false)!;assert.equal(r.code,'OK');const out=s.items[r.itemId!]!
  assert.ok(out&&hotMealReady(out));assert.equal(out.tempC,65);assert.equal(out.count,1);assert.deepEqual(details(out),expected)
  assert.equal(out.id===v.id,n===1);assert.equal(v.count,n===1?1:n-1);if(n>1){assert.ok(!hotMealReady(v));assert.deepEqual(details(v),expected)}
  assert.equal(stoveTicks(w,stove.id),time-ticks);assert.equal(pots[i].durability,tools[i]-.25);assert.equal(beginInventory(w,id,c)!.itemId,out.id);assert.equal(pots[i].durability,tools[i]-.25)
  assert.equal(rootOf(s,out).owner,id);assert.ok(recipe(id,out));assert.ok(!w.players[id].packing)
  return {out,ticks}
 }
 const one=act(owner,a,0),two=act(partner,b,1)
 assert.equal(one.out.born,originalBorn[0]);assert.equal(two.out.born,originalBorn[1]);assert.equal(two.out.id,b.id);assert.equal(a.count,3);assert.equal(remainder.count,3)
 const servings=[a,one.out,b,remainder];assert.equal(servings.reduce((n,v)=>n+mass(s,v),0),originalMass);assert.equal(servings.reduce((n,v)=>n+volume(s,v),0),originalVolume)
 assert.ok(ingredients.every(x=>x.vegetables.count===3&&x.water.fluid?.ml===1000));assert.ok(pots.every(v=>!v.fluid))
 assert.deepEqual(ids.map(id=>({food:w.players[id].food,morale:w.players[id].morale,xp:w.players[id].skills.cooking.xp,journal:JSON.stringify(w.players[id].book.recent)})),health)
 // A real remaining cooked stack whose earlier game age is now stale cannot be reheated.
 const warm=remainder.warm;remainder.warm=30*tickHour;touch(s,remainder);assert.ok(!reheatable(remainder));assert.ok(recipe(partner,remainder));remainder.warm=warm;touch(s,remainder)
 const previous=details(a),wear=pots[0].durability,remaining=a.count
 assert.equal(recipe(owner,a),undefined);w.t+=5;assert.equal(extinguishStove(w,partner,stove.id),'');assert.match(advanceInventory(w,owner,false)!.message,/очаг/)
 assert.equal(a.count,remaining);assert.equal(pots[0].durability,wear);assert.deepEqual(details(a),previous);assert.ok(!hotMealReady(a));assert.ok(!w.players[owner].packing)
 const saved=restore(JSON.parse(JSON.stringify(w)),w.region,scene);assert.ok(verify(saved.store!))
 for(const v of servings){const r=saved.store!.items[v.id];assert.equal(r.count,v.count);assert.equal(r.tempC,v.tempC);assert.deepEqual(details(r),details(v))}
 console.log('ROTLINE_REAL_REHEAT '+JSON.stringify({coldBefore: coldA,heated:[one.out.tempC,two.out.tempC],physicalSplit:one.out.id!==a.id,sameSingleId:two.out.id===b.id,remaining:servings.map(v=>[v.id,v.count]),mass:originalMass,volume:originalVolume,born:originalBorn,age:servings.map(v=>v.warm),ticks:[one.ticks,two.ticks],potWear:.25,noXp:true,fullPotDenied:true,rawAgePreserved:true,hotDenied:true,spoiledDenied:true,heatLossCancelled:true,restart:true}))
})
