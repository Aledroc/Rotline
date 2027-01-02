import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {poweredWorkshopFixture} from '../tests/powered-workshop-fixture.ts'
import {playtest} from './playtest.mjs'
import {rootOf,verify} from '../inventory/ledger.ts'
import {distance} from '../worldgen/spatial.ts'
import {workshopWhPerTick,poweredCartRecipe} from '../inventory/workshop-power-state.ts'
process.env.ROTLINE_OSM_ENDPOINT='off'
const ids=[randomUUID(),randomUUID()],f=poweredWorkshopFixture(ids),{w:world,owner,peer,bench,cart,cargo,block,tool,wheel,fasteners,peerCart}=f
const close=(a,b,tol=1e-8)=>assert.ok(Math.abs(a-b)<tol,JSON.stringify({a,b,tol}))
async function show(v,rail){await v.page.bringToFront();if(!await v.page.locator('#kit').isVisible())await v.page.keyboard.press('i');await v.page.locator('#kitList .line').first().waitFor();await v.page.locator('[data-rail="'+rail+'"]').click()}
async function select(v,recipe,target){await show(v,3);await v.page.locator('#kitList [data-id="'+recipe+'"]').click();await v.page.locator('#kitCraftTarget').selectOption(target.id)}
async function start(v,label){const n=v.receipts.length;await v.page.locator('#kitUse:enabled').click();await v.wait(()=>v.inventory?.work?.label===label,'actual timed '+label,15000);const q={...v.inventory.work};return {n,q}}
async function waitReceipt(v,n,label){await v.wait(()=>v.receipts.length>n,label,18000);return v.receipts.at(-1)}
const label='Ремонт тележки у верстака'
await playtest({world,production:true,port:5504,viewport:{width:1280,height:720}},async({open,read,restart})=>{
 const a=await open('real-powered-workshop-owner',owner),b=await open('real-powered-workshop-peer',peer)
 await a.wait((p,w)=>distance(p,f.ownerAt)<.15&&w.players[b.id]?.online,'actual existing workshop and peer')
 await b.wait(p=>distance(p,f.peerAt)<.15,'same workbench peer')
 const initial=read().store.items[block.id].charge,initialTool=read().store.items[tool.id].durability
 await a.page.bringToFront();await a.page.mouse.move(640,350);for(let n=0;n<5;n++)await a.page.mouse.wheel(0,-100);await a.page.waitForTimeout(300);await a.shot('actual-workshop-bench-and-source')
 await select(a,'cartRepair',cart);await a.page.locator('#kitUse:enabled').waitFor();await a.shot('actual-workshop-manual')
 await select(a,poweredCartRecipe,cart);await a.page.locator('#kitUse:enabled').waitFor();const before={...a.inventory.craftPower};assert.equal(before.source.id,block.id);assert.equal(before.watts,180);assert.match(await a.page.locator('#kitDetail').textContent(),/180 Вт/);await a.shot('actual-workshop-powered')
 const first=await start(a,label);await a.wait((p,w)=>w.t>=first.q.start+35,'actual elapsed powered work')
 await a.shot('actual-workshop-power-progress')
 await a.page.keyboard.press('Escape');const cancelled=await waitReceipt(a,first.n,'actual Escape interrupts');assert.equal(cancelled.code,'INTERRUPTED')
 let state=read().store;const afterCancel=state.items[block.id].charge;assert.ok(afterCancel<initial&&afterCancel>initial-before.wh);assert.equal(state.items[cart.id].durability,30);assert.ok(state.items[wheel.id]);assert.equal(state.items[fasteners.id].count,2);assert.equal(state.items[tool.id].durability,initialTool)
 // Real other player removes the exact finite physical source while the
 // next work is active. The owner is interrupted, no wheel/fasteners spent.
 await select(a,poweredCartRecipe,cart);await a.page.locator('#kitUse:enabled').waitFor()
 const second=await start(a,label);await a.wait((p,w)=>w.t>=second.q.start+14,'second job has actual elapsed charge')
 await select(b,poweredCartRecipe,peerCart);await b.wait(()=>b.inventory?.craftPower?.reason?.includes('занят'),'actual peer sees exclusive source');assert.ok(await b.page.locator('#kitUse').isDisabled())
 await show(b,1);const row=b.page.locator('#kitNearbyList [data-id="'+block.id+'"]');await row.waitFor();await row.click();let n=b.receipts.length
 await b.page.locator('#kitUse:enabled').click();let picked=await waitReceipt(b,n,'peer physically retrieves active source')
 // A request from a genuinely old UI revision still denies at START:
 // no automatic stale refresh, no disconnected worker. A user can retry
 // once with the actual updated inventory, then normal timed pickup.
 if(picked.code==='STALE_CONTAINER'){
  assert.equal(a.inventory.work?.label,label);const receiptRev=picked.from?.rev??0
  await b.wait(()=>b.inventory?.roots.some(r=>r.id===picked.from?.id&&r.rev>=receiptRev),'fresh actual source revision')
  await row.click();n=b.receipts.length;await b.page.locator('#kitUse:enabled').click();picked=await waitReceipt(b,n,'actual fresh source retrieve')
 }
 assert.equal(picked.code,'OK',picked.message)
 const interrupted=await waitReceipt(a,second.n,'owner actual source removal cancellation');assert.match(interrupted.message,/Питание верстака прервано/)
 state=read().store;const afterPickup=state.items[block.id].charge;assert.ok(afterPickup<afterCancel&&afterPickup>afterCancel-before.wh);assert.equal(rootOf(state,state.items[block.id]).owner,peer);assert.equal(state.items[cart.id].durability,30);assert.ok(state.items[wheel.id]);assert.equal(state.items[fasteners.id].count,2)
 await a.page.bringToFront();await a.shot('actual-workshop-source-interrupted')
 // Return same charged block using native Drop, now at peer's real stand.
 await show(b,0);const own=b.page.locator('#kit [data-id="'+block.id+'"]').first();await own.waitFor();await own.click();n=b.receipts.length;await b.page.locator('#kitDetail button:text-is("На землю")').click();assert.equal((await waitReceipt(b,n,'actual same block dropped at workbench')).code,'OK')
 state=read().store;assert.equal(rootOf(state,state.items[block.id]).owner,undefined);assert.equal(state.items[block.id].charge,afterPickup)
 await select(a,poweredCartRecipe,cart);await a.page.locator('#kitUse:enabled').waitFor();const finalView={...a.inventory.craftPower};assert.equal(finalView.source.id,block.id)
 await a.page.setViewportSize({width:800,height:600});await a.shot('actual-workshop-powered-compact')
 const third=await start(a,label);const receipt=await waitReceipt(a,third.n,'actual completed powered repair');assert.equal(receipt.code,'OK');assert.equal(receipt.itemId,cart.id)
 state=read().store;const final=state.items[block.id].charge;close(afterPickup-final,finalView.wh);close(finalView.wh,(third.q.until-third.q.start)*workshopWhPerTick)
 assert.equal(state.items[cart.id].durability,82);assert.equal(state.items[cargo.id].parent,cart.id);assert.equal(state.items[wheel.id],undefined);assert.equal(state.items[fasteners.id],undefined);assert.equal(state.items[tool.id].durability,initialTool-2);assert.ok(verify(state))
 await b.wait(()=>b.inventory?.items.some(v=>v.id===cart.id&&v.durability===82),'actual peer sees same repaired cart')
 await show(a,1);await a.page.locator('#kitNearbyList [data-id="'+cart.id+'"]').click();await a.shot('actual-workshop-repaired-cart')
 await Promise.all([a,b].map(v=>v.page.goto('about:blank')));await restart();const next=await open('real-powered-workshop-restarted',owner)
 await next.wait((p,w)=>distance(p,f.ownerAt)<.15,'same real bench after restart');await show(next,1);await next.wait(()=>next.inventory?.items.some(v=>v.id===cart.id&&v.durability===82),'same cart after restart')
 state=read().store;assert.equal(state.items[cart.id].durability,82);assert.equal(state.items[cargo.id].parent,cart.id);assert.equal(state.items[block.id].charge,final);assert.equal(state.items[wheel.id],undefined);assert.equal(rootOf(state,state.items[block.id]).owner,undefined);assert.ok(verify(state));await next.shot('actual-workshop-restart')
 console.log('ROTLINE_POWERED_WORKSHOP_BROWSER '+JSON.stringify({plan:f.plan.id,bench:bench.id,source:block.id,cart:cart.id,cargo:cargo.id,initial,afterCancel,afterPickup,final,completeWh:afterPickup-final,ticks:third.q.until-third.q.start,condition:82,exclusive:true,physicalPickupDrop:true,restart:true,profiles:3}))
})
