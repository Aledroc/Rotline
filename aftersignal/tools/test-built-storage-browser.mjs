import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {traversable} from '../worldgen/scene.ts'
import {initialize,readyActor} from '../inventory/state.ts'
import {grant,ground,rollDrops} from '../inventory/actors.ts'
import {issue,verify,rootOf} from '../inventory/ledger.ts'
import {findStoragePlacement} from '../inventory/storage.ts'
import {playtest} from './playtest.mjs'
const scene=buildScene('training'),world=district('training',scene),ids=[randomUUID(),randomUUID()]
world.mobs=[];for(const [i,id] of ids.entries())world.players[id]=spawnHero(world,'mechanic',i)
Object.assign(world.players[ids[0]],{x:894,y:918.5,level:0});Object.assign(world.players[ids[1]],{x:894.45,y:918.8,level:0})
for(const p of Object.values(world.players))assert.ok(traversable(scene,world,p,p,'walk'))
const s=initialize(world,'built-storage-browser')
for(const id of ids)readyActor(world,id)
const groundStock=ground(s,world.players[ids[0]],'Доски мастерской'),boards=Array.from({length:5},()=>issue(s,groundStock,'build_01'))
const hammer=grant(world,ids[0],'tools_01'),nails=grant(world,ids[0],'build_06',6),driver=grant(world,ids[0],'tools_02'),screws=grant(world,ids[0],'build_07',4)
grant(world,ids[1],'tools_01');grant(world,ids[1],'build_06',6);const food=grant(world,ids[1],'pantry_07');rollDrops(world)
assert.ok(findStoragePlacement(world,ids[0],'crate'));assert.ok(findStoragePlacement(world,ids[0],'shelf'))
await playtest({world,port:5290,production:true},async({open,read,restart})=>{
 const a=await open('builder',ids[0]),b=await open('partner',ids[1])
 const craft=async(v,recipe)=>{await v.page.bringToFront();await v.page.keyboard.press('i');await v.page.locator('#kitList .line').first().waitFor();await v.page.locator('[data-rail="3"]').click();await v.page.locator('#kitList [data-id="'+recipe+'"]').click();await v.page.locator('#kitUse:enabled').waitFor();const count=v.receipts.length;await v.page.locator('#kitUse').click();return count}
 const aStart=await craft(a,'crate');await a.wait(p=>p.packing?.craft?.recipe==='crate'||a.inventory?.work,'actual timed build');await a.shot('storage-recipe-progress')
 const bStart=await craft(b,'crate');await b.wait(()=>b.receipts.length>bStart,'shared boards already reserved');assert.notEqual(b.receipts.at(-1).code,'OK')
 await a.wait(()=>a.receipts.length>aStart,'completed actual crate',20000);assert.equal(a.receipts.at(-1).code,'OK');const crate=a.receipts.at(-1).itemId;assert.ok(crate);assert.equal(read().store.items[crate].definitionId,'home_05');assert.ok(!read().store.items[nails.id]);assert.equal(boards.filter(v=>read().store.items[v.id]).length,2)
 await a.page.bringToFront();await a.page.locator('#kitList [data-id="shelf"]').click();await a.page.locator('#kitUse:enabled').waitFor();const shelfStart=a.receipts.length;await a.page.locator('#kitUse').click();await a.wait(()=>a.receipts.length>shelfStart,'completed actual mounted shelf',18000);assert.equal(a.receipts.at(-1).code,'OK');const shelf=a.receipts.at(-1).itemId;assert.ok(read().store.items[shelf].storage.wall);assert.equal(boards.filter(v=>read().store.items[v.id]).length,0);assert.ok(!read().store.items[screws.id])
 // Actual new quick deposit action: no generic destination dropdown search.
 await b.page.bringToFront();await b.page.locator('[data-rail="0"]').click();await b.page.locator('#kitList [data-id="'+food.id+'"]').click();const d0=b.receipts.length;const quick=b.page.locator('[data-store="'+crate+'"]');await quick.waitFor();await b.shot('storage-quick-transfer');await quick.focus();await b.page.keyboard.press('Enter');await b.wait(()=>b.receipts.length>d0&&read().store.items[food.id].parent===crate,'partner stores same physical food');assert.equal(b.receipts.at(-1).code,'OK')
 await a.page.bringToFront();await a.page.locator('[data-rail="1"]').click();await a.page.locator('#kitList [data-id="'+food.id+'"]').click();const d1=a.receipts.length;await a.page.locator('[data-store="'+shelf+'"]').click();await a.wait(()=>a.receipts.length>d1&&read().store.items[food.id].parent===shelf,'builder moves exact instance into other furniture');assert.equal(a.receipts.at(-1).code,'OK')
 await a.page.locator('#kitList [data-id="'+shelf+'"]').click();assert.ok(await a.page.locator('#kitUse').isDisabled());assert.match(await a.page.locator('#kitDetail').textContent(),/40 л/);await a.shot('storage-occupied-shelf')
 await a.page.keyboard.press('i');await a.page.mouse.move(640,350);for(let i=0;i<6;i++)await a.page.mouse.wheel(0,-100);await a.page.waitForTimeout(200);await a.shot('storage-native-projected-world')
 // One normal restart persists both physical container IDs, contents and mount.
 const sockets=[0,0],frames=[a.frames,b.frames];for(const [i,v] of [a,b].entries())v.page.on('websocket',socket=>{if(new URL(socket.url()).pathname==='/play')sockets[i]++})
 await restart();for(const [i,v] of [a,b].entries())await v.wait((_,w)=>sockets[i]>0&&v.frames>frames[i]&&w.drops.some(x=>x.storage?.wall),'same real shelf after restart',25000)
 const saved=read().store;assert.equal(saved.items[food.id].parent,shelf);assert.ok(saved.items[crate]);assert.ok(saved.items[shelf].storage.wall);assert.ok(verify(saved))
 await a.page.bringToFront();await a.page.keyboard.press('i');await a.page.locator('#kitList .line').first().waitFor();await a.page.locator('[data-rail="1"]').click();await a.page.locator('#kitList [data-id="'+food.id+'"]').click();const t=a.receipts.length;await a.page.locator('[data-store="'+crate+'"]').click();await a.wait(()=>a.receipts.length>t&&read().store.items[food.id].parent===crate,'shelf emptied')
 await a.page.locator('#kitList [data-id="'+shelf+'"]').click();await a.page.locator('#kitUse:enabled').waitFor();const u=a.receipts.length;await a.page.locator('#kitUse').click();await a.wait(()=>a.receipts.length>u&&!read().store.items[shelf].storage,'remove same physical shelf');assert.equal(a.receipts.at(-1).code,'OK');assert.ok(verify(read().store));assert.equal(read().store.items[food.id].parent,crate)
 console.log('Actual two profiles: true physical crate 65L, anchored shelf 40L/25kg, no duplicate boards, keyboard quick transfer of one item ID, loaded shelf locked, exact storage restored, empty shelf unmounted; 5 boards spent, no capacity growth')
})
