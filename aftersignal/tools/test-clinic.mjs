import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {initialize} from '../inventory/state.ts'
import {grant} from '../inventory/actors.ts'
import {verify,rootOf} from '../inventory/ledger.ts'
import {clinicStock} from '../community/clinic.ts'
import {clinicFixture} from '../tests/clinic-fixture.ts'
import {playtest} from './playtest.mjs'

const world=district('training',buildScene('training')),ids=[randomUUID(),randomUUID()]
world.mobs=[]
for(const [i,id] of ids.entries())world.players[id]=spawnHero(world,'mechanic',i)
initialize(world)
const {clinic,water,dressing}=clinicFixture(world,ids)
const extra=grant(world,ids[0],'med_01')
const state=v=>v.world.campaign.clinic
const action=async(v,label)=>{
 await v.page.bringToFront()
 const options=await v.hold()
 await options.filter({hasText:label}).first().click()
}
const health=async v=>{
 await v.page.bringToFront();await v.page.keyboard.press('h')
 await v.page.locator('#health[open] #bodyZone').waitFor()
 const button=v.page.locator('#health [data-op=clinic]')
 await button.waitFor()
 return button
}
const close=async v=>{await v.page.bringToFront();await v.page.keyboard.press('Escape')}
await playtest({world,port:5275},async({open,read,restart})=>{
 const a=await open('green-lamp-water',ids[0]),b=await open('green-lamp-dressing',ids[1])
 await a.wait(()=>!!state(a)&&a.me.vital.syndrome,'visible clinic episode')
 assert.deepEqual(state(a).where,clinic.where)
 await a.page.locator('#task').filter({hasText:'Лампа'}).waitFor()
 await action(a,'Поговорить с Лампой')
 await a.wait(p=>p.notice?.text.includes('кейсе потеряли'),'truthful context')
 await a.shot('clinic-green-lamp-waiting')
 const blocked=await health(b);assert.equal(await blocked.isDisabled(),true)
 await close(b)
 await action(a,'Передать воду')
 await a.wait(()=>state(a)?.water===1&&!a.me.job,'real shared bottle')
 assert.ok(!a.me.bag.drink_01)
 await action(b,'Передать бинт')
 await b.wait(()=>state(b)?.dressing===1&&!b.me.job,'real shared dressing')
 assert.ok(!b.me.bag.med_01)
 assert.equal(a.world.campaign.aid,false)
 await a.page.bringToFront();await a.shot('clinic-delivered')
 await action(a,'Открыть перевязочную')
 await a.wait(()=>state(a)?.openedAt!==undefined&&a.world.campaign.aid,'actual aid service')
 await b.wait(()=>b.world.campaign.aid&&state(b)?.water===1&&state(b)?.dressing===1,'same service at second client')
 const opened=read()
 assert.equal(rootOf(opened.store,opened.store.items[water.id]).id,clinicStock)
 assert.equal(rootOf(opened.store,opened.store.items[dressing.id]).id,clinicStock)
 assert.ok(verify(opened.store))
 await a.shot('clinic-open')
 const allowed=await health(a);assert.equal(await allowed.isDisabled(),false)
 await allowed.click()
 await a.wait(p=>!!p.vital.job,'existing timed fictional clinic action')
 await a.wait(p=>!p.vital.syndrome&&!p.vital.job&&state(a)?.served===1,'one physical visit',12000)
 await b.wait(()=>state(b)?.water===0&&state(b)?.dressing===0,'finite service exhausted')
 const second=await health(b);assert.equal(await second.isDisabled(),true)
 assert.ok(b.me.vital.syndrome)
 await b.shot('clinic-supply-needed')
 const used=read()
 assert.equal(used.store.items[water.id],undefined)
 assert.equal(used.store.items[dressing.id],undefined)
 assert.ok(verify(used.store))
 await Promise.all([a,b].map(v=>v.page.goto('about:blank')))
 await restart()
 for(const [v,slot] of [[a,'green-lamp-water'],[b,'green-lamp-dressing']]){
  await v.page.goto('http://127.0.0.1:5275/?profile=1&player='+slot)
  await v.page.locator('#enter').waitFor();await v.enter()
 }
 await b.wait(()=>state(b)?.served===1&&state(b)?.water===0,'saved finite clinic')
 assert.deepEqual(state(b).where,clinic.where)
 await action(b,'Передать воду')
 await b.wait(()=>state(b)?.water===1&&!b.me.job,'restock water')
 await action(a,'Передать бинт')
 await a.wait(()=>state(a)?.dressing===1&&!a.me.job,'restock dressing')
 const replenished=read()
 assert.equal(rootOf(replenished.store,replenished.store.items[extra.id]).id,clinicStock)
 assert.ok(verify(replenished.store))
 await a.page.bringToFront();await a.shot('clinic-restored-replenished')
 await b.page.bringToFront()
 const next=await health(b);assert.equal(await next.isDisabled(),false)
 await next.click()
 await b.wait(p=>!p.vital.syndrome&&state(b)?.served===2,'second real visit after resupply',12000)
 assert.equal(read().store.items[extra.id],undefined)
 assert.ok(verify(read().store))
 console.log('Two profiles: actual cold-lot fallback, visible clinician, physical deliveries, real shared service, finite visit, restart and resupply')
})
