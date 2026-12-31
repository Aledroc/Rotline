import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {medicalFixture} from '../tests/medical-station-fixture.ts'
import {verify} from '../inventory/ledger.ts'
import {playtest} from './playtest.mjs'

const ids=[randomUUID(),randomUUID()],{world,root,fixture,dressing,helper,patient}=medicalFixture(ids)
await playtest({world,port:5319,production:true},async({open,read,restart})=>{
 const a=await open('clinic-helper',helper),b=await open('clinic-patient',patient)
 await b.page.bringToFront();await b.shot('ordinary-osm-clinic-room')
 // The donor opens and uses an actual empty furniture section, then
 // transfers their existing physical bandage into it via gameplay UI.
 await b.page.keyboard.press('i');await b.page.locator('#kitList .line').first().waitFor()
 await b.page.locator('[data-rail="1"]').click()
 const search=b.page.locator('[data-search="'+fixture.id+'"]').filter({hasText:'Осмотреть'}).first();await search.waitFor();let n=b.receipts.length
 await search.click();await b.wait(()=>b.receipts.length>n&&b.inventory.roots.some(r=>r.id===root.id&&r.opened&&r.open),'opened real trolley')
 await b.page.locator('[data-rail="0"]').click();await b.page.locator('#kit [data-id="'+dressing.id+'"]').click()
 await b.page.locator('#kitDest').selectOption(root.id);const give=b.page.locator('#kitDetail button').filter({hasText:/^Перенести$/})
 n=b.receipts.length;await give.click();await b.wait(()=>b.receipts.length>n&&read().store.items[dressing.id].parent===root.id,'same donated item in shared trolley')
 assert.equal(b.receipts.at(-1).code,'OK');await b.shot('ordinary-clinic-stock')
 await b.page.keyboard.press('Escape')
 const health=async view=>{await view.page.bringToFront();await view.page.keyboard.press('h');await view.page.locator('#health[open] #bodyZone').waitFor()}
 await health(b);await health(a)
 await a.page.locator('[data-patient="'+patient+'"]').click();await a.page.locator('#bodyArt g[data-zone="3"]').click()
 const action=a.page.locator('[data-care-source=station]').filter({hasText:'Бинт'});await action.waitFor();await a.shot('ordinary-clinic-health-shared')
 await action.click();await a.wait(p=>!!p.vital.job,'station care started')
 await b.page.bringToFront();await b.page.locator('#incomingCare button').waitFor();await b.page.locator('#incomingCare button').click()
 await a.wait(p=>!p.vital.job,'real refusal');assert.ok(read().store.items[dressing.id]&&b.me.body[3].loss)
 // Re-open the current health view after refusal, whose authoritative
 // helper revision invalidated the previous button key.
 await a.page.bringToFront();await a.page.keyboard.press('Escape');await health(a)
 await a.page.locator('[data-patient="'+patient+'"]').click();await a.page.locator('#bodyArt g[data-zone="3"]').click()
 await action.waitFor();const before=b.me.hp;await action.click();await a.wait(p=>!!p.vital.job,'fresh station care started')
 await b.wait(p=>p.body[3].bandaged&&p.body[3].loss===0,'local wound treated from shared stock');await a.wait(p=>!p.vital.job,'timed aid completed')
 assert.ok(b.me.hp<=before+.01);assert.equal(read().store.items[dressing.id],undefined);assert.equal(read().store.roots[root.id].contents.length,0);assert.ok(verify(read().store))
 await b.page.bringToFront();await b.shot('ordinary-clinic-treated')
 await Promise.all([a.page,b.page].map(page=>page.goto('about:blank')));await restart()
 const c=await open('clinic-restored',patient);await c.wait(p=>p.body[3].bandaged,'persistent wound dressing')
 assert.equal(read().store.items[dressing.id],undefined);assert.equal(read().store.roots[root.id].contents.length,0)
 console.log('Actual ordinary healthcare-tagged clinic (not campaign doctor), 2 profiles: opened existing trolley, patient donated real bandage, refused helper once with no cost, accepted care consumes exact item, no free HP, post-restart both wound and empty stock preserved.')
})
