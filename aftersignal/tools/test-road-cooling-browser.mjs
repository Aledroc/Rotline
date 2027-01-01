import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {grant,refresh} from '../inventory/actors.ts'
import {verify,rootOf,fluid,touch} from '../inventory/ledger.ts'
import {roadElectricalFixture} from '../tests/road-electrical-fixture.ts'
import {roadRadiator,roadCoolingKey} from '../worldgen/road-cooling.ts'
import {distance} from '../tests/road-density-fixture.ts'
import {playtest} from './playtest.mjs'
// Actual bundled OSM, real sedan nose and cab-over driver's-side hatch.
// A prepared save carries genuine damaged parts, scarce coolant & warm motor.
const ids=[randomUUID(),randomUUID()],{world,first:f,second:g}=roadElectricalFixture(ids),s=world.store,aCar=f.v,bCar=g.v,oldA=roadRadiator(s,aCar),oldB=roadRadiator(s,bCar)
oldA.durability=5;oldB.durability=10;Object.assign(s.roadCooling[aCar.id],{coolant:50,temp:112});Object.assign(s.roadCooling[bCar.id],{coolant:35,temp:112})
for(const id of ids)grant(world,id,'tools_04')
const donorA=grant(world,ids[0],'auto_05'),donorB=grant(world,ids[1],'auto_05'),canA=grant(world,ids[0],'camp_07'),canB=grant(world,ids[1],'camp_07');donorA.durability=95;donorB.durability=92;canA.fluid=fluid('garage_11',1500);canB.fluid=fluid('garage_11',2000);touch(s,canA,canB)
for(const id of ids)refresh(world,id);for(const [v,id] of [[donorA,ids[0]],[donorB,ids[1]],[canA,ids[0]],[canB,ids[1]]])assert.equal(rootOf(s,v).owner,id);assert.ok(verify(s))
const oldVan={fuel:s.van.fuel,coolant:s.van.coolant,rad:s.equipment.auto_05,equipment:{...s.equipment}},originalA=structuredClone(s.roadCooling[aCar.id]),originalB=structuredClone(s.roadCooling[bCar.id])
const dirs=[{keys:['a'],x:-1,y:-1},{keys:['d'],x:1,y:1},{keys:['w'],x:-1,y:1},{keys:['s'],x:1,y:-1},{keys:['a','s'],x:1,y:-3},{keys:['d','w'],x:-1,y:3},{keys:['d','s'],x:3,y:-1},{keys:['a','w'],x:-3,y:1}]
async function steer(v,target,near=.24){await v.page.bringToFront();const kb=v.page.keyboard;await kb.down('c');try{for(let i=0;i<80;i++){
 const x=target.x-v.me.x,y=target.y-v.me.y,d=Math.hypot(x,y);if(d<near)return;const dot=q=>(q.x*x+q.y*y)/Math.hypot(q.x,q.y),n=dirs.reduce((a,b)=>dot(a)>dot(b)?a:b)
 for(const a of n.keys)await kb.down(a);await v.page.waitForTimeout(d>.6?130:65);for(const a of n.keys.slice().reverse())await kb.up(a);await v.page.waitForTimeout(70)
 }assert.fail('native real service/door unreachable '+JSON.stringify({target,p:[v.me.x,v.me.y]}))}finally{await kb.up('c')}}
const state=(w,id)=>w.roadVehicles.find(v=>v.id===id)
async function coolingPage(x){await x.page.bringToFront();await x.page.keyboard.press('v');const menu=x.page.locator('#quickWheel');await menu.locator('[data-quick="road-cooling-page"][aria-disabled="false"]').click();await menu.locator('[data-quick="road-radiator"]').waitFor();await menu.locator('[data-quick="road-coolant-pour"]').waitFor();assert.ok(await menu.getByRole('button',{name:/К узлам/}).count());return menu}
await playtest({world,port:5396,production:true,viewport:{width:1280,height:720}},async({open,read,restart})=>{
 const a=await open('road-cooling-sedan',ids[0]),b=await open('road-cooling-cab',ids[1]);await a.wait((_,w)=>state(w,aCar.id).cooling?.radiatorFault&&state(w,bCar.id).cooling?.radiatorFault,'actual two physical damaged radiators')
 for(const point of f.path.slice(1))await steer(a,point)
 for(const [x,car] of [[a,aCar],[b,bCar]]){await x.page.bringToFront();await x.page.locator('#use').filter({hasText:'Сесть за руль'}).waitFor();await x.page.keyboard.press('e');await x.wait((_,w)=>state(w,car.id).driver===x.id,'actual warm engine started '+car.kind)}
 await a.wait((_,w)=>state(w,aCar.id).heatLocked&&state(w,bCar.id).heatLocked,'both actual running heat stall latches',30000);await b.wait((_,w)=>state(w,aCar.id).heatLocked&&state(w,bCar.id).heatLocked,'other peer sees actual heat stall');await a.wait(()=>read().store.roadCooling[aCar.id].coolant<originalA.coolant&&read().store.roadCooling[bCar.id].coolant<originalB.coolant,'durable true coolant leak');const stalled=read().store
 assert.ok(stalled.roadCooling[aCar.id].coolant<originalA.coolant&&stalled.roadCooling[bCar.id].coolant<originalB.coolant);const stopA={...state(a.world,aCar.id)},stopB={...state(b.world,bCar.id)}
 await Promise.all([a.page.keyboard.down(f.input.key),b.page.keyboard.down(g.input.key)]);await a.page.waitForTimeout(300);await Promise.all([a.page.keyboard.up(f.input.key),b.page.keyboard.up(g.input.key)]);assert.equal(distance(state(a.world,aCar.id),stopA),0);assert.equal(distance(state(b.world,bCar.id),stopB),0);await a.shot('actual-cooling-sedan-stall');await b.shot('actual-cooling-cab-stall')
 for(const [x,car] of [[a,aCar],[b,bCar]]){await x.page.bringToFront();await x.page.keyboard.press('e');await x.wait((_,w)=>!state(w,car.id).driver,'actual driver exit '+car.kind)}
 for(const p of f.path.slice(0,-1).reverse())await steer(a,p);await steer(b,g.service,.17)
 let hotSeen=0;const cases=[[a,aCar,f,donorA,oldA,canA],[b,bCar,g,donorB,oldB,canB]]
 for(const [x,car,fixture,donor,old,can] of cases){
  const page=x.page;await page.bringToFront();for(let n=0;n<7;n++)await page.mouse.wheel(0,-100)
  await page.keyboard.press('v');const wheel=page.locator('#quickWheel');await wheel.locator('[data-quick="road-panel"][aria-disabled="false"]').click();await x.wait((_,w)=>state(w,car.id).serviceOpen,'actual panel opened '+car.kind)
  await x.shot('actual-cooling-'+car.kind+'-real-open');if(x===a){await page.keyboard.press('q');await page.keyboard.press('q');await page.waitForTimeout(130);await x.shot('actual-cooling-sedan-radiator-fault');await page.keyboard.press('q');await page.keyboard.press('q')}
  let menu=await coolingPage(x);const radiator=menu.locator('[data-quick="road-radiator"]'),pour=menu.locator('[data-quick="road-coolant-pour"]')
  if(x.inventory.roadService.cooling.hot){hotSeen++;assert.equal(await radiator.getAttribute('aria-disabled'),'true');assert.equal(await pour.getAttribute('aria-disabled'),'true');await x.shot('actual-cooling-'+car.kind+'-hot-denied')}
  // Wait for actual parked cooldown, not a test-side temperature assignment.
  await x.wait(()=>!x.inventory?.roadService?.cooling?.hot&&x.inventory?.roadService?.cooling?.replace,'actual cooler parked service',30000);await menu.locator('[data-quick="road-radiator"][aria-disabled="false"]').waitFor();await menu.locator('[data-quick="road-coolant-pour"][aria-disabled="false"]').waitFor()
  await menu.locator('[data-quick="road-service-back"]').click();await menu.locator('[data-quick="road-cooling-page"]').waitFor();await menu.locator('[data-quick="road-cooling-page"]').click();await radiator.waitFor();assert.equal(await radiator.getAttribute('aria-disabled'),'false');assert.equal(await pour.getAttribute('aria-disabled'),'false');if(x===b)await page.setViewportSize({width:800,height:600});await x.shot('actual-cooling-'+car.kind+'-explicit-submenu');if(x===b){const box=await menu.locator('.quick-wheel-shell').boundingBox();assert.ok(box.x>=0&&box.y>=0&&box.x+box.width<=801&&box.y+box.height<=601);await page.setViewportSize({width:1280,height:720})}
  const before=read().store.roadCooling[car.id].coolant,count=x.receipts.length;await radiator.click();await x.wait(()=>x.receipts.length>count&&read().store.roadCooling[car.id].part===donor.id,'actual physical radiator replacement '+car.kind,40000);assert.equal(x.receipts.at(-1).code,'OK');let saved=read().store;assert.equal(saved.roadCooling[car.id].coolant,before,'radiator replacement cannot refill');assert.equal(saved.items[donor.id].parent,roadCoolingKey(car.id));assert.equal(saved.roots[saved.items[old.id].parent].kind,'ground')
  await x.wait((_,w)=>!state(w,car.id).cooling?.radiatorFault,'actual installed healthy radiator');await x.shot('actual-cooling-'+car.kind+'-radiator-fixed')
  const startMl=saved.items[can.id].fluid.ml;let remaining=startMl,coolant=before
  while(remaining>0){menu=await coolingPage(x);const pour=menu.locator('[data-quick="road-coolant-pour"][aria-disabled="false"]');await pour.waitFor();const amount=Math.min(1000,remaining),seq=x.receipts.length;await pour.click();coolant+=amount;remaining-=amount;await x.wait(()=>x.receipts.length>seq&&read().store.roadCooling[car.id].coolant===coolant,'actual bounded coolant pour '+car.kind,35000);assert.equal(x.receipts.at(-1).code,'OK');assert.equal(read().store.items[can.id].fluid?.ml??0,remaining)}
  saved=read().store;assert.equal(saved.roadCooling[car.id].coolant,before+startMl);assert.deepEqual(saved.equipment,oldVan.equipment);assert.equal(saved.van.coolant,oldVan.coolant);assert.ok(verify(saved));menu=await coolingPage(x);await x.shot('actual-cooling-'+car.kind+'-filled');await page.keyboard.press('Escape')
 }
 await a.wait((_,w)=>!state(w,aCar.id).heatLocked&&!state(w,bCar.id).heatLocked,'real parked engines fully unlocked to restart')
 for(const point of f.path.slice(1))await steer(a,point)
 for(const [x,car] of [[a,aCar],[b,bCar]]){await x.page.bringToFront();await x.page.locator('#use').filter({hasText:'Сесть за руль'}).waitFor();await x.page.keyboard.press('e');await x.wait((_,w)=>state(w,car.id).driver===x.id&&!state(w,car.id).heatLocked&&!state(w,car.id).serviceOpen,'actual restored startup and panel auto-close '+car.kind)}
 const full=read().store,aa={...state(a.world,aCar.id)},bb={...state(a.world,bCar.id)}
 await Promise.all([a.page.keyboard.down(f.input.key),b.page.keyboard.down(g.input.key)])
 try{await a.wait((_,w)=>distance(state(w,aCar.id),aa)>.6&&distance(state(w,bCar.id),bb)>.6&&state(w,aCar.id).fuelMl<aa.fuelMl&&state(w,bCar.id).fuelMl<bb.fuelMl,'both real repaired vehicles move and consume fuel',12000)}finally{await Promise.all([a.page.keyboard.up(f.input.key),b.page.keyboard.up(g.input.key)])}
 await a.page.waitForTimeout(2200);await a.wait(()=>read().store.roadCooling[aCar.id].coolant===full.roadCooling[aCar.id].coolant&&read().store.roadCooling[bCar.id].coolant===full.roadCooling[bCar.id].coolant,'actual running repaired radiators retain finite coolant');assert.ok(!state(a.world,aCar.id).heatLocked&&!state(a.world,bCar.id).heatLocked)
 await a.wait((_,w)=>Math.abs(state(w,aCar.id).speed)<.05&&Math.abs(state(w,bCar.id).speed)<.05,'both parked');for(const [x,car] of [[a,aCar],[b,bCar]]){await x.page.bringToFront();await x.page.keyboard.press('e');await x.wait((_,w)=>!state(w,car.id).driver,'actual exit '+car.kind)}
 await a.wait(()=>read().roadVehicles.every(o=>!o.driver),'durable both parked');const saved=read().store,exact=structuredClone(saved.roadCooling),parents=[saved.items[oldA.id].parent,saved.items[oldB.id].parent];assert.deepEqual(saved.equipment,oldVan.equipment);assert.equal(saved.van.coolant,oldVan.coolant);assert.equal(saved.van.fuel,oldVan.fuel);assert.ok(verify(saved))
 await Promise.all([a.page.goto('about:blank'),b.page.goto('about:blank')]);await restart();const c=await open('road-cooling-restored',ids[0]);await c.wait((_,w)=>!state(w,aCar.id).heatLocked&&!state(w,bCar.id).heatLocked,'actual restart no heat latch');const after=read().store
 for(const car of [aCar,bCar]){const n=after.roadCooling[car.id],old=exact[car.id];assert.equal(n.part,old.part);assert.equal(n.generation,old.generation);assert.equal(n.coolant,old.coolant);assert.ok(n.temp<=old.temp+.01&&n.temp>=Math.max(20,old.temp-18),'actual parked cooldown not a reset')}
 assert.equal(after.items[oldA.id].parent,parents[0]);assert.equal(after.items[oldB.id].parent,parents[1]);assert.ok(verify(after));await c.shot('actual-cooling-restored')
 console.log('ROTLINE_COOLING_ACTUAL '+JSON.stringify({kindA:aCar.kind,kindB:bCar.kind,initial:[originalA.coolant,originalB.coolant],stalled:[stalled.roadCooling[aCar.id].coolant,stalled.roadCooling[bCar.id].coolant],filled:[after.roadCooling[aCar.id].coolant,after.roadCooling[bCar.id].coolant],hotSeen,restoredTemp:[after.roadCooling[aCar.id].temp,after.roadCooling[bCar.id].temp]}))
 console.log('Actual two real OSM vehicles overheated and stopped with worn radiators, hot service blocked when present, parked cooldown, distinct real donor and finite coolant pours, original van unchanged, actual repaired drive/charge and exact installed parts/coolant restart; explicit compact submenu.')
})
