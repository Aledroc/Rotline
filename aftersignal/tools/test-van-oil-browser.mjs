import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {readyActor} from '../inventory/state.ts'
import {grant,refresh} from '../inventory/actors.ts'
import {verify,rootOf,fluid,touch} from '../inventory/ledger.ts'
import {vanFixture} from '../tests/van-fixture.ts'
import {playtest} from './playtest.mjs'
const ids=[randomUUID(),randomUUID()],scene=buildScene('training'),w=district('training',scene)
for(const [i,id] of ids.entries()){w.players[id]=spawnHero(w,i?'medic':'mechanic',i);readyActor(w,id)}
const p=w.players[ids[0]],q=w.players[ids[1]],s=w.store,f=vanFixture(w,scene,...ids)
Object.assign(p,{x:f.start.x+2.85,y:f.start.y});Object.assign(q,{x:f.start.x,y:f.start.y+1.52})
const old=s.items[s.equipment.auto_08];old.durability=0;s.van.engineCondition=52;s.van.oil=360;s.van.engineTemp=70
if(!p.bag.tools_04)grant(w,ids[0],'tools_04')
const spare=grant(w,ids[0],'auto_08');spare.durability=96
const can=grant(w,ids[0],'camp_07');can.fluid=fluid('garage_10',2000);touch(s,can)
const gasket=grant(w,ids[0],'salvage_14'),grease=grant(w,ids[0],'salvage_16');refresh(w,ids[0]);assert.ok([spare,can,gasket,grease].every(x=>rootOf(s,x).owner===ids[0]))
await playtest({world:w,port:5369,production:true},async({open,read,restart})=>{
 const a=await open('oil-mechanic',ids[0]),b=await open('oil-driver',ids[1]);await a.page.bringToFront()
 await a.page.keyboard.press('e');const panel=a.page.locator('#vanWorkshop');await panel.locator('[data-part="engine"]').click()
 await panel.locator('button').filter({hasText:'Осмотреть смазку'}).click()
 await a.wait(p=>p.notice?.text.includes('Масло 360 мл'),'real measured oil level');await a.shot('01-oil-diagnosed');await a.page.keyboard.press('Escape')
 // Idle engine in a genuine parking position: leaking oil is consumed only while running.
 await b.page.bringToFront();await b.page.keyboard.press('e');await b.wait((p,w)=>w.driver===ids[1],'actual seated engine')
 await b.wait((p,w)=>w.vehicleStatus?.oilLocked===true,'protective stop from real finite loss',19000);await b.shot('02-oil-stall')
 const damaged=read().store.van.engineCondition;assert.ok(damaged<52);const remainder=read().store.van.oil;assert.ok(remainder<150)
 await b.page.keyboard.press('e');await b.wait((p,w)=>w.driver==='','leave stalled van')
 await a.page.bringToFront();await a.page.keyboard.press('e');await panel.locator('[data-part="auto_08"]').click()
 let n=a.receipts.length;await panel.locator('[data-replacement="'+spare.id+'"]').click()
 await a.wait(()=>a.receipts.length>n&&read().store.equipment.auto_08===spare.id,'replace actual filter',18000);assert.equal(read().store.van.oil,remainder);assert.equal(read().store.van.engineCondition,damaged)
 assert.equal(read().store.roots[read().store.items[old.id].parent].kind,'ground')
 await panel.locator('[data-part="garage_10"]').click()
 for(let i=0;i<2;i++){n=a.receipts.length;await panel.locator('[data-replacement="'+can.id+'"]').click();await a.wait(()=>a.receipts.length>n&&read().store.van.oil===remainder+(i+1)*1000,'real oil refill '+i,10000)}
 assert.equal(read().store.items[can.id].fluid,undefined)
 await panel.locator('[data-part="engine"]').click();await a.shot('03-oil-physical-service')
 n=a.receipts.length;await panel.locator('[data-engine-service="'+gasket.id+'"]').click()
 await a.wait(()=>a.receipts.length>n&&read().store.van.engineCondition>damaged,'physical repair with gasket/lubricant',27000)
 const fixed=read();assert.equal(fixed.store.van.oil,remainder+1750);assert.equal(fixed.store.items[gasket.id],undefined);assert.equal(fixed.store.items[grease.id],undefined);assert.ok(fixed.store.van.engineCondition<=damaged+14+.00001)
 await a.shot('04-oil-engine-restored');await a.page.keyboard.press('Escape')
 await b.page.bringToFront();await b.page.keyboard.press('e');await b.wait((p,w)=>w.driver===ids[1],'restored start');await b.page.keyboard.down('d');await b.wait((p,w)=>Math.abs(w.sites[1].speed)>3.5,'drives after actual service',12000);await b.page.keyboard.up('d')
 await b.page.keyboard.press('e');await b.wait((p,w)=>w.driver==='','park')
 const previous=read().store.van
 await Promise.all([a.page,b.page].map(x=>x.goto('about:blank')));await restart();const c=await open('oil-restart',ids[0]);await c.wait(p=>p.hp>0,'restart')
 const final=read();assert.equal(final.store.equipment.auto_08,spare.id);assert.ok(final.store.van.oil<=previous.oil&&final.store.van.oil>1000);assert.ok(final.store.van.engineCondition>damaged);assert.ok(verify(final.store))
 console.log('Real engine oil diagnosis 360 ml → running leak/protective stop with lasting damage → same physical new filter, no free oil → two physical litres → one gasket and grease + 250 ml for +14 engine points → drive and persisted state.')
})
