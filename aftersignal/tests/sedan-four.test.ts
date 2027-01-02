import test from 'node:test'
import assert from 'node:assert/strict'
import {restore} from '../persistence.ts'
import {oldSedanSave,sedanFourFixture} from './sedan-four-fixture.ts'
import {roadKinds,roadPrototype,roadCount,roadSeats,roadSeat,localVehiclePoint,type RoadVehicle} from '../worldgen/road-vehicle-state.ts'
import {roadDoor,roadDoors,roadDoorPanel,roadDoorBlocksMove,roadDoorTransform,roadDoorGap,movedRoadPane} from '../worldgen/road-door-geometry.ts'
import {boardRoad,driveRoad,parkRoad,leaveRoad,roadDoorPoint} from '../worldgen/road-control.ts'
import {roadWindowPart,roadWindowRead,roadWindowSlots,roadWindowKey,roadCabinWindowLeak,damageRoadWindow,toggleRoadWindow,validRoadWindows} from '../worldgen/road-windows.ts'
import {roadRearGlassLeak,damageRoadRearGlass} from '../worldgen/road-rear-glass.ts'
import {setRoadDoor,roadDoorSweepReason} from '../inventory/road-door.ts'
import {setRoadLock} from '../inventory/road-lock.ts'
import {reachableRoadWindow} from '../inventory/road-window-service.ts'
import {verify} from '../inventory/ledger.ts'
import {beltPrompt,advanceVehicleBelt,beltedAt} from '../worldgen/vehicle-belts.ts'
import {distance} from './road-density-fixture.ts'
import {commonFrame} from '../inventory/public.ts'

test('GDD actual sedan four physical seats, four doors and distinct real side panes, previous front geometry exact',()=>{
 const seats=roadPrototype('sedan').seats;assert.deepEqual(seats,[{doorX:.38,side:1,windowSide:1,row:0},{doorX:.38,side:-1,windowSide:-1,row:0},{doorX:-.65,side:1,windowSide:1,row:1},{doorX:-.65,side:-1,windowSide:-1,row:1}])
 assert.equal(roadKinds.reduce((n,k)=>n+roadDoors(k).length,0),33);assert.equal(roadKinds.reduce((n,k)=>n+roadWindowSlots(k).length,0),40)
 const {world:w,v}=sedanFourFixture(['p','q','r','s']),s=w.store!;assert.equal(roadCount(v),0);assert.deepEqual(roadSeats(v),['','','',''])
 const panes=roadWindowSlots('sedan');assert.deepEqual(panes,['0-left','0-right','1-left','1-right']);assert.equal(new Set(panes.map(k=>roadWindowPart(s,v,k)!.id)).size,4)
 for(const slot of [2,3]){const d=roadDoor('sedan',slot)!;assert.equal(d.mode,'hinge');assert.deepEqual(d.seatIndices,[slot]);assert.equal(d.front,-.12);assert.equal(d.back,-1.28);assert.equal(d.row,1);assert.equal(roadDoorGap('sedan',d).lower.length,5)
  const panel=roadDoorPanel(v,d),m={x:(panel.a.x+panel.b.x)/2,y:(panel.a.y+panel.b.y)/2,level:0};v.openDoors=[slot];assert.ok(movedRoadPane(v,slot===2?'1-left':'1-right'));assert.ok(!movedRoadPane(v,slot===2?'0-left':'0-right'));assert.ok(roadDoorBlocksMove(v,{x:m.x+.5,y:m.y,level:0},m,.32));delete v.openDoors
  const lower=roadDoorGap('sedan',d).lower;for(const [i,a] of lower.entries()){const b=lower[(i+1)%lower.length],c=lower[(i+2)%lower.length];assert.ok((b[0]-a[0])*(c[1]-b[1])-(b[1]-a[1])*(c[0]-b[0])>=0,'convex native door mask')}
 }
 assert.ok(verify(s))
})

test('old exact two-seat/two-glass saves migrate only two installed physical panes; no duplicate, malformed new/old rejected and front parts/keys/cargo unchanged',()=>{
 const {world:w,scene,v}=sedanFourFixture(['p','q','r','s']),s=w.store!;assert.ok(damageRoadWindow(w,v,'0-left',34));assert.ok(toggleRoadWindow(w,v,'0-right'));const old=oldSedanSave(w,v),st=old.store!,front=structuredClone(st.roadWindows![v.id]),root=st.roots[roadWindowKey(v.id)],known=new Set(Object.keys(st.items)),cargo=structuredClone(st.roots[v.id+'/cargo']),key=st.roadLocks![v.id],oldRevision=v.revision
 assert.ok(!validRoadWindows(st));assert.ok(validRoadWindows(st,new Set([v.id])));assert.throws(()=>verify(st),/стёкла/)
 const missing=structuredClone(old);delete missing.store!.roadWindows![v.id].generation['0-left'];assert.throws(()=>restore(missing,w.region,scene),/стёкла/)
 const corrupt=structuredClone(old);corrupt.roadVehicles!.find(x=>x.id===v.id)!.rearPassengers=['',''];assert.throws(()=>restore(corrupt,w.region,scene),/стёкла/)
 const dupe=structuredClone(old);dupe.store!.roadWindows![v.id].mounted['0-right']=dupe.store!.roadWindows![v.id].mounted['0-left'];assert.throws(()=>restore(dupe,w.region,scene),/стёкла/)
 const modernMissingSeats=structuredClone(w);delete modernMissingSeats.roadVehicles!.find(x=>x.id===v.id)!.rearPassengers;assert.throws(()=>restore(modernMissingSeats,w.region,scene),/стёкла/)
 const badDoor=structuredClone(old);badDoor.roadVehicles!.find(x=>x.id===v.id)!.openDoors=[2];assert.throws(()=>restore(badDoor,w.region,scene),/двери/)
 const badBelt=structuredClone(old);badBelt.players.p.vehicleBelt={vehicle:v.id,seat:2};assert.throws(()=>restore(badBelt,w.region,scene),/места/)
 const badWork=structuredClone(old);badWork.players.p.vehicleBeltWork={vehicle:v.id,seat:3,start:old.t,until:old.t+8,hp:100,fasten:true,label:'old invalid'};assert.throws(()=>restore(badWork,w.region,scene),/места/)
 const noRecord=structuredClone(old);for(const id of noRecord.store!.roots[roadWindowKey(v.id)].contents)delete noRecord.store!.items[id];delete noRecord.store!.roots[roadWindowKey(v.id)];delete noRecord.store!.roadWindows![v.id];assert.throws(()=>restore(noRecord,w.region,scene),/стёкла/)
 const modernNoRecord=structuredClone(noRecord);modernNoRecord.roadVehicles!.find(x=>x.id===v.id)!.rearPassengers=['',''];assert.throws(()=>restore(modernNoRecord,w.region,scene),/стёкла/)
 // Actual pre-part save had no side-glass ledger at all; still additive.
 const preParts=structuredClone(old);for(const car of preParts.roadVehicles!){if(car.kind==='ambulance')delete car.rearPassengers;for(const id of preParts.store!.roots[roadWindowKey(car.id)].contents)delete preParts.store!.items[id];delete preParts.store!.roots[roadWindowKey(car.id)]}delete preParts.store!.roadWindows
 const migratedPre=restore(preParts,w.region,scene);assert.ok(verify(migratedPre.store!));assert.equal(migratedPre.store!.roots[roadWindowKey(v.id)].contents.length,4)

 const prior=structuredClone(old),restored=restore(old,w.region,scene),r=restored.store!,car=restored.roadVehicles!.find(x=>x.id===v.id)!,record=r.roadWindows![v.id],newIDs=Object.keys(r.items).filter(k=>!known.has(k))
 assert.deepEqual(roadSeats(car),['','','','']);assert.equal(car.revision,oldRevision);assert.equal(car.x,v.x);assert.equal(car.y,v.y);assert.equal(car.fuelMl,v.fuelMl);assert.equal(car.condition,v.condition);assert.equal(newIDs.length,2)
 for(const slot of ['0-left','0-right'] as const){assert.equal(record.mounted[slot],front.mounted[slot]);assert.equal(record.open[slot],front.open[slot]);assert.equal(record.generation[slot],front.generation[slot]);assert.deepEqual(r.items[record.mounted[slot]],prior.store!.items[front.mounted[slot]])}
 for(const slot of ['1-left','1-right'] as const){const p=roadWindowPart(r,car,slot)!;assert.ok(newIDs.includes(p.id));assert.equal(p.parent,root.id);assert.deepEqual(roadWindowRead(restored,car,slot),{condition:100,open:false,generation:0})}
 assert.deepEqual(r.roots[v.id+'/cargo'],cargo);assert.equal(r.roadLocks![v.id],key);assert.deepEqual(r.equipment,prior.store!.equipment);assert.deepEqual(r.van,prior.store!.van)
 for(const [id,m] of Object.entries(prior.store!.roadWindows!))if(id!==v.id)assert.deepEqual(r.roadWindows![id],m)
 const again=restore(JSON.parse(JSON.stringify(restored)),w.region,scene);assert.deepEqual(again.store!.roadWindows,r.roadWindows);assert.equal(Object.keys(again.store!.items).length,Object.keys(r.items).length);assert.ok(verify(again.store!))
 console.log('ROTLINE_REAL_SEDAN_MIGRATION '+JSON.stringify({id:v.id,oldFront:[front.mounted['0-left'],front.mounted['0-right']],newRear:newIDs,restartNoDuplicate:true,oldFrontState:[roadWindowRead(restored,car,'0-left'),roadWindowRead(restored,car,'0-right')],strictInvalid:true,cargoKeyVanExact:true}))
})

test('actual rear hinge and lock, exact stale and same-seat rejection, four passengers follow real driver, own restraint and glass exposure, exit and restart',()=>{
 const {world:w,scene,v,ids,key,start,route,mounts}=sedanFourFixture(['p','q','r','s']),s=w.store!;const [p,q,r,t]=ids
 assert.ok(!roadDoorSweepReason(w,v,roadDoor('sedan',2)!,true,r));assert.ok(setRoadDoor(w,r,v,2,v.revision,true));assert.deepEqual(v.openDoors,[2]);assert.equal(setRoadLock(w,p,v,'lock',v.revision,key),'');assert.ok(v.locked&&!v.openDoors);assert.ok(!boardRoad(w,r,v,2,v.revision));assert.equal(setRoadLock(w,p,v,'unlock',v.revision,key),'')
 const stale=v.revision;assert.ok(boardRoad(w,p,v,0,stale));assert.ok(!boardRoad(w,q,v,1,stale));assert.ok(boardRoad(w,q,v,1,v.revision));assert.ok(boardRoad(w,r,v,2,v.revision));assert.ok(boardRoad(w,t,v,3,v.revision));assert.deepEqual(roadSeats(v),ids);assert.equal(roadCount(v),4);assert.ok(!boardRoad(w,r,v,3,v.revision))
 for(const [i,id] of ids.entries())assert.equal(roadSeat(w,id)?.seat,i)
 assert.equal(reachableRoadWindow(w,r)?.slot,'1-left');assert.equal(reachableRoadWindow(w,t)?.slot,'1-right');assert.ok(toggleRoadWindow(w,v,'1-left'));assert.equal(roadCabinWindowLeak(w,r),.6);assert.equal(roadCabinWindowLeak(w,t),.22);assert.equal(roadCabinWindowLeak(w,p),.35);assert.equal(roadWindowRead(w,v,'0-left').open,false)
 assert.ok(toggleRoadWindow(w,v,'1-left'));assert.ok(damageRoadRearGlass(w,v,'center',100));assert.equal(roadRearGlassLeak(w,v,0),.24);assert.equal(roadRearGlassLeak(w,v,2),.58)
 const job=beltPrompt(w,r)!;assert.ok(job.run());w.t+=8;assert.ok(advanceVehicleBelt(w,r));assert.ok(beltedAt(w,r,v.id,2));assert.ok(!beltedAt(w,t,v.id,3));assert.ok(!leaveRoad(w,r))
 const before={...v};driveRoad(w,r,v,route,undefined,20);assert.equal(distance(v,before),0);for(let n=0;n<10;n++)driveRoad(w,p,v,route,undefined,20);assert.ok(distance(v,before)>.2);for(const id of ids)assert.equal(distance(w.players[id],v),0);assert.ok(!leaveRoad(w,t));parkRoad(v)
 const pub=JSON.parse(commonFrame(w)+'}');assert.deepEqual(roadSeats(pub.roadVehicles.find((x:RoadVehicle)=>x.id===v.id)),ids);assert.ok(!JSON.stringify(pub).includes('"'+mounts['1-left']+'"'))
 const restored=restore(JSON.parse(JSON.stringify(w)),w.region,scene);assert.deepEqual(roadSeats(restored.roadVehicles!.find(x=>x.id===v.id)!),['','','','']);assert.deepEqual(restored.store!.roadWindows![v.id].mounted,mounts);for(const id of ids)assert.equal(restored.players[id].vehicleBelt,undefined);assert.ok(verify(restored.store!))
 const unfasten=beltPrompt(w,r)!;assert.ok(unfasten.run());w.t+=8;assert.ok(advanceVehicleBelt(w,r));assert.ok(leaveRoad(w,r));const pos=localVehiclePoint(v,w.players[r]);assert.ok(Math.abs(pos.x+.65)<.002&&pos.y>roadPrototype('sedan').bounds.halfWidth);assert.equal(roadCount(v),3)
 console.log('ROTLINE_REAL_SEDAN_FOUR '+JSON.stringify({vehicle:v.id,seats:ids.map((_,i)=>i),motion:distance(v,before),physicalRearExit:pos,lockStaleAndDuplicateDenied:true,restraintSeat:2,ownLeak:.6,sameIdsRestart:true}))
})
