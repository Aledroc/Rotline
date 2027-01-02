import assert from 'node:assert/strict'
import test from 'node:test'
import {hotMealFixture,igniteMealStove,completeMeal,mealCommand} from './hot-meal-fixture.ts'
import {fridgeFixture} from './refrigerator-fixture.ts'
import {mountColdPower,switchColdPower,localColdRunning} from '../inventory/refrigerator.ts'
import {grant} from '../inventory/actors.ts'
import {move,touch,rootOf,verify} from '../inventory/ledger.ts'
import {decay,freshness} from '../inventory/climate.ts'
import {cookedHalfLife,hotMealReady,coolCooked} from '../inventory/cooked-heat.ts'
import {beginInventory,advanceInventory} from '../inventory/commands.ts'
import {day} from '../characters/growth.ts'
import {restore} from '../persistence.ts'
import type {World} from '../sim.ts'
import type {Thing} from '../inventory/model.ts'
const close=(a:number,b:number)=>assert.ok(Math.abs(a-b)<1e-8,'actual '+a+' differs from '+b)
function eat(w:World,id:string,v:Thing){
 const before=v.count,food=w.players[id].food,c=mealCommand(w,'UseItem',v)
 assert.equal(beginInventory(w,id,c),undefined);w.t=w.players[id].packing!.until
 const r=advanceInventory(w,id,false)!;assert.equal(r.code,'OK');assert.equal(v.count,before-1);assert.ok(w.players[id].food>food)
 assert.equal(beginInventory(w,id,c)?.code,'OK');assert.equal(v.count,before-1)
}
test('Real cooked food cools in actual weather/climate elapsed path: actual powered refrigerator changes one temperature threshold, not age/quantity',()=>{
 const {world:w,fridge,root,block,owner,partner}=fridgeFixture(['a','b']),s=w.store!
 // Isolated previously cooked serving with exactly the real recipe output
 // fields; place it inside the actual refrigerator and power it physically.
 const v=grant(w,partner,'fresh_01',4)
 v.cooked=true;v.meal='stew';v.tempC=65;v.warm=0;v.born=w.t;v.aged=w.t;touch(s,v)
 const origin=rootOf(s,v);assert.ok(origin.owner===partner)
 root.opened=true;root.open=false;root.cold=0;assert.equal(move(s,v,root).code,'')
 block.charge=150;touch(s,block);assert.equal(mountColdPower(w,owner,fridge.id),'');assert.equal(switchColdPower(w,owner,fridge.id,true),'');assert.ok(localColdRunning(w,fridge.id))
 const rev=v.rev,born=v.born
 w.t+=100;decay(w);assert.ok(hotMealReady(v));assert.equal(v.rev,rev);close(v.tempC,coolCooked(65,4,100));close(v.warm,20)
 w.t+=cookedHalfLife-100;decay(w);close(v.tempC,34.5);assert.ok(!hotMealReady(v));assert.equal(v.rev,rev+1);assert.equal(v.born,born);assert.equal(v.aged,w.t);close(v.warm,cookedHalfLife*.2);assert.equal(v.count,4);assert.equal(freshness(v),'fresh')
 w.t+=100;decay(w);assert.equal(v.rev,rev+1);assert.ok(!hotMealReady(v));assert.ok(v.tempC<34.5)
 assert.equal(move(s,v,origin).code,'');w.players[partner].food=10;const cold=v.tempC
 eat(w,partner,v);assert.ok(v.tempC<=cold&&!hotMealReady(v));assert.equal(w.players[partner].vital.hotMeal,undefined);assert.equal(v.born,born)
 assert.equal(coolCooked(20,50,10000),20,'old cold item never passively becomes hot')
 assert.ok(verify(s))
 console.log('ROTLINE_REAL_HOT_FRIDGE '+JSON.stringify({actualHot:65,atHalfLife:34.5,halfLife:cookedHalfLife,oneRevision:true,sameId:v.id,bornUnchanged:true,aged:w.t,warm:v.warm,count:v.count,coldEatNoHot:true}))
})
test('Real two hot consumed servings award +4 once per same day; fresh cold/solo/legacy event/repeat/restart/midnight are exact',()=>{
 const {world:w,scene,stove,owner,partner,cold,pots,nextBoard}=hotMealFixture(['a','b']),s=w.store!,ids=[owner,partner],a=w.players[owner],b=w.players[partner]
 assert.ok(cold.every(v=>!hotMealReady(v)&&v.tempC<40));const coldTemperatures=cold.map(v=>v.tempC)
 // Old saves only knew the meal age, not verified hot consumption.
 a.vital.meal=w.t;b.vital.meal=w.t
 ids.forEach((id,i)=>eat(w,id,cold[i]))
 assert.equal(a.morale,50);assert.equal(b.morale,50);assert.equal(a.vital.hotMeal,undefined);assert.equal(b.vital.hotMeal,undefined)
 // Start fresh actual day-edge cook, with enough time for two shared pairs.
 // This isolated clock setup does not rewrite the prepared food's age.
 w.t=day-700;igniteMealStove(w,owner,stove.id);assert.ok(!s.items[nextBoard.id])
 const hot=ids.map((id,i)=>completeMeal(w,id,pots[i]))
 const actualHot=hot.map(v=>v.tempC);assert.ok(hot.every(hotMealReady))
 // A legacy save's recent 'meal' alone is not proof of actual heat.
 b.vital.meal=w.t;assert.equal(b.vital.hotMeal,undefined)
 eat(w,owner,hot[0]);assert.equal(a.morale,50);assert.equal(b.morale,50,'legacy meal on second actor is not a hot observation')
 eat(w,partner,hot[1]);assert.equal(a.morale,54);assert.equal(b.morale,54);assert.equal(a.vital.mealDay,0);assert.equal(b.vital.mealDay,0)
 ids.forEach((id,i)=>eat(w,id,hot[i]));assert.equal(a.morale,54);assert.equal(b.morale,54);assert.ok(w.t<day)
 const exact=restore(JSON.parse(JSON.stringify(w)),w.region,scene)
 ids.forEach(id=>{exact.players[id].online=true;assert.equal(exact.players[id].vital.mealDay,0);assert.equal(exact.players[id].morale,54)})
 const remaining=hot.map(v=>exact.store!.items[v.id]);assert.ok(remaining.every(v=>v.count===2))
 assert.ok(day-exact.players[partner].vital.hotMeal!<cookedHalfLife,'actual previous-day marker still in co-op interval')
 exact.t=day;eat(exact,owner,remaining[0]);assert.equal(exact.players[owner].morale,54);assert.equal(exact.players[partner].morale,54,'prior-day hot timestamp cannot grant new reward')
 eat(exact,partner,remaining[1]);assert.equal(exact.players[owner].morale,58);assert.equal(exact.players[partner].morale,58);assert.equal(exact.players[owner].vital.mealDay,1);assert.equal(exact.players[partner].vital.mealDay,1)
 assert.ok(remaining.every(v=>v.count===1));assert.ok(verify(exact.store!))
 console.log('ROTLINE_REAL_HOT_MEAL '+JSON.stringify({coldTemperatures,actualHot,oldLegacyDenied:true,soloDenied:true,firstPair:[54,54],sameDayRepeat:[54,54],newDaySolo:[54,54],newDayPair:[58,58],ids:hot.map(v=>v.id),counts:remaining.map(v=>v.count),restart:true}))
})
