import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {initialize,readyActor} from '../inventory/state.ts'
import {grant,rollDrops} from '../inventory/actors.ts'
import {touch,verify,rootOf} from '../inventory/ledger.ts'
import {rainPlacement} from '../inventory/rain-collector.ts'
import {playtest} from './playtest.mjs'
// Authorized deterministic wet weather fixture, real normal item actions.
const scene=buildScene('training'),world=district('training',scene),ids=[randomUUID(),randomUUID()]
world.mobs=[];world.settlement.day={rain:1,tempC:20,windX:.3,windY:.1}
for(const [i,id] of ids.entries()){world.players[id]=spawnHero(world,'mechanic',i);Object.assign(world.players[id],{x:900-i*.35,y:908+i*.15,level:0})}
const s=initialize(world,'browser-real-rain');for(const id of ids)readyActor(world,id)
const bucket=grant(world,ids[0],'camp_07'),filter=grant(world,ids[1],'camp_08'),bottle=grant(world,ids[1],'drink_01');delete bottle.fluid;touch(s,bottle);rollDrops(world)
assert.ok(rainPlacement(world,ids[0]));assert.equal(rootOf(s,bucket).owner,ids[0])
await playtest({world,port:5291,production:true},async({open,read,restart})=>{
 const a=await open('collector',ids[0]),b=await open('water-partner',ids[1]);await a.page.bringToFront();await a.page.keyboard.press('i');await a.page.locator('#kitList .line').first().waitFor();await a.page.locator('[data-rail="0"]').click();await a.page.locator('#kitList [data-id="'+bucket.id+'"]').click()
 const deploy=a.page.locator('#kitDetail button').filter({hasText:'Поставить открытое ведро под дождь'});await deploy.waitFor();await a.shot('rain-deploy-ui');const started=a.receipts.length;await deploy.focus();await a.page.keyboard.press('Enter');await a.wait(()=>a.receipts.length>started&&read().store.items[bucket.id].parent!==bucket.parent,'physical outdoor deployment');assert.equal(a.receipts.at(-1).code,'OK')
 const deployed=rootOf(read().store,read().store.items[bucket.id]);assert.ok(deployed.rain);assert.equal(deployed.kind,'ground');assert.ok(deployed.where)
 await b.page.bringToFront();await b.page.keyboard.press('i');await b.page.locator('#kitList .line').first().waitFor();await b.page.locator('[data-rail="1"]').click();await b.page.locator('#kitList [data-id="'+bucket.id+'"]').click()
 await b.wait(()=>b.inventory?.items.find(v=>v.id===bucket.id)?.fluid?.ml>=30,'rain naturally fills physical bucket',22000)
 const before=read().store.items[bucket.id].fluid.ml;assert.ok(before>=30&&before<100);assert.equal(read().store.items[bucket.id].fluid.quality,45)
 await b.shot('rain-physical-water-ui');const p=b.page.locator('[data-rain-pour="'+bottle.id+'"]');await p.waitFor();const transfer=b.receipts.length;await p.focus();await b.page.keyboard.press('Enter');await b.wait(()=>b.receipts.length>transfer&&read().store.items[bottle.id].fluid?.ml>0,'one-key transfer exact physical water');assert.equal(b.receipts.at(-1).code,'OK')
 const amount=read().store.items[bottle.id].fluid.ml;assert.ok(amount>=30&&amount<=before);assert.equal(read().store.items[bottle.id].fluid.quality,45)
 await b.page.locator('[data-rail="0"]').click();await b.page.locator('#kitList [data-id="'+filter.id+'"]').click();await b.page.locator('#kitOther').selectOption(bottle.id);const cleaned=b.receipts.length;await b.page.locator('#kitUse').click();await b.wait(()=>b.receipts.length>cleaned&&read().store.items[bottle.id].fluid?.quality===100,'native in-game filter cleans actual collected water');assert.equal(b.receipts.at(-1).code,'OK')
 assert.equal(read().store.items[bottle.id].fluid.ml,amount);await b.page.locator('#kitList [data-id="'+bottle.id+'"]').click();await b.shot('rain-clean-water');await b.page.keyboard.press('i')
 await a.page.bringToFront();await a.page.keyboard.press('i');await a.page.mouse.move(640,350);for(let i=0;i<6;i++)await a.page.mouse.wheel(0,-100);await a.page.waitForTimeout(200);await a.shot('rain-bucket-world')
 const sockets=[0,0],frames=[a.frames,b.frames];for(const [i,v] of [a,b].entries())v.page.on('websocket',socket=>{if(new URL(socket.url()).pathname==='/play')sockets[i]++})
 await restart();for(const [i,v] of [a,b].entries())await v.wait((_,w)=>sockets[i]>0&&v.frames>frames[i]&&w.drops.some(d=>d.id===deployed.id&&d.rain!==undefined),'same collector after restart',25000)
 const saved=read().store;assert.equal(saved.items[bottle.id].fluid.ml,amount);assert.equal(saved.items[bottle.id].fluid.quality,100);assert.equal(saved.items[bucket.id].parent,deployed.id);assert.ok(saved.roots[deployed.id].rain);assert.ok(verify(saved))
 console.log(`Actual two players, outdoor rain bucket same item ID, ${before} ml of technical water filled by normal game ticks, ${amount} ml transferred by keyboard into existing bottle, existing filter to 100 quality, exact liquid and placement retained after restart; no extra capacity.`)
})
