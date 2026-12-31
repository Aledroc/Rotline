import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {readyActor} from '../inventory/state.ts'
import {grant,refresh} from '../inventory/actors.ts'
import {verify,rootOf} from '../inventory/ledger.ts'
import {roomOptions} from '../interiors/actions.ts'
import {vanFixture} from '../tests/van-fixture.ts'
import {playtest} from './playtest.mjs'
const ids=[randomUUID(),randomUUID()],scene=buildScene('training'),world=district('training',scene)
for(const [i,id] of ids.entries()){world.players[id]=spawnHero(world,i?'medic':'mechanic',i);readyActor(world,id)}
const p=world.players[ids[0]],s=world.store,f=vanFixture(world,scene,...ids);Object.assign(p,{x:f.start.x,y:f.start.y+1.50})
const old=s.items[s.equipment.auto_04];old.durability=9;s.items[s.equipment.auto_01].charge=80
grant(world,ids[0],'tools_16');if(!p.bag.tools_04)grant(world,ids[0],'tools_04')
const spare=grant(world,ids[0],'auto_04');spare.durability=86;refresh(world,ids[0]);assert.equal(rootOf(s,spare).owner,ids[0]);assert.ok(roomOptions(world,ids[0]).some(o=>o.op==='van-inspect'))
await playtest({world,port:5359,production:true},async({open,read,restart})=>{
 const a=await open('garage-study',ids[0])
 await a.wait((p,w)=>w.vehicleStatus?.starterFault===true,'actual broken starter')
 await a.hold();const opt=a.page.locator('#actions button').filter({hasText:'Осмотреть пусковые узлы'});await opt.waitFor();await a.shot('01-van-actions');await opt.click()
 await a.wait(p=>p.notice?.text.includes('критический'),'basic assessment')
 await a.hold();await a.page.locator('#actions button').filter({hasText:'Измерить пусковую цепь'}).click()
 await a.wait(p=>p.notice?.text.includes('Стартер: ресурс 9%'),'precise measurement',13000);await a.shot('02-van-measurement')
 await a.page.keyboard.press('i');await a.page.locator('#kitList .line').first().waitFor();await a.page.locator('[data-rail="0"]').click()
 await a.page.locator('#kit [data-id="'+spare.id+'"]').click();const t=a.receipts.length;await a.page.locator('#kitUse').click()
 await a.wait(()=>a.receipts.length>t&&read().store.equipment.auto_04===spare.id,'installed real replacement',25000);assert.equal(a.receipts.at(-1).code,'OK')
 const result=read();assert.equal(result.store.roots[result.store.items[old.id].parent].kind,'ground');assert.ok(verify(result.store));await a.page.keyboard.press('Escape')
 await a.page.keyboard.press('e');await a.wait((p,w)=>w.driver===ids[0],'new starter enabled ignition');await a.shot('03-van-started')
 await a.page.goto('about:blank');await restart();const b=await open('garage-restored',ids[0]);await b.wait((p,w)=>w.fixed&&!w.vehicleStatus?.starterFault,'restart preserved actual repair');const saved=read();assert.equal(saved.store.equipment.auto_04,spare.id);assert.equal(saved.store.items[old.id].durability,9)
 console.log('Visible actions (3 s/6 s) → exact 9% starter → installed 86% physical spare → original part on ground → real E starts engine → same part after restart.')
})
