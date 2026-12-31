import test from 'node:test'
import assert from 'node:assert/strict'
import {spawnHero,interaction,action,tick,type Input} from '../sim.ts'
import {restore} from '../persistence.ts'
import {readyActor} from '../inventory/state.ts'
import {roadDoorPoint,roadDoorCandidates,roadDoorSeat,parkRoad} from '../worldgen/road-control.ts'
import {roadBounds,roadPrototype,roadKinds,roadSeatCount,roadSeats,roadSeat,roadCount,hullOverlap,sedanBounds,sedanPhysics,sedanTank} from '../worldgen/road-vehicle-state.ts'
import {vanPhysics} from '../worldgen/van-dynamics.ts'
import {carObstruction,traversable} from '../worldgen/scene.ts'
import {probeDirection,naturalFleet,distance} from './road-density-fixture.ts'
import {roadFuelFixture} from './road-vehicle-fixture.ts'
import {roadPumpReason,refuelParkedRoad} from '../inventory/fuel-station.ts'
import {verify} from '../inventory/ledger.ts'
import {roomOptions} from '../interiors/actions.ts'

test('four native road prototypes plus the campaign van; actual hatch rear seats, distinct swept bodies and finite independent tanks',()=>{
 const {world:w,scene}=naturalFleet();w.mobs=[];const vehicles=w.roadVehicles!
 const first=['sedan','hatchback','coupe','pickup'] as const;assert.deepEqual(roadKinds.slice(0,4),first);assert.ok(first.every(kind=>vehicles.some(v=>v.kind===kind)),'actual natural OSM district contains first four proven types')
 assert.deepEqual(roadPrototype('sedan').bounds,sedanBounds);assert.deepEqual(roadPrototype('sedan').physics,sedanPhysics);assert.equal(roadPrototype('sedan').tank,sedanTank);assert.equal(vehicles[0].kind,'sedan');assert.equal(vehicles[0].rearPassengers,undefined)
 for(const v of vehicles){const b=roadBounds(v);assert.equal(carObstruction(scene,v,{x:Math.cos(v.yaw),y:Math.sin(v.yaw)},b.halfLength,b.halfWidth),undefined);for(let n=0;n<roadSeatCount(v);n++){const p=roadDoorPoint(v,n);assert.ok(roadDoorCandidates(v,p).includes(n));assert.ok(traversable(scene,w,v,p,'walk'))}}
 const chosen=first.filter(k=>k!=='sedan').map(kind=>{const rows=vehicles.filter(v=>v.kind===kind).flatMap(v=>{const dir=probeDirection(w,scene,v,v);return dir?[{v,dir}]:[]});assert.ok(rows.length,kind+' actual clear drive path');return {...rows[0],id:'driver-'+kind}})
 const parked=vehicles.filter(v=>!chosen.some(q=>q.v===v)).map(v=>structuredClone(v)),inputs=new Map<string,Input>(),starts=chosen.map(q=>({v:q.v,pose:{x:q.v.x,y:q.v.y},fuel:q.v.fuelMl})),van=structuredClone(w.sites[1]),vanFuel=w.store!.van.fuel
 function board(id:string,v:(typeof vehicles)[number],seat:number,index:number){const p=w.players[id]=spawnHero(w,index%2?'medic':'mechanic',index);Object.assign(p,roadDoorPoint(v,seat));readyActor(w,id);const a=interaction(w,id)!;assert.ok(a&&!a.reason,v.id+' '+seat+' '+a?.reason);assert.notEqual(action(w,id,'KeyE',{x:0,y:0},false,undefined,Math.random,undefined,a.context),false);assert.equal(roadSeat(w,id)?.seat,seat);inputs.set(id,{x:0,y:0,run:false,slow:false});return p}
 for(const [i,q] of chosen.entries()){board(q.id,q.v,0,i);inputs.set(q.id,{...q.dir,run:false,slow:false})}
 const hatch=chosen.find(q=>q.v.kind==='hatchback')!.v,rearLeft=board('rear-left',hatch,2,4),rearRight=board('rear-right',hatch,3,5);assert.equal(roadCount(hatch),3);inputs.set('rear-left',{x:-1,y:0,run:false,slow:false})
 const stale=w.players['duplicate']=spawnHero(w,'medic',6);Object.assign(stale,roadDoorPoint(hatch,2));readyActor(w,'duplicate');assert.match(interaction(w,'duplicate')!.reason??'',/занято/)
 for(let t=0;t<20;t++)tick(w,inputs)
 assert.ok(chosen.every(q=>Math.abs(q.v.speed)>1.5),'all three new bodies drive in one actual world tick')
 for(const s of starts){assert.ok(distance(s.pose,s.v)>1);assert.ok(s.v.fuelMl<s.fuel);assert.ok(!hullOverlap(s.v,roadBounds(s.v),w.sites[1],vanPhysics))}
 assert.equal(rearLeft.x,hatch.x);assert.equal(rearLeft.y,hatch.y);assert.equal(rearRight.x,hatch.x);assert.equal(rearRight.y,hatch.y)
 assert.deepEqual(w.sites[1],van);assert.equal(w.store!.van.fuel,vanFuel);for(const v of parked)assert.deepEqual(vehicles.find(q=>q.id===v.id),v,'other cars untouched')
 for(const q of chosen)parkRoad(q.v)
 const saved=JSON.parse(JSON.stringify(w)),loaded=restore(saved,w.region,scene);assert.deepEqual(loaded.roadVehicles!.map(v=>[v.id,v.kind,v.x,v.y,v.fuelMl,v.condition]),vehicles.map(v=>[v.id,v.kind,v.x,v.y,v.fuelMl,v.condition]));assert.ok(loaded.roadVehicles!.every(v=>roadSeats(v).every(s=>!s)&&v.speed===0));assert.ok(verify(loaded.store!))
 console.log('Actual Vaduz first roster: '+vehicles.map(v=>v.kind).join(', ')+'; three new independent drivers and occupied real hatch rear-left/rear-right follow own car, saved IDs/geometry/tanks, original van untouched. Cargo not claimed yet.')
})
test('hatchback actual OSM fuel pump respects smaller finite tank, not sedan capacity',()=>{
 const {world:w,scene,road:v,station,owner}=roadFuelFixture(['owner','partner']),h={...v,id:'road/hatchback/2',kind:'hatchback' as const,rearPassengers:['',''],fuelMl:roadPrototype('hatchback').tank-1200};w.roadVehicles=[h]
 assert.equal(carObstruction(scene,h,{x:Math.cos(h.yaw),y:Math.sin(h.yaw)},roadBounds(h).halfLength,roadBounds(h).halfWidth),undefined);assert.equal(roadPumpReason(w,owner,station,h),'');assert.match(roomOptions(w,owner).find(o=>o.op==='road-refuel:'+h.id)!.label,/Хэтчбек/);const old=w.store!.van.fuel
 assert.equal(refuelParkedRoad(w,owner,station,h),'');assert.equal(h.fuelMl,38000);assert.equal(w.geo!.changes[station.id].fuel?.petrol,6800);assert.equal(roadPumpReason(w,owner,station,h),'Бак заполнен');assert.equal(w.store!.van.fuel,old)
})
