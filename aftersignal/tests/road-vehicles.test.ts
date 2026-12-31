import assert from 'node:assert/strict'
import test from 'node:test'
import {district,action,interaction,tick} from '../sim.ts'
import {restore} from '../persistence.ts'
import {scene,ward,idle} from './ward.ts'
import {parallelRoadFixture,roadFuelFixture} from './road-vehicle-fixture.ts'
import {roadDoorPoint,boardRoad,leaveRoad,driveRoad,parkRoad} from '../worldgen/road-control.ts'
import {roadSeat,sedanBounds,hullOverlap,nearRoadHull} from '../worldgen/road-vehicle-state.ts'
import {boardVan,driveVan,parkVan} from '../worldgen/van-control.ts'
import {inAnyVehicle,inVan} from '../worldgen/van-seats.ts'
import {vanPhysics} from '../worldgen/van-dynamics.ts'
import {carObstruction,change,traversable} from '../worldgen/scene.ts'
import {commonFrame} from '../inventory/public.ts'
import {quickWheelFixture} from './quick-wheel-fixture.ts'
import {roadPumpReason} from '../inventory/fuel-station.ts'
import {exactIntentOf,roomOptions,useRoom,workRoom} from '../interiors/actions.ts'
import {verify} from '../inventory/ledger.ts'

test('new native road spawn fits actual ground and legacy saved worlds do not gain vehicles',()=>{
 const w=district('training',scene),v=w.roadVehicles![0],again=district('training',scene)
 assert.ok(v&&v.kind==='sedan');assert.deepEqual(again.roadVehicles,w.roadVehicles)
 assert.equal(carObstruction(scene,v,{x:Math.cos(v.yaw),y:Math.sin(v.yaw)},sedanBounds.halfLength,sedanBounds.halfWidth),undefined)
 assert.ok(!hullOverlap(v,sedanBounds,w.sites[1],vanPhysics));assert.ok(scene.map.roads.some(r=>r.vehicle&&r.level===0&&Math.abs((v.x-r.a.x)*(r.b.y-r.a.y)-(v.y-r.a.y)*(r.b.x-r.a.x))/Math.hypot(r.b.x-r.a.x,r.b.y-r.a.y)<r.width/2))
 const raw=JSON.parse(JSON.stringify(w));delete raw.roadVehicles;assert.equal(restore(raw,'training',scene).roadVehicles,undefined)
 const frame=JSON.parse(commonFrame(w)+'}');assert.ok(frame.roadVehicles?.[0]);assert.equal(frame.roadVehicles[0].fuelRemainder,undefined)
})
test('two seat owners and live movement/fuel/body are independent; actual collision stops the swept sedan; durable restart',()=>{
 const {w,s,inputs}=ward(4);w.fixed=true;s.items[s.equipment.auto_01].charge=80;s.van.fuel=8000
 const f=parallelRoadFixture(w,scene,'p','q'),v=f.road,originalFuel=s.van.fuel,roadFuel=v.fuelMl
 Object.assign(w.players.r,roadDoorPoint(v,1));Object.assign(w.players.s,roadDoorPoint(v,0))
 const rev=v.revision;assert.match(interaction(w,'q')!.label,/седан/);assert.ok(boardRoad(w,'q',v,0,rev));assert.ok(!boardRoad(w,'s',v,0,rev));assert.ok(!boardVan(w,'q'))
 assert.ok(boardRoad(w,'r',v,1,v.revision));assert.equal(roadSeat(w,'r')?.seat,1);assert.ok(inAnyVehicle(w,'q')&&!inVan(w,'q'))
 assert.ok(boardVan(w,'p'));assert.equal(w.driver,'p')
 for(let i=0;i<36;i++)driveRoad(w,'q',v,f.path.dir,undefined,20)
 assert.ok(v.fuelMl<roadFuel);assert.equal(s.van.fuel,originalFuel);assert.equal(f.van.x,f.vanStart.x);assert.equal(w.players.r.x,v.x)
 assert.ok(!leaveRoad(w,'r'));const sedanFuel=v.fuelMl,drivenX=v.x
 parkRoad(v);inputs.set('p',{...idle,...f.path.dir});inputs.set('q',{...idle,...f.path.dir});inputs.set('r',{...idle,x:-1,y:0})
 for(let i=0;i<15;i++)tick(w,inputs)
 assert.ok(f.van.speed!>1&&v.speed>1);assert.ok(f.van.x>f.vanStart.x&&v.x>drivenX);assert.ok(s.van.fuel<originalFuel&&v.fuelMl<sedanFuel);assert.equal(w.players.r.x,v.x)
 parkRoad(v);parkVan(w);assert.ok(leaveRoad(w,'r'));assert.ok(!inAnyVehicle(w,'r'));assert.ok(leaveRoad(w,'q'))
 // The existing van is a real solid vehicle, not replaced with the sedan.
 const originalLedger=structuredClone(s.van),condition=v.condition
 Object.assign(v,f.path.at(0),{yaw:f.path.yaw,track:undefined,speed:0,driver:'q',revision:v.revision+1});Object.assign(f.van,f.path.at(9),{speed:0,yaw:f.path.yaw,track:undefined})
 Object.assign(w.players.q,{x:v.x,y:v.y,level:0,track:undefined});const atCollision={x:f.van.x,y:f.van.y}
 for(let n=0;n<100&&v.condition===condition;n++)driveRoad(w,'q',v,f.path.dir,undefined,20)
 assert.ok(v.condition<condition,'actual overlapping vehicle hull stops/damages the moving sedan');assert.equal(v.speed,0);assert.ok(!hullOverlap(v,sedanBounds,f.van,vanPhysics));assert.deepEqual(s.van,originalLedger);assert.deepEqual({x:f.van.x,y:f.van.y},atCollision)
 // In the opposite direction the original van adapter tests the same
 // new parked sedan hull before its next swept pose.
 parkRoad(v);leaveRoad(w,'q',true);Object.assign(v,f.path.at(9),{yaw:f.path.yaw,driver:'',speed:0,track:undefined});Object.assign(f.van,f.path.at(0),{speed:0,yaw:f.path.yaw,track:undefined})
 const roadStatus={fuel:v.fuelMl,condition:v.condition};let advanced=false
 for(let n=0;n<100;n++){driveVan(w,'p',f.path.dir,undefined,12,20);if(f.van.speed!>1)advanced=true;if(advanced&&f.van.speed===0)break}
 assert.ok(advanced&&f.van.speed===0);assert.ok(!hullOverlap(f.van,vanPhysics,v,sedanBounds));assert.deepEqual({fuel:v.fuelMl,condition:v.condition},roadStatus)
 const restored=restore(JSON.parse(JSON.stringify(w)),'training',scene),r=restored.roadVehicles![0]
 assert.equal(r.id,v.id);assert.equal(r.fuelMl,v.fuelMl);assert.equal(r.condition,v.condition);assert.equal(r.x,v.x);assert.equal(r.y,v.y);assert.equal(r.speed,0);assert.equal(r.driver,'');assert.equal(r.passenger,'');assert.equal(restored.driver,'');assert.ok(verify(restored.store!))
})
test('real OSM gasoline station fills only the selected sedan tank from finite stock',()=>{
 const {world:w,station,owner,road:v}=roadFuelFixture(['owner','partner']),s=w.store!,vanFuel=s.van.fuel,initial=v.fuelMl
 assert.equal(roadPumpReason(w,owner,station,v),'')
 const option=roomOptions(w,owner).find(o=>o.op==='road-refuel:'+v.id)!;assert.ok(option&&!option.reason);assert.ok(useRoom(w,owner,exactIntentOf(option)))
 w.t=w.players[owner].job!.until;assert.ok(workRoom(w,owner,false))
 assert.equal(v.fuelMl,initial+5000);assert.equal(w.geo!.changes[station.id].fuel?.petrol,3000);assert.equal(s.van.fuel,vanFuel);assert.ok(verify(s))
})
