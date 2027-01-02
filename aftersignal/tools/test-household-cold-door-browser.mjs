import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {fridgeFixture} from '../tests/refrigerator-fixture.ts'
import {verify} from '../inventory/ledger.ts'
import {playtest} from './playtest.mjs'
import {frontDoor,zoomDoor,doorStandPair,hideStock} from './cold-door-proof.mjs'
const ids=[randomUUID(),randomUUID()],fixture=fridgeFixture(ids),{world,fridge,root,food,owner,partner}=fixture
doorStandPair(fixture,2) // actual focused raster q2, stronger native front
const choice=(view,op)=>view.page.locator('#actions button[data-choice^='+JSON.stringify(JSON.stringify([fridge.id,op]).slice(0,-1)+',')+']')
await playtest({world,production:true,port:5503},async({open,read,restart})=>{
 const [a,b]=await Promise.all(ids.map((id,i)=>open('cold-door-home-'+i,id)))
 await zoomDoor(a);await a.page.keyboard.press('q');await a.page.keyboard.press('q');const old=await frontDoor(a,fridge,false);await a.shot('actual-household-door-closed-before')
 const openSection=async()=>{
  await b.page.bringToFront();const kit=b.page.locator('#kit');if(!await kit.isVisible())await b.page.keyboard.press('i');await kit.waitFor({state:'visible'});await b.page.locator('[data-rail="1"]').click()
  const search=b.page.locator('[data-search='+JSON.stringify(fridge.id)+']').filter({hasText:'Осмотреть'}).first();await search.waitFor();let n=b.receipts.length;await search.click()
  await b.wait(()=>b.receipts.length>n&&b.inventory?.roots.some(r=>r.id===root.id&&r.open),'actual I section opens original refrigerator door');assert.equal(b.receipts.at(-1).code,'OK')
 }
 await openSection()
 await b.page.locator('[data-rail="0"]').click();await b.page.locator('#kit [data-id="'+food.id+'"]').click();await b.page.locator('#kitDest').selectOption(root.id)
 let n=b.receipts.length;await b.page.locator('#kitDetail button').filter({hasText:/^Перенести$/}).click();await b.wait(()=>b.receipts.length>n&&read().store.items[food.id].parent===root.id,'same finite own physical food placed in actual fridge');assert.equal(b.receipts.at(-1).code,'OK');await hideStock(b)
 await a.wait((_,w)=>w.geo.changes[fridge.id]?.open,'actual peer-open state');const openMark=await frontDoor(a,fridge,true);await a.shot('actual-household-door-open')
 await zoomDoor(b);await b.page.keyboard.press('q');await b.page.keyboard.press('q');await frontDoor(b,fridge,true);await b.shot('actual-household-door-peer')
 const stock=read().store.searched[fridge.id].flatMap(id=>read().store.roots[id].contents)
 // Existing E is ONLY the explicit close action, never a new search.
 await a.page.bringToFront();await a.hold();const shut=choice(a,'shut');await shut.waitFor();assert.equal(await shut.getAttribute('aria-disabled'),'false');await shut.click()
 await a.wait((p,w)=>!p.job&&w.geo.changes[fridge.id]?.open===false,'actual existing close action');await b.wait((_,w)=>w.geo.changes[fridge.id]?.open===false,'peer sees real physical close')
 const closed=await frontDoor(a,fridge,false);await a.shot('actual-household-door-closed-after')
 assert.equal(read().store.roots[root.id].open,false);assert.deepEqual(read().store.searched[fridge.id].flatMap(id=>read().store.roots[id].contents),stock)
 await openSection();await hideStock(b);await a.wait((_,w)=>w.geo.changes[fridge.id]?.open,'real existing section reopen')
 await Promise.all([a.page,b.page].map(page=>page.goto('about:blank')));await restart()
 const restored=await open('cold-door-home-restored',owner);await restored.wait((_,w)=>w.geo.changes[fridge.id]?.open,'genuine server restart preserves same open lid')
 await zoomDoor(restored);await restored.page.keyboard.press('q');await restored.page.keyboard.press('q');await frontDoor(restored,fridge,true);await restored.shot('actual-household-door-open-restart')
 const s=read().store;assert(s.roots[root.id].open&&s.items[food.id].parent===root.id&&verify(s));assert.deepEqual(s.searched[fridge.id].flatMap(id=>s.roots[id].contents),stock)
 console.log('ROTLINE_ACTUAL_HOUSEHOLD_DOOR '+JSON.stringify({fixture:fridge.id,shape:old.shape,initialClosed:old.open,leafReach:openMark.reach,closedAfter:closed.open,sameStock:stock,food:food.id,peer:true,restartOpen:true,existingI:true,profiles:3}))
})
