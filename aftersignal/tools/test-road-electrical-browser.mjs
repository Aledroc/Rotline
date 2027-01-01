import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {grant,refresh} from '../inventory/actors.ts'
import {verify,rootOf} from '../inventory/ledger.ts'
import {roadElectricalFixture} from '../tests/road-electrical-fixture.ts'
import {roadElectricalPart,roadElectricalKey} from '../worldgen/road-electrical.ts'
import {roadDoorPoint} from '../worldgen/road-control.ts'
import {distance} from '../tests/road-density-fixture.ts'
import {playtest} from './playtest.mjs'
// Actual bundled OSM Vaduz, one real bonnet car and a distinct cab-side
// service model. Isolated prior save has genuine depleted/damaged parts.
const ids=[randomUUID(),randomUUID()],{world,scene,first:f,second:g}=roadElectricalFixture(ids),s=world.store,aCar=f.v,bCar=g.v,oldBattery=roadElectricalPart(s,aCar,'battery'),oldStarter=roadElectricalPart(s,bCar,'starter')
oldBattery.charge=3;oldStarter.durability=7
for(const id of ids)grant(world,id,'tools_04')
const battery=grant(world,ids[0],'auto_01');battery.charge=77;battery.durability=90;refresh(world,ids[0])
const starter=grant(world,ids[1],'auto_04');starter.durability=91;refresh(world,ids[1])
assert.equal(rootOf(s,battery).owner,ids[0],'physical 14kg donor held by actual mechanic');assert.equal(rootOf(s,starter).owner,ids[1]);assert.ok(verify(s))
const initialVan={fuel:s.van.fuel,equipment:{...s.equipment}},initialOther=structuredClone(s.roadElectrical[bCar.id]),secondBattery=roadElectricalPart(s,bCar,'battery'),bCharge=secondBattery.charge
const dirs=[{keys:['a'],x:-1,y:-1},{keys:['d'],x:1,y:1},{keys:['w'],x:-1,y:1},{keys:['s'],x:1,y:-1},{keys:['a','s'],x:1,y:-3},{keys:['d','w'],x:-1,y:3},{keys:['d','s'],x:3,y:-1},{keys:['a','w'],x:-3,y:1}]
// Existing native WASD directional steering pattern, actual walking around
// the bonnet corner to the correct side door; no test teleport after join.
async function steer(v,target,near=.24){await v.page.bringToFront();const k=v.page.keyboard;await k.down('c');try{for(let i=0;i<65;i++){
 const x=target.x-v.me.x,y=target.y-v.me.y,d=Math.hypot(x,y);if(d<near)return;const dot=q=>(q.x*x+q.y*y)/Math.hypot(q.x,q.y);const next=dirs.reduce((a,b)=>dot(a)>dot(b)?a:b)
 for(const key of next.keys)await k.down(key);await v.page.waitForTimeout(d>.6?130:65);for(const key of next.keys.slice().reverse())await k.up(key);await v.page.waitForTimeout(70)
 }assert.fail('native walk could not reach vehicle door '+JSON.stringify({target,p:[v.me.x,v.me.y]}))}finally{await k.up('c')}}
const state=(w,id)=>w.roadVehicles.find(v=>v.id===id)
await playtest({world,port:5392,production:true,viewport:{width:1280,height:720}},async({open,read,restart})=>{
 const a=await open('road-electrical-nose',ids[0]),b=await open('road-electrical-cab',ids[1]);await a.wait((_,w)=>state(w,aCar.id).electrical?.batteryFault==='charge'&&state(w,bCar.id).electrical?.starterFault,'actual independent startup faults');await b.wait((_,w)=>state(w,bCar.id).electrical?.starterFault,'peer sees real starter fault')
 for(const [x,caseData,slot,donor,old,style] of [[a,f,'battery',battery,oldBattery,'nose'],[b,g,'starter',starter,oldStarter,'cab-side']]){
  const page=x.page;await page.bringToFront();for(let i=0;i<5;i++)await page.mouse.wheel(0,-100)
  if(style==='cab-side')await page.locator('#use').filter({hasText:'стартер'}).waitFor()
  await page.keyboard.press('v');const wheel=page.locator('#quickWheel');await wheel.waitFor();const cmd=wheel.locator(`[data-quick="road-${slot}"][aria-disabled="false"]`)
  await cmd.waitFor();assert.equal(x.inventory.roadService.vehicle,caseData.v.id);assert.equal(x.inventory.roadService.access,style);assert.ok(!x.inventory.items.some(v=>v.id===old.id),'physical installed donor hidden from personal inventory')
  await x.shot('road-electrical-'+style+'-'+caseData.v.kind+'-fault');const count=x.receipts.length;await cmd.click()
  await x.wait(()=>x.receipts.length>count&&read().store.roadElectrical[caseData.v.id][slot]===donor.id,'actual timed physical replacement '+style,35000);assert.equal(x.receipts.at(-1).code,'OK')
  const save=read().store;assert.equal(save.items[donor.id].parent,roadElectricalKey(caseData.v.id));assert.equal(save.roots[save.items[old.id].parent].kind,'ground');assert.ok(verify(save));assert.deepEqual(save.equipment,initialVan.equipment);assert.equal(save.van.fuel,initialVan.fuel)
  if(x===a)assert.deepEqual(save.roadElectrical[bCar.id],initialOther,'independent second car remains untouched')
  await x.wait((_,w)=>!state(w,caseData.v.id).electrical,'actual healthy public startup after donor')
  await page.keyboard.press('v');await wheel.waitFor();await wheel.locator(`[data-quick="road-${slot}"]`).waitFor();await x.shot('road-electrical-'+style+'-'+caseData.v.kind+'-repaired');await page.keyboard.press('Escape')
 }
 // Genuine walking around the bonnet, cab-side case was already at the
 // real driver's door. All boarding and drive use actual native E/WASD.
 for(const point of f.path.slice(1))await steer(a,point)
 for(const [x,car] of [[a,aCar],[b,bCar]]){await x.page.bringToFront();await x.page.locator('#use').filter({hasText:'Сесть за руль'}).waitFor();await x.page.keyboard.press('e');await x.wait((_,w)=>state(w,car.id).driver===x.id,'actual restored startup '+car.kind)}
 await a.wait((_,w)=>state(w,aCar.id).driver===ids[0]&&state(w,bCar.id).driver===ids[1],'two genuine independent running vehicles')
 await a.wait(()=>{const z=read().store;return z.items[battery.id].charge>74&&z.items[battery.id].charge<77&&z.items[starter.id].durability<91&&z.items[secondBattery.id].charge>bCharge-3&&z.items[secondBattery.id].charge<bCharge},'actual ignition draw, starter wear and real belt charging both cars',10000)
 const early=read().store,fromA={...state(a.world,aCar.id)},fromB={...state(b.world,bCar.id)}
 await Promise.all([a.page.keyboard.down(f.input.key),b.page.keyboard.down(g.input.key)])
 try{await a.wait((_,w)=>distance(state(w,aCar.id),fromA)>.7&&distance(state(w,bCar.id),fromB)>.7&&state(w,aCar.id).fuelMl<fromA.fuelMl&&state(w,bCar.id).fuelMl<fromB.fuelMl,'both genuinely drive and consume finite fuel',12000);await a.shot('road-electrical-actual-driving-nose');await b.shot('road-electrical-actual-driving-cab')}finally{await Promise.all([a.page.keyboard.up(f.input.key),b.page.keyboard.up(g.input.key)])}
 await a.wait((_,w)=>Math.abs(state(w,aCar.id).speed)<.05&&Math.abs(state(w,bCar.id).speed)<.05,'both parked')
 for(const [x,car] of [[a,aCar],[b,bCar]]){await x.page.bringToFront();await x.page.keyboard.press('e');await x.wait((_,w)=>!state(w,car.id).driver,'actual driver exit '+car.kind)}
 await a.wait(()=>{const w=read();return w.roadVehicles.every(v=>!v.driver)&&w.store.roadElectrical[aCar.id].battery===battery.id&&w.store.roadElectrical[bCar.id].starter===starter.id},'durable separate mounted parts and empty seats')
 const saved=read().store,exact=structuredClone(saved.roadElectrical),chargeA=saved.items[battery.id].charge,chargeB=saved.items[secondBattery.id].charge,oldParentA=saved.items[oldBattery.id].parent,oldParentB=saved.items[oldStarter.id].parent
 assert.equal(saved.van.fuel,initialVan.fuel);assert.deepEqual(saved.equipment,initialVan.equipment)
 await Promise.all([a.page.goto('about:blank'),b.page.goto('about:blank')]);await restart();const c=await open('road-electrical-restored',ids[0]);await c.wait((_,w)=>!state(w,aCar.id).driver&&!state(w,bCar.id).driver,'restored independent parked cars');const after=read().store
 assert.deepEqual(after.roadElectrical,exact);assert.equal(after.items[battery.id].charge,chargeA);assert.equal(after.items[secondBattery.id].charge,chargeB);assert.equal(after.items[oldBattery.id].parent,oldParentA);assert.equal(after.items[oldStarter.id].parent,oldParentB);assert.ok(verify(after));await c.shot('road-electrical-restored-after-repair')
 console.log('Actual OSM',aCar.kind,'nose and',bCar.kind,'cab-side V physical donor battery/starter swap, both real startup/fuel/motion, charge',early.items[battery.id].charge.toFixed(3),early.items[secondBattery.id].charge.toFixed(3),'restored',chargeA.toFixed(3),chargeB.toFixed(3),'old parts physically dropped, independent IDs and original van unchanged')
})
