import test from 'node:test'
import assert from 'node:assert/strict'
import {spawnHero,interaction,action,tick,type Input} from '../sim.ts'
import {restore} from '../persistence.ts'
import {readyActor} from '../inventory/state.ts'
import {roadDoorPoint,roadDoorCandidates} from '../worldgen/road-control.ts'
import {roadBounds,roadPrototype,roadKinds,roadSeats,roadSeatCount,roadCount,hullOverlap} from '../worldgen/road-vehicle-state.ts'
import {vanPhysics} from '../worldgen/van-dynamics.ts'
import {carObstruction,traversable,createScene} from '../worldgen/scene.ts'
import {naturalFleet,prepareFleet,distance} from './road-density-fixture.ts'
import {verify} from '../inventory/ledger.ts'
import {commonFrame} from '../inventory/public.ts'

test('all twelve genuinely distinct physical models, including three specialist bodies, drive together on actual OSM geography and retain exact independent saved state',()=>{
 const {world:w,scene}=naturalFleet();w.mobs=[];const vehicles=w.roadVehicles!
 assert.equal(roadKinds.length,11);assert.deepEqual(vehicles.map(v=>v.kind),roadKinds,'all eleven true road prototypes physically fit the actual Vaduz district')
 assert.equal(new Set(vehicles.map(v=>v.kind)).size,11);assert.equal(new Set(vehicles.map(v=>`${roadBounds(v).halfLength}/${roadBounds(v).halfWidth}/${roadBounds(v).height}`)).size,11,'every road model has its own actual dimensions')
 for(const [i,v] of vehicles.entries()){const bounds=roadBounds(v);assert.equal(carObstruction(scene,v,{x:Math.cos(v.yaw),y:Math.sin(v.yaw)},bounds.halfLength,bounds.halfWidth),undefined);for(let n=0;n<roadSeatCount(v);n++){const p=roadDoorPoint(v,n);assert.ok(roadDoorCandidates(v,p).includes(n));assert.ok(traversable(scene,w,v,p,'walk'))}for(const q of vehicles.slice(0,i))assert.ok(!hullOverlap(v,bounds,q,roadBounds(q)));assert.ok(!hullOverlap(v,bounds,w.sites[1],vanPhysics))}
 assert.equal(roadPrototype('ambulance').tank,75000);assert.equal(roadPrototype('boxtruck').tank,105000);assert.equal(roadPrototype('flatbed').tank,100000)
 // The device-specific input/authority and actual OSM geometry are used for
 // all 12 operators. This is a focused physical coexistence proof, not Q0.4
 // real-socket 120-infected/rain/fire performance acceptance.
 const ids=Array.from({length:12},(_,i)=>'unique-car-'+i)
 for(const [i,id] of ids.entries()){w.players[id]=spawnHero(w,i%2?'medic':'mechanic',i);readyActor(w,id)}
 const slots=prepareFleet(w,scene,ids,roadKinds),inputs=new Map<string,Input>();assert.equal(w.roadVehicles!.length,11);assert.equal(new Set(w.roadVehicles!.map(v=>v.kind)).size,11)
 for(const slot of slots){const ticket=interaction(w,slot.id)!;assert.ok(ticket&&!ticket.reason);assert.notEqual(action(w,slot.id,'KeyE',{x:0,y:0},false,undefined,Math.random,undefined,ticket.context),false);inputs.set(slot.id,{...slot.input,run:false,slow:false})}
 assert.equal(w.driver,ids[0]);assert.deepEqual(w.roadVehicles!.map(v=>v.driver),ids.slice(1));assert.equal(new Set(w.roadVehicles!.map(v=>v.driver)).size,11)
 let simultaneous=0
 for(let n=0;n<20;n++){tick(w,inputs);simultaneous=Math.max(simultaneous,Number(Math.abs(w.sites[1].speed??0)>1)+w.roadVehicles!.filter(v=>Math.abs(v.speed)>1).length)}
 assert.equal(simultaneous,12,'all twelve distinct real model hulls actually drive together')
 for(const slot of slots){const v=slot.vehicle==='van'?w.sites[1]:w.roadVehicles!.find(v=>v.id===slot.vehicle)!;assert.ok(distance(v,slot.initial)>1,slot.vehicle);const fuel=slot.vehicle==='van'?w.store!.van.fuel:w.roadVehicles!.find(v=>v.id===slot.vehicle)!.fuelMl;assert.ok(fuel<slot.fuel,slot.vehicle+' fuel')}
 for(const [i,v] of w.roadVehicles!.entries()){assert.ok(!hullOverlap(v,roadBounds(v),w.sites[1],vanPhysics));for(const q of w.roadVehicles!.slice(0,i))assert.ok(!hullOverlap(v,roadBounds(v),q,roadBounds(q)))}
 const data=JSON.parse(JSON.stringify(w)),frame=JSON.parse(commonFrame(w)+'}');assert.equal(frame.roadVehicles.length,11);assert.equal(new Set(frame.roadVehicles.map((v:{kind:string})=>v.kind)).size,11)
 const loaded=restore(data,w.region,scene);assert.equal(loaded.roadVehicles!.length,11);assert.ok(loaded.roadVehicles!.every(v=>roadSeats(v).every(s=>!s)&&v.speed===0));assert.equal(loaded.driver,'');assert.deepEqual(loaded.roadVehicles!.map(v=>[v.id,v.kind,v.x,v.y,v.fuelMl,v.condition]),w.roadVehicles!.map(v=>[v.id,v.kind,v.x,v.y,v.fuelMl,v.condition]));assert.ok(verify(loaded.store!))
 console.log('Actual OSM Vaduz twelve distinct road vehicles (original van plus '+w.roadVehicles!.map(v=>v.kind).join(', ')+') all driving by distinct E/keyboard-authority inputs in one 20Hz tick and independently consuming fuel, exact restart. No claim on 64-player server or cargo before separate checks.')
})
