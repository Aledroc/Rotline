import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {tableFixture} from '../tests/table-tip-fixture.ts'
import {verify} from '../inventory/ledger.ts'
import {playtest} from './playtest.mjs'
import {zoomDoor,hideStock} from './cold-door-proof.mjs'
const ids=[randomUUID(),randomUUID()],{w,table,surface,drawer,goods,owner,peer}=tableFixture(ids),hidden=drawer.contents.slice()
const choice=(view,op)=>view.page.locator('#actions button[data-choice^='+JSON.stringify(JSON.stringify([table.id,op]).slice(0,-1)+',')+']')
const mark=async(view,tipped)=>{await view.page.bringToFront();await view.page.waitForFunction(({id,tipped})=>performance.getEntriesByName('rotline.tableTip').filter(e=>e.detail.fixture===id).at(-1)?.detail.tipped===tipped,{id:table.id,tipped},{timeout:5000});return view.page.evaluate(id=>performance.getEntriesByName('rotline.tableTip').filter(e=>e.detail.fixture===id).at(-1)?.detail,table.id)}
const choose=async(view,op)=>{await view.page.bringToFront();await view.hold();const button=choice(view,op);await button.waitFor();assert.equal(await button.getAttribute('aria-disabled'),'false');await button.click()}
await playtest({world:w,production:true,port:5506},async({open,read,restart})=>{
 const [a,b]=await Promise.all([open('table-owner',owner),open('table-peer',peer)])
 await zoomDoor(a);await mark(a,false);await a.shot('actual-table-upright-before')
 await b.page.bringToFront();await b.page.keyboard.press('i');await b.page.locator('#kit').waitFor({state:'visible'});await b.page.locator('[data-rail="1"]').click()
 const search=b.page.locator('[data-search='+JSON.stringify(table.id)+']').filter({hasText:'Поверхность'}).first();await search.waitFor();let n=b.receipts.length;await search.click()
 await b.wait(()=>b.receipts.length>n&&b.receipts.at(-1).code==='OK'&&b.inventory?.roots.some(r=>r.id===surface.id&&r.open),'actual I surface first search')
 assert(!b.inventory.items.some(v=>hidden.includes(v.id)))
 await b.page.locator('[data-rail="0"]').click();await b.page.locator('#kit [data-id='+JSON.stringify(goods.id)+']').first().click();await b.page.locator('#kitDest').selectOption(surface.id);n=b.receipts.length;await b.page.locator('#kitDetail button').filter({hasText:/^Перенести$/}).click();await b.wait(()=>b.receipts.length>n&&b.receipts.at(-1).code==='OK'&&read().store.items[goods.id].parent===surface.id,'actual same physical item deposit');await hideStock(b)
 await a.wait((_,state)=>state.geo.changes[table.id]?.open,'actual surface opened');await mark(a,false);await a.shot('actual-table-opened-with-goods')
 const before=read().store.roots[surface.id].contents.slice();assert(before.includes(goods.id));const full=read().store
 // Genuine held E action receipt and independent peer's native projection.
 await choose(a,'table-overturn');await a.wait(p=>p.job?.op==='table-overturn','actual timed overturn');await a.shot('actual-table-overturn-working')
 await a.wait((p,state)=>!p.job&&state.geo.changes[table.id]?.tableTipped&&read().geo.changes[table.id]?.tableTipped,'actual completed overturn');await b.wait((_,state)=>state.geo.changes[table.id]?.tableTipped,'peer actual tipped state')
 const tip=await mark(a,true);await a.shot('actual-table-tipped-owner');await zoomDoor(b);await mark(b,true);await b.shot('actual-table-tipped-peer')
 const after=read().store,floor=after.roots[after.items[goods.id].parent];assert(floor.kind==='ground'&&floor.label==='Со стола');assert.deepEqual(floor.contents,before);assert.deepEqual(after.roots[drawer.id].contents,hidden);assert(!after.roots[drawer.id].opened&&!after.roots[drawer.id].open);assert(after.roots[surface.id].contents.length===0&&verify(after))
 for(const id of before){assert.equal(after.items[id].count,full.items[id].count);assert.equal(after.items[id].born,full.items[id].born)}
 await b.page.keyboard.press('i');await b.wait(()=>b.inventory?.roots.some(r=>r.id===floor.id)&&!b.inventory?.roots.some(r=>r.object===table.id)&&!b.inventory?.contacts.some(c=>c.id===table.id),'actual ground loot reachable, tipped surface and drawer inaccessible');assert(!b.inventory.items.some(v=>hidden.includes(v.id)));await b.page.locator('[data-rail="1"]').click();await b.shot('actual-table-spilled-inventory');await hideStock(b)
 await Promise.all([a.page,b.page].map(page=>page.goto('about:blank')));await restart()
 const restored=await open('table-owner-restored',owner);await restored.wait((_,state)=>state.geo.changes[table.id]?.tableTipped,'real restart preserves exact overturned table');await zoomDoor(restored);await mark(restored,true);await restored.shot('actual-table-tipped-restart');assert.deepEqual(read().store.roots[floor.id].contents,before)
 await choose(restored,'table-right');await restored.wait((p,state)=>!p.job&&!state.geo.changes[table.id]?.tableTipped&&!read().geo.changes[table.id]?.tableTipped,'actual right table after restart');await mark(restored,false);await restored.shot('actual-table-upright-after');const final=read().store;assert.deepEqual(final.roots[floor.id].contents,before);assert.deepEqual(final.roots[drawer.id].contents,hidden);assert.equal(final.roots[surface.id].contents.length,0);assert(verify(final))
 console.log('ROTLINE_ACTUAL_TABLE_BROWSER '+JSON.stringify({table:table.id,shape:tip.shape,sameSpilled:before,ground:floor.id,where:floor.where,hiddenDrawer: hidden,goods:goods.id,peer:true,restartTipped:true,rightNoReturn:true,profiles:3}))
})
