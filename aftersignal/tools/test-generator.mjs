import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {initialize} from '../inventory/state.ts'
import {verify} from '../inventory/ledger.ts'
import {generatorFixture} from '../tests/generator-fixture.ts'
import {playtest} from './playtest.mjs'

const world=district('training',buildScene('training')),ids=[randomUUID(),randomUUID()]
world.mobs=[]
for(const [i,id] of ids.entries())world.players[id]=spawnHero(world,'mechanic',i)
initialize(world)
const {machine,bucket,grease,where}=generatorFixture(world,ids)
const status=v=>v.world.geo?.changes['base/generator']?.generator
await playtest({world,port:5274},async({open,read,restart})=>{
 const a=await open('generator-installer',ids[0]),b=await open('generator-fuel',ids[1])
 const bag=async v=>{
  await v.page.bringToFront();await v.page.keyboard.press('i')
  await v.page.locator('#kitList .line').first().waitFor()
  await v.wait(()=>!!v.inventory,'physical inventory')
 }
 const close=async v=>{await v.page.bringToFront();await v.page.keyboard.press('Escape')}
 const use=async(v,item,expect='OK')=>{
  await v.page.bringToFront()
  await v.page.locator('#kitList [data-id="'+item.id+'"]').click()
  const n=v.receipts.length
  await v.page.locator('#kitUse').click()
  await v.wait(()=>v.receipts.length>n,'generator inventory command',12000)
  const code=v.receipts.at(-1).code
  if(expect instanceof RegExp)assert.match(code,expect);else assert.equal(code,expect)
  await v.wait(()=>v.inventory.rev>=v.receipts.at(-1).state&&!v.inventory.work,'physical item synchronized')
 }
 const choose=async(v,label)=>{
  await v.page.bringToFront()
  const actions=await v.hold()
  await actions.filter({hasText:label}).first().click()
 }
 await bag(a);await use(a,machine)
 await a.wait(()=>!!status(a),'placed real generator')
 assert.deepEqual(status(a).where,where);assert.equal(status(a).running,false)
 assert.ok(!a.me.bag.power_15)
 await close(a)
 await bag(b);await use(b,bucket)
 await b.wait(()=>status(b)?.fuelMl===1000,'shared physical diesel')
 assert.equal(b.inventory.items.find(x=>x.id===bucket.id).fluid.ml,1000)
 await close(b)
 const charge=a.world.charge
 await choose(a,'Запустить генератор')
 await a.wait(()=>status(a)?.running&&a.world.charge>charge,'generator actually provides charge')
 await b.wait(()=>status(b)?.running&&status(b)?.outputW>0,'second client sees actual network output')
 await a.shot('generator-running')
 await bag(b);await use(b,bucket,/остановите/)
 assert.equal(b.inventory.items.find(x=>x.id===bucket.id).fluid.ml,1000)
 await b.shot('generator-refill-interlock')
 await close(b)
 // Actual persistent installed source, same fuel and battery, not a second item.
 const saved=read()
 assert.equal(saved.store.equipment.power_15,machine.id)
 assert.equal(saved.store.items[machine.id].active,true)
 assert.ok(saved.store.van.diesel<=1000&&saved.store.van.diesel>0)
 assert.ok(verify(saved.store))
 await Promise.all([a,b].map(v=>v.page.goto('about:blank')))
 await restart()
 await b.page.goto('http://127.0.0.1:5274/?profile=1&player=generator-fuel')
 await b.page.locator('#enter').waitFor();await b.enter()
 await b.wait(()=>status(b)?.running&&status(b)?.outputW>0,'running installation restored')
 const restoredCharge=b.world.charge
 await b.wait(()=>b.world.charge>restoredCharge,'persistent power actually works')
 await choose(b,'Остановить генератор')
 await b.wait(()=>status(b)?.running===false,'generator stopped')
 const off=b.world.charge,condition=status(b).condition
 await b.wait(()=>b.world.charge<off,'load continues from battery')
 await choose(b,'Обслужить генератор')
 await b.wait(()=>status(b).condition>condition&&!b.me.bag.salvage_16,'actual resource and condition synchronized',10000)
 await b.shot('generator-maintained')
 const final=read()
 assert.equal(final.store.equipment.power_15,machine.id)
 assert.equal(final.store.items[machine.id].active,false)
 assert.equal(final.store.items[grease.id]?.count??0,0)
 assert.ok(verify(final.store))
 console.log('Two profiles: actual item installation, 1 L shared fuel, running power at both clients, active-refill refusal, restart, stop and consumed servicing resource')
})
