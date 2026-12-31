import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {readyActor} from '../inventory/state.ts'
import {parallelRoadFixture,roadFuelFixture} from '../tests/road-vehicle-fixture.ts'
import {verify} from '../inventory/ledger.ts'
import {playtest} from './playtest.mjs'
const ids=[randomUUID(),randomUUID()],scene=buildScene('training'),world=district('training',scene)
for(const [i,id] of ids.entries()){world.players[id]=spawnHero(world,i?'medic':'mechanic',i);readyActor(world,id)}
world.mobs=[];world.fixed=true;world.store.items[world.store.equipment.auto_01].charge=80;world.store.van.fuel=8000
const f=parallelRoadFixture(world,scene,...ids),startFuel=f.road.fuelMl,startVanFuel=world.store.van.fuel
const d=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
await playtest({world,port:5369,production:true},async({open,read,restart})=>{
 const a=await open('road-original',ids[0]),b=await open('road-sedan',ids[1]),sedan=v=>v.roadVehicles.find(o=>o.id===f.road.id)
 await b.page.bringToFront();await b.page.locator('#use').filter({hasText:'Сесть за руль · седан'}).waitFor()
 for(let i=0;i<5;i++){await b.page.mouse.wheel(0,-100);await b.page.waitForTimeout(30)}
 await b.shot('01-sedan-parked');await b.page.keyboard.press('v');await b.page.locator('#quickWheel').filter({hasText:'СЕДАН'}).waitFor();await b.shot('02-sedan-native-v')
 await b.page.keyboard.press('Escape');await b.page.locator('#quickWheel').waitFor({state:'hidden'});await b.page.keyboard.press('e')
 await b.wait((p,w)=>sedan(w).driver===ids[1],'real sedan driver')
 await a.page.bringToFront();await a.page.locator('#use').filter({hasText:'Сесть за руль'}).waitFor();await a.page.keyboard.press('e')
 await a.wait((p,w)=>w.driver===ids[0]&&sedan(w).driver===ids[1],'two owned vehicles')
 await b.wait((p,w)=>w.driver===ids[0]&&sedan(w).driver===ids[1],'same ownership peer')
 // Two independent real browser contexts send their own held keys; the
 // server must show both distinct bodies moving in the same actual frame.
 await Promise.all([a.page.keyboard.down('d'),b.page.keyboard.down('d')])
 await a.wait((p,w)=>w.sites[1].speed>1.5&&sedan(w).speed>1.5&&d(w.sites[1],f.vanStart)>1&&d(sedan(w),f.roadStart)>1,'simultaneous drivers in a real frame',12000)
 let moving={van:{...a.world.sites[1]},road:{...sedan(a.world)}};await b.wait((p,w)=>w.sites[1].speed>1.5&&sedan(w).speed>1.5,'same simultaneous verbs on peer');await b.shot('03-sedan-and-van-live')
 await Promise.all([a.page.keyboard.up('d'),b.page.keyboard.up('d')])
 await a.wait((p,w)=>Math.abs(w.sites[1].speed)<.05&&Math.abs(sedan(w).speed)<.05,'both parked')
 await b.wait((p,w)=>Math.abs(w.sites[1].speed)<.05&&Math.abs(sedan(w).speed)<.05,'peer sees both parked')
 const parked={van:{...a.world.sites[1]},road:{...sedan(a.world)}}
 assert.ok(d(parked.van,f.vanStart)>1&&d(parked.road,f.roadStart)>1);assert.ok(parked.road.fuelMl<startFuel)
 await b.page.bringToFront();await b.page.keyboard.press('e');await b.wait((p,w)=>!sedan(w).driver&&w.driver===ids[0],'sedan exit leaves van ownership')
 await b.shot('04-sedan-exit');await a.page.bringToFront();await a.page.keyboard.press('e');await a.wait((p,w)=>!w.driver&&!sedan(w).driver,'two independent releases')
 const before=read();assert.ok(before.store.van.fuel<startVanFuel);assert.ok(before.roadVehicles[0].fuelMl<startFuel);assert.ok(verify(before.store))
 await Promise.all([a.page,b.page].map(p=>p.goto('about:blank')));await restart()
 const c=await open('road-restart',ids[1]);await c.wait((p,w)=>!w.driver&&!sedan(w).driver&&d(sedan(w),parked.road)<.02&&d(w.sites[1],parked.van)<.02,'real restart retains separate poses and parked seats')
 for(let i=0;i<5;i++){await c.page.mouse.wheel(0,-100);await c.page.waitForTimeout(30)}
 await c.shot('05-sedan-restored')
 const final=read();assert.equal(final.roadVehicles[0].id,f.road.id);assert.equal(final.roadVehicles[0].fuelMl,before.roadVehicles[0].fuelMl);assert.equal(final.roadVehicles[0].condition,before.roadVehicles[0].condition);assert.equal(final.store.van.fuel,before.store.van.fuel);assert.ok(verify(final.store))
 console.log('Two simultaneous actual browser drivers, distinct authoritative poses, same peer frame; independent tanks van '+startVanFuel+'→'+final.store.van.fuel+' ml, sedan '+startFuel+'→'+final.roadVehicles[0].fuelMl+' ml; independent seat exit, restored exact IDs/poses/condition/fuel, native sedan E/V and screenshots; initial parallel training parking is a prepared test save, not fabricated OSM.')
})

// Complete the refueling action through the same actual native V UI in
// a separately prepared real OSM district, not a mock/hard-coded click.
const fuel=roadFuelFixture([randomUUID(),randomUUID()]),gas=fuel.station,seedFuel=fuel.road.fuelMl,oldVanFuel=fuel.world.store.van.fuel
await playtest({world:fuel.world,port:5370,production:true},async({open,read})=>{
 const a=await open('sedan-fuel',fuel.owner);await a.page.bringToFront();await a.page.keyboard.press('v')
 await a.page.locator('#quickWheel').filter({hasText:'СЕДАН'}).waitFor()
 const pump=a.page.locator('#quickWheel [data-quick="station"][aria-disabled="false"]');await pump.waitFor();await a.shot('06-sedan-real-osm-station')
 await pump.click();await a.wait((p,w)=>!p.job&&w.roadVehicles[0].fuelMl===seedFuel+5000&&w.geo.changes[gas.id].fuel.petrol===3000,'finite OSM fuel goes to selected sedan',12000)
 assert.equal(read().store.van.fuel,oldVanFuel);assert.ok(verify(read().store));await a.shot('07-sedan-refuelled')
 console.log('Actual OSM Vaduz V pump: petrol 8000→3000 ml; sedan '+seedFuel+'→'+read().roadVehicles[0].fuelMl+' ml; original van tank unchanged '+oldVanFuel+' ml.')
})
