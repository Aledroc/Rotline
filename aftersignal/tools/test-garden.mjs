import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {initialize} from '../inventory/state.ts'
import {verify} from '../inventory/ledger.ts'
import {gardenFixture} from '../tests/garden-fixture.ts'
import {playtest} from './playtest.mjs'

const scene=buildScene('training'),world=district('training',scene),ids=[randomUUID(),randomUUID()]
world.players[ids[0]]=spawnHero(world,'grower');world.players[ids[1]]=spawnHero(world,'mechanic',1)
initialize(world)
const {hoe,seedling,can,tool,at,ripe}=gardenFixture(world,scene,ids)
await playtest({world,port:5262},async({open,read,restart})=>{
 const a=await open('garden-apprentice',ids[0]),b=await open('garden-mentor',ids[1])
 const bag=async v=>{
  await v.page.bringToFront();await v.page.keyboard.press('i')
  await v.page.locator('#kitList .line').first().waitFor()
 }
 const use=async(v,item)=>{
  await v.page.bringToFront()
  await v.page.locator('#kitList [data-id="'+item.id+'"]').click()
  const n=v.receipts.length
  await v.page.locator('#kitUse').click()
  await v.wait(()=>v.receipts.length>n,'garden action completed')
  assert.equal(v.receipts.at(-1).code,'OK')
  await v.wait(()=>v.inventory.rev>=v.receipts.at(-1).state&&!v.inventory.work,'physical item synchronized')
 }
 await bag(a);await bag(b)
 await use(a,hoe)
 await use(a,seedling)
 await use(a,can)
 assert.ok(!a.inventory.items.some(v=>v.id===seedling.id))
 assert.equal(a.inventory.items.find(v=>v.id===can.id).fluid.ml,750)
 // Journal is the real private UI, not an injected XP label.
 await a.page.bringToFront();await a.page.keyboard.press('Escape');await a.page.keyboard.press('j')
 await a.page.locator('#experience').filter({hasText:'наставник'}).waitFor()
 await a.shot('garden-practice-mentor')
 await use(b,tool)
 assert.ok(b.inventory.items.some(v=>v.definitionId==='fresh_04'))
 assert.ok(b.inventory.items.some(v=>v.definitionId==='farm_07'))
 await b.shot('garden-real-tomato-and-seed')
 const saved=read(),bed=saved.store.plots.find(p=>p.x===at.x&&p.y===at.y)
 assert.equal(bed.stage,25);assert.equal(bed.seed,'farm_07');assert.equal(bed.water,20)
 assert.equal(saved.players[ids[0]].book.lessons,3)
 assert.ok(saved.players[ids[0]].book.recent.some(v=>v.skill==='farming'&&v.taught))
 assert.ok(!saved.store.plots.find(p=>p.x===ripe.x&&p.y===ripe.y).seed)
 assert.ok(verify(saved.store))
 await Promise.all([a,b].map(v=>v.page.goto('about:blank')))
 await restart()
 await a.page.goto('http://127.0.0.1:5262/?profile=1&player=garden-apprentice')
 await a.page.locator('#enter').waitFor();await a.enter()
 await a.page.keyboard.press('j')
 await a.page.locator('#experience').filter({hasText:'наставник'}).waitFor()
 await a.shot('garden-practice-restored')
 assert.equal(read().store.plots.find(p=>p.x===at.x&&p.y===at.y).stage,25)
 console.log('Two profiles: actual prepared bed, seedling 25%, water consumed, mentorship, tomato+seed, journal and saved crop survive restart')
})
