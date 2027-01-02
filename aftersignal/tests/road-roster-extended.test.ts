import test from 'node:test'
import assert from 'node:assert/strict'
import {spawnHero,interaction,action,tick,type Input} from '../sim.ts'
import {restore} from '../persistence.ts'
import {readyActor} from '../inventory/state.ts'
import {roadDoorPoint,roadDoorCandidates,roadDoorSeat,roadExitPoint,parkRoad,leaveRoad} from '../worldgen/road-control.ts'
import {roadBounds,roadPrototype,roadKinds,roadSeatCount,roadSeats,roadSeat,roadCount,hullOverlap,roadHullContains,localVehiclePoint} from '../worldgen/road-vehicle-state.ts'
import {vanPhysics} from '../worldgen/van-dynamics.ts'
import {carObstruction,traversable} from '../worldgen/scene.ts'
import {probeDirection,naturalFleet,distance} from './road-density-fixture.ts'
import {verify} from '../inventory/ledger.ts'

test('eight distinct road bodies plus campaign van naturally fit real OSM roads; actual shared doors select finite rear seats',()=>{
 const {world:w,scene}=naturalFleet();w.mobs=[];const vehicles=w.roadVehicles!,newKinds=['wagon','suv','minivan','minibus'] as const
 assert.ok(roadKinds.length>=8);assert.ok(roadKinds.slice(0,8).every(k=>vehicles.some(v=>v.kind===k)),vehicles.map(v=>v.kind).join(','));assert.equal(roadPrototype('minivan').seats.length,6);assert.equal(roadPrototype('minibus').seats.length,8)
 for(const [i,v] of vehicles.entries()){const bounds=roadBounds(v);assert.equal(carObstruction(scene,v,{x:Math.cos(v.yaw),y:Math.sin(v.yaw)},bounds.halfLength,bounds.halfWidth),undefined);for(let n=0;n<roadSeatCount(v);n++){const p=roadDoorPoint(v,n);assert.ok(roadDoorCandidates(v,p).includes(n));assert.ok(traversable(scene,w,v,p,'walk'))}for(const q of vehicles.slice(0,i))assert.ok(!hullOverlap(v,bounds,q,roadBounds(q)));assert.ok(!hullOverlap(v,bounds,w.sites[1],vanPhysics))}
 const chosen=newKinds.map(kind=>{const rows=vehicles.filter(v=>v.kind===kind).flatMap(v=>{const dir=probeDirection(w,scene,v,v);return dir?[{v,dir}]:[]});assert.ok(rows.length,kind+' actual drive path');return {...rows[0],id:'driver-'+kind}})
 const van=structuredClone(w.sites[1]),starts=chosen.map(q=>({v:q.v,pose:{x:q.v.x,y:q.v.y},fuel:q.v.fuelMl-(q.v.fuelRemainder??0)})),parked=vehicles.filter(v=>!chosen.some(q=>q.v===v)).map(v=>structuredClone(v)),inputs=new Map<string,Input>()
 let index=0
 function board(id:string,v:(typeof vehicles)[number],seat:number){const p=w.players[id]=spawnHero(w,index%2?'medic':'mechanic',index++);Object.assign(p,roadDoorPoint(v,seat));readyActor(w,id);assert.equal(roadDoorSeat(v,p),seat);const a=interaction(w,id)!;assert.ok(a&&!a.reason,v.id+' '+seat+' '+a?.reason);assert.notEqual(action(w,id,'KeyE',{x:0,y:0},false,undefined,Math.random,undefined,a.context),false);assert.equal(roadSeat(w,id)?.seat,seat);inputs.set(id,{x:0,y:0,run:false,slow:false});return p}
 for(const q of chosen){board(q.id,q.v,0);inputs.set(q.id,{...q.dir,run:false,slow:false})}
 const mpv=chosen.find(q=>q.v.kind==='minivan')!.v,bus=chosen.find(q=>q.v.kind==='minibus')!.v
 assert.deepEqual(roadDoorCandidates(mpv,roadDoorPoint(mpv,2)),[2,4]);assert.deepEqual(roadDoorCandidates(mpv,roadDoorPoint(mpv,3)),[3,5]);assert.deepEqual(roadDoorCandidates(bus,roadDoorPoint(bus,2)),[2,3,4,5,6,7])
 const passengers:{id:string,v:(typeof vehicles)[number]}[]=[]
 for(const [v,ns] of [[mpv,[2,3,4,5]],[bus,[2,3,4,5,6,7]]] as const)for(const seat of ns){const id=v.kind+'-'+seat;board(id,v,seat);passengers.push({id,v});inputs.set(id,{x:-1,y:0,run:false,slow:false})}
 const blocked=w.players['blocked']=spawnHero(w,'medic',index);Object.assign(blocked,roadDoorPoint(bus,2));readyActor(w,'blocked');assert.match(interaction(w,'blocked')!.reason??'',/занято/)
 for(let t=0;t<20;t++)tick(w,inputs)
 assert.ok(chosen.every(q=>Math.abs(q.v.speed)>1.5),'four new bodies independently moving in one actual world tick')
 for(const s of starts){assert.ok(distance(s.pose,s.v)>1);assert.ok(s.v.fuelMl-(s.v.fuelRemainder??0)<s.fuel)}
 for(const q of passengers){assert.equal(w.players[q.id].x,q.v.x);assert.equal(w.players[q.id].y,q.v.y)}
 assert.deepEqual(w.sites[1],van);for(const v of parked)assert.deepEqual(vehicles.find(q=>q.id===v.id),v)
 for(const q of chosen)parkRoad(q.v)
 // The first shared-door passenger leaves through an actual door point; the
 // second must choose collision-free space outside the same/another real door.
 for(const id of ['minibus-2','minibus-3']){const q=roadExitPoint(w,id)!;assert.ok(q);assert.ok(!roadHullContains(bus,q));const local=localVehiclePoint(bus,q);assert.ok(roadPrototype(bus.kind).seats.some(s=>Math.abs(s.doorX-local.x)<.001&&Math.sign(local.y)===s.side),'actual registered door exit, never via window');assert.ok(leaveRoad(w,id));assert.equal(roadSeat(w,id),undefined)}
 const save=JSON.parse(JSON.stringify(w)),loaded=restore(save,w.region,scene);assert.deepEqual(loaded.roadVehicles!.map(v=>[v.id,v.kind,v.x,v.y,v.fuelMl,v.condition]),vehicles.map(v=>[v.id,v.kind,v.x,v.y,v.fuelMl,v.condition]));assert.ok(loaded.roadVehicles!.every(v=>roadSeats(v).every(s=>!s)&&v.speed===0));assert.ok(verify(loaded.store!))
 console.log('Prior eight real road prototypes plus van continue to fit;  four independent new drivers, minivan 4 rear seats, minibus 6 rear seats via single real door, rejected extra actor, separate collision-free door exits, exact persisted models/tanks/poses. Prior 9/12 accepted regression coverage; cargo not yet.')
})
