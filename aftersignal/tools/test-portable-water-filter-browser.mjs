import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {portableFilterWorld} from '../tests/water-filter-fixture.ts'
import {verify} from '../inventory/ledger.ts'
import {playtest} from './playtest.mjs'
const ids=[randomUUID(),randomUUID()],{w:world,filter,donor,own,shared,empty,at,peer}=portableFilterWorld(ids)
const select=async(v,rail,id)=>{await v.page.bringToFront();if(!await v.page.locator('#kit').isVisible())await v.page.keyboard.press('i');await v.page.locator('#kitList .line').first().waitFor();await v.page.locator('[data-rail="'+rail+'"]').click();const row=v.page.locator('#kit [data-id="'+id+'"]');await row.waitFor();await row.click()}
const receipt=async(v,n,label,ms=30000)=>{await v.wait(()=>v.receipts.length>n,label,ms);return v.receipts.at(-1)}
const start=async(v,target)=>{await select(v,0,filter.id);await v.page.locator('#kitOther').selectOption(target);await v.page.locator('#kitUse:enabled').waitFor();const before=v.receipts.length;await v.page.locator('#kitUse').click();await v.wait(()=>v.inventory?.work?.label.includes('Фильтровать'),'real physical filtration job',5000);return {before,work:v.inventory.work}}
await playtest({world,production:true,port:5470,viewport:{width:1280,height:720}},async({open,read,restart})=>{
 const a=await open('filter-owner',ids[0]),b=await open('filter-peer',ids[1])
 await a.wait(p=>Math.hypot(p.x-at.x,p.y-at.y)<.2,'actual owner outside');await b.wait(p=>Math.hypot(p.x-peer.x,p.y-peer.y)<.2,'actual peer outside')
 await select(a,0,filter.id);await a.page.locator('#kitOther').selectOption(shared.id)
 assert.match(await a.page.locator('#kitUse').textContent(),/18,75 с/);assert.match(await a.page.locator('#kitFilterHint').textContent(),/500 мл/)
 assert.ok(await a.page.locator('#kitUse').evaluate(e=>{const r=e.getBoundingClientRect(),d=document.getElementById('kitDetail').getBoundingClientRect();return r.top>=d.top&&r.bottom<=Math.min(d.bottom,innerHeight)+1}),'actual primary above scroll fold');await a.shot('actual-filter-portable-rate')
 const conflict=await start(a,shared.id);assert.equal(conflict.work.until-conflict.work.start,375)
 await select(b,1,shared.id);await b.page.locator('#kitPour').selectOption(empty.id);await b.page.locator('#kitMl').fill('100')
 const pb=b.receipts.length;await b.page.locator('#kitDetail button:text-is("Перелить, мл")').click();const moved=await receipt(b,pb,'actual competing transfer',12000);assert.equal(moved.code,'OK')
 const stale=await receipt(a,conflict.before,'actual stale filtering failure');assert.equal(stale.code,'STALE_CONTAINER');assert.equal(read().store.items[filter.id].filterMl,500);assert.equal(read().store.items[shared.id].fluid.ml,400);assert.equal(read().store.items[shared.id].fluid.quality,45)
 const canceled=await start(a,own.id);assert.equal(canceled.work.until-canceled.work.start,375)
 // Close inventory, move via real keyboard: elapsed work isn't a water or
 // cartridge credit. No test-only caller shortcut or time manipulation.
 await a.page.keyboard.press('i');await a.page.keyboard.down('w');await a.page.waitForTimeout(350);await a.page.keyboard.up('w')
 const stopped=await receipt(a,canceled.before,'movement interrupts filtering',8000);assert.equal(stopped.code,'INTERRUPTED')
 assert.equal(read().store.items[filter.id].filterMl,500);assert.equal(read().store.items[own.id].fluid.quality,45)
 const actual=await start(a,own.id);assert.equal(actual.work.until-actual.work.start,375)
 await a.wait(()=>a.world.t>=actual.work.start+100,'real partial elapsed filtration',12000)
 assert.equal(a.inventory.items.find(v=>v.id===own.id).fluid.quality,45);assert.equal(a.inventory.items.find(v=>v.id===filter.id).filterMl,500)
 await a.shot('actual-filter-in-progress')
 const finished=await receipt(a,actual.before,'actual 500ml filtration completes');assert.equal(finished.code,'OK')
 assert.equal(read().store.items[own.id].fluid.quality,100);assert.equal(read().store.items[own.id].fluid.ml,500);assert.equal(read().store.items[filter.id].filterMl,0)
 await select(a,0,filter.id);await a.page.locator('#kitFilterHint').waitFor();assert.match(await a.page.locator('#kitDetail').textContent(),/Ресурс картриджа\s*0 мл/);assert.ok(await a.page.locator('#kitUse').isDisabled())
 await a.shot('actual-filter-exhausted')
 await a.page.setViewportSize({width:800,height:600});await select(a,0,donor.id);await a.page.locator('#kitOther').selectOption(filter.id);await a.page.locator('#kitUse:enabled').waitFor();assert.match(await a.page.locator('#kitFilterHint').textContent(),/60,0 л/)
 assert.ok(await a.page.locator('#kitUse').evaluate(e=>{const r=e.getBoundingClientRect(),d=document.getElementById('kitDetail').getBoundingClientRect();return r.top>=d.top&&r.bottom<=Math.min(d.bottom,innerHeight)+1}),'actual primary above scroll fold');await a.shot('actual-filter-cartridge-replace');const nd=a.receipts.length;await a.page.locator('#kitUse').click();assert.equal((await receipt(a,nd,'actual physical replacement',10000)).code,'OK')
 assert.equal(read().store.items[donor.id],undefined);assert.equal(read().store.items[filter.id].filterMl,60000);assert.ok(verify(read().store))
 await Promise.all([a,b].map(v=>v.page.goto('about:blank')));await restart()
 const restored=await open('filter-restored',ids[0]);await select(restored,0,filter.id);await restored.wait(()=>restored.inventory?.items.some(v=>v.id===filter.id&&v.filterMl===60000),'same physical filter after actual restart')
 assert.equal(read().store.items[donor.id],undefined);assert.equal(read().store.items[own.id].fluid.quality,100);assert.equal(read().store.items[filter.id].filterMl,60000);assert.ok(verify(read().store))
 await restored.shot('actual-filter-restored')
 console.log('ROTLINE_ACTUAL_FILTER_BROWSER '+JSON.stringify({actualMap:world.region,filter:filter.id,donor:donor.id,volume:500,ticks:375,seconds:18.75,beforeMl:500,afterMl:0,replacedMl:60000,stalePeer:true,canceledByMovement:true,actualRestart:true,quality:100,compact:800}))
})
