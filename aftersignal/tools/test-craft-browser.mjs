import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {grant,carrying,updateCarry} from '../inventory/actors.ts'
import {move,touch,verify} from '../inventory/ledger.ts'
import {district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {initialize} from '../inventory/state.ts'
import {playtest} from './playtest.mjs'

const world=district('training',buildScene('training')),ids=[randomUUID(),randomUUID()]
for(const [i,id] of ids.entries())world.players[id]=spawnHero(world,'mechanic',i)
world.mobs=[];const s=initialize(world,'craft-browser')
const rags=[grant(world,ids[0],'salvage_01',2),grant(world,ids[0],'salvage_01',2)],thread=grant(world,ids[0],'salvage_02',2),needle=grant(world,ids[0],'salvage_03'),jacket=grant(world,ids[0],'wear_09')
assert.equal(move(s,jacket,carrying(s,ids[0],'carry_01')).code,'');jacket.durability=50;touch(s,jacket);updateCarry(world)
await playtest({world,port:5283},async({open,read,restart})=>{
 const a=await open('craft-maker',ids[0]),b=await open('craft-partner',ids[1]),page=a.page
 await page.bringToFront();await page.keyboard.press('i');await page.locator('#kitList .line').first().waitFor()
 await page.locator('[data-rail="3"]').click()
 await page.locator('#kitList [data-id="curtain"]').click()
 await page.locator('#kitUse:enabled').waitFor();await a.shot('recipe-materials')
 let n=a.receipts.length
 await page.locator('#kitUse').click();await page.locator('#kitWork').waitFor();await page.keyboard.press('Escape')
 await a.wait(()=>a.receipts.length>n,'cancel receipt');assert.equal(a.receipts.at(-1).code,'INTERRUPTED')
 assert.equal(rags.reduce((sum,v)=>sum+(read().store.items[v.id]?.count??0),0),4)
 await a.wait(()=>!a.inventory?.work,'cancelled work clears')
 await page.locator('#kitUse:enabled').waitFor();n=a.receipts.length;await page.locator('#kitUse').click()
 await a.wait(()=>a.receipts.length>n,'actual curtain',16000);assert.equal(a.receipts.at(-1).code,'OK')
 const curtain=a.receipts.at(-1).itemId
 await a.wait(()=>a.inventory?.items.some(v=>v.id===curtain)&&!a.inventory.work,'physical curtain')
 assert.equal(read().store.items[curtain].definitionId,'home_03')
 await page.locator('#kitList [data-id="jacket"]').click();await page.locator('#kitCraftTarget').selectOption(jacket.id)
 await page.locator('#kitUse:enabled').waitFor();await a.shot('recipe-jacket')
 n=a.receipts.length;await page.locator('#kitUse').click();await a.wait(()=>a.receipts.length>n,'actual repair',16000)
 assert.equal(a.receipts.at(-1).code,'OK');await a.wait(()=>a.inventory?.items.find(v=>v.id===jacket.id)?.durability===68,'same repaired item')
 await a.shot('recipe-complete')
 assert.equal(read().store.items[needle.id].count,1);assert.equal(read().store.items[thread.id],undefined)
 await b.page.bringToFront();await b.page.keyboard.press('i');await b.page.locator('#kitList .line').first().waitFor()
 await b.page.locator('[data-rail="3"]').click();await b.page.locator('#kitList [data-id="curtain"]').click();assert.ok(await b.page.locator('#kitUse').isDisabled())
 await b.page.keyboard.press('Escape');await a.page.bringToFront();await page.keyboard.press('Escape')
 const frames=[a.frames,b.frames];await restart();await a.wait(()=>a.frames>frames[0],'maker reconnect',25000);await b.wait(()=>b.frames>frames[1],'partner reconnect',25000)
 await page.locator('#task').waitFor();assert.equal(read().store.items[jacket.id].durability,68);assert.equal(read().store.items[curtain].definitionId,'home_03');assert.ok(verify(read().store))
 console.log('Actual recipe menu: cancellation preserves ingredients, three rags + thread create one curtain, selected jacket gains 18, reusable needle, partner cannot use personal materials, same item IDs on restart')
})
