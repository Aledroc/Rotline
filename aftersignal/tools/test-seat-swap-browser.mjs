import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {sedanFourFixture} from '../tests/sedan-four-fixture.ts'
import {roadSeat,roadSeats,roadCount} from '../worldgen/road-vehicle-state.ts'
import {roadElectricalPart} from '../worldgen/road-electrical.ts'
import {verify} from '../inventory/ledger.ts'
import {distance} from '../tests/road-density-fixture.ts'
import {playtest} from './playtest.mjs'
import {district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {readyActor} from '../inventory/state.ts'
import {brakeFixture} from '../tests/van-brake-fixture.ts'
import {vanSeat,vanCount} from '../worldgen/van-seats.ts'
import {vanDoorSeat} from '../worldgen/van-seat-door.ts'
const ids=Array.from({length:4},()=>randomUUID()),{world,v,route}=sedanFourFixture(ids),car=w=>w.roadVehicles.find(x=>x.id===v.id)
world.players[ids[3]].online=false;const mounted=structuredClone(world.store.roadWindows[v.id].mounted),batteryId=roadElectricalPart(world.store,v,'battery').id
const row=(p,op)=>p.page.locator(`#actions button[data-choice*='"${op}"']`)
async function menu(p){await p.page.bringToFront();await p.page.keyboard.press('z');await p.page.locator('#actions .context-list').waitFor()}
async function choose(p,op,shot){await menu(p);const b=row(p,op);await b.waitFor();assert.equal(await b.getAttribute('aria-disabled'),'false',await b.textContent());if(shot)await p.shot(shot);await b.click()}
async function park(p,body){await p.page.bringToFront();await p.page.keyboard.down('Space');try{await p.wait((_,w)=>body(w).speed===0,'real service brake stopped')}finally{await p.page.keyboard.up('Space')}}
async function enter(p,label,seat,seatOf){await p.page.bringToFront();await p.page.locator('#use').filter({hasText:label}).waitFor();await p.page.keyboard.press('e');await p.wait((_,w)=>seatOf(w,p.id)===seat,'actual exterior seat '+seat)}
const roadIndex=(w,id)=>roadSeat(w,id)?.seat
await playtest({world,port:5488,production:true,viewport:{width:1280,height:720}},async({open,read,restart})=>{
 const actors=[];for(let i=0;i<3;i++)actors.push(await open('road-swap-'+i,ids[i]));const [a,b,c]=actors
 for(const [i,p] of actors.entries())await enter(p,i===0?'Сесть за руль':i===1?'Сесть пассажиром':'место 3',i,roadIndex)
 await c.wait((_,w)=>roadCount(car(w))===3,'actual three seated peers')
 const original=roadSeats(car(c.world)),rev=car(c.world).revision
 // Two-way explicit proposal, decline, cancel. A third actual peer sees
 // the same seats but not either private request or feedback.
 await b.page.setViewportSize({width:800,height:600});await choose(b,'seat-swap-offer-2','actual-road-swap-proposal')
 await b.wait((_,w)=>w.seatSwap?.kind==='offer'&&w.seatSwap.from===b.id,'sender own actual proposal')
 await c.wait((_,w)=>w.seatSwap?.kind==='offer'&&w.seatSwap.to===c.id,'intended recipient exact proposal')
 const signal=c.world.seatSwap,observedTick=c.world.t;await a.wait((_,w)=>w.t>=observedTick&&!w.seatSwap,'third receives no private proposal')
 assert.deepEqual(roadSeats(car(c.world)),original);assert.equal(car(c.world).revision,rev)
 await c.page.setViewportSize({width:800,height:600});await choose(c,'seat-swap-decline','actual-road-swap-recipient')
 await b.wait((_,w)=>w.seatSwap?.kind==='result'&&/отклонён/.test(w.seatSwap.text),'private decline')
 assert.deepEqual(roadSeats(car(b.world)),original);await b.shot('actual-road-swap-declined')
 await choose(b,'seat-swap-offer-2');await c.wait((_,w)=>w.seatSwap?.kind==='offer'&&w.seatSwap.serial!==signal.serial,'new explicit request');await choose(b,'seat-swap-cancel');await c.wait((_,w)=>w.seatSwap?.kind==='result'&&/отменён/.test(w.seatSwap.text),'requester cancelled')
 // Truly move with pending offer, stop, and verify old consent never revives.
 await choose(b,'seat-swap-offer-2');await c.wait((_,w)=>w.seatSwap?.kind==='offer','pending before movement')
 const start={...car(a.world)};await a.page.bringToFront();await a.page.keyboard.down(route.key)
 try{await a.wait((_,w)=>distance(car(w),start)>.45&&Math.abs(car(w).speed)>1,'actual original driver movement');await c.wait((_,w)=>w.seatSwap?.kind==='result'&&/отменён/.test(w.seatSwap.text),'actual movement invalidates pending');await c.shot('actual-road-swap-motion-cancel')}finally{await a.page.keyboard.up(route.key)}
 await park(a,car);await c.wait((_,w)=>car(w).speed===0,'actual stopped peers')
 // Passenger-only consent keeps the same driver and real cabin.
 await choose(b,'seat-swap-offer-2');await c.wait((_,w)=>w.seatSwap?.kind==='offer'&&w.seatSwap.toSeat===2,'second recipient request');await choose(c,'seat-swap-accept','actual-road-swap-accept-passenger')
 await a.wait((_,w)=>roadSeats(car(w)).join('/')===[a.id,c.id,b.id,''].join('/'),'actual passenger exchange');assert.equal(roadCount(car(a.world)),3)
 // Driver transfer: no actual ownership change before consent, real native
 // startup ledger changes only upon the intended old driver's acceptance.
 await choose(c,'seat-swap-offer-0');await a.wait((_,w)=>w.seatSwap?.kind==='offer'&&w.seatSwap.to===a.id,'driver explicitly requested')
 assert.equal(car(a.world).driver,a.id);assert.equal(roadIndex(c.world,c.id),1)
 await a.wait(()=>read().roadVehicles.find(x=>x.id===v.id).driver===a.id,'durable unchanged old driver');const before=read().store.items[batteryId].charge
 await a.page.setViewportSize({width:1280,height:720});await choose(a,'seat-swap-accept','actual-road-swap-driver-confirm')
 await c.wait((_,w)=>car(w).driver===c.id&&roadIndex(w,a.id)===1&&roadIndex(w,b.id)===2,'genuine atomic driver transfer')
 await c.wait(()=>read().roadVehicles.find(x=>x.id===v.id).driver===c.id,'actual saved new driver');const after=read().store.items[batteryId].charge;assert.ok(before-after>=3.65&&before-after<=4.05,JSON.stringify({before,after}))
 assert.ok(!b.world.seatSwap||b.world.seatSwap.kind==='result');const stopped={...car(c.world)}
 await a.page.bringToFront();await a.page.keyboard.down(route.key);await a.page.waitForTimeout(280);await a.page.keyboard.up(route.key);assert.ok(distance(car(a.world),stopped)<.03)
 await c.page.setViewportSize({width:1280,height:720});await c.page.bringToFront();await c.page.keyboard.down(route.key);let moved
 try{await c.wait((_,w)=>distance(car(w),stopped)>.4&&Math.abs(car(w).speed)>1&&roadCount(car(w))===3,'real new driver moves actual same sedan');moved={...car(c.world)};await c.shot('actual-road-swap-new-driver')}finally{await c.page.keyboard.up(route.key)}
 await park(c,car);await b.wait((_,w)=>car(w).speed===0,'actual peer stopped');await choose(b,'seat-swap-offer-1');await a.wait((_,w)=>w.seatSwap?.kind==='offer'&&w.seatSwap.from===b.id,'pending before disconnect/restart')
 assert.deepEqual(read().store.roadWindows[v.id].mounted,mounted);assert.ok(!Object.hasOwn(read(),'seatSwap'))
 await Promise.all(actors.map(p=>p.page.goto('about:blank')));await restart();const re=await open('road-swap-restored',b.id);await re.wait((_,w)=>roadCount(car(w))===0&&!w.seatSwap,'restart no pending consent and all seats released')
 assert.deepEqual(read().store.roadWindows[v.id].mounted,mounted);assert.ok(verify(read().store))
 console.log('ROTLINE_ACTUAL_ROAD_SEAT_CONSENT '+JSON.stringify({actualPeers:3,vehicle:v.id,offerNoMutation:true,declineCancel:true,thirdPrivate:true,realMotionInvalidated:true,passengerSwap:[1,2],driverSwap:[0,1],driverDebit:[before,after],actualNewDrive:distance(moved,stopped),formerDriverNoDrive:true,actualRestartNoPending:true,compact:[800,600]}))
})
// Original campaign van: same actual physical controls and separately
// persisted native ignition; no claim its geometry is an OSM district.
const scene=buildScene('training'),vanWorld=district('training',scene),vanIds=[randomUUID(),randomUUID()]
for(const [i,id] of vanIds.entries()){vanWorld.players[id]=spawnHero(vanWorld,i?'medic':'mechanic',i);readyActor(vanWorld,id)}
vanWorld.fixed=true;vanWorld.store.items[vanWorld.store.equipment.auto_01].charge=80;vanWorld.store.van.fuel=5000;vanWorld.mobs=[]
const vf=brakeFixture(vanWorld,scene,vanIds[0]);Object.assign(vanWorld.players[vanIds[0]],vf.at(.72,1.55));Object.assign(vanWorld.players[vanIds[1]],vf.at(.72,-1.55))
assert.equal(vanDoorSeat(vanWorld,vanWorld.players[vanIds[0]]),0);assert.equal(vanDoorSeat(vanWorld,vanWorld.players[vanIds[1]]),1)
await playtest({world:vanWorld,port:5489,production:true},async({open,read})=>{
 const a=await open('van-swap-a',vanIds[0]),b=await open('van-swap-b',vanIds[1]),body=w=>w.sites[1]
 await enter(b,'Сесть пассажиром',1,vanSeat);await enter(a,'Сесть за руль',0,vanSeat)
 await b.wait((_,w)=>vanCount(w)===2,'two original actual van seats')
 await choose(b,'seat-swap-offer-0');await a.wait((_,w)=>w.seatSwap?.kind==='offer'&&w.seatSwap.vehicle==='van','original van real proposal');await a.wait(()=>read().driver===a.id,'old real driver persisted')
 const charge=()=>{const s=read().store;return s.items[s.equipment.auto_01].charge},before=charge()
 await choose(a,'seat-swap-accept','actual-original-van-seat-swap');await b.wait((_,w)=>w.driver===b.id&&vanSeat(w,a.id)===1,'same original van atomic new driver')
 await b.wait(()=>read().driver===b.id,'original driver saved');const after=charge();assert.ok(before-after>=3.65&&before-after<=4.05,JSON.stringify({before,after}))
 const start={...body(b.world)};await b.page.bringToFront();await b.page.keyboard.down('d')
 let moved;try{await b.wait((_,w)=>distance(body(w),start)>.4&&vanCount(w)===2,'actual original van new driver moves');moved={...body(b.world)};await b.shot('actual-original-van-new-driver')}finally{await b.page.keyboard.up('d')}
 await park(b,body);assert.ok(verify(read().store));console.log('ROTLINE_ACTUAL_VAN_SEAT_CONSENT '+JSON.stringify({actualPeers:2,driverDebit:[before,after],actualNewDrive:distance(moved,start),sameOriginalVan:true}))
})
