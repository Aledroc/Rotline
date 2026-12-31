import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {stoveFixture} from '../tests/stove-fixture.ts'
import {grant,updateCarry} from '../inventory/actors.ts'
import {verify,rootOf,touch} from '../inventory/ledger.ts'
import {tickHour,definition} from '../inventory/catalog.ts'
import {lifeOf} from '../inventory/climate.ts'
import {playtest} from './playtest.mjs'
const {world,stove,owner,partner,board,match}=stoveFixture([randomUUID(),randomUUID()]),s=world.store
const pan=grant(world,partner,'kitchen_02'),fruit=grant(world,partner,'fresh_04',2)
assert.equal(rootOf(s,pan).owner,partner);assert.equal(rootOf(s,fruit).owner,partner)
fruit.warm=24*tickHour;touch(s,fruit);world.players[owner].food=25;updateCarry(world)
await playtest({world,port:5335,production:true},async({open,read,restart})=>{
 const a=await open('preserve-owner',owner),b=await open('preserve-partner',partner,{large:true})
 const recipe=async(view)=>{await view.page.bringToFront();await view.page.keyboard.press('i');await view.page.locator('#kitList .line').first().waitFor();await view.page.locator('[data-rail="3"]').click();await view.page.locator('#kitList [data-id="dryProduce"]').click();await view.page.locator('#kitCraftTarget').selectOption(fruit.id)}
 await b.page.setViewportSize({width:800,height:600});await recipe(b);assert.ok(await b.page.locator('#kitUse').isDisabled());assert.match(await b.page.locator('#kitDetail').textContent(),/Нужен очаг/);await b.shot('preserve-cold-compact');await b.page.keyboard.press('Escape')
 await a.page.bringToFront();await a.hold();const start=a.page.locator('#actions button').filter({hasText:'Запустить печь'});await start.waitFor();assert.ok(await start.isEnabled());await start.click()
 await a.wait((p,w)=>!p.job&&(w.geo.changes[stove.id]?.stoveUntil??0)>w.t,'real kitchen stove, finite board and match');assert.equal(read().store.items[board.id],undefined);assert.equal(read().store.items[match.id],undefined)
 await b.page.setViewportSize({width:1280,height:720});await recipe(b);await b.wait(()=>b.inventory?.craftHeat,'shared heat in current recipe');await b.page.locator('#kitUse:enabled').waitFor();assert.match(await b.page.locator('#kitDetail').textContent(),/Остаток срока/);await b.shot('preserve-hot-recipe')
 let n=b.receipts.length;await b.page.locator('#kitUse').click();await b.wait(()=>b.inventory?.work?.label==='Высушить порцию','actual 12s preservation');await b.shot('preserve-progress')
 await b.wait(()=>b.receipts.length>n,'real dried portion created',20000);assert.equal(b.receipts.at(-1).code,'OK');const dryId=b.receipts.at(-1).itemId
 const after=read().store,dry=after.items[dryId];assert.ok(dryId!==fruit.id);assert.equal(dry.preserved,'dried');assert.equal(dry.count,1);assert.equal(after.items[fruit.id].count,1);assert.equal(dry.warm/240,after.items[fruit.id].warm/96);assert.equal(lifeOf(dry),240);assert.equal(after.items[pan.id].durability,99.5);assert.ok(verify(after))
 await b.page.locator('[data-rail="0"]').click();await b.page.locator('#kitList [data-id="'+dryId+'"]').click();assert.match(await b.page.locator('#kitDetail').textContent(),/Сушёный томат/);assert.match(await b.page.locator('#kitDetail').textContent(),/240 ч/);await b.shot('preserve-distinct-item')
 n=b.receipts.length;await b.page.locator('#kitDetail button').filter({hasText:'На землю'}).click();await b.wait(()=>b.receipts.length>n&&!rootOf(read().store,read().store.items[dryId]).owner,'same dry portion dropped for peer')
 await a.page.bringToFront();await a.page.keyboard.press('i');await a.page.locator('#kitList .line').first().waitFor();await a.page.locator('[data-rail="1"]').click();await a.page.locator('#kitNearbyList [data-id="'+dryId+'"]').click();n=a.receipts.length;await a.page.locator('#kitUse:enabled').click();await a.wait(()=>a.receipts.length>n&&rootOf(read().store,read().store.items[dryId]).owner===owner,'peer retrieves same physical item')
 assert.equal(a.receipts.at(-1).code,'OK')
 await Promise.all([a.page,b.page].map(page=>page.goto('about:blank')));await restart()
 const restored=await open('preserve-owner-restored',owner),r=read().store;assert.equal(r.items[dryId].preserved,'dried');assert.equal(rootOf(r,r.items[dryId]).owner,owner);assert.equal(r.items[fruit.id].count,1);assert.ok(verify(r))
 await restored.page.bringToFront();await restored.page.keyboard.press('i');await restored.page.locator('#kitList .line').first().waitFor();await restored.page.locator('#kitList [data-id="'+dryId+'"]').click();await restored.shot('preserve-restart');const food=restored.me.food;n=restored.receipts.length
 await restored.page.locator('#kitUse:enabled').click();await restored.wait(p=>restored.receipts.length>n&&p.food>food+10,'consume same dried lot, no bonus duplication');assert.equal(restored.receipts.at(-1).code,'OK');assert.equal(read().store.items[dryId],undefined);assert.equal(read().store.items[fruit.id].count,1);assert.ok(verify(read().store));assert.equal(definition(fruit.definitionId).food,12)
 console.log('Actual Vaduz kitchen: cold craft blocked, player A spent real stove fuel, player B dried one of 2 tomatoes, ratio of weighted age unchanged, life 96→240, pan 99.5%, same dry ID transferred to A and restored after restart then consumed for normal food; original raw serving remains, no extra resource.')
})
