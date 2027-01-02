import test from 'node:test'
import assert from 'node:assert/strict'
import {roadCanFixture,actualCanAtStation,canSide} from './road-can-fuel-fixture.ts'
import {legacySuvPumpFixture} from './vehicle-class-fixture.ts'
import {actualStartupFaults} from './road-stock-fixture.ts'
import {roadCanFuelReason,roadCanFuelToken,roadCanFuelCheck,serviceRoadCanFuel} from '../inventory/road-can-fuel.ts'
import {beginInventory,advanceInventory,ref,stopInventory} from '../inventory/commands.ts'
import {roadClassPrototype} from '../worldgen/road-prototypes.ts'
import {roadDoorPoint,boardRoad} from '../worldgen/road-control.ts'
import {roadRunning} from '../worldgen/road-vehicle-state.ts'
import {stationStock} from '../worldgen/fuel-sites.ts'
import {quickOptions} from '../hud/quick-actions.ts'
import {view} from '../inventory/access.ts'
import {bin,verify,rootOf,fluid,touch} from '../inventory/ledger.ts'
import {grant,refresh} from '../inventory/actors.ts'
import {restore} from '../persistence.ts'
import {duration} from '../characters/work.ts'
import type {World} from '../sim.ts'
import type {Thing,Request} from '../inventory/model.ts'
import type {RoadVehicle} from '../worldgen/road-vehicle-state.ts'
let serial=100
function command(w:World,v:RoadVehicle,can:Thing):Request{return {v:1,type:'UseItem',commandId:'road-can-'+(++serial),inputSeq:serial,from:ref(bin(w.store!,can.parent)!),itemId:can.id,itemRev:can.rev,option:roadCanFuelToken(v)}}
function finish(w:World,id:string){const job=w.players[id].packing!;assert.ok(job);w.t=Math.max(w.t,job.until);return advanceInventory(w,id,false)!}
test('Actual generated empty road tank, two actual finite station cans, exact stale peer/item/seat/side guard and final partial cap, same physical can/other faults/restore',()=>{
 const {w,scene,v,a,b,cans:[can,peer],points,station,sourceAfter}=roadCanFixture(['p','q']),s=w.store!,oldVan=structuredClone(s.van),other=w.roadVehicles!.filter(x=>x!==v).map(x=>[x.id,x.fuelMl]),first=command(w,v,can),second=command(w,v,peer),prior=v.revision
 assert.equal(roadCanFuelCheck(w,b,can,first.option),'NO_ACCESS');assert.equal(roadCanFuelCheck(w,a,can,'["road-can-fuel",null,0]'),'NO_ACCESS');assert.equal(roadCanFuelCheck(w,a,can,roadCanFuelToken(w.roadVehicles!.find(x=>x!==v)!))!=='',true)
 const p=w.players[a],q=w.players[b];Object.assign(p,roadDoorPoint(v,0));assert.match(roadCanFuelReason(w,a,v),/задней боковой/);assert.notEqual(roadCanFuelCheck(w,a,can,first.option),'');Object.assign(p,points[0],{level:1});assert.notEqual(roadCanFuelCheck(w,a,can,first.option),'');Object.assign(p,points[0]);
 v.driver=b;assert.match(roadCanFuelReason(w,a,v),/Остановите/);v.driver='';v.speed=.2;assert.match(roadCanFuelReason(w,a,v),/Остановите/);v.speed=0
 const wrong=grant(w,a,'drink_01');assert.notEqual(roadCanFuelCheck(w,a,wrong,first.option),'');assert.equal(wrong.fluid?.type,'drink_01');// Same genuine compatible can in an isolated wrong-grade test state,
 const correct=structuredClone(peer.fluid!);peer.fluid=fluid('garage_09',650);touch(s,peer);refresh(w,b);assert.equal(rootOf(s,peer).owner,b);assert.notEqual(serviceRoadCanFuel(w,b,peer,second.option).code,'');assert.equal(peer.fluid.ml,650);peer.fluid=correct;touch(s,peer);refresh(w,b);const aReq=command(w,v,can),bReq=command(w,v,peer);assert.equal(beginInventory(w,a,aReq),undefined);assert.equal(beginInventory(w,b,bReq),undefined);assert.ok(w.players[a].packing!.until-w.t>=Math.ceil(duration(p,can)/50));assert.equal(finish(w,a).code,'OK');assert.equal(v.fuelMl,1000);assert.equal(can.fluid?.ml,4000);assert.equal(v.revision,prior+1);assert.equal(finish(w,b).code,'STALE_CONTAINER');assert.equal(peer.fluid?.ml,5000);assert.deepEqual(actualStartupFaults(w,v),['oil','starter']);assert.equal(roadRunning(v),false);assert.equal(stationStock(w,station,'petrol'),sourceAfter)
 const exactReplay=beginInventory(w,a,aReq)!;assert.equal(exactReplay.code,'OK');assert.equal(v.fuelMl,1000);assert.equal(can.fluid?.ml,4000)
 const cancel=command(w,v,peer);assert.equal(beginInventory(w,b,cancel),undefined);assert.equal(stopInventory(w,b)!.code,'INTERRUPTED');assert.equal(v.fuelMl,1000);assert.equal(peer.fluid?.ml,5000)
 const staleItem=command(w,v,can);touch(s,can);assert.equal(beginInventory(w,a,staleItem)!.code,'STALE_CONTAINER');assert.equal(can.fluid?.ml,4000)
 // The same known car just below nominal capacity on a controlled prior
 // save: actual finite partial transfer and no old overflow extension.
 const tank=roadClassPrototype(w,v.kind).tank;v.fuelMl=tank-350;v.fuelRemainder=.2;assert.ok(!roadCanFuelReason(w,a,v));const option=roadCanFuelToken(v);assert.equal(serviceRoadCanFuel(w,a,can,option).code,'');assert.equal(v.fuelMl,tank);assert.equal(v.fuelRemainder,.2);assert.equal(can.fluid?.ml,3650);assert.match(roadCanFuelReason(w,a,v),/Бак заполнен/);assert.notEqual(serviceRoadCanFuel(w,a,can,roadCanFuelToken(v)).code,'');assert.equal(can.fluid?.ml,3650);assert.equal(v.revision,prior+2)
 assert.deepEqual(s.van,oldVan);assert.deepEqual(w.roadVehicles!.filter(x=>x!==v).map(x=>[x.id,x.fuelMl]),other);assert.equal(rootOf(s,can).owner,a);assert.equal(rootOf(s,peer).owner,b);assert.ok(verify(s));const saved=restore(JSON.parse(JSON.stringify(w)),w.region,scene);assert.equal(saved.roadVehicles!.find(x=>x.id===v.id)!.fuelMl,tank);assert.equal(saved.store!.items[can.id].fluid?.ml,3650);assert.equal(saved.store!.items[peer.id].fluid?.ml,5000);assert.deepEqual(saved.store!.van,oldVan);assert.ok(verify(saved.store!));console.log('ROTLINE_REAL_ROAD_CAN_FOCUS '+JSON.stringify({generated:v.id,normalTransfer:1000,partialTransfer:350,capacity:tank,fraction:v.fuelRemainder,stalePeer:5000,source:sourceAfter,can:can.id,remaining:3650,otherFaults:actualStartupFaults(w,v)}))
})
test('Actual previous SUV 65,003ml retained historical excess: absolutely no additional can intake or debit, nominal tank unchanged on true restore',()=>{
 const f=legacySuvPumpFixture(),w=restore(JSON.parse(JSON.stringify(f.world)),f.world.region,f.scene),s=w.store!,v=w.roadVehicles!.find(x=>x.id===f.v.id)!,id='driver';w.players[id].online=true;assert.equal(v.fuelMl,65003);assert.equal(v.legacyFuelOverflow,true);const can=actualCanAtStation(w,id,f.station);try{canSide(w,id,v,1,true)}catch{canSide(w,id,v,-1,true)}const why=roadCanFuelReason(w,id,v);assert.match(why,/Бак сверх номинала/);const token=roadCanFuelToken(v),prior=v.revision;assert.equal(serviceRoadCanFuel(w,id,can,token).code,why);assert.equal(can.fluid?.ml,5000);assert.equal(v.fuelMl,65003);assert.equal(v.revision,prior);assert.equal(v.legacyFuelOverflow,true);assert.ok(verify(s));const saved=restore(JSON.parse(JSON.stringify(w)),w.region,f.scene);assert.equal(saved.roadVehicles!.find(x=>x.id===v.id)!.fuelMl,65003);assert.equal(saved.roadVehicles!.find(x=>x.id===v.id)!.legacyFuelOverflow,true);assert.equal(saved.store!.items[can.id].fluid?.ml,5000);console.log('ROTLINE_REAL_ROAD_CAN_OLD_OVERFLOW '+JSON.stringify({fuel:v.fuelMl,nominal:roadClassPrototype(w,v.kind).tank,unchangedCan:can.fluid?.ml,realCar:v.id}))
})
