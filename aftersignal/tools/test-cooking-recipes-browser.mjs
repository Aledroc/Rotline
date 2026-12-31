import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {grant,owned} from '../inventory/actors.ts'
import {touch,verify} from '../inventory/ledger.ts'
import {district,spawnHero,clear,visible} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {initialize} from '../inventory/state.ts'
import {playtest} from './playtest.mjs'

const world=district('training',buildScene('training')),id=randomUUID(),p=world.players[id]=spawnHero(world,'mechanic')
world.mobs=[];p.food=25;const s=initialize(world,'cooking-browser')
const kettle=grant(world,id,'kitchen_11'),pot=grant(world,id,'kitchen_01'),water=grant(world,id,'drink_02'),veg=['fresh_01','fresh_02','fresh_03'].map(d=>grant(world,id,d)),board=grant(world,id,'signal_09'),wire=grant(world,id,'salvage_10'),tool=grant(world,id,'tools_02'),radio=grant(world,id,'signal_01')
for(const v of owned(s,id))if(v.id!==water.id&&v.fluid?.type.startsWith('drink_')){delete v.fluid;touch(s,v)}
 water.fluid.quality=50;radio.durability=0;touch(s,water,radio);const fire=Array.from({length:8},(_,n)=>({x:p.x+1.4*Math.cos(n*Math.PI/4),y:p.y+1.4*Math.sin(n*Math.PI/4),level:p.level})).find(q=>clear(world,q)&&visible(world,p,q,false))
assert.ok(fire,'safe accessible heat source');s.spots=[{...fire,kind:'fire',until:world.t+2000}]
await playtest({world,port:5286},async({open,read})=>{
 const a=await open('workshop-cook',id),page=a.page
 await page.keyboard.press('i');await page.locator('#kitList .line').first().waitFor();await page.locator('[data-rail="3"]').click()
 const run=async(recipe,target)=>{
  await page.locator('#kitList [data-id="'+recipe+'"]').click()
  if(target)await page.locator('#kitCraftTarget').selectOption(target.id)
  await page.locator('#kitUse:enabled').waitFor();await a.shot('recipe-'+recipe)
  const n=a.receipts.length;await page.locator('#kitUse').click();await a.wait(()=>a.receipts.length>n,recipe,18000)
  const result=a.receipts.at(-1);assert.equal(result.code,'OK');await a.wait(()=>!a.inventory.work,'готово');return result
 }
 await run('boil',water);assert.equal(read().store.items[water.id].fluid.quality,100);assert.equal(read().store.items[water.id].fluid.ml,1500)
 const meal=(await run('stew')).itemId;assert.equal(read().store.items[meal].meal,'stew');assert.equal(read().store.items[meal].count,4);assert.equal(read().store.items[water.id].fluid.ml,500);assert.ok(veg.every(v=>!read().store.items[v.id]));assert.ok(read().store.items[pot.id])
 await page.locator('[data-rail="0"]').click();await page.locator('#kitList [data-id="'+meal+'"]').click();await page.locator('#kitDetail').filter({hasText:'Овощная похлёбка'}).waitFor();assert.equal(await page.locator('#kitDetail button').filter({hasText:'Разобрать вещь'}).count(),0);await a.shot('recipe-real-meal');const oldFood=a.me.food,n=a.receipts.length
 await page.locator('#kitUse').click();await a.wait(()=>a.receipts.length>n,'реальный приём пищи');assert.equal(a.receipts.at(-1).code,'OK');await a.wait(p=>p.food>oldFood,'сытость');assert.equal(read().store.items[meal].count,3)
 await page.locator('[data-rail="3"]').click();await run('receiver',radio);assert.equal(read().store.items[radio.id].durability,100);assert.equal(read().store.items[radio.id].charge,0);assert.equal(read().store.items[board.id],undefined);assert.equal(read().store.items[wire.id],undefined);assert.ok(read().store.items[tool.id]);assert.ok(verify(read().store));await a.shot('recipe-receiver-done')
 console.log('Actual game: dirty water purified in its original bottle, 1000 ml + three vegetables -> four distinct physical cooked portions, one consumed increases satiety, original receiver repaired and no new charge, reusable tools preserved')
})
