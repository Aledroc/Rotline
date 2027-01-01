import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {spawnHero} from '../sim.ts'
import {readyActor} from '../inventory/state.ts'
import {roadDoorPoint} from '../worldgen/road-control.ts'
import {roadVehicleNumber,roadVehicleLabel,roadCount} from '../worldgen/road-vehicle-state.ts'
import {verify} from '../inventory/ledger.ts'
import {naturalFleet,probeDirection,distance} from '../tests/road-density-fixture.ts'
import {playtest} from './playtest.mjs'
// Actual bundled OSM Vaduz. All road cars are left at natural generated
// positions. Three saved actors start at real side doors, not inside cabins.
const {scene,world}=naturalFleet();world.mobs=[]
const chosen=world.roadVehicles.flatMap(v=>{const input=probeDirection(world,scene,v,v,true);return input?[{v,input,id:randomUUID(),initial:{x:v.x,y:v.y},fuel:v.fuelMl}]:[]}).slice(0,3)
assert.equal(chosen.length,3,'three naturally parked vehicles with real routes')
for(const [i,o] of chosen.entries()){const p=world.players[o.id]=spawnHero(world,i%2?'medic':'mechanic',i);Object.assign(p,roadDoorPoint(o.v,0));readyActor(world,o.id)}
const initialFleet=world.roadVehicles.map(v=>({id:v.id,x:v.x,y:v.y,fuelMl:v.fuelMl,condition:v.condition})),selected=new Set(chosen.map(o=>o.v.id))
await playtest({world,port:5371,production:true},async({open,read,restart})=>{
 const views=[]
 for(const [i,o] of chosen.entries()){
  const a=await open('fleet-'+i,o.id);views.push(a);await a.page.bringToFront()
  await a.page.locator('#use').filter({hasText:'Сесть за руль · '+roadVehicleLabel(o.v).toLocaleLowerCase('ru')}).waitFor()
  for(let n=0;n<5;n++){await a.page.mouse.wheel(0,-100);await a.page.waitForTimeout(20)}
  await a.shot('fleet-natural-'+roadVehicleNumber(o.v));await a.page.keyboard.press('e');await a.wait((p,w)=>w.roadVehicles.find(v=>v.id===o.v.id)?.driver===o.id,'own actual car')
 }
 const driving=w=>chosen.every(o=>w.roadVehicles.find(v=>v.id===o.v.id)?.driver===o.id)
 await Promise.all(views.map(v=>v.wait((_,w)=>driving(w),'three independent driver identities')))
 await Promise.all(views.map((v,i)=>v.page.keyboard.down(chosen[i].input.key)))
 const moving=w=>chosen.every(o=>{const v=w.roadVehicles.find(v=>v.id===o.v.id);return Math.abs(v.speed)>1.5&&distance(v,o.initial)>1})
 await views[0].wait((_,w)=>moving(w),'all three natural road cars move together in one actual world frame',15000)
 await Promise.all(views.map(v=>v.wait((_,w)=>moving(w),'peer sees actual moving fleet')));await Promise.all(views.map((v,i)=>v.shot('fleet-moving-'+roadVehicleNumber(chosen[i].v))))
 await Promise.all(views.map((v,i)=>v.page.keyboard.up(chosen[i].input.key)))
 await views[0].wait((_,w)=>chosen.every(o=>Math.abs(w.roadVehicles.find(v=>v.id===o.v.id).speed)<.05),'all three independently parked')
 // Stopped but occupied engines still have the real idle fuel debit.
 // Exit each vehicle using the actual accessible primary action before
 // capturing the exact durable snapshot for restart; no fuel tolerance.
 for(const [i,o] of chosen.entries()){
  const a=views[i];await a.page.bringToFront();await a.page.locator('#use').filter({hasText:'Выйти'}).waitFor()
  await a.page.keyboard.press('e');await a.wait((_,state)=>!roadCount(state.roadVehicles.find(v=>v.id===o.v.id)),'native exit leaves '+o.v.id+' empty')
 }
 const allEmpty=state=>state.roadVehicles.every(v=>!roadCount(v)&&v.speed===0)
 await views[0].wait((_,state)=>allEmpty(state)&&allEmpty(read()),'all real drivers exited and durable parked state committed')
 const projection=state=>state.roadVehicles.map(v=>({id:v.id,x:v.x,y:v.y,fuelMl:v.fuelMl,condition:v.condition}))
 const parked=projection(read());assert.deepEqual(projection(views[0].world),parked,'native empty fleet matches durable snapshot exactly')
 for(const old of initialFleet.filter(v=>!selected.has(v.id)))assert.deepEqual(parked.find(v=>v.id===old.id),old,'unoccupied parked car remains untouched')
 for(const o of chosen)assert.ok(parked.find(v=>v.id===o.v.id).fuelMl<o.fuel)
 await Promise.all(views.map(v=>v.page.goto('about:blank')));await restart()
 const c=await open('fleet-restored',chosen[1].id);await c.wait((p,w)=>w.roadVehicles.length===initialFleet.length&&w.roadVehicles.every(v=>!roadCount(v)&&!v.speed),'real restart keeps all cars empty')
 const final=read().roadVehicles.map(v=>({id:v.id,x:v.x,y:v.y,fuelMl:v.fuelMl,condition:v.condition}));assert.deepEqual(final,parked);assert.ok(verify(read().store))
 for(let n=0;n<5;n++){await c.page.mouse.wheel(0,-100);await c.page.waitForTimeout(20)}await c.shot('fleet-natural-restored')
 console.log('Actual OSM Vaduz native '+initialFleet.length+' seeded road vehicles, three distinct physical E boarding and simultaneous keyboard drivers '+chosen.map(o=>o.v.id).join(',')+', every other car exact untouched, restart retained all IDs/positions/tanks/condition. This is naturally generated density, not a 12-car server performance result.')
})
