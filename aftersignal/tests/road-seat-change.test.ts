import test from 'node:test'
import assert from 'node:assert/strict'
import {sedanFourFixture} from './sedan-four-fixture.ts'
import {distance} from './road-density-fixture.ts'
import {roadSeat,roadSeatCount,roadSeats,roadCount} from '../worldgen/road-vehicle-state.ts'
import {boardRoad,driveRoad,roadDoorPoint,switchRoadSeat,switchRoadSeatReason} from '../worldgen/road-control.ts'
import {roadBrakeMount} from '../worldgen/road-brakes.ts'
import {roadElectricalPart} from '../worldgen/road-electrical.ts'
import {reachableRoadWindow} from '../inventory/road-window-service.ts'
import {beltPrompt,advanceVehicleBelt} from '../worldgen/vehicle-belts.ts'
import {exactIntentOf,roomOptions,useRoom} from '../interiors/actions.ts'
import {restore} from '../persistence.ts'
import {verify} from '../inventory/ledger.ts'
import {clear,visible} from '../sim.ts'

test('actual four-seat sedan Z free seats only, one shared revision and same physical identities; belt/moving/occupied/invalid/stale denied, actual driver handoff/−4 physical startup and restart',()=>{
 const {world:w,scene,v,ids,route}=sedanFourFixture(['p','q','r','s']),s=w.store!,[a,b,c,d]=ids
 const battery=roadElectricalPart(s,v,'battery')!,keys=structuredClone(s.roadLocks),glass=structuredClone(s.roadWindows),van=structuredClone(s.van);w.players[d].online=false
 assert.ok(boardRoad(w,a,v,0,v.revision));assert.ok(boardRoad(w,b,v,1,v.revision));assert.ok(boardRoad(w,c,v,2,v.revision))
 const position={x:v.x,y:v.y},option=(id:string,target:number)=>roomOptions(w,id).find(x=>x.op==='road-seat-'+target)!
 assert.equal(roomOptions(w,c).filter(o=>o.op.startsWith('road-seat-')||o.op.startsWith('seat-swap-offer-')).length,4);assert.match(roomOptions(w,c).find(o=>o.op==='seat-swap-offer-0')!.label,/Предложить обмен/);assert.ok(!switchRoadSeat(w,c,v,2,0,v.revision));assert.match(option(c,2).reason!,/Ваше место/);assert.equal(option(c,3).reason,undefined);assert.ok(!switchRoadSeat(w,c,v,2,4,v.revision));assert.ok(!switchRoadSeat(w,c,v,1,3,v.revision))
 const stale=exactIntentOf(option(c,3)),prior=v.revision,charge=battery.charge
 assert.ok(useRoom(w,b,exactIntentOf(option(b,3))));assert.equal(v.revision,prior+1);assert.equal(roadSeat(w,b)?.seat,3);assert.ok(!useRoom(w,c,stale));assert.equal(roadSeat(w,c)?.seat,2);assert.equal(battery.charge,charge);assert.equal(roadCount(v),3)
 assert.ok(useRoom(w,b,exactIntentOf(option(b,1))));assert.equal(roadSeat(w,b)?.seat,1);assert.ok(useRoom(w,c,exactIntentOf(option(c,3))));assert.equal(roadSeat(w,c)?.seat,3);assert.equal(reachableRoadWindow(w,c)?.slot,'1-right');assert.equal(battery.charge,charge);assert.equal(distance(w.players[c],position),0)
 const fasten=beltPrompt(w,c)!;assert.ok(fasten.run());w.t+=8;assert.ok(advanceVehicleBelt(w,c));assert.match(option(c,2).reason!,/Отстегните/);assert.ok(!switchRoadSeat(w,c,v,3,2,v.revision));const loosen=beltPrompt(w,c)!;assert.ok(loosen.run());w.t+=8;assert.ok(advanceVehicleBelt(w,c))
 for(let i=0;i<8;i++)driveRoad(w,a,v,route,undefined,20);assert.ok(Math.abs(v.speed)>.05&&distance(v,position)>.3);assert.match(option(c,2).reason!,/остановки/);assert.ok(!switchRoadSeat(w,c,v,3,2,v.revision));for(let i=0;i<60&&v.speed!==0;i++)driveRoad(w,a,v,{x:0,y:0,resist:true},undefined,20);assert.equal(v.speed,0);assert.ok(s.roadWheels![v.id].wear>0)
 const handoffPose={...v},beforeReleaseRev=v.revision;assert.ok(useRoom(w,a,exactIntentOf(option(a,2))));assert.equal(v.revision,beforeReleaseRev+1);assert.equal(v.driver,'');assert.equal(roadSeat(w,a)?.seat,2);assert.equal(v.speed,0);assert.equal(s.roadWheels![v.id].wear,0);assert.equal(roadBrakeMount(s,v.id)!.wear,0);assert.equal(roadBrakeMount(s,v.id,'rear')!.wear,0);assert.equal(s.roadShocks![v.id].wear,0);assert.equal(battery.charge,charge);driveRoad(w,a,v,route,undefined,20);assert.equal(distance(v,handoffPose),0)
 // A failed startup due real insufficient battery never consumes a charge
 // or changes either seat. Restore fixture's known healthy charge only in
 // this focused simulation before the separate successful action.
 const good=battery.charge;battery.charge=14;assert.match(option(c,0).reason!,/Разряжена/);assert.ok(!switchRoadSeat(w,c,v,3,0,v.revision));assert.equal(battery.charge,14);assert.equal(v.driver,'');assert.equal(roadSeat(w,c)?.seat,3);battery.charge=good
 const priorStart=v.revision;assert.ok(useRoom(w,c,exactIntentOf(option(c,0))));assert.equal(v.revision,priorStart+1);assert.equal(v.driver,c);assert.equal(battery.charge,good-4);assert.equal(roadSeat(w,c)?.seat,0);assert.equal(roadCount(v),3);assert.equal(v.rearPassengers![1],'');assert.deepEqual(roadSeats(v),[c,b,a,''])
 assert.ok(!switchRoadSeat(w,c,v,3,0,priorStart));assert.equal(battery.charge,good-4);for(let i=0;i<7;i++)driveRoad(w,c,v,route,undefined,20);assert.ok(distance(v,handoffPose)>.2);for(const id of [a,b,c])assert.equal(distance(w.players[id],v),0)
 const restored=restore(JSON.parse(JSON.stringify(w)),w.region,scene),r=restored.roadVehicles!.find(x=>x.id===v.id)!;assert.deepEqual(roadSeats(r),['','','','']);assert.equal(r.speed,0);assert.equal(roadElectricalPart(restored.store!,r,'battery')!.charge,battery.charge);assert.deepEqual(restored.store!.roadLocks,keys);assert.deepEqual(restored.store!.roadWindows,glass);assert.deepEqual(restored.store!.van,van);assert.ok(verify(restored.store!))
 console.log('ROTLINE_REAL_ROAD_SEAT_CHANGE '+JSON.stringify({vehicle:v.id,staleRejected:true,occupiedRejected:true,ownBeltDenied:true,movingDenied:true,actualDriverRelease:true,actualWearFlushed:true,failedBatteryNoDebit:14,realStartup:[good,good-4],firstTravel:distance(handoffPose,position),secondTravel:distance(v,handoffPose),exactSeats:roadSeats(v),samePhysicalStore:true,restartReleased:true}))
})

test('actual eight-seat minibus own free row and independent glazing through existing shared entrance, no invented entry or owner duplication',()=>{
 const {world:w}=sedanFourFixture(['p','q','r','s']),s=w.store!,v=w.roadVehicles!.find(x=>x.kind==='minibus')!;assert.equal(roadSeatCount(v),8)
 // Actual shared right entrance first available seats; test initial actor
 // placement only before native-authoritative seat entry.
 for(const id of ['p','q']){const p=w.players[id],at=roadDoorPoint(v,2);Object.assign(p,at);assert.ok(clear(w,p)&&visible(w,p,v,false))}
 assert.ok(boardRoad(w,'p',v,2,v.revision));assert.ok(boardRoad(w,'q',v,3,v.revision));const options=roomOptions(w,'p').filter(o=>o.op.startsWith('road-seat-')||o.op.startsWith('seat-swap-offer-'));assert.equal(options.length,8);const target=options.find(o=>o.op==='road-seat-7')!;assert.match(target.label,/Ряд 4 · справа/);assert.ok(!target.reason);assert.ok(useRoom(w,'p',exactIntentOf(target)));assert.equal(roadSeat(w,'p')?.seat,7);assert.equal(roadSeat(w,'q')?.seat,3);assert.equal(reachableRoadWindow(w,'p')?.slot,'3-right');assert.equal(reachableRoadWindow(w,'q')?.slot,'1-right');assert.ok(!switchRoadSeat(w,'q',v,3,7,v.revision));assert.equal(roadCount(v),2);assert.equal(distance(w.players.p,v),0);assert.ok(verify(s))
 console.log('ROTLINE_REAL_ROAD_SEAT_MULTIROW '+JSON.stringify({vehicle:v.id,capacity:8,from:2,to:7,other:3,actualPane:'3-right',sameEntry:true,noDuplicate:true}))
})
