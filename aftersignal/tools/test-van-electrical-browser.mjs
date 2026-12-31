import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {readyActor} from '../inventory/state.ts'
import {grant,refresh} from '../inventory/actors.ts'
import {verify,rootOf} from '../inventory/ledger.ts'
import {vanFixture} from '../tests/van-fixture.ts'
import {playtest} from './playtest.mjs'
const ids=[randomUUID(),randomUUID()],scene=buildScene('training'),w=district('training',scene)
for(const [i,id] of ids.entries()){w.players[id]=spawnHero(w,i?'medic':'mechanic',i);readyActor(w,id)}
const p=w.players[ids[0]],q=w.players[ids[1]],s=w.store,f=vanFixture(w,scene,...ids)
Object.assign(p,{x:f.start.x+2.85,y:f.start.y});Object.assign(q,{x:f.start.x,y:f.start.y+1.52})
const battery=s.items[s.equipment.auto_01],belt=s.items[s.equipment.auto_03];battery.charge=8;belt.durability=0
if(!p.bag.tools_04)grant(w,ids[0],'tools_04')
const block=grant(w,ids[0],'garage_12'),meter=grant(w,ids[0],'tools_16'),spare=grant(w,ids[0],'auto_03');spare.durability=96;refresh(w,ids[0]);assert.equal(rootOf(s,block).owner,ids[0]);assert.equal(rootOf(s,spare).owner,ids[0])
await playtest({world:w,port:5368,production:true},async({open,read,restart})=>{
 const a=await open('electrical-hood',ids[0]),b=await open('electrical-driver',ids[1])
 await b.page.bringToFront();await b.page.locator('#use').filter({hasText:'АКБ разряжена'}).waitFor();await b.page.keyboard.press('e');await b.page.waitForTimeout(600)
 assert.equal(read().driver,'');assert.equal(read().store.items[battery.id].charge,8);await b.shot('01-battery-no-start')
 await a.page.bringToFront();await a.page.keyboard.press('e');const panel=a.page.locator('#vanWorkshop');await panel.locator('[data-part="auto_01"]').waitFor()
 await panel.locator('[data-part="auto_01"]').click()
 await panel.locator('button').filter({hasText:'Замер мультиметром'}).click();await panel.locator('.observation').filter({hasText:'заряд 8%'}).waitFor({timeout:12000});await a.shot('02-battery-measured')
 let n=a.receipts.length;await panel.locator('button').filter({hasText:'Подзарядить от пускового блока'}).click()
 await a.wait(()=>a.receipts.length>n&&read().store.items[block.id].charge===1,'one physical pack use',12000)
 const charged=read().store.items[battery.id].charge;assert.ok(charged>15);await a.page.keyboard.press('Escape')
 // Even after the first successful start the destroyed belt prevents recharge.
 await b.page.bringToFront();await b.page.keyboard.press('Escape');await b.page.keyboard.press('e');await b.wait((p,w)=>w.driver===ids[1],'starts only with restored physical charge')
 assert.ok(read().store.items[battery.id].charge<=charged-3);await b.wait(()=>read().store.items[battery.id].charge<charged-3.4,'discharge without belt',12000)
 await b.page.keyboard.press('e');await b.wait((p,w)=>w.driver==='','exit')
 await a.page.bringToFront();await a.page.keyboard.press('e');await panel.locator('[data-part="auto_03"]').click();await a.shot('03-belt-broken')
 n=a.receipts.length;await panel.locator('[data-replacement="'+spare.id+'"]').click()
 await a.wait(()=>a.receipts.length>n&&read().store.equipment.auto_03===spare.id,'actual belt replacement',18000)
 await panel.locator('[data-part="auto_03"] .reading').filter({hasText:'96%'}).waitFor();assert.equal(read().store.roots[read().store.items[belt.id].parent].kind,'ground');await a.shot('04-belt-repaired')
 await a.page.keyboard.press('Escape');const before=read().store.items[battery.id].charge
 await b.page.bringToFront();await b.page.keyboard.press('e');await b.wait((p,w)=>w.driver===ids[1]&&w.vehicleStatus?.charging===true,'working physical belt charges')
 await b.wait(()=>read().store.items[battery.id].charge>before-1,'finite fuel engine restores a measurable charge',16000)
 await b.page.keyboard.press('e');await b.wait((p,w)=>w.driver==='','park')
 const restoredCharge=read().store.items[battery.id].charge
 await Promise.all([a.page,b.page].map(page=>page.goto('about:blank')));await restart()
 const c=await open('electrical-restart',ids[0]);await c.wait(p=>p.hp>0,'restart')
 const final=read();assert.equal(final.store.equipment.auto_01,battery.id);assert.equal(final.store.items[battery.id].charge,restoredCharge);assert.equal(final.store.equipment.auto_03,spare.id);assert.ok(verify(final.store))
 console.log('Real original fixed=true van denied start at 8% battery; one unit of physical booster; start costs 3 points; broken belt discharges; physical belt replaced from inventory; running engine charges; parked restart preserves the exact battery and charge.')
})
