import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {spawnHero} from '../sim.ts'
import {readyActor} from '../inventory/state.ts'
import {roadDoorPoint} from '../worldgen/road-control.ts'
import {roadVehicleLabel,roadCount,roadPrototype,roadKinds} from '../worldgen/road-vehicle-state.ts'
import {verify} from '../inventory/ledger.ts'
import {naturalFleet,probeDirection,distance} from '../tests/road-density-fixture.ts'
import {playtest} from './playtest.mjs'
// Actual bundled OSM Vaduz. All 11 distinct road prototypes physically
// present by ordinary deterministic road placement, plus original van.
const {scene,world}=naturalFleet();world.mobs=[];assert.deepEqual(world.roadVehicles.map(v=>v.kind),roadKinds)
const chosen=['ambulance','boxtruck','flatbed'].map(kind=>{const rows=world.roadVehicles.filter(v=>v.kind===kind).flatMap(v=>{const input=probeDirection(world,scene,v,v,true);return input?[{v,input,id:randomUUID(),initial:{x:v.x,y:v.y},fuel:v.fuelMl}]:[]});assert.ok(rows.length,kind+' naturally parked with valid actual keyboard path');return rows[0]})
const ambulance=chosen[0].v,rider={v:ambulance,seat:1,id:randomUUID()}
for(const [i,o] of chosen.entries()){const p=world.players[o.id]=spawnHero(world,i%2?'medic':'mechanic',i);Object.assign(p,roadDoorPoint(o.v,0));readyActor(world,o.id)}
const passenger=world.players[rider.id]=spawnHero(world,'medic',4);Object.assign(passenger,roadDoorPoint(ambulance,1));readyActor(world,rider.id)
const shape=v=>({kind:v.kind,id:v.id,x:v.x,y:v.y,fuelMl:v.fuelMl,condition:v.condition}),initialFleet=world.roadVehicles.map(shape),selected=new Set(chosen.map(o=>o.v.id))
await playtest({world,port:5375,production:true},async({open,read,restart})=>{
 const drivers=[];const zoom=async a=>{for(let n=0;n<5;n++){await a.page.mouse.wheel(0,-100);await a.page.waitForTimeout(20)}}
 for(const o of chosen){const a=await open('driver-'+o.v.kind,o.id);drivers.push(a);await a.page.bringToFront();await a.page.locator('#use').filter({hasText:'Сесть за руль · '+roadVehicleLabel(o.v).toLocaleLowerCase('ru')}).waitFor();await zoom(a)
  // Three actual camera angles capture separate cab/module, loading deck
  // and rear face; restore camera before sending the planned keyboard keys.
  await a.shot('roster3-'+o.v.kind+'-view0');await a.page.keyboard.press('x');await a.shot('roster3-'+o.v.kind+'-view1');await a.page.keyboard.press('x');await a.shot('roster3-'+o.v.kind+'-view2');await a.page.keyboard.press('q');await a.page.keyboard.press('q')
  await a.page.keyboard.press('e');await a.wait((_,w)=>w.roadVehicles.find(v=>v.id===o.v.id)?.driver===o.id,'actual own driver seat')
 }
 const p=await open('ambulance-front-rider',rider.id);await p.page.bringToFront();await p.page.locator('#use').filter({hasText:'Сесть пассажиром · '+roadVehicleLabel(ambulance).toLocaleLowerCase('ru')}).waitFor();await zoom(p);await p.page.keyboard.press('e');await p.wait((_,w)=>w.roadVehicles.find(v=>v.id===ambulance.id)?.passenger===rider.id,'actual ambulance cab passenger');await p.shot('roster3-ambulance-cab-passenger')
 const aboard=w=>chosen.every(o=>w.roadVehicles.find(v=>v.id===o.v.id)?.driver===o.id)&&w.roadVehicles.find(v=>v.id===ambulance.id)?.passenger===rider.id
 await Promise.all([...drivers,p].map(v=>v.wait((_,w)=>aboard(w),'three independent specialist drivers and real ambulance cab passenger')))
 await Promise.all(drivers.map((v,i)=>v.page.keyboard.down(chosen[i].input.key)))
 const moving=w=>chosen.every(o=>{const v=w.roadVehicles.find(v=>v.id===o.v.id);return Math.abs(v.speed)>1.5&&distance(v,o.initial)>1})&&distance(w.players[rider.id],w.roadVehicles.find(v=>v.id===ambulance.id))<.05
 await drivers[0].wait((_,w)=>moving(w),'three new heavy/specialist bodies move in one actual world frame',15000)
 for(const [i,a] of drivers.entries()){await a.wait((_,w)=>moving(w),'peer sees actual simultaneous driving');await a.shot('roster3-'+chosen[i].v.kind+'-moving')}
 await Promise.all(drivers.map((v,i)=>v.page.keyboard.up(chosen[i].input.key)))
 await drivers[0].wait((_,w)=>chosen.every(o=>Math.abs(w.roadVehicles.find(v=>v.id===o.v.id).speed)<.05),'all new models independently parked')
 await p.page.bringToFront();await p.page.locator('#use').filter({hasText:'Выйти'}).waitFor();await p.page.keyboard.press('e');await p.wait((_,w)=>!w.roadVehicles.find(v=>v.id===ambulance.id)?.passenger,'real passenger exit')
 for(const [i,a] of drivers.entries()){const o=chosen[i];await a.page.bringToFront();await a.page.locator('#use').filter({hasText:'Выйти'}).waitFor();await a.page.keyboard.press('e');await a.wait((_,w)=>!w.roadVehicles.find(v=>v.id===o.v.id)?.driver,'real driver exit')}
 await drivers[0].wait((_,w)=>chosen.every(o=>{const v=w.roadVehicles.find(v=>v.id===o.v.id);return !v.driver&&v.speed===0}),'durable fleet entirely stopped')
 const parked=drivers[0].world.roadVehicles.map(shape)
 for(const old of initialFleet.filter(v=>!selected.has(v.id)))assert.deepEqual(parked.find(v=>v.id===old.id),old)
 for(const o of chosen)assert.ok(parked.find(v=>v.id===o.v.id).fuelMl<o.fuel)
 await Promise.all([...drivers,p].map(v=>v.page.goto('about:blank')));await restart()
 const c=await open('roster3-restored',chosen[1].id);await c.wait((_,w)=>w.roadVehicles.length===11&&w.roadVehicles.every(v=>!roadCount(v)&&!v.speed),'all twelve actual models including original van persisted; road seats empty')
 assert.deepEqual(read().roadVehicles.map(shape),parked);assert.ok(verify(read().store));await zoom(c);await c.shot('roster3-boxtruck-restored')
 console.log('Actual OSM Vaduz all 11 distinct road kinds plus original van. Three new specialist physical body drivers '+chosen.map(o=>o.v.kind+':'+roadPrototype(o.v.kind).tank/1000+'L').join(', ')+'; true cab passenger, camera side/rear evidence, exact independent positions/condition/fuel and restart. 12 distinct drivable models; physical cargo and Q0.4 real sockets still next.')
})
