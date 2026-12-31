import test from 'node:test'
import assert from 'node:assert/strict'
import {district,spawnHero,action,interaction,tick,type Input} from '../sim.ts'
import {restore} from '../persistence.ts'
import {readyActor} from '../inventory/state.ts'
import {carObstruction,traversable,createScene} from '../worldgen/scene.ts'
import {roadDoorPoint,roadParkingTarget} from '../worldgen/road-control.ts'
import {hullOverlap,roadVehicleNumber,sedanBounds,roadBounds,roadPrototype,roadCount} from '../worldgen/road-vehicle-state.ts'
import {vanPhysics} from '../worldgen/van-dynamics.ts'
import {distance2} from '../worldgen/shape.ts'
import {buildScene} from '../worldgen/loader.ts'
import {commonFrame} from '../inventory/public.ts'
import {verify} from '../inventory/ledger.ts'
import {prepareFleet,naturalFleet,distance} from './road-density-fixture.ts'

test('seeded natural road population is distinct, safe and meaningful on a real mapped city and the smaller training district; no saved-world injection',()=>{
 const {scene,world:w}=naturalFleet(),second=district(scene.map.header.id,scene),cars=w.roadVehicles!
 assert.equal(scene.map.header.kind,'osm');assert.deepEqual(cars,second.roadVehicles);const reordered=createScene({...scene.map,roads:[...scene.map.roads].reverse()},undefined,scene.interiorVersion);assert.deepEqual(district(scene.map.header.id,reordered).roadVehicles,cars);assert.ok(cars.length>=3&&cars.length<=roadParkingTarget(scene));assert.ok(new Set(cars.map(v=>v.fuelMl)).size>1&&new Set(cars.map(v=>v.condition)).size>1)
 for(const [i,v] of cars.entries()){
  assert.equal(roadVehicleNumber(v),String(i+1).padStart(2,'0'));assert.equal(carObstruction(scene,v,{x:Math.cos(v.yaw),y:Math.sin(v.yaw)},roadBounds(v).halfLength,roadBounds(v).halfWidth),undefined)
  assert.ok(scene.map.roads.some(r=>r.vehicle&&!r.level&&!r.bridge&&!r.link&&!r.tunnel&&distance2(v,r.a,r.b)<(r.width/2)**2))
  for(const seat of roadPrototype(v.kind).seats.keys())assert.ok(traversable(scene,w,v,roadDoorPoint(v,seat),'walk'))
  assert.ok(!hullOverlap(v,roadBounds(v),w.sites[1],vanPhysics));for(const q of cars.slice(0,i))assert.ok(distance(q,v)>=22&&!hullOverlap(q,roadBounds(q),v,roadBounds(v)))
 }
 const training=buildScene('training'),small=district('training',training)
 assert.ok(small.roadVehicles!.length>=2&&small.roadVehicles!.length<cars.length);assert.ok(small.roadVehicles!.length<=roadParkingTarget(training))
 const legacy=JSON.parse(JSON.stringify(w));legacy.roadVehicles=[legacy.roadVehicles[0]];assert.deepEqual(restore(legacy,w.region,scene).roadVehicles,legacy.roadVehicles)
 const corrupt=JSON.parse(JSON.stringify(w));Object.assign(corrupt.roadVehicles[1],{x:cars[0].x,y:cars[0].y,yaw:cars[0].yaw});assert.throws(()=>restore(corrupt,w.region,scene),/Перекрываются сохранённые автомобили/)
 console.log('Natural seeded parked cars: actual OSM '+cars.length+' / target '+roadParkingTarget(scene)+', training '+small.roadVehicles!.length+' / target '+roadParkingTarget(training)+'. Unique stable IDs, real lane/side/spacing and old saved one-car world preserved.')
})
test('representative twelve physical cars all obtain separate real driver seats, move together using one fixed step, independently burn fuel and survive restore',()=>{
 const scene=buildScene('training'),w=district('training',scene),ids=Array.from({length:12},(_,i)=>'fleet-'+i)
 w.mobs=[];for(const [i,id] of ids.entries()){w.players[id]=spawnHero(w,i%2?'medic':'mechanic',i);readyActor(w,id)}
 const slots=prepareFleet(w,scene,ids),inputs=new Map<string,Input>()
 for(const slot of slots){const a=interaction(w,slot.id)!;assert.ok(a&&!a.reason);assert.notEqual(action(w,slot.id,'KeyE',{x:0,y:0},false,undefined,Math.random,undefined,a.context),false);inputs.set(slot.id,{...slot.input,run:false,slow:false})}
 assert.equal(w.driver,ids[0]);assert.deepEqual(w.roadVehicles!.map(v=>v.driver),ids.slice(1));assert.equal(new Set(w.roadVehicles!.map(v=>v.driver)).size,11)
 let simultaneous=0
 for(let n=0;n<20;n++){tick(w,inputs);simultaneous=Math.max(simultaneous,Number(Math.abs(w.sites[1].speed??0)>1)+w.roadVehicles!.filter(v=>Math.abs(v.speed)>1).length)}
 assert.equal(simultaneous,12,'all twelve actual vehicle bodies move in the same fixed-step simulation')
 for(const slot of slots){const v=slot.vehicle==='van'?w.sites[1]:w.roadVehicles!.find(v=>v.id===slot.vehicle)!;assert.ok(distance(v,slot.initial)>1);const fuel=slot.vehicle==='van'?w.store!.van.fuel:w.roadVehicles!.find(v=>v.id===slot.vehicle)!.fuelMl;assert.ok(fuel<slot.fuel,'each own tank consumed driving fuel')}
 for(const [i,v] of w.roadVehicles!.entries()){assert.ok(!hullOverlap(v,roadBounds(v),w.sites[1],vanPhysics));for(const q of w.roadVehicles!.slice(0,i))assert.ok(!hullOverlap(v,roadBounds(v),q,roadBounds(q)))}
 const data=JSON.parse(JSON.stringify(w)),frame=JSON.parse(commonFrame(w)+'}');assert.equal(frame.roadVehicles.length,11);assert.equal(frame.roadVehicles.some((v:object)=>Object.hasOwn(v,'fuelRemainder')),false)
 const loaded=restore(data,'training',scene);assert.equal(loaded.roadVehicles!.length,11);assert.equal(loaded.driver,'');assert.equal(loaded.roadVehicles!.some(v=>roadCount(v)||v.speed),false);assert.deepEqual(loaded.roadVehicles!.map(v=>[v.id,v.x,v.y,v.fuelMl,v.condition]),w.roadVehicles!.map(v=>[v.id,v.x,v.y,v.fuelMl,v.condition]));assert.ok(verify(loaded.store!))
 console.log('Actual twelve physical vehicle instances (11 seeded sedan placements plus mission van) each boarded by distinct actor, all 12 moving in one fixed 20Hz step, correct independent tanks/pose/condition and save. This is a focused physical scenario, not a server capacity claim.')
})
