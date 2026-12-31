import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {readyActor} from '../inventory/state.ts'
import {grant,refresh,owned} from '../inventory/actors.ts'
import {verify,rootOf} from '../inventory/ledger.ts'
import {brakeFixture} from '../tests/van-brake-fixture.ts'
import {playtest} from './playtest.mjs'
const ids=[randomUUID(),randomUUID()],scene=buildScene('training'),w=district('training',scene)
for(const [i,id] of ids.entries()){w.players[id]=spawnHero(w,i?'medic':'mechanic',i);readyActor(w,id)}
const p=w.players[ids[0]],q=w.players[ids[1]],s=w.store
s.items[s.equipment.auto_01].charge=80;w.fixed=true;w.mobs=[];w.settlement.day={rain:1,tempC:0,windX:1,windY:0}
const f=brakeFixture(w,scene,ids[0]);Object.assign(p,f.at(.72,1.55));Object.assign(q,f.at(.72,-1.55))
const left=s.items[s.van.windows.left],right=s.items[s.van.windows.right],spare=grant(w,ids[1],'auto_20');spare.durability=94
if(!owned(s,ids[1],'tools_04').length)grant(w,ids[1],'tools_04')
if(!owned(s,ids[1],'tools_02').length)grant(w,ids[1],'tools_02')
refresh(w,ids[1]);assert.equal(rootOf(s,spare).owner,ids[1])
await playtest({world:w,port:5380,production:true},async({open,read,restart})=>{
 const a=await open('glass-driver',ids[0]),b=await open('glass-repair',ids[1]);await a.page.bringToFront()
 async function context(actor,label){
  await actor.hold();const button=actor.page.locator('#actions button').filter({hasText:label});await button.waitFor();await button.click()
 }
 await context(a,'Открыть стекло');await a.wait((p,w)=>w.vehicleStatus?.windows?.left.open===true,'opened real left window')
 await a.page.mouse.move(640,360);for(let i=0;i<7;i++)await a.page.mouse.wheel(0,-120)
 await a.page.keyboard.press('q');await a.page.keyboard.press('q');await a.page.waitForTimeout(150);await a.shot('01-left-open')
 await context(a,'Закрыть стекло');await a.wait((p,w)=>w.vehicleStatus?.windows?.left.open===false,'closed real left window')
 await context(a,'Разбить стекло');await a.wait((p,w)=>w.vehicleStatus?.windows?.left.condition===0,'shattered actual glass')
 await b.wait((p,w)=>w.vehicleStatus?.windows?.left.condition===0&&w.vehicleStatus?.windows?.right.condition===100,'different actual right pane remains intact')
 await a.shot('02-left-shattered')
 await a.page.keyboard.press('q');await a.page.keyboard.press('q')
 await b.page.bringToFront();await b.hold();assert.ok(await b.page.locator('#actions button').filter({hasText:'Правое стекло двери · 100%'}).count());assert.equal(await b.page.locator('#actions button').filter({hasText:'Левое стекло двери ·'}).count(),0);await b.shot('03-right-side-only');await b.page.keyboard.press('Escape')
 await a.page.bringToFront();await a.page.keyboard.press('e');await a.wait((p,w)=>w.driver===ids[0],'driver in damaged cabin')
 await b.page.bringToFront();await b.page.keyboard.press('e');await b.wait((p,w)=>w.vanPassengers?.includes(ids[1]),'passenger in same cabin')
 const before=a.me.vital.wet
 await a.wait(p=>p.vital.wet>before+.06,'rain through adjacent broken window',12000)
 const wet=a.me.vital.wet,other=b.me.vital.wet;assert.ok(wet>other)
 await a.shot('04-rain-in-cabin')
 await b.page.keyboard.press('e');await b.wait((p,w)=>!w.vanPassengers?.includes(ids[1]),'passenger exit')
 await a.page.bringToFront();await a.page.keyboard.press('e');await a.wait((p,w)=>!w.driver,'driver exit before repair')
 await b.page.bringToFront();await context(b,'Заменить стекло · Левое стекло двери')
 await b.wait(()=>read().store.van.windows.left===spare.id,'actual installed physical replacement',18000)
 assert.equal(read().store.van.windows.right,right.id);assert.equal(rootOf(read().store,read().store.items[left.id]).kind,'ground')
 await b.wait((p,w)=>w.vehicleStatus?.windows?.left.condition===94&&!w.vehicleStatus.windows.left.open,'new left pane closed')
 await b.page.mouse.move(640,360);for(let i=0;i<7;i++)await b.page.mouse.wheel(0,-120)
 await b.page.keyboard.press('q');await b.page.keyboard.press('q');await b.page.waitForTimeout(200);await b.shot('05-repaired-left')
 await a.page.bringToFront()
 const front=(p,w)=>((p.x-w.sites[1].x)+(p.y-w.sites[1].y))*Math.SQRT1_2
 await a.page.keyboard.down('d');await a.wait((p,w)=>front(p,w)>2.05,'walk to actual hood');await a.page.keyboard.up('d')
 await a.page.waitForTimeout(150);await a.page.keyboard.press('e');const panel=a.page.locator('#vanWorkshop');await panel.waitFor();await panel.locator('[data-part="glass-left"]').click();await a.shot('06-hood-glass-state')
 await a.page.keyboard.press('Escape');await a.page.keyboard.down('a');await a.wait((p,w)=>front(p,w)<.45,'back to side');await a.page.keyboard.up('a')
 await a.page.waitForTimeout(150);await a.page.keyboard.press('e');await a.wait((p,w)=>w.driver===ids[0],'same driver back in sealed cabin')
 const rainWet=a.me.vital.wet
 if(rainWet>.03)await a.wait(p=>p.vital.wet<rainWet,'repaired cabin shelters from rain',9000)
 await a.page.keyboard.press('e');await a.wait((p,w)=>!w.driver,'park')
 await Promise.all([a.page,b.page].map(x=>x.goto('about:blank')));await restart()
 const c=await open('glass-restart',ids[0]);await c.wait((p,w)=>w.vehicleStatus?.windows?.left.condition===94&&!w.vehicleStatus.windows.left.open&&w.vehicleStatus.windows.right.condition===100,'restart exact independent panes')
 const final=read().store;assert.equal(final.van.windows.left,spare.id);assert.equal(final.van.windows.right,right.id);assert.ok(verify(final))
 console.log('Actual separate open/closed/shattered glass, rain at driver side (wet '+wet.toFixed(3)+' vs passenger '+other.toFixed(3)+'), physical replacement 94%, original pane left on ground, same saved IDs and condition.')
})
