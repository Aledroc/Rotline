import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {hotMealFixture} from '../tests/hot-meal-fixture.ts'
import {hotMealReady} from '../inventory/cooked-heat.ts'
import {verify} from '../inventory/ledger.ts'
import {playtest} from './playtest.mjs'
const ids=[randomUUID(),randomUUID()],{world,stove,cold,pots,ingredients,nextBoard,nextMatch}=hotMealFixture(ids)
const born=cold.map(v=>v.born),initialWarm=cold.map(v=>v.warm),wear=pots.map(v=>v.durability)
await playtest({world,production:true,port:5485,viewport:{width:1280,height:720}},async({open,read,restart})=>{
 let [a,b]=await Promise.all(ids.map((id,i)=>open('reheat-'+i,id)));await b.page.setViewportSize({width:800,height:600})
 const inventory=async x=>{await x.page.bringToFront();await x.page.keyboard.press('i');await x.page.locator('#kitList .line').first().waitFor()}
 const row=(x,id)=>x.page.locator('#kitList [data-id="'+id+'"]')
 const recipe=async(x,i,openUI=false)=>{if(openUI)await inventory(x);await x.page.bringToFront();await x.page.locator('[data-rail="3"]').click();await row(x,'reheatMeal').click();await x.page.locator('#kitCraftTarget').selectOption(cold[i].id)}
 const own=async(x,id)=>{await x.page.locator('[data-rail="0"]').click();await row(x,id).click()}
 await recipe(b,1,true);assert.ok(await b.page.locator('#kitUse').isDisabled());assert.match(await b.page.locator('#kitDetail').innerText(),/Нужен очаг/);await b.shot('actual-reheat-cold-denied');await b.page.keyboard.press('Escape')
 await a.page.bringToFront();await a.hold();const flame=a.page.locator('#actions button').filter({hasText:'Запустить печь'});await flame.waitFor();await flame.click()
 await a.wait((p,w)=>!p.job&&w.geo.changes[stove.id]?.stoveUntil>w.t,'actual physical stove ignition')
 await b.wait((_,w)=>w.geo.changes[stove.id]?.stoveUntil>w.t,'same working heat on second client')
 assert.ok(!read().store.items[nextBoard.id]&&!read().store.items[nextMatch.id]);await a.shot('actual-reheat-stove')
 const heat=async(x,i,n,openUI=false)=>{
  await recipe(x,i,openUI);await x.wait(()=>x.inventory?.craftHeat,'current actual shared heat');await x.page.locator('#kitUse:enabled').waitFor()
  assert.match(await x.page.locator('#kitDetail').innerText(),/Срок и сытость не изменятся/);await x.shot('actual-reheat-recipe-'+i+'-'+n)
  const prior=x.receipts.length,before=read().store.items[cold[i].id],priorXP=read().players[x.id].skills.cooking.xp,prevTemp=before.tempC
  assert.ok(prevTemp<40);await x.page.locator('#kitUse').click();await x.wait(()=>x.inventory?.work?.label==='Подогреть порцию','actual reheat job');await x.shot('actual-reheat-progress-'+i+'-'+n)
  await x.wait(()=>x.receipts.length>prior,'actual reheat receipt',12000);const r=x.receipts.at(-1),id=r.itemId;assert.equal(r.code,'OK');assert.notEqual(id,cold[i].id)
  await x.wait(()=>x.inventory?.items.some(v=>v.id===id&&hotMealReady(v)&&v.count===1)&&x.inventory.items.some(v=>v.id===cold[i].id&&v.count===n-1)&&!x.inventory.work,'same cold remainder and one actually heated portion')
  const snapshot=read(),s=snapshot.store,out=s.items[id],remaining=s.items[cold[i].id]
  assert.equal(out.born,born[i]);assert.equal(remaining.born,born[i]);assert.equal(out.count,1);assert.equal(remaining.count,n-1);assert.ok(out.warm>=before.warm&&out.warm===remaining.warm);assert.equal(out.meal,'stew');assert.ok(hotMealReady(out)&&!hotMealReady(remaining));assert.equal(s.items[pots[i].id].durability,wear[i]-(5-n)*.25);assert.equal(snapshot.players[x.id].skills.cooking.xp,priorXP);assert.ok(verify(s))
  return {id,temp:out.tempC,born:out.born,warm:out.warm}
 }
 const first=await heat(a,0,4,true),second=await heat(b,1,4,true)
 const eat=async(x,i,heated)=>{await own(x,heated.id);assert.match(await x.page.locator('#kitDetail').innerText(),/Горячее · общий ужин/);await x.shot('actual-reheat-hot-'+i);const prior=x.receipts.length,food=x.me.food;await x.page.locator('#kitUse:enabled').click();await x.wait(()=>x.receipts.length>prior&&x.me.food>food&&!x.inventory?.items.some(v=>v.id===heated.id)&&!x.inventory?.work,'actual heated portion consumed once');assert.equal(x.receipts.at(-1).code,'OK');return x.receipts.at(-1)}
 await a.page.bringToFront();await eat(a,0,first);await a.wait((_,w)=>w.players[a.id].morale===50&&w.players[b.id].morale===50,'sole hot diner receives no shared bonus')
 await b.page.bringToFront();const r=await eat(b,1,second);assert.match(r.message,/Горячая еда вместе · мораль \+4/);await b.wait((_,w)=>w.players[a.id].morale===54&&w.players[b.id].morale===54,'two actual reheated portions shared +4');await b.shot('actual-reheated-shared-morale')
 const savedPortion=await heat(a,0,3);await own(a,savedPortion.id);await a.shot('actual-reheated-retained')
 const before=read(),s=before.store;assert.ok(ingredients.every(x=>s.items[x.vegetables.id].count===3&&s.items[x.water.id].fluid.ml===1000));assert.ok(!s.items[first.id]&&!s.items[second.id]);assert.equal(s.items[cold[0].id].count,2);assert.equal(s.items[cold[1].id].count,3);assert.ok(s.items[savedPortion.id].warm>=initialWarm[0]);assert.equal(s.items[savedPortion.id].born,born[0]);assert.equal(s.items[pots[0].id].durability,wear[0]-.5);assert.equal(s.items[pots[1].id].durability,wear[1]-.25)
 await Promise.all([a.page,b.page].map(p=>p.goto('about:blank')));await restart()
 ;[a,b]=await Promise.all(ids.map((id,i)=>open('reheat-restored-'+i,id)));await a.wait((_,w)=>w.players[a.id].morale===54&&w.players[b.id].morale===54,'actual shared meal reward restored')
 const after=read().store,v=after.items[savedPortion.id];assert.equal(v.born,born[0]);assert.ok(v.warm>=s.items[savedPortion.id].warm);assert.equal(v.count,1);assert.equal(v.meal,'stew');assert.equal(after.items[cold[0].id].count,2);assert.equal(after.items[cold[1].id].count,3);assert.ok(verify(after));await inventory(a);await own(a,savedPortion.id);await a.shot('actual-reheat-restarted')
 console.log('ROTLINE_ACTUAL_REHEAT '+JSON.stringify({actualHeated:[first.temp,second.temp],coldIds:cold.map(v=>v.id),consumedIds:[first.id,second.id],sameOriginalBorn:born,initialWarm,heatedWarm:[first.warm,second.warm],actualPair:[54,54],remaining:[2,3,1],savedId:savedPortion.id,actualSavedWarm:v.warm,pots:[after.items[pots[0].id].durability,after.items[pots[1].id].durability],noNewIngredients:true,noXp:true,restart:true,profiles:4}))
})
