import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {readyActor} from '../inventory/state.ts'
import {grant,updateCarry} from '../inventory/actors.ts'
import {verify} from '../inventory/ledger.ts'
import {traversable,change} from '../worldgen/scene.ts'
import {inShape,orientedBox} from '../worldgen/shape.ts'
import {vanPumpReason} from '../inventory/fuel-station.ts'
import {playtest} from './playtest.mjs'
const region='osm-47.141,9.521~map',scene=buildScene(region),world=district(region,scene),ids=[randomUUID(),randomUUID()]
const station=scene.map.fuelStations[0];assert.ok(station&&scene.map.fuelStations.length===3)
for(const [i,id] of ids.entries()){world.players[id]=spawnHero(world,i?'medic':'mechanic',i);readyActor(world,id)}
const can=grant(world,ids[0],'garage_07'),s=world.store
world.mobs=[];world.fixed=true;world.store.items[world.store.equipment.auto_01].charge=80;world.store.van.fuel=10000;change(world,station.id,{fuel:{petrol:8000}})
Object.assign(world.sites[1],station.park,{speed:0,level:0})
const body=orientedBox(station.park,{x:Math.cos(station.park.yaw),y:Math.sin(station.park.yaw)},2.4,1.04)
const pool=[];for(let i=0;i<16;i++){const q={x:station.x+Math.cos(i*Math.PI/8)*1.06,y:station.y+Math.sin(i*Math.PI/8)*1.06,level:0};if(!inShape(q,body)&&traversable(scene,world,q,q,'walk')&&traversable(scene,world,q,station,'hand')&&traversable(scene,world,q,station.park,'hand'))pool.push(q)}
assert.ok(pool.length>=2);Object.assign(world.players[ids[0]],pool[0]);Object.assign(world.players[ids[1]],pool.at(-1));updateCarry(world);assert.equal(vanPumpReason(world,ids[1],station),'')
await playtest({world,port:5317,production:true},async({open,read,restart})=>{
 const a=await open('station-cans',ids[0]),b=await open('station-van',ids[1]);await a.page.bringToFront()
 await a.page.locator('#use').filter({hasText:'Осмотреть колонку'}).waitFor();await a.shot('vaduz-station-world')
 await a.page.keyboard.press('i');await a.page.locator('#kitList .line').first().waitFor();await a.page.locator('[data-rail="0"]').click();await a.page.locator('#kit [data-id="'+can.id+'"]').click()
 const fill=a.page.locator('#kitDetail button').filter({hasText:'АЗС · набрать бензин'});await fill.waitFor();await a.shot('vaduz-station-canister')
 const t=a.receipts.length;await fill.click();await a.wait(()=>a.receipts.length>t&&read().store.items[can.id].fluid?.ml===5000,'same physical canister 5 L');assert.equal(a.receipts.at(-1).code,'OK')
 await b.wait((p,w)=>w.geo.changes[station.id].fuel.petrol===3000,'shared remaining 3 L');await a.page.keyboard.press('Escape')
 await b.page.bringToFront();await b.page.locator('#use').filter({hasText:'Осмотреть колонку'}).waitFor();await b.hold()
 const refuel=b.page.locator('#actions button').filter({hasText:'Заправить фургон'});await refuel.waitFor();await b.shot('vaduz-station-refuel-menu');await refuel.click()
 await b.wait((p,w)=>w.vehicleStatus?.fuelMl===13000&&w.geo.changes[station.id].fuel.petrol===0,'exact last 3 L to parked van',12000)
 await a.wait((p,w)=>w.geo.changes[station.id].fuel.petrol===0&&w.vehicleStatus?.fuelMl===13000,'partner sees finite depletion')
 await b.shot('vaduz-station-empty')
 assert.equal(read().store.items[can.id].fluid.ml,5000);assert.ok(verify(read().store))
 await Promise.all([a.page,b.page].map(p=>p.goto('about:blank')));await restart()
 const restored=await open('station-restart',ids[0]);await restored.wait((p,w)=>w.geo.changes[station.id].fuel.petrol===0&&w.vehicleStatus?.fuelMl===13000,'restart keeps depleted station')
 const final=read();assert.equal(final.store.items[can.id].fluid.ml,5000);assert.equal(final.store.van.fuel,13000)
 console.log('Actual Chromium at actual Vaduz amenity location with modeled pump: 8 L shared → 5 L physical canister + 3 L parked van, second player sees stock in real time, depleted after restart.')
})
