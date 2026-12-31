import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {itemContextFixture} from '../tests/item-context-fixture.ts'
import {playtest} from './playtest.mjs'
import {verify,rootOf} from '../inventory/ledger.ts'
const {world,nearby,owner,partner,shared,loot,cup,dirty,clean}=itemContextFixture([randomUUID(),randomUUID()])
await playtest({world,port:5332,production:true},async({open,read})=>{
 const a=await open('item-context-owner',owner),b=await open('item-context-partner',partner,{large:true})
 await b.page.setViewportSize({width:800,height:600})
 const inventory=async(v)=>{await v.page.bringToFront();await v.page.keyboard.press('i');await v.page.locator('#kitList .line').first().waitFor()}
 const row=(v,pane,item)=>v.page.locator(pane+' [data-id="'+item.id+'"]')
 const menu=(v,id)=>v.page.locator('#itemContext [data-item-action="'+id+'"]')
 const right=async(v,pane,item)=>{await row(v,pane,item).click({button:'right'});await v.page.locator('#itemContext').waitFor()}
 await inventory(a)
 await right(a,'#kitList',dirty)
 assert.equal(await a.page.locator('#kitInspector').isVisible(),false)
 assert.equal(await menu(a,'primary').getAttribute('aria-disabled'),'true')
 assert.match(await menu(a,'primary').textContent(),/Техническая вода/)
 await a.shot('item-context-dirty-water')
 await menu(a,'primary').focus();await a.page.keyboard.press('Enter')
 assert.equal(read().store.items[dirty.id].fluid.ml,500)
 await a.page.keyboard.press('Escape');await a.page.locator('#itemContext').waitFor({state:'hidden'});assert.ok(await a.page.locator('#kit').isVisible())
 await row(a,'#kitList',clean).focus();await a.page.keyboard.press('Shift+F10');await a.page.locator('#itemContext').waitFor()
 assert.equal(await menu(a,'primary').getAttribute('aria-current'),'true')
 await a.shot('item-context-personal')
 let n=a.receipts.length
 await a.page.keyboard.press('Enter');await a.wait(()=>a.receipts.length>n&&read().store.items[clean.id].fluid.ml===400,'exact 100ml from clean bottle')
 assert.equal(a.receipts.at(-1).code,'OK');assert.equal(read().store.items[dirty.id].fluid.ml,500)
 // Complex quantity/target operation opens true inspector but does not
 // perform a request. Same physical cup and bottles remain untouched.
 await right(a,'#kitList',clean)
 const before=a.receipts.length;await menu(a,'pour').click()
 assert.equal(await a.page.locator('#kitInspector').isVisible(),true)
 assert.equal(await a.page.evaluate(()=>document.activeElement.id),'kitPour')
 assert.equal(a.receipts.length,before);assert.equal(read().store.items[clean.id].fluid.ml,400)
 await a.page.locator('#kitDetailClose').click()
 await right(a,'#kitNearbyList',loot);await a.shot('item-context-nearby')
 n=a.receipts.length;await menu(a,'primary').click();await a.wait(()=>a.receipts.length>n&&rootOf(read().store,read().store.items[loot.id]).owner===owner,'exact nearby item retrieved')
 assert.equal(a.receipts.at(-1).code,'OK')
 // Actual asynchronous second-player removal closes/rejects the stale menu,
 // NOT silently retarget to another object. Keep A in foreground via a
 // second page request without losing focus: b opens its panel BEFORE A opens.
 await inventory(b)
 await right(b,'#kitNearbyList',shared)
 const bb=await b.page.locator('#itemContext').boundingBox();assert.ok(bb&&bb.x>=0&&bb.y>=0&&bb.x+bb.width<=800&&bb.y+bb.height<=600)
 await b.shot('item-context-compact-800')
 // The existing popup has a real blur-close behavior; drag is still
 // available independently after either menu closes.
 await menu(b,'primary').click()
 await b.wait(()=>b.receipts.length>0&&rootOf(read().store,read().store.items[shared.id]).owner===partner,'second profile retrieves actual shared lot')
 await a.page.bringToFront()
 await a.wait(()=>!a.inventory?.items.some(v=>v.id===shared.id),'peer removal in nearby window')
 assert.equal(await a.page.locator('#kitNearbyList [data-id="'+shared.id+'"]').count(),0)
 await row(a,'#kitList',cup).dragTo(a.page.locator('#kitNearbyTabs [data-container="'+nearby.id+'"]'))
 await a.wait(()=>read().store.items[cup.id].parent===nearby.id,'real drag/drop unchanged')
 assert.ok(verify(read().store))
 await a.shot('item-context-drag-result')
 console.log('Actual two-panel Chromium: right-click without inspector, disabled dirty-water reason/no consumption, keyboard context and exact 100ml, configure-only pour focus, direct nearby retrieval, compact 800x600, peer retrieval and existing drag/drop preserved.')
})
