import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {cookingBatchFixture} from '../tests/cooking-batch-fixture.ts'
import {verify} from '../inventory/ledger.ts'
import {stoveDuration} from '../inventory/stove.ts'
import {playtest} from './playtest.mjs'

const ids=[randomUUID(),randomUUID()],{world,stove,novice,expert,novicePot,largeOnly,compact,pan,board}=cookingBatchFixture(ids)
const water=s=>compact.water.reduce((n,v)=>n+(s.items[v.id]?.fluid?.ml??0),0)
await playtest({world,production:true,port:5481,viewport:{width:1280,height:720}},async({open,read,restart})=>{
 let [a,b]=await Promise.all([open('large-stew-novice',novice),open('large-stew-expert',expert)])
 const select=async(view,recipe='stewBatch',openPanel=true)=>{
  await view.page.bringToFront()
  if(openPanel){await view.page.keyboard.press('i');await view.page.locator('#kitList .line').first().waitFor();await view.page.locator('[data-rail="3"]').click()}
  await view.page.locator('#kitList [data-id="'+recipe+'"]').click()
  assert.ok(await view.page.locator('#kitUse').isVisible())
 }
 await select(b);await b.wait(()=>!b.inventory?.craftHeat&&b.inventory?.craftCooking===7,'expert cold and actual level')
 assert.equal(await b.page.locator('#kitUse').isDisabled(),true);await b.shot('actual-batch-cold');await b.page.keyboard.press('Escape')
 await a.page.bringToFront();await a.hold();const flame=a.page.locator('#actions button').filter({hasText:'Запустить печь'});await flame.waitFor();assert.equal(await flame.isDisabled(),false);await flame.click()
 await a.wait((p,w)=>!p.job&&w.geo.changes[stove.id]?.stoveUntil>w.t,'actual physical fuel ignition')
 await b.wait((p,w)=>w.geo.changes[stove.id]?.stoveUntil>w.t,'same real stove heat')
 const current=read(),burnUntil=current.geo.changes[stove.id].stoveUntil
 assert.ok(!current.store.items[board.id]);assert.ok(burnUntil-current.t>0&&burnUntil-current.t<=stoveDuration);assert.ok(!current.power&&!current.store.spots?.some(q=>q.kind==='fire'))
 await a.shot('actual-batch-heated-kitchen')
 await a.page.setViewportSize({width:800,height:600});await select(a);await a.wait(()=>a.inventory?.craftHeat&&a.inventory?.craftCooking===6,'actual novice own level and heat');assert.equal(await a.page.locator('#kitUse').isDisabled(),true)
 assert.match(await a.page.locator('#kitDetail').innerText(),/Нужна кулинария 7/);await a.shot('actual-batch-level6-locked');await a.page.keyboard.press('Escape')
 await select(b,'stew');await b.wait(()=>b.inventory?.craftHeat&&b.inventory?.craftCooking===7,'actual expert shares active stove')
 const done=[]
 const perform=async(recipe,portions,ml,veg)=>{
  await select(b,recipe,false);await b.page.locator('#kitUse:enabled').waitFor()
  const before=read(),prior=b.receipts.length
  assert.equal(water(before.store),ml);assert.equal(before.store.items[compact.vegetables.id].count,veg)
  if(recipe==='stewBatch'){assert.match(await b.page.locator('#kitDetail').innerText(),/600\/1200 мл/);await b.shot('actual-batch-recipe-7')}
  await b.page.locator('#kitUse').click()
  await b.wait(()=>!!b.inventory?.work,'actual timed cooking started')
  const work={...b.inventory.work};await b.shot(recipe==='stewBatch'?'actual-batch-cooking':'actual-ordinary-cook-'+done.length)
  await b.wait(()=>b.receipts.length>prior,'actual timed completion',16000)
  const receipt=b.receipts.at(-1);assert.equal(receipt.code,'OK')
  await b.wait(()=>!b.inventory?.work&&b.inventory?.items.some(v=>v.id===receipt.itemId&&v.meal==='stew'&&v.count===portions),'actual output appears in inventory')
  const saved=read(),meal=saved.store.items[receipt.itemId]
  assert.equal(meal.count,portions);assert.equal(meal.definitionId,'fresh_01');assert.equal(meal.cooked,true);assert.equal(saved.geo.changes[stove.id].stoveUntil,burnUntil)
  done.push({id:meal.id,count:portions,ticks:work.until-work.start,start:work.start,until:work.until,heatBefore:burnUntil-work.start,heatAfter:burnUntil-work.until})
 }
 await perform('stew',4,4000,12);await perform('stew',4,3000,9);await perform('stewBatch',8,2000,6)
 const saved=read();assert.deepEqual(done.map(x=>x.ticks),[121,121,182]);assert.equal(water(saved.store),0);assert.ok(!saved.store.items[compact.vegetables.id]);assert.equal(saved.store.items[pan.id].durability,98)
 assert.equal(saved.store.items[largeOnly.vegetables.id].count,6);assert.ok(saved.store.items[novicePot.id]);assert.ok(verify(saved.store))
 await b.page.locator('[data-rail="0"]').click();await b.page.locator('#kit [data-id="'+done[2].id+'"]').click();await b.page.locator('#kitDetail').filter({hasText:'Овощная похлёбка'}).waitFor();await b.shot('actual-batch-eight-portions')
 await Promise.all([a.page,b.page].map(page=>page.goto('about:blank')));await restart()
 b=await open('large-stew-expert-restored',expert);await b.page.keyboard.press('i')
 await b.wait(()=>b.inventory?.items.some(v=>v.id===done[2].id&&v.count===8&&v.meal==='stew'),'actual same 8-portions stack after restart')
 const final=read();for(const o of done){assert.equal(final.store.items[o.id].count,o.count);assert.equal(final.store.items[o.id].meal,'stew')}
 assert.equal(final.store.items[pan.id].durability,98);assert.equal(final.geo.changes[stove.id].stoveUntil,burnUntil);assert.ok(!final.store.items[board.id]&&verify(final.store))
 await b.page.locator('#kit [data-id="'+done[2].id+'"]').click();await b.shot('actual-batch-restart')
 console.log('ROTLINE_ACTUAL_BATCH '+JSON.stringify({stove:stove.id,pot:pan.id,capacity:3200,vegetablesMl:600,skill:7,novice:6,noviceLocked:true,initialWater:4000,onePhysicalFuel:true,done,heatSavedTicks:done[0].ticks+done[1].ticks-done[2].ticks,unchangedPeer:true,restart:true,profiles:3}))
})
