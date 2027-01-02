import test from 'node:test'
import assert from 'node:assert/strict'
import {restore} from '../persistence.ts'
import {ambulanceThreeFixture,oldAmbulanceSave} from './ambulance-three-fixture.ts'
import {roadPrototype,roadKinds,roadSeat,roadSeatCount,roadSeats,roadCount,localVehiclePoint,roadHullContains} from '../worldgen/road-vehicle-state.ts'
import {roadDoor,roadDoors} from '../worldgen/road-door-geometry.ts'
import {boardRoad,roadDoorCandidates,roadDoorSeat,roadInteraction,roadDoorPoint,roadExitPoint,switchRoadSeat,driveRoad,parkRoad,leaveRoad} from '../worldgen/road-control.ts'
import {roadWindowKey,roadWindowSlots,roadWindowRead,roadCabinWindowLeak,damageRoadWindow,toggleRoadWindow} from '../worldgen/road-windows.ts'
import {roadElectricalPart} from '../worldgen/road-electrical.ts'
import {setRoadLock} from '../inventory/road-lock.ts'
import {reachableRoadWindow} from '../inventory/road-window-service.ts'
import {setRoadDoor} from '../inventory/road-door.ts'
import {verify} from '../inventory/ledger.ts'
import {beltPrompt,advanceVehicleBelt,beltedAt} from '../worldgen/vehicle-belts.ts'
import {exactIntentOf,roomOptions,useRoom} from '../interiors/actions.ts'
import {cabinAidGate} from '../survival/cabin-aid.ts'
import {distance} from './road-density-fixture.ts'
import {commonFrame} from '../inventory/public.ts'
import {disconnect} from '../survival/lifecycle.ts'
import {bindScene} from '../worldgen/scene.ts'

test('Native ambulance retains two real doors and panes; exact structural old2 migration appends only empty centre seat, no mounted stock or invalid references',()=>{
 const {world:w,scene,v,mounts}=ambulanceThreeFixture(['p','q','r']),s=w.store!,seats=roadPrototype('ambulance').seats
 assert.deepEqual(seats,[{doorX:1.18,side:1,windowSide:1,row:0},{doorX:1.18,side:-1,windowSide:-1,row:0},{doorX:1.18,side:-1,windowSide:-1,row:0,center:true}]);assert.equal(roadSeatCount(v),3);assert.equal(roadDoors(v.kind).length,2);assert.deepEqual(roadDoor(v.kind,1)!.seatIndices,[1,2]);assert.equal(roadDoor(v.kind,2),undefined)
 assert.deepEqual(roadWindowSlots(v.kind),['0-left','0-right']);assert.equal(roadKinds.reduce((n,k)=>n+roadDoors(k).length,0),33);assert.equal(roadKinds.reduce((n,k)=>n+roadWindowSlots(k).length,0),40)
 assert.ok(damageRoadWindow(w,v,'0-left',34));assert.ok(toggleRoadWindow(w,v,'0-right'));const old=oldAmbulanceSave(w,v),st=old.store!,priorItems=Object.keys(st.items).sort(),windowRoot=structuredClone(st.roots[roadWindowKey(v.id)]),glass=structuredClone(st.roadWindows),keys=structuredClone(st.roadLocks),cargo=structuredClone(st.roots[v.id+'/cargo']),rev=v.revision
 const malformed=structuredClone(old);malformed.players.p.vehicleBelt={vehicle:v.id,seat:2};assert.throws(()=>restore(malformed,w.region,scene),/места/)
 const work=structuredClone(old);work.players.p.vehicleBeltWork={vehicle:v.id,seat:2,start:old.t,until:old.t+8,hp:100,fasten:true,label:'old invalid'};assert.throws(()=>restore(work,w.region,scene),/места/)
 const leaf=structuredClone(old);leaf.roadVehicles!.find(a=>a.id===v.id)!.openDoors=[2];assert.throws(()=>restore(leaf,w.region,scene),/двери/)
 const array=structuredClone(old);array.roadVehicles!.find(a=>a.id===v.id)!.rearPassengers=['',''];assert.throws(()=>restore(array,w.region,scene),/транспорт/)
 const missing=structuredClone(old);delete missing.store!.roadWindows![v.id];assert.throws(()=>restore(missing,w.region,scene),/стёкла/);const modernMissing=structuredClone(w);delete modernMissing.store!.roadWindows![v.id];assert.throws(()=>restore(modernMissing,w.region,scene),/стёкла/)
 const corrupt=structuredClone(old);corrupt.store!.roadWindows![v.id].mounted['0-right']=mounts['0-left'];assert.throws(()=>restore(corrupt,w.region,scene),/стёкла/)
 const loaded=restore(old,w.region,scene),car=loaded.roadVehicles!.find(a=>a.id===v.id)!,store=loaded.store!;assert.deepEqual(roadSeats(car),['','','']);assert.equal(car.revision,rev);assert.equal(car.x,v.x);assert.equal(car.y,v.y);assert.equal(car.fuelMl,v.fuelMl);assert.equal(car.condition,v.condition)
 assert.deepEqual(store.roadWindows,glass);assert.deepEqual(store.roots[roadWindowKey(v.id)],windowRoot);assert.deepEqual(store.roadLocks,keys);assert.deepEqual(store.roots[v.id+'/cargo'],cargo);assert.deepEqual(Object.keys(store.items).sort(),priorItems);assert.deepEqual(store.roadWindows![v.id].mounted,mounts);assert.equal(roadWindowRead(loaded,car,'0-left').condition,66);assert.ok(roadWindowRead(loaded,car,'0-right').open)
 assert.ok(verify(store));const again=restore(JSON.parse(JSON.stringify(loaded)),w.region,scene);assert.deepEqual(again.store!.roadWindows,glass);assert.deepEqual(Object.keys(again.store!.items).sort(),priorItems)
 console.log('ROTLINE_REAL_AMBULANCE_MIGRATION '+JSON.stringify({id:v.id,oldSeats:2,newSeats:3,doors:2,panes:2,sameMountedIDs:mounts,noNewStock:true,legacyFrontPreserved:true,malformedRejected:true,restart:true}))
})

test('actual three actors via one real right door and internal centre move; independent belt/seat/authority, no passage through occupied outer seat, true physical exit and restart',()=>{
 const {world:w,scene,v,ids,key,mounts,route}=ambulanceThreeFixture(['p','q','r']),s=w.store!,[a,b,c]=ids,battery=roadElectricalPart(s,v,'battery')!,rightDoor=roadDoor(v.kind,1)!,rev=v.revision
 assert.deepEqual(roadDoorCandidates(v,w.players[c]),[1,2]);assert.equal(roadDoorSeat(v,w.players[c]),1);assert.ok(!boardRoad(w,c,v,2,rev),'never directly claim a middle seat through E')
 assert.ok(setRoadDoor(w,a,v,0,v.revision,true));assert.equal(setRoadLock(w,a,v,'lock',v.revision,key),'');assert.ok(v.locked&&!v.openDoors);assert.ok(!boardRoad(w,a,v,0,v.revision));assert.equal(setRoadLock(w,a,v,'unlock',v.revision,key),'')
 const stale=v.revision;assert.ok(boardRoad(w,a,v,0,stale));assert.ok(!boardRoad(w,b,v,1,stale));assert.ok(boardRoad(w,b,v,1,v.revision));assert.match(roadInteraction(w,c)!.reason!,/среднее через Z/);assert.ok(!boardRoad(w,c,v,2,v.revision));assert.ok(!boardRoad(w,c,v,1,v.revision));const charge=battery.charge
 const center=roomOptions(w,b).find(x=>x.op==='road-seat-2')!;assert.match(center.label,/Переднее среднее/);assert.ok(useRoom(w,b,exactIntentOf(center)));assert.equal(roadSeat(w,b)?.seat,2);assert.equal(battery.charge,charge);assert.equal(reachableRoadWindow(w,b)?.slot,'0-right');assert.ok(toggleRoadWindow(w,v,'0-right'));assert.equal(roadCabinWindowLeak(w,b),.35)
 assert.ok(boardRoad(w,c,v,1,v.revision));assert.deepEqual(roadSeats(v),[a,c,b]);assert.equal(roadCount(v),3);assert.equal(reachableRoadWindow(w,b),undefined);assert.equal(reachableRoadWindow(w,c)?.slot,'0-right');assert.equal(roadCabinWindowLeak(w,c),.6);assert.equal(roadCabinWindowLeak(w,a),.22);assert.equal(roadDoor(v.kind,2),undefined);assert.deepEqual(rightDoor.seatIndices,[1,2]);assert.match(roadInteraction(w,b)!.reason!,/Освободите одно переднее/);assert.equal(roadExitPoint(w,b),undefined);assert.ok(!leaveRoad(w,b));assert.match((cabinAidGate(w,c,a) as {reason:string}).reason,/среднее место/);assert.ok('cabin' in cabinAidGate(w,b,a)!)
 const belt=beltPrompt(w,b)!;assert.ok(belt.run());w.t+=8;assert.ok(advanceVehicleBelt(w,b));assert.ok(beltedAt(w,b,v.id,2));assert.ok(!beltedAt(w,c,v.id,1));assert.ok(!switchRoadSeat(w,b,v,2,1,v.revision));assert.match(roadInteraction(w,b)!.reason!,/Отстегните/)
 const initial={...v};driveRoad(w,b,v,route,undefined,20);assert.equal(distance(v,initial),0);for(let n=0;n<10;n++)driveRoad(w,a,v,route,undefined,20);assert.ok(distance(v,initial)>.2);for(const id of ids)assert.equal(distance(w.players[id],v),0);assert.ok(!leaveRoad(w,b));parkRoad(v)
 const pub=JSON.parse(commonFrame(w)+'}');assert.deepEqual(roadSeats(pub.roadVehicles.find((car:{id:string})=>car.id===v.id)),[a,c,b]);assert.ok(!JSON.stringify(pub).includes('"'+mounts['0-right']+'"'))
 const full=structuredClone(w),duplicate=structuredClone(full);duplicate.roadVehicles!.find(x=>x.id===v.id)!.rearPassengers=[a];assert.throws(()=>restore(duplicate,w.region,scene),/места/)
 const loaded=restore(JSON.parse(JSON.stringify(full)),w.region,scene),restored=loaded.roadVehicles!.find(x=>x.id===v.id)!;assert.deepEqual(roadSeats(restored),['','','']);assert.deepEqual(loaded.store!.roadWindows![v.id].mounted,mounts);assert.ok(roadWindowRead(loaded,restored,'0-right').open);for(const id of ids)assert.equal(loaded.players[id].vehicleBelt,undefined);assert.ok(verify(loaded.store!))
 const forced=structuredClone(full),forceCar=forced.roadVehicles!.find(x=>x.id===v.id)!;bindScene(forced,scene);disconnect(forced,b);assert.deepEqual(roadSeats(forceCar),[a,c,'']);assert.equal(forced.players[b].vehicleBelt,undefined);assert.ok(!roadHullContains(forceCar,forced.players[b]))
 const loosen=beltPrompt(w,b)!;assert.ok(loosen.run());w.t+=8;assert.ok(advanceVehicleBelt(w,b));assert.ok(!leaveRoad(w,b));assert.ok(leaveRoad(w,c));w.players[c].online=false;assert.ok(leaveRoad(w,b));const actual=localVehiclePoint(v,w.players[b]);assert.ok(Math.abs(actual.x-1.18)<.002&&actual.y< -roadPrototype('ambulance').bounds.halfWidth&&!roadHullContains(v,w.players[b]));assert.deepEqual(roadSeats(v),[a,'','']);assert.ok(verify(s))
 console.log('ROTLINE_REAL_AMBULANCE_THREE '+JSON.stringify({vehicle:v.id,seats:[0,1,2],sharedDoor:1,distinctActors:true,externalCenterDenied:true,occupiedExitDenied:true,centerWindowSharedAndBlocked:true,actualCenterBelt:2,travel:distance(v,initial),actualExit:actual,forcedOwnOnly:true,restart:true,mountedIDs:mounts}))
})
