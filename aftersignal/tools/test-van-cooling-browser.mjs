import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {readyActor} from '../inventory/state.ts'
import {grant,refresh} from '../inventory/actors.ts'
import {verify,rootOf,fluid,touch} from '../inventory/ledger.ts'
import {vanFixture} from '../tests/van-fixture.ts'
import {renderFoley} from '../sound/foley.ts'
import {playtest} from './playtest.mjs'
const ids=[randomUUID(),randomUUID()],scene=buildScene('training'),world=district('training',scene)
for(const [i,id] of ids.entries()){world.players[id]=spawnHero(world,i?'medic':'mechanic',i);readyActor(world,id)}
const p=world.players[ids[0]],s=world.store,f=vanFixture(world,scene,...ids);Object.assign(p,{x:f.start.x,y:f.start.y+1.50})
const old=s.items[s.equipment.auto_05];old.durability=10;s.van.engineTemp=94;s.van.coolant=290
if(!p.bag.tools_04)grant(world,ids[0],'tools_04')
const spare=grant(world,ids[0],'auto_05');spare.durability=96
const can=grant(world,ids[0],'camp_07');can.fluid=fluid('garage_11',1000);touch(s,can);refresh(world,ids[0]);assert.equal(rootOf(s,spare).owner,ids[0]);assert.equal(rootOf(s,can).owner,ids[0])
await playtest({world,port:5361,production:true},async({open,read,restart})=>{
 const a=await open('cooling-diagnosis',ids[0],{beforeGoto:async page=>page.addInitScript(()=>{
  try{localStorage.setItem('rotline.ambience.v1',JSON.stringify({volume:0,muted:true}))}catch{}
  const start=AudioBufferSourceNode.prototype.start,fp=d=>d.length+':'+Array.from({length:12},(_,i)=>Math.round(d[Math.min(d.length-1,211+i*127)]*10000)).join(',')
  window.__motor={loops:0,active:0,cues:[]}
  AudioBufferSourceNode.prototype.start=function(...args){
   if(this.buffer){if(this.loop&&Math.abs(this.buffer.duration-1.5)<.01){window.__motor.loops++;window.__motor.active++;this.addEventListener('ended',()=>window.__motor.active--,{once:true})}else if(!this.loop)window.__motor.cues.push(fp(this.buffer.getChannelData(0)))}
   return start.apply(this,args)
  }
 })});await a.hold()
 await a.page.locator('#actions button').filter({hasText:'Осмотреть систему охлаждения'}).click()
 await a.wait(p=>p.notice?.text.includes('Требуется замена радиатора'),'actual radiator diagnosis')
 await a.shot('01-cooling-inspected')
 await a.page.keyboard.press('e');await a.wait((p,w)=>w.driver===ids[0],'board')
 await a.page.waitForFunction(()=>window.__motor.active===1);await a.page.keyboard.down('d')
 await a.wait((p,w)=>w.vehicleStatus?.heatLocked===true&&w.sites[1].speed===0,'overheat stopped the real vehicle',24000)
 await a.page.keyboard.up('d')
 const stallKeys=Array.from({length:6},(_,i)=>{const d=renderFoley('motorStall',i,32000);return d.length+':'+Array.from({length:12},(_,j)=>Math.round(d[Math.min(d.length-1,211+j*127)]*10000)).join(',')})
 await a.page.waitForFunction(keys=>window.__motor.active===0&&window.__motor.cues.some(key=>keys.includes(key)),stallKeys)
 assert.equal(a.world.driver,ids[0],'driver seated but loop stopped on overheating')
 await a.shot('02-cooling-stall');assert.ok(read().store.van.coolant<290)
 await a.page.keyboard.press('e');await a.wait((p,w)=>w.driver==='','exit after stall')
 await a.wait((p,w)=>w.vehicleStatus?.engineTempC<=90&&!w.vehicleStatus?.heatLocked,'cooldown clears lock only after exit',17000)
 const remaining=read().store.van.coolant
 await a.page.keyboard.press('i');await a.page.locator('#kitList .line').first().waitFor();await a.page.locator('[data-rail="0"]').click()
 await a.page.locator('#kit [data-id="'+spare.id+'"]').click();let t=a.receipts.length;await a.page.locator('#kitUse').click()
 await a.wait(()=>a.receipts.length>t&&read().store.equipment.auto_05===spare.id,'physical radiator replacement',24000);assert.equal(a.receipts.at(-1).code,'OK')
 assert.equal(read().store.van.coolant,remaining,'replacement cannot refill the tank')
 await a.page.locator('#kit [data-id="'+can.id+'"]').click();t=a.receipts.length;await a.page.locator('#kitUse').click()
 await a.wait(()=>a.receipts.length>t&&read().store.van.coolant===remaining+1000,'real refill from physical container',12000);assert.equal(a.receipts.at(-1).code,'OK')
 assert.equal(read().store.items[can.id].fluid,undefined);assert.equal(read().store.roots[read().store.items[old.id].parent].kind,'ground')
 await a.page.keyboard.press('Escape');await a.page.keyboard.press('e');await a.wait((p,w)=>w.driver===ids[0],'engine starts after repair')
 await a.page.waitForFunction(()=>window.__motor.active===1&&window.__motor.loops===2);await a.page.waitForTimeout(3500);await a.wait((p,w)=>!w.vehicleStatus?.heatLocked&&!w.vehicleStatus?.coolantLeak,'healthy repaired engine')
 await a.shot('03-cooling-restored');await a.page.goto('about:blank');await restart()
 const b=await open('cooling-restart',ids[0]);await b.wait((p,w)=>!w.vehicleStatus?.heatLocked,'restored engine')
 const final=read();assert.equal(final.store.van.coolant,remaining+1000);assert.equal(final.store.equipment.auto_05,spare.id);assert.ok(verify(final.store))
 console.log('Real gameplay: inspect damaged radiator; drive; overheat stalls; cool only after exit; replace exact item without free fluid; consume one liter from real canister; restart; persistent repaired vehicle.')
})
