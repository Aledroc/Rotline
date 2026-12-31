import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {stoveFixture} from '../tests/stove-fixture.ts'
import {verify} from '../inventory/ledger.ts'
import {stoveDuration} from '../inventory/stove.ts'
import {playtest} from './playtest.mjs'
const ids=[randomUUID(),randomUUID()],{world,stove,owner,partner,board,match,kettle,vessel}=stoveFixture(ids)
await playtest({world,port:5327,production:true},async({open,read,restart})=>{
 const a=await open('kitchen-owner',owner),b=await open('kitchen-partner',partner)
 const recipe=async(view)=>{
  await view.page.bringToFront();await view.page.keyboard.press('i');await view.page.locator('#kitList .line').first().waitFor()
  await view.page.locator('[data-rail="3"]').click();await view.page.locator('#kitList [data-id="boil"]').click()
  await view.page.locator('#kitCraftTarget').selectOption(vessel.id)
 }
 await recipe(b);await b.wait(()=>!b.inventory?.craftHeat,'cold kitchen before fuel')
 assert.equal(await b.page.locator('#kitUse').isDisabled(),true);await b.shot('stove-cold-recipe');await b.page.keyboard.press('Escape')
 const choose=async(view,label)=>{
  await view.page.bringToFront();await view.hold()
  const button=view.page.locator('#actions button').filter({hasText:label});await button.waitFor();assert.equal(await button.isDisabled(),false)
  await view.shot(label==='Запустить печь'?'stove-fuel-menu':label==='Погасить печь'?'stove-extinguish-menu':'stove-inspect-menu');await button.click()
 }
 await choose(a,'Запустить печь')
 await a.wait((p,w)=>!p.job&&(w.geo.changes[stove.id]?.stoveUntil??0)>w.t,'physical fuel committed')
 await b.wait((p,w)=>w.geo.changes[stove.id]?.stoveUntil>w.t,'shared stove state')
 const start=read();assert.equal(start.store.items[board.id],undefined);assert.equal(start.store.items[match.id],undefined);assert.ok(!start.power&&!start.store.spots?.some(q=>q.kind==='fire'))
 assert.ok(start.geo.changes[stove.id].stoveUntil-start.t<=stoveDuration)
 await a.shot('stove-real-kitchen-active')
 await recipe(b);await b.wait(()=>b.inventory?.craftHeat,'current open inventory acknowledges shared stove heat');await b.page.locator('#kitUse:enabled').waitFor();await b.shot('stove-hot-recipe')
 let n=b.receipts.length;await b.page.locator('#kitUse').click();await b.wait(()=>b.receipts.length>n,'actual boiled water',14000)
 assert.equal(b.receipts.at(-1).code,'OK')
 await b.wait(()=>b.inventory?.items.find(v=>v.id===vessel.id)?.fluid?.quality===100,'same water container, clean game water')
 assert.equal(read().store.items[vessel.id].fluid.ml,500);assert.equal(read().store.items[vessel.id].fluid.quality,100)
 assert.ok(read().store.items[kettle.id]);await b.shot('stove-cooked-result');await b.page.keyboard.press('Escape')
 await Promise.all([a.page,b.page].map(page=>page.goto('about:blank')));await restart()
 const restored=await open('kitchen-restored',partner)
 await restored.wait((p,w)=>w.geo.changes[stove.id]?.stoveUntil>w.t,'saved finite heat after real restart')
 assert.equal(read().geo.changes[stove.id].stoveUntil,start.geo.changes[stove.id].stoveUntil)
 assert.equal(read().store.items[board.id],undefined);assert.equal(read().store.items[vessel.id].fluid.quality,100)
 await choose(restored,'Погасить печь');await restored.wait((p,w)=>!p.job&&!w.geo.changes[stove.id].stoveUntil,'stove off, no heat or fuel refund')
 assert.equal(read().store.items[board.id],undefined);assert.ok(verify(read().store))
 await restored.shot('stove-real-kitchen-off')
 console.log('Actual Vaduz kitchen: cold recipe disabled, owner spent one physical board+matches, partner cooked in existing UI with same vessel and volume, finite shared timer restored after real restart, extinguished by partner; no refund or new field fire.')
})
