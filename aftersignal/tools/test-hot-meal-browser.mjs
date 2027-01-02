import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {hotMealFixture} from '../tests/hot-meal-fixture.ts'
import {hotMealReady} from '../inventory/cooked-heat.ts'
import {verify} from '../inventory/ledger.ts'
import {playtest} from './playtest.mjs'

const ids=[randomUUID(),randomUUID()],{world,stove,cold,pots,ingredients,nextBoard,nextMatch}=hotMealFixture(ids)
await playtest({world,production:true,port:5484,viewport:{width:1280,height:720}},async({open,read,restart})=>{
 let [a,b]=await Promise.all(ids.map((id,i)=>open('hot-meal-'+i,id)));await b.page.setViewportSize({width:800,height:600})
 const inventory=async x=>{await x.page.bringToFront();await x.page.keyboard.press('i');await x.page.locator('#kitList .line').first().waitFor()}
 const row=(x,id)=>x.page.locator('#kitList [data-id="'+id+'"]')
 const own=async(x,id)=>{await x.page.bringToFront();await x.page.locator('[data-rail="0"]').click();await row(x,id).click()}
 const eat=async(x,id,context=false)=>{
  const prior=x.receipts.length,before=x.inventory.items.find(v=>v.id===id).count,food=x.me.food
  if(context){await row(x,id).click({button:'right'});const primary=x.page.locator('#itemContext [data-item-action="primary"]');await primary.waitFor();assert.equal(await primary.getAttribute('aria-disabled'),'false');await x.shot('actual-cold-edible-context');await primary.click()}
  else await x.page.locator('#kitUse:enabled').click()
  await x.wait(()=>x.receipts.length>prior&&x.inventory?.items.some(v=>v.id===id&&v.count===before-1)&&!x.inventory?.work&&x.me.food>food,'actual one serving consumed and authoritative food increased')
  assert.equal(x.receipts.at(-1).code,'OK');assert.ok(x.me.food>food)
  return x.receipts.at(-1)
 }
 await inventory(a);await own(a,cold[0].id);assert.match(await a.page.locator('#kitDetail').innerText(),/Остыло · без бонуса морали/);await a.shot('actual-cold-meal')
 const coldTemps=[a.inventory.items.find(v=>v.id===cold[0].id).tempC]
 await eat(a,cold[0].id,true);await a.page.keyboard.press('Escape')
 await inventory(b);await own(b,cold[1].id);assert.match(await b.page.locator('#kitDetail').innerText(),/Остыло · без бонуса морали/)
 coldTemps.push(b.inventory.items.find(v=>v.id===cold[1].id).tempC);await eat(b,cold[1].id);await b.page.keyboard.press('Escape')
 await a.wait((_,w)=>w.players[a.id].morale===50&&w.players[b.id].morale===50,'two actual cold meals grant no morale')
 assert.ok(coldTemps.every(t=>t<40));await b.shot('actual-two-cold-meals-no-bonus')
 await a.page.bringToFront();await a.hold();const flame=a.page.locator('#actions button').filter({hasText:'Запустить печь'});await flame.waitFor();await flame.click()
 await a.wait((p,w)=>!p.job&&w.geo.changes[stove.id]?.stoveUntil>w.t,'new physical fuel ignition')
 await b.wait((_,w)=>w.geo.changes[stove.id]?.stoveUntil>w.t,'shared actual heat')
 const burning=read();assert.ok(!burning.store.items[nextBoard.id]&&!burning.store.items[nextMatch.id]);await a.shot('actual-hot-meal-stove')
 const make=async(x,i)=>{
  await inventory(x);await x.page.locator('[data-rail="3"]').click();await x.page.locator('#kitList [data-id="stew"]').click();await x.page.locator('#kitUse:enabled').waitFor()
  const n=x.receipts.length;await x.page.locator('#kitUse').click();await x.wait(()=>x.receipts.length>n,'actual hot stew prepared',16000)
  const r=x.receipts.at(-1);assert.equal(r.code,'OK');const item=r.itemId
  await x.wait(()=>x.inventory?.items.some(v=>v.id===item&&v.count===4&&hotMealReady(v))&&!x.inventory.work,'actual four newly hot portions')
  const s=read().store;assert.ok(!s.items[ingredients[i].vegetables.id]&&!s.items[ingredients[i].water.id].fluid);assert.ok(s.items[pots[i].id])
  return item
 }
 const hot=[await make(a,0),await make(b,1)]
 await own(a,hot[0]);assert.match(await a.page.locator('#kitDetail').innerText(),/Горячее · общий ужин/);await a.shot('actual-hot-meal-card')
 const hotTemps=[a.inventory.items.find(v=>v.id===hot[0]).tempC]
 await eat(a,hot[0]);await a.wait((_,w)=>w.players[a.id].morale===50&&w.players[b.id].morale===50,'one real hot diner no solo benefit')
 await own(b,hot[1]);assert.match(await b.page.locator('#kitDetail').innerText(),/Горячее · общий ужин/)
 hotTemps.push(b.inventory.items.find(v=>v.id===hot[1]).tempC);const second=await eat(b,hot[1]);assert.match(second.message,/Горячая еда вместе · мораль \+4/)
 await a.wait((_,w)=>w.players[a.id].morale===54&&w.players[b.id].morale===54,'both actual hot eaters moral +4')
 assert.ok(hotTemps.every(t=>t>=40))
 await b.shot('actual-hot-meal-bonus-compact')
 await a.page.bringToFront();await a.shot('actual-hot-meal-bonus-peer')
 await own(a,hot[0]);await eat(a,hot[0]);await own(b,hot[1]);await eat(b,hot[1])
 await b.wait((_,w)=>w.players[a.id].morale===54&&w.players[b.id].morale===54,'same day second real meal no extra benefit')
 const saved=read(),day=saved.players[a.id].vital.mealDay;assert.equal(saved.players[b.id].vital.mealDay,day)
 assert.ok(ids.every(id=>typeof saved.players[id].vital.hotMeal==='number'))
 assert.ok(hot.every(id=>saved.store.items[id].count===2));assert.ok(cold.every(v=>saved.store.items[v.id].count===3));assert.ok(verify(saved.store))
 await Promise.all([a.page,b.page].map(page=>page.goto('about:blank')));await restart()
 ;[a,b]=await Promise.all(ids.map((id,i)=>open('hot-restored-'+i,id)));await a.wait((_,w)=>w.players[a.id].morale===54&&w.players[b.id].morale===54,'actual daily morale survives restart')
 const final=read();for(const id of ids){assert.equal(final.players[id].vital.mealDay,day);assert.equal(final.players[id].vital.hotMeal,saved.players[id].vital.hotMeal)}
 assert.ok(hot.every(id=>final.store.items[id].count===2));assert.ok(cold.every(v=>final.store.items[v.id].count===3));assert.ok(verify(final.store))
 await inventory(a);await own(a,hot[0]);await a.shot('actual-hot-meal-restored')
 console.log('ROTLINE_ACTUAL_HOT_MEAL '+JSON.stringify({coldTemps,hotTemps,coldIds:cold.map(v=>v.id),hotIds:hot,moraleCold:[50,50],soloHot:[50,50],sharedHot:[54,54],repeat:[54,54],sameDay:day,remaining:{cold:[3,3],hot:[2,2]},realTwoCooks:true,samePhysicalStove:stove.id,oneNewFuel:true,restart:true,profiles:4}))
})
