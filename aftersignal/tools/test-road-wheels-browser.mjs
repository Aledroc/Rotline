import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {grant,refresh} from '../inventory/actors.ts'
import {verify,rootOf} from '../inventory/ledger.ts'
import {roadWheelFixture} from '../tests/road-wheel-fixture.ts'
import {roadWheelPart,roadWheelDef,roadWheelKey,syncRoadWheelCondition} from '../worldgen/road-wheels.ts'
import {roadDoorPoint} from '../worldgen/road-control.ts'
import {roadWheelPoint} from '../inventory/road-wheel-service.ts'
import {roadPrototype} from '../worldgen/road-vehicle-state.ts'
import {distance} from '../tests/road-density-fixture.ts'
import {playtest} from './playtest.mjs'
const ids=[randomUUID(),randomUUID()],{world,first:f,second:g}=roadWheelFixture(ids),s=world.store,aCar=f.v,bCar=g.v,old=roadWheelPart(s,aCar,'fl'),rear=roadWheelPart(s,bCar,'rl')
old.durability=0;rear.durability=17;syncRoadWheelCondition(s,aCar);syncRoadWheelCondition(s,bCar)
for(const id of ids){grant(world,id,'garage_01');grant(world,id,'garage_02')}
const donor=grant(world,ids[0],roadWheelDef(aCar.kind));donor.durability=94;refresh(world,ids[0]);const patch=grant(world,ids[1],'garage_06');refresh(world,ids[1]);assert.equal(rootOf(s,donor).owner,ids[0]);assert.equal(rootOf(s,patch).owner,ids[1]);assert.ok(verify(s))
const van={fuel:s.van.fuel,wheels:structuredClone(s.van.wheels),equipment:{...s.equipment}},initialWheelA=structuredClone(s.roadWheels[aCar.id].mounted),initialWheelB=structuredClone(s.roadWheels[bCar.id].mounted)
const dirs=[{keys:['a'],x:-1,y:-1},{keys:['d'],x:1,y:1},{keys:['w'],x:-1,y:1},{keys:['s'],x:1,y:-1},{keys:['a','s'],x:1,y:-3},{keys:['d','w'],x:-1,y:3},{keys:['d','s'],x:3,y:-1},{keys:['a','w'],x:-3,y:1}]
async function steer(v,target,near=.24){await v.page.bringToFront();const k=v.page.keyboard;await k.down('c');try{for(let i=0;i<65;i++){
 const x=target.x-v.me.x,y=target.y-v.me.y,d=Math.hypot(x,y);if(d<near)return;const dot=q=>(q.x*x+q.y*y)/Math.hypot(q.x,q.y),next=dirs.reduce((a,b)=>dot(a)>dot(b)?a:b)
 for(const key of next.keys)await k.down(key);await v.page.waitForTimeout(d>.6?130:65);for(const key of next.keys.slice().reverse())await k.up(key);await v.page.waitForTimeout(70)
 }assert.fail('native walk could not reach real tyre/door '+JSON.stringify({target,p:[v.me.x,v.me.y]}))}finally{await k.up('c')}}
const state=(w,id)=>w.roadVehicles.find(v=>v.id===id)
async function photo(x,car,name){const p=x.page;await p.bringToFront();for(let n=0;n<7;n++)await p.mouse.wheel(0,-100)
 // Choose the actual left side orientation for visible physical tyre; no
 // rewrites of camera or pose, rotate only via normal native Q input.
 const yaw=state(x.world,car.id).yaw,quality=k=>-Math.cos(yaw-k*Math.PI/2)-Math.sin(yaw-k*Math.PI/2),k=[0,1,2,3].reduce((a,b)=>quality(a)>quality(b)?a:b)
 for(let n=0;n<k;n++)await p.keyboard.press('q');await p.waitForTimeout(120);await x.shot(name);if(k)for(let n=k;n<4;n++)await p.keyboard.press('q')
}
await playtest({world,port:5393,production:true,viewport:{width:1280,height:720}},async({open,read,restart})=>{
 const a=await open('road-wheel-flat',ids[0]),b=await open('road-wheel-worn',ids[1]);await a.wait((_,w)=>state(w,aCar.id).wheelLooks?.[0]===2&&state(w,bCar.id).wheelLooks?.[2]===1,'actual flat FL and separate worn RL');await b.wait((_,w)=>state(w,aCar.id).wheelLooks?.[0]===2&&state(w,bCar.id).wheelLooks?.[2]===1,'same peer tire state')
 await photo(a,aCar,'road-wheel-sedan-flat-before');await photo(b,bCar,'road-wheel-other-worn-before')
 // Actual flat tyre still moves at its real reduced cap, no synthetic stats.
 await steer(a,f.door);await a.page.locator('#use').filter({hasText:'Сесть за руль'}).waitFor();await a.page.keyboard.press('e');await a.wait((_,w)=>state(w,aCar.id).driver===a.id,'real flat tyre driver')
 const origin={...state(a.world,aCar.id)},cap=roadPrototype(aCar.kind).speed*Math.max(.28,aCar.condition/100)*.22
 await a.page.keyboard.down(f.input.key)
 try{await a.wait((_,w)=>distance(state(w,aCar.id),origin)>.4&&Math.abs(state(w,aCar.id).speed)>.7,'actual reduced road travel',10000);await a.page.waitForTimeout(150)}finally{await a.page.keyboard.up(f.input.key)}
 const flatSpeed=Math.abs(state(a.world,aCar.id).speed);assert.ok(flatSpeed>0&&flatSpeed<=cap+.01,`actual flat speed ${flatSpeed} / ${cap}`)
 await a.wait((_,w)=>Math.abs(state(w,aCar.id).speed)<.05,'actual flat parked');await a.page.keyboard.press('e');await a.wait((_,w)=>!state(w,aCar.id).driver,'actual driver exit')
 await steer(a,roadWheelPoint(state(a.world,aCar.id),'fl'),.17)
 for(const [x,car,slot,mode,physical] of [[a,aCar,'fl','replace',donor],[b,bCar,'rl','patch',patch]]){
  const p=x.page;await p.bringToFront();await p.keyboard.press('v');const wheel=p.locator('#quickWheel'),cmd=wheel.locator(`[data-quick="road-wheel-${mode}"][aria-disabled="false"]`)
  await cmd.waitFor();assert.equal(x.inventory.roadWheel.vehicle,car.id);assert.equal(x.inventory.roadWheel.slot,slot);assert.ok(!x.inventory.items.some(v=>v.id===(x===a?old.id:rear.id)))
  await x.shot('road-wheel-'+car.kind+'-real-v-'+mode);const count=x.receipts.length;await cmd.click()
  await x.wait(()=>x.receipts.length>count&&(mode==='replace'?read().store.roadWheels[car.id].mounted[slot]===physical.id:read().store.items[rear.id].durability===37),'actual physical tire '+mode,40000);assert.equal(x.receipts.at(-1).code,'OK')
  await x.wait((_,w)=>!state(w,car.id).wheelLooks,'actual public healthy tire bands after service');const save=read().store
  if(x===a){assert.equal(save.items[donor.id].parent,roadWheelKey(aCar.id));assert.equal(save.roots[save.items[old.id].parent].kind,'ground')}
  else{assert.equal(save.roadWheels[bCar.id].mounted.rl,rear.id);assert.ok(!save.items[patch.id])}
  assert.equal(save.van.fuel,van.fuel);assert.deepEqual(save.van.wheels,van.wheels);assert.deepEqual(save.equipment,van.equipment);assert.ok(verify(save));await photo(x,car,'road-wheel-'+car.kind+'-actual-repaired')
 }
 for(const [x,car] of [[a,aCar],[b,bCar]]){await steer(x,roadDoorPoint(state(x.world,car.id),0));await x.page.locator('#use').filter({hasText:'Сесть за руль'}).waitFor();await x.page.keyboard.press('e');await x.wait((_,w)=>state(w,car.id).driver===x.id,'actual repaired driver '+car.kind)}
 const aa={...state(a.world,aCar.id)},bb={...state(b.world,bCar.id)}
 await Promise.all([a.page.keyboard.down(f.input.key),b.page.keyboard.down(g.input.key)])
 let repairedSpeed=0
 try{await a.wait((_,w)=>Math.abs(state(w,aCar.id).speed)>flatSpeed+.5&&distance(state(w,aCar.id),aa)>.6&&distance(state(w,bCar.id),bb)>.6,'both actual repaired vehicles and improved flat tyre speed',12000);repairedSpeed=Math.abs(state(a.world,aCar.id).speed);await a.shot('road-wheel-actual-repaired-driving')}finally{await Promise.all([a.page.keyboard.up(f.input.key),b.page.keyboard.up(g.input.key)])}
 await a.wait((_,w)=>Math.abs(state(w,aCar.id).speed)<.05&&Math.abs(state(w,bCar.id).speed)<.05,'two actual stops')
 for(const [x,car] of [[a,aCar],[b,bCar]]){await x.page.bringToFront();await x.page.keyboard.press('e');await x.wait((_,w)=>!state(w,car.id).driver,'actual exit '+car.kind)}
 await a.wait(()=>read().roadVehicles.every(v=>!v.driver)&&read().store.roadWheels[aCar.id].wear===0&&read().store.roadWheels[bCar.id].wear===0,'actual distance wear flushed on driver exit')
 const before=read().store,exact=structuredClone(before.roadWheels),oldParent=before.items[old.id].parent
 assert.equal(exact[aCar.id].mounted.fl,donor.id);assert.equal(exact[bCar.id].mounted.rl,rear.id);for(const [k,id] of Object.entries(initialWheelA))if(k!=='fl')assert.equal(exact[aCar.id].mounted[k],id);assert.deepEqual(exact[bCar.id].mounted,initialWheelB);assert.equal(before.van.fuel,van.fuel);assert.ok(verify(before))
 await Promise.all([a.page.goto('about:blank'),b.page.goto('about:blank')]);await restart();const c=await open('road-wheel-restart',ids[0]);await c.wait((_,w)=>!state(w,aCar.id).wheelLooks&&!state(w,bCar.id).wheelLooks,'actual restart healed independent wheels');const after=read().store
 assert.deepEqual(after.roadWheels,exact);assert.equal(after.items[old.id].parent,oldParent);assert.equal(after.items[donor.id].parent,roadWheelKey(aCar.id));assert.ok(!after.items[patch.id]);assert.ok(verify(after));await c.shot('road-wheel-restored')
 console.log('Actual OSM',aCar.kind,'FL flat replaced 0→94%,',bCar.kind,'RL patched 17→37% same identity; genuine flat driving',flatSpeed.toFixed(3),'m/s cap',cap.toFixed(3),'→repaired actual',repairedSpeed.toFixed(3),'m/s, 7 other mounted IDs unchanged, old tyre physically dropped, kit consumed, independent actual distance wear and exact restart')
})
