import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {grant,refresh} from '../inventory/actors.ts'
import {verify,rootOf} from '../inventory/ledger.ts'
import {roadWheelFixture} from '../tests/road-wheel-fixture.ts'
import {roadBrakePart,roadBrakeKey} from '../worldgen/road-brakes.ts'
import {roadDoorPoint} from '../worldgen/road-control.ts'
import {roadWheelPoint} from '../inventory/road-wheel-service.ts'
import {roadPrototype} from '../worldgen/road-vehicle-state.ts'
import {distance} from '../tests/road-density-fixture.ts'
import {playtest} from './playtest.mjs'
// Real natural OSM sedan and boxtruck, no fake brake telemetry or pose
// changes between actual weak/repaired braking runs. Actual native V work.
const ids=[randomUUID(),randomUUID()],{world,first:f,second:g}=roadWheelFixture(ids),s=world.store,aCar=f.v,bCar=g.v,oldA=roadBrakePart(s,aCar),oldB=roadBrakePart(s,bCar,'rear')
oldA.durability=12;oldB.durability=24
for(const id of ids){grant(world,id,'garage_01');grant(world,id,'garage_02')}
const donorA=grant(world,ids[0],'auto_11'),donorB=grant(world,ids[1],'auto_11');donorA.durability=94;donorB.durability=91;for(const id of ids)refresh(world,id);assert.equal(rootOf(s,donorA).owner,ids[0]);assert.equal(rootOf(s,donorB).owner,ids[1]);assert.ok(verify(s))
const opposite=[s.roadBrakes[aCar.id].rear.part,s.roadBrakes[bCar.id].part];const vanilla={fuel:s.van.fuel,brake:s.equipment.auto_11,condition:s.items[s.equipment.auto_11].durability,equipment:{...s.equipment}},wheelA=structuredClone(s.roadWheels[aCar.id].mounted),wheelB=structuredClone(s.roadWheels[bCar.id].mounted)
const dirs=[{keys:['a'],x:-1,y:-1},{keys:['d'],x:1,y:1},{keys:['w'],x:-1,y:1},{keys:['s'],x:1,y:-1},{keys:['a','s'],x:1,y:-3},{keys:['d','w'],x:-1,y:3},{keys:['d','s'],x:3,y:-1},{keys:['a','w'],x:-3,y:1}]
async function steer(v,target,near=.24){await v.page.bringToFront();const kb=v.page.keyboard;await kb.down('c');try{for(let i=0;i<80;i++){
 const x=target.x-v.me.x,y=target.y-v.me.y,d=Math.hypot(x,y);if(d<near)return;const dot=q=>(q.x*x+q.y*y)/Math.hypot(q.x,q.y),n=dirs.reduce((a,b)=>dot(a)>dot(b)?a:b)
 for(const a of n.keys)await kb.down(a);await v.page.waitForTimeout(d>.6?130:65);for(const a of n.keys.slice().reverse())await kb.up(a);await v.page.waitForTimeout(70)
 }assert.fail('native real wheel/door unreachable '+JSON.stringify({target,p:[v.me.x,v.me.y]}))}finally{await kb.up('c')}}
const state=(w,id)=>w.roadVehicles.find(v=>v.id===id)
async function brakeRun(x,car,fixture,phase){
 const page=x.page;await steer(x,roadDoorPoint(state(x.world,car.id),0));await page.locator('#use').filter({hasText:'Сесть за руль'}).waitFor();await page.keyboard.press('e');await x.wait((_,w)=>state(w,car.id).driver===x.id,'actual driver '+car.kind+' '+phase)
 const start={...state(x.world,car.id)},target=Math.min(3.0,roadPrototype(car.kind).speed*Math.max(.28,start.condition/100)*.36)
 await page.keyboard.down(fixture.input.key)
 try{await x.wait((_,w)=>Math.abs(state(w,car.id).speed)>=target&&distance(state(w,car.id),start)>.13,'actual braking start speed '+car.kind+' '+phase,12000)}catch(e){await page.keyboard.up(fixture.input.key);throw e}
 let peak={...state(x.world,car.id)};await page.keyboard.up(fixture.input.key)
 // The first release frame may still carry the previously-held packet.
 // Observe actual authoritative peak and ensuing last stopped frame; no
 // invented starting velocity, normalized distance handles small tick difference.
 const limit=performance.now()+9000;for(;;){const now=state(x.world,car.id);if(Math.abs(now.speed)>=Math.abs(peak.speed)&&now.speed)peak={...now};if(Math.abs(now.speed)<.05)break;if(performance.now()>limit)assert.fail('actual braking did not stop');await page.waitForTimeout(25)}
 const stopped={...state(x.world,car.id)},d=distance(peak,stopped),speed=Math.abs(peak.speed),ratio=d/(speed*speed)
 assert.ok(d>.018&&speed>=target&&distance(start,stopped)>.15,JSON.stringify({car:car.kind,phase,d,speed,target}));assert.equal(start.condition,stopped.condition,'no collision faked braking')
 await x.shot('actual-brakes-'+car.kind+'-'+phase+'-stopped');await page.keyboard.press('e');await x.wait((_,w)=>!state(w,car.id).driver,'actual driver exit '+car.kind+' '+phase)
 return {speed,d,ratio}
}
await playtest({world,port:5395,production:true,viewport:{width:1280,height:720}},async({open,read,restart})=>{
 const a=await open('road-brakes-sedan',ids[0]),b=await open('road-brakes-truck',ids[1]);await a.wait((_,w)=>state(w,aCar.id).brakeWeak&&state(w,bCar.id).brakeWeak,'both genuine weak brakes');await b.wait((_,w)=>state(w,aCar.id).brakeWeak&&state(w,bCar.id).brakeWeak,'peer same weak state')
 const cases=[[a,aCar,f,donorA,oldA,'front'],[b,bCar,g,donorB,oldB,'rear']],results=[]
 for(const [x,car,fixture,donor,old,axle] of cases){
  const weak=await brakeRun(x,car,fixture,'weak')
  await steer(x,roadWheelPoint(state(x.world,car.id),fixture.slot),.17);await x.page.keyboard.press('v');const menu=x.page.locator('#quickWheel'),cmd=menu.locator('[data-quick="road-brakes"][aria-disabled="false"]');await cmd.waitFor()
  const report=x.inventory.roadWheel;assert.equal(report.vehicle,car.id);assert.equal(report.slot,fixture.slot);assert.equal(report.brake.axle,axle);assert.ok(report.brake.value<65&&!x.inventory.items.some(v=>v.id===old.id));await x.shot('actual-brakes-'+car.kind+'-before')
  const count=x.receipts.length;await cmd.click();await x.wait(()=>x.receipts.length>count&&(axle==='front'?read().store.roadBrakes[car.id].part:read().store.roadBrakes[car.id].rear.part)===donor.id,'actual physical brake kit replacement '+car.kind,40000);assert.equal(x.receipts.at(-1).code,'OK')
  await x.wait((_,w)=>!state(w,car.id).brakeWeak,'actual repaired braking flag');const peer=x===a?b:a;await peer.wait((_,w)=>!state(w,car.id).brakeWeak,'peer same restored brake status');const s=read().store;assert.equal(s.items[donor.id].parent,roadBrakeKey(car.id));assert.equal(s.roots[s.items[old.id].parent].kind,'ground');assert.ok(s.items[old.id].durability<(car===aCar?12:24));assert.deepEqual(s.equipment,vanilla.equipment);assert.ok(verify(s))
  if(x===b)await x.page.setViewportSize({width:800,height:600});await x.page.keyboard.press('v');await menu.locator('[data-quick="road-brakes"]').filter({hasText:Math.floor(donor.durability)+'%'}).waitFor();await x.shot('actual-brakes-'+car.kind+'-after');if(x===b){const box=await menu.locator('.quick-wheel-shell').boundingBox();assert.ok(box.x>=0&&box.y>=0&&box.x+box.width<=801&&box.y+box.height<=601);await x.page.setViewportSize({width:1280,height:720})}await x.page.keyboard.press('Escape')
  const healthy=await brakeRun(x,car,fixture,'repaired');assert.ok(weak.ratio>healthy.ratio*(car===aCar?1.18:1.07),JSON.stringify({kind:car.kind,weak,healthy}));results.push({kind:car.kind,axle,weak,healthy})
 }
 await a.wait(()=>read().roadVehicles.every(v=>!v.driver)&&read().store.roadBrakes[aCar.id].wear===0&&read().store.roadBrakes[bCar.id].wear===0&&read().store.roadBrakes[aCar.id].rear.wear===0&&read().store.roadBrakes[bCar.id].rear.wear===0,'actual both parked and brake energy flushed')
 const saved=read().store;assert.equal(saved.roadBrakes[aCar.id].rear.part,opposite[0]);assert.equal(saved.roadBrakes[bCar.id].part,opposite[1]);const exact=structuredClone(saved.roadBrakes),parents=[saved.items[oldA.id].parent,saved.items[oldB.id].parent];assert.deepEqual(saved.equipment,vanilla.equipment);assert.equal(saved.van.fuel,vanilla.fuel);assert.equal(saved.items[vanilla.brake].durability,vanilla.condition);assert.deepEqual(saved.roadWheels[aCar.id].mounted,wheelA);assert.deepEqual(saved.roadWheels[bCar.id].mounted,wheelB);assert.ok(verify(saved))
 await Promise.all([a.page.goto('about:blank'),b.page.goto('about:blank')]);await restart();const c=await open('road-brakes-restored',ids[0]);await c.wait((_,w)=>!state(w,aCar.id).brakeWeak&&!state(w,bCar.id).brakeWeak,'actual healthy brakes after restart');const after=read().store
 assert.deepEqual(after.roadBrakes,exact);assert.equal(after.items[oldA.id].parent,parents[0]);assert.equal(after.items[oldB.id].parent,parents[1]);assert.equal(after.items[donorA.id].parent,roadBrakeKey(aCar.id));assert.equal(after.items[donorB.id].parent,roadBrakeKey(bCar.id));assert.ok(verify(after));await c.shot('actual-brakes-restored')
 console.log('ROTLINE_BRAKES_ACTUAL '+JSON.stringify(results));console.log('Real OSM two genuinely independent axle brake kits, weak→restored real normalized stop distance, older kits on ground, independent tyre/van/installed IDs, restart exact, compact 800×600 V.')
})
