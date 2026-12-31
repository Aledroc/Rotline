import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {spawnHero} from '../sim.ts'
import {readyActor} from '../inventory/state.ts'
import {roadDoorPoint} from '../worldgen/road-control.ts'
import {roadVehicleLabel,roadCount,roadPrototype} from '../worldgen/road-vehicle-state.ts'
import {verify} from '../inventory/ledger.ts'
import {naturalFleet,probeDirection,distance} from '../tests/road-density-fixture.ts'
import {playtest} from './playtest.mjs'
// Actual bundled OSM Vaduz, not a synthetic road roster or art mockup.
const {scene,world}=naturalFleet();world.mobs=[]
const chosen=['wagon','suv','minivan','minibus'].map(kind=>{const rows=world.roadVehicles.filter(v=>v.kind===kind).flatMap(v=>{const input=probeDirection(world,scene,v,v,true);return input?[{v,input,id:randomUUID(),initial:{x:v.x,y:v.y},fuel:v.fuelMl}]:[]});assert.ok(rows.length,kind+' naturally parked with valid keyboard path');return rows[0]})
const mpv=chosen[2].v,bus=chosen[3].v,riders=[{v:mpv,seat:2,id:randomUUID()},{v:bus,seat:2,id:randomUUID()},{v:bus,seat:3,id:randomUUID()}]
for(const [i,o] of chosen.entries()){const p=world.players[o.id]=spawnHero(world,i%2?'medic':'mechanic',i);Object.assign(p,roadDoorPoint(o.v,0));readyActor(world,o.id)}
for(const [i,o] of riders.entries()){const p=world.players[o.id]=spawnHero(world,'medic',i+4);Object.assign(p,roadDoorPoint(o.v,o.seat));readyActor(world,o.id)}
const shape=v=>({kind:v.kind,id:v.id,x:v.x,y:v.y,fuelMl:v.fuelMl,condition:v.condition}),initialFleet=world.roadVehicles.map(shape),selected=new Set(chosen.map(o=>o.v.id))
await playtest({world,port:5374,production:true},async({open,read,restart})=>{
 const drivers=[],passengers=[]
 const zoom=async a=>{for(let n=0;n<5;n++){await a.page.mouse.wheel(0,-100);await a.page.waitForTimeout(20)}}
 for(const o of chosen){const a=await open('driver-'+o.v.kind,o.id);drivers.push(a);await a.page.bringToFront();await a.page.locator('#use').filter({hasText:'Сесть за руль · '+roadVehicleLabel(o.v).toLocaleLowerCase('ru')}).waitFor();await zoom(a);await a.shot('roster2-'+o.v.kind+'-parked');if(o.v.kind==='wagon'||o.v.kind==='suv'){await a.page.keyboard.press('x');await a.shot('roster2-'+o.v.kind+'-side');await a.page.keyboard.press('q')}await a.page.keyboard.press('e');await a.wait((_,w)=>w.roadVehicles.find(v=>v.id===o.v.id)?.driver===o.id,'actual own driver seat')}
 for(const o of riders){const a=await open('rear-'+o.v.kind+'-'+o.seat,o.id);passengers.push(a);await a.page.bringToFront();await a.page.locator('#use').filter({hasText:'Сесть пассажиром · '+roadVehicleLabel(o.v).toLocaleLowerCase('ru')+' · место '+(o.seat+1)}).waitFor();await zoom(a);await a.page.keyboard.press('e');await a.wait((_,w)=>w.roadVehicles.find(v=>v.id===o.v.id)?.rearPassengers?.[o.seat-2]===o.id,'actual shared door next free seat')}
 const aboard=w=>chosen.every(o=>w.roadVehicles.find(v=>v.id===o.v.id)?.driver===o.id)&&riders.every(o=>w.roadVehicles.find(v=>v.id===o.v.id)?.rearPassengers?.[o.seat-2]===o.id)
 await Promise.all([...drivers,...passengers].map(v=>v.wait((_,w)=>aboard(w),'four distinct independent drivers and three shared-door rear passengers')))
 // The two actual opposite views show glazing and seat position rather than
 // a misleading roof- or wall-rendered avatar. Rotate only passenger cameras.
 for(const i of [0,2]){const a=passengers[i],o=riders[i];await a.page.bringToFront();await a.shot('roster2-'+o.v.kind+'-rear-viewA');await a.page.keyboard.press('x');await a.page.keyboard.press('x');await a.shot('roster2-'+o.v.kind+'-rear-viewB')}
 await Promise.all(drivers.map((v,i)=>v.page.keyboard.down(chosen[i].input.key)))
 const moving=w=>chosen.every(o=>{const v=w.roadVehicles.find(v=>v.id===o.v.id);return Math.abs(v.speed)>1.5&&distance(v,o.initial)>1})&&riders.every(o=>distance(w.players[o.id],w.roadVehicles.find(v=>v.id===o.v.id))<.05)
 await drivers[0].wait((_,w)=>moving(w),'four new bodies move in one actual world frame; passengers follow own model',15000)
 for(const [i,a] of drivers.entries()){await a.wait((_,w)=>moving(w),'actual peer simultaneous movement');await a.shot('roster2-'+chosen[i].v.kind+'-moving')}
 await Promise.all(drivers.map((v,i)=>v.page.keyboard.up(chosen[i].input.key)))
 await drivers[0].wait((_,w)=>chosen.every(o=>Math.abs(w.roadVehicles.find(v=>v.id===o.v.id).speed)<.05),'all new models parked independently')
 const parked=drivers[0].world.roadVehicles.map(shape)
 for(const old of initialFleet.filter(v=>!selected.has(v.id)))assert.deepEqual(parked.find(v=>v.id===old.id),old)
 for(const o of chosen)assert.ok(parked.find(v=>v.id===o.v.id).fuelMl<o.fuel)
 // Two actors sharing one sliding door exit sequentially at real safe points.
 for(const i of [1,2]){const a=passengers[i],o=riders[i];await a.page.bringToFront();await a.page.locator('#use').filter({hasText:'Выйти'}).waitFor();await a.page.keyboard.press('e');await a.wait((_,w)=>!w.roadVehicles.find(v=>v.id===o.v.id)?.rearPassengers?.[o.seat-2],'shared passenger exits through real door');await a.shot('roster2-minibus-exit-'+o.seat)}
 // A parked driver still burns finite idle fuel. Release every driver via
 // the real E action before recording the durable, entirely stopped fleet.
 for(const [i,a] of drivers.entries()){const o=chosen[i];await a.page.bringToFront();await a.page.locator('#use').filter({hasText:'Выйти'}).waitFor();await a.page.keyboard.press('e');await a.wait((_,w)=>!w.roadVehicles.find(v=>v.id===o.v.id)?.driver,'real driver exit')}
 await drivers[0].wait((_,w)=>chosen.every(o=>{const v=w.roadVehicles.find(v=>v.id===o.v.id);return !v.driver&&v.speed===0}),'no driver idle fuel remains')
 const durable=drivers[0].world.roadVehicles.map(shape)
 for(const old of parked){const v=durable.find(v=>v.id===old.id);assert.deepEqual({...v,fuelMl:old.fuelMl},old,'no pose/condition change while parked');assert.ok(v.fuelMl<=old.fuelMl,'only legitimate idle fuel can have changed')}
 await Promise.all([...drivers,...passengers].map(v=>v.page.goto('about:blank')));await restart()
 const c=await open('roster2-restored',chosen[3].id);await c.wait((_,w)=>w.roadVehicles.length===initialFleet.length&&w.roadVehicles.every(v=>!roadCount(v)&&!v.speed),'all actual saved models/seat rows restored')
 assert.deepEqual(read().roadVehicles.map(shape),durable);assert.ok(verify(read().store));await zoom(c);await c.shot('roster2-minibus-restored')
 console.log('Actual OSM Vaduz four additional models '+chosen.map(o=>o.v.kind+':'+roadPrototype(o.v.kind).seats.length+' seats/'+roadPrototype(o.v.kind).tank/1000+'L').join(', ')+'; four native keyboard drivers + actual minivan/minibus rear passengers via shared entrance, two independent exits, exact persisted IDs/poses/tanks/condition. 9/12 physical body/seat/fuel models including original van, cargo not implemented yet.')
})
