import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {initialize} from '../inventory/state.ts'
import {grant} from '../inventory/actors.ts'
import {verify} from '../inventory/ledger.ts'
import {wound} from '../survival/trauma.ts'
import {playtest} from './playtest.mjs'

const world=district('training',buildScene('training')),ids=[randomUUID(),randomUUID()]
world.mobs=[]
for(const [i,id] of ids.entries())world.players[id]=spawnHero(world,'mechanic',i)
const p=world.players[ids[0]],q=world.players[ids[1]]
Object.assign(q,{x:p.x+.3,y:p.y,level:p.level});q.water=20
initialize(world)
wound(world,ids[0],3,4,'cut')
const dressing=grant(world,ids[1],'med_01')
await playtest({world,port:5267},async({open,read,restart})=>{
 const a=await open('care-patient',ids[0]),b=await open('care-helper',ids[1])
 const panel=async v=>{
  await v.page.bringToFront()
  await v.page.keyboard.press('h')
  await v.page.locator('#health[open] #bodyZone').waitFor()
 }
 await b.page.locator('[data-moodle=water]').waitFor()
 assert.equal(await b.page.locator('#injuryHint').isVisible(),false)
 await b.shot('need-warning-no-wound')
 await panel(a);await panel(b)
 await b.page.locator('[data-patient="'+ids[0]+'"]').click()
 await b.page.locator('#bodyArt g[data-zone="3"]').click()
 const start=async()=>{
  await b.page.bringToFront()
  await b.page.locator('[data-op=treat]').filter({hasText:'Бинт'}).first().click()
  await b.wait(p=>!!p.vital.job,'helper underway')
 }
 await start()
 await a.page.locator('#incomingCare button').waitFor()
 await a.shot('care-incoming')
 await a.page.bringToFront()
 await a.page.locator('#incomingCare button').click()
 await b.wait(p=>!p.vital.job,'patient declined')
 assert.equal(b.me.bag.med_01,1);assert.ok(a.me.body[3].loss)
 await start()
 await a.page.locator('#incomingCare button').waitFor()
 await a.page.bringToFront()
 await a.page.keyboard.press('Escape')
 const point={x:a.me.x,y:a.me.y}
 await a.page.keyboard.down('d')
 await a.wait(p=>Math.hypot(p.x-point.x,p.y-point.y)>.13,'patient moves')
 await a.page.keyboard.up('d')
 await b.wait(p=>!p.vital.job,'motion cancellation')
 assert.equal(b.me.bag.med_01,1);assert.ok(a.me.body[3].loss)
 assert.ok(Math.hypot(a.me.x-b.me.x,a.me.y-b.me.y)<1.4)
 await panel(a)
 await start()
 await a.wait(p=>p.body[3].bandaged,'true care completed')
 await b.wait(p=>!p.vital.job&&!p.bag.med_01,'one resource used')
 await a.page.locator('#incomingCare button').waitFor({state:'hidden'})
 await a.shot('care-completed')
 assert.ok(verify(read().store))
 await Promise.all([a,b].map(v=>v.page.goto('about:blank')))
 await restart()
 await a.page.goto('http://127.0.0.1:5267/?profile=1&player=care-patient')
 await a.page.locator('#enter').waitFor();await a.enter()
 assert.equal(a.me.body[3].bandaged,true)
 assert.equal(read().store.items[dressing.id],undefined)
 await panel(a)
 assert.equal(await a.page.locator('#incomingCare button').count(),0)
 await a.shot('care-restart')
 console.log('Two profiles: actual H, private refusal, movement cancellation, one consumed bandage, need warning, preserved status')
})
