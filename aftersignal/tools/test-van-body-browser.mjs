import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {readyActor} from '../inventory/state.ts'
import {grant,refresh,owned} from '../inventory/actors.ts'
import {verify,rootOf} from '../inventory/ledger.ts'
import {bodyFixture} from '../tests/van-body-fixture.ts'
import {playtest} from './playtest.mjs'
const ids=[randomUUID(),randomUUID()],scene=buildScene('training'),w=district('training',scene)
for(const [i,id] of ids.entries()){w.players[id]=spawnHero(w,i?'medic':'mechanic',i);readyActor(w,id)}
const p=w.players[ids[0]],q=w.players[ids[1]],s=w.store
s.items[s.equipment.auto_01].charge=80;w.fixed=true;w.mobs=[]
const f=bodyFixture(w,scene,ids[0]);Object.assign(q,f.at(-4,4))
const metal=grant(w,ids[0],'salvage_11'),fastener=grant(w,ids[0],'salvage_12'),hammer=grant(w,ids[0],'tools_01')
if(!owned(s,ids[0],'tools_04').length)grant(w,ids[0],'tools_04')
refresh(w,ids[0]);assert.ok([metal,fastener,hammer].every(x=>rootOf(s,x).owner===ids[0]))
await playtest({world:w,port:5377,production:true},async({open,read,restart})=>{
 const a=await open('body-driver',ids[0]),b=await open('body-witness',ids[1]);await a.page.bringToFront()
 const panel=a.page.locator('#vanWorkshop'),front=(p,w)=>((p.x-w.sites[1].x)+(p.y-w.sites[1].y))*Math.SQRT1_2
 const speed=w=>Math.abs(w.sites[1].speed??0)
 await a.page.keyboard.press('e');await a.wait((p,w)=>w.driver===ids[0],'seated')
 const start={...a.world.sites[1]}
 await a.page.keyboard.down('d');await a.wait((p,w)=>w.vehicleStatus?.frontBody<95&&speed(w)===0,'physical forward collision with wall',16000)
 const damaged=a.world.vehicleStatus.frontBody;assert.ok(damaged<80)
 assert.ok(Math.hypot(a.world.sites[1].x-start.x,a.world.sites[1].y-start.y)>10)
 await a.page.waitForTimeout(1200);assert.equal(a.world.vehicleStatus.frontBody,damaged,'held throttle did not repeat damage')
 await a.page.keyboard.up('d');await b.wait((p,w)=>w.vehicleStatus?.frontBody===damaged,'second client confirmed damage')
 await a.page.mouse.move(640,360);for(let i=0;i<7;i++)await a.page.mouse.wheel(0,-120)
 await a.page.keyboard.press('q');await a.page.waitForTimeout(150);await a.shot('01-actual-solid-impact')
 for(let i=0;i<3;i++)await a.page.keyboard.press('q')
 const stopped={...a.world.sites[1]}
 await a.page.keyboard.down('a');await a.wait((p,w)=>Math.hypot(w.sites[1].x-stopped.x,w.sites[1].y-stopped.y)>3.6,'reverse away from actual wall')
 await a.page.keyboard.up('a');await a.wait((p,w)=>speed(w)===0,'stop safely')
 await a.page.keyboard.press('e');await a.wait((p,w)=>w.driver==='','safe exit')
 await a.page.keyboard.down('d');await a.wait((p,w)=>front(p,w)>2.05,'approach real hood from side');await a.page.keyboard.up('d')
 await a.page.waitForTimeout(150);await a.page.keyboard.press('e');await panel.waitFor()
 await panel.locator('[data-part="front-body"]').click()
 await panel.locator('button').filter({hasText:'Осмотреть кузов'}).click()
 await a.wait(p=>p.notice?.text.includes('Передняя часть '+damaged+'%'),'actual diagnosed impact')
 const before=read().store,radId=before.equipment.auto_05,oldRad=before.items[radId].durability
 await a.shot('02-front-body-diagnosis')
 const n=a.receipts.length
 await panel.locator('[data-body-service="'+metal.id+'"]').click()
 await a.wait(()=>a.receipts.length>n&&read().store.van.frontBody>damaged,'committed physical body repair',27000)
 const repaired=read().store;assert.equal(repaired.van.frontBody,Math.min(95,damaged+18));assert.equal(repaired.items[metal.id],undefined);assert.equal(repaired.items[fastener.id],undefined);assert.equal(repaired.items[radId].durability,oldRad);assert.ok(repaired.items[hammer.id].durability<100)
 await panel.locator('[data-part="front-body"]').click();await a.shot('03-front-body-repaired')
 await a.page.keyboard.press('Escape');await a.page.keyboard.press('q');await a.page.waitForTimeout(150);await a.shot('04-native-dent-after-service')
 await b.wait((p,w)=>w.vehicleStatus?.frontBody===repaired.van.frontBody,'both clients observe real repair')
 await Promise.all([a.page,b.page].map(x=>x.goto('about:blank')));await restart()
 const c=await open('body-restart',ids[0]);await c.wait((p,w)=>w.vehicleStatus?.frontBody===repaired.van.frontBody,'persisted partial repair')
 const final=read().store;assert.equal(final.van.frontBody,repaired.van.frontBody);assert.equal(final.items[radId].durability,oldRad);assert.ok(verify(final))
 console.log('Actual solid collision: front body 100 → '+damaged+' → '+repaired.van.frontBody+'; radiator '+Math.floor(oldRad)+' remains damaged; exact resources consumed, no extra damage holding D, same condition after restart. Both clients confirmed.')
})
