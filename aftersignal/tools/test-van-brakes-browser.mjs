import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {readyActor} from '../inventory/state.ts'
import {grant,refresh,owned} from '../inventory/actors.ts'
import {verify,rootOf} from '../inventory/ledger.ts'
import {brakeFixture} from '../tests/van-brake-fixture.ts'
import {playtest} from './playtest.mjs'
const id=randomUUID(),scene=buildScene('training'),w=district('training',scene)
w.players[id]=spawnHero(w,'mechanic',0);readyActor(w,id)
const p=w.players[id],s=w.store
w.fixed=true;w.mobs=[];s.items[s.equipment.auto_01].charge=80
const fixture=brakeFixture(w,scene,id),old=s.items[s.equipment.auto_11]
old.durability=12
if(!owned(s,id,'tools_04').length)grant(w,id,'tools_04')
const jack=grant(w,id,'garage_01'),spare=grant(w,id,'auto_11');spare.durability=96;refresh(w,id)
assert.ok([jack,spare].every(x=>rootOf(s,x).owner===id))
await playtest({world:w,port:5371,production:true},async({open,read,restart})=>{
 const a=await open('brake-mechanic',id);await a.page.bringToFront()
 const panel=a.page.locator('#vanWorkshop'),front=(p,w)=>((p.x-w.sites[1].x)+(p.y-w.sites[1].y))*Math.SQRT1_2
 const speed=w=>Math.abs(w.sites[1].speed??0)
 const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
 async function approachHood(){
  await a.page.keyboard.down('d')
  await a.wait((p,w)=>front(p,w)>2.05,'walk along side to hood')
  await a.page.keyboard.up('d');await a.page.waitForTimeout(150)
  await a.page.keyboard.press('e');await panel.waitFor()
  await panel.locator('[data-part="auto_11"]').click()
 }
 async function board(){
  await a.page.keyboard.down('a')
  await a.wait((p,w)=>front(p,w)<.45,'walk back to side door')
  await a.page.keyboard.up('a');await a.page.waitForTimeout(150)
  await a.page.keyboard.press('e');await a.wait((p,w)=>w.driver===id,'board through side')
 }
 async function brake(label){
  await a.page.keyboard.down('d')
  await a.wait((p,w)=>speed(w)>=8.8,'accelerate into open real path',12000)
  const release={...a.world.sites[1]},v0=speed(a.world)
  await a.page.keyboard.up('d')
  await a.wait((p,w)=>speed(w)<v0-.45&&speed(w)>2,'real slowdown after key release')
  const observed={...a.world.sites[1]},v=speed(a.world)
  await a.wait((p,w)=>speed(w)===0,'brake to zero in clear path')
  const stopped={...a.world.sites[1]},metres=dist(observed,stopped)
  assert.ok(metres>0&&dist(release,stopped)>metres)
  console.log(label+' • first decelerating frame '+v.toFixed(2)+' m/s · stop '+metres.toFixed(3)+' m · inferred deceleration '+(v*v/(2*metres)).toFixed(2)+' m/s² · released at '+v0.toFixed(2))
  return {deceleration:v*v/(2*metres),metres,v}
 }
 await approachHood()
 await panel.locator('button').filter({hasText:'Осмотреть тормоза'}).click()
 await a.wait(p=>p.notice?.text.includes('Колодки 12%'),'true low brake diagnosis');await a.shot('01-worn-brakes-diagnosis')
 await a.page.keyboard.press('Escape');await board()
 const weak=await brake('Worn');await a.shot('02-worn-brakes-stopped')
 await a.page.keyboard.press('e');await a.wait((p,w)=>w.driver==='','leave after full stop')
 await approachHood()
 const n=a.receipts.length;await panel.locator('[data-replacement="'+spare.id+'"]').click()
 await a.wait(()=>a.receipts.length>n&&read().store.equipment.auto_11===spare.id,'actual replacement',22000)
 await panel.locator('[data-part="auto_11"]').click();await a.shot('03-replaced-brake-kit')
 assert.equal(rootOf(read().store,read().store.items[old.id]).kind,'ground')
 await a.page.keyboard.press('Escape');await board()
 const good=await brake('Replaced');assert.ok(good.deceleration>weak.deceleration*1.8)
 await a.shot('04-restored-braking')
 await a.page.keyboard.press('e');await a.wait((p,w)=>w.driver==='','final park')
 await a.page.goto('about:blank');const saved=read();assert.equal(saved.store.equipment.auto_11,spare.id);assert.ok(saved.store.items[spare.id].durability<96);assert.ok(saved.store.items[old.id].durability<12)
 await restart();const b=await open('brake-restart',id);await b.wait((p,w)=>w.vehicleStatus?.brakeCondition===Math.floor(saved.store.items[spare.id].durability),'same installed real brakes after restart')
 const final=read();assert.equal(final.store.equipment.auto_11,spare.id);assert.equal(final.store.items[spare.id].durability,saved.store.items[spare.id].durability);assert.ok(verify(final.store))
 console.log('Actual fresh and worn stopping paths, keyboard control and physical toolkit swap persisted.')
})
