import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {spawnHero} from '../sim.ts'
import {readyActor} from '../inventory/state.ts'
import {roadDoorPoint} from '../worldgen/road-control.ts'
import {roadVehicleLabel,roadCount,roadPrototype} from '../worldgen/road-vehicle-state.ts'
import {verify} from '../inventory/ledger.ts'
import {naturalFleet,probeDirection,distance} from '../tests/road-density-fixture.ts'
import {playtest} from './playtest.mjs'
// Actual bundled OSM Vaduz. All road cars are native naturally seeded poses,
// and each driver starts by the correct real door, never in the cabin.
const {scene,world}=naturalFleet();world.mobs=[]
const chosen=['hatchback','coupe','pickup'].map(kind=>{const rows=world.roadVehicles.filter(v=>v.kind===kind).flatMap(v=>{const input=probeDirection(world,scene,v,v,true);return input?[{v,input,id:randomUUID(),initial:{x:v.x,y:v.y},fuel:v.fuelMl}]:[]});assert.ok(rows.length,kind+' naturally parked with valid actual keyboard route');return rows[0]})
const hatch=chosen[0].v,riderId=randomUUID()
for(const [i,o] of chosen.entries()){const p=world.players[o.id]=spawnHero(world,i%2?'medic':'mechanic',i);Object.assign(p,roadDoorPoint(o.v,0));readyActor(world,o.id)}
const rider=world.players[riderId]=spawnHero(world,'medic',4);Object.assign(rider,roadDoorPoint(hatch,2));readyActor(world,riderId)
const shape=v=>({kind:v.kind,id:v.id,x:v.x,y:v.y,fuelMl:v.fuelMl,condition:v.condition}),initialFleet=world.roadVehicles.map(shape),selected=new Set(chosen.map(o=>o.v.id))
await playtest({world,port:5372,production:true},async({open,read,restart})=>{
 const views=[]
 for(const [i,o] of chosen.entries()){
  const a=await open('roster-driver-'+o.v.kind,o.id);views.push(a);await a.page.bringToFront()
  await a.page.locator('#use').filter({hasText:'Сесть за руль · '+roadVehicleLabel(o.v).toLocaleLowerCase('ru')}).waitFor()
  for(let n=0;n<5;n++){await a.page.mouse.wheel(0,-100);await a.page.waitForTimeout(20)}
  await a.shot('roster-'+o.v.kind+'-parked');await a.page.keyboard.press('e');await a.wait((p,w)=>w.roadVehicles.find(v=>v.id===o.v.id)?.driver===o.id,'own actual car')
 }
 const p=await open('roster-hatch-rear',riderId);await p.page.bringToFront();await p.page.locator('#use').filter({hasText:'Сесть пассажиром · '+roadVehicleLabel(hatch).toLocaleLowerCase('ru')}).waitFor()
 for(let n=0;n<5;n++){await p.page.mouse.wheel(0,-100);await p.page.waitForTimeout(20)}
 await p.page.keyboard.press('e');await p.wait((_,w)=>w.roadVehicles.find(v=>v.id===hatch.id)?.rearPassengers?.[0]===riderId,'native rear-left real seat')
 const driving=w=>chosen.every(o=>w.roadVehicles.find(v=>v.id===o.v.id)?.driver===o.id)&&w.roadVehicles.find(v=>v.id===hatch.id)?.rearPassengers?.[0]===riderId
 await Promise.all([...views,p].map(v=>v.wait((_,w)=>driving(w),'three independent driver identities and hatch rear passenger')))
 await p.shot('roster-hatchback-cabin-rear')
 await Promise.all(views.map((v,i)=>v.page.keyboard.down(chosen[i].input.key)))
 const moving=w=>chosen.every(o=>{const v=w.roadVehicles.find(v=>v.id===o.v.id);return Math.abs(v.speed)>1.5&&distance(v,o.initial)>1})&&distance(w.players[riderId],w.roadVehicles.find(v=>v.id===hatch.id))<.05
 await views[0].wait((_,w)=>moving(w),'hatch/coupe/pickup drive in one actual world frame, rear passenger follows hatch',15000)
 await Promise.all([...views,p].map(v=>v.wait((_,w)=>moving(w),'peer sees actual moving independent models')))
 await Promise.all(views.map((v,i)=>v.shot('roster-'+chosen[i].v.kind+'-moving')))
 await Promise.all(views.map((v,i)=>v.page.keyboard.up(chosen[i].input.key)))
 await views[0].wait((_,w)=>chosen.every(o=>Math.abs(w.roadVehicles.find(v=>v.id===o.v.id).speed)<.05),'all three independently parked')
 const parked=views[0].world.roadVehicles.map(shape)
 for(const old of initialFleet.filter(v=>!selected.has(v.id)))assert.deepEqual(parked.find(v=>v.id===old.id),old,'unoccupied parked vehicle untouched')
 for(const o of chosen)assert.ok(parked.find(v=>v.id===o.v.id).fuelMl<o.fuel)
 await Promise.all([...views,p].map(v=>v.page.goto('about:blank')));await restart()
 const c=await open('roster-restored',chosen[1].id);await c.wait((_,w)=>w.roadVehicles.length===initialFleet.length&&w.roadVehicles.every(v=>!roadCount(v)&&!v.speed),'real restart keeps all model IDs and empties every seat')
 assert.deepEqual(read().roadVehicles.map(shape),parked);assert.ok(verify(read().store))
 for(let n=0;n<5;n++){await c.page.mouse.wheel(0,-100);await c.page.waitForTimeout(20)}await c.shot('roster-restored-coupe')
 console.log('Actual OSM Vaduz first native roster '+chosen.map(o=>o.v.kind+':'+roadPrototype(o.v.kind).tank/1000+'L').join(', ')+'; three actual independent E/keyboard drivers and hatch rear seat, parked IDs/poses/tanks/condition restored, original other cars untouched. Four different road bodies + original van, cargo not implemented yet.')
})
