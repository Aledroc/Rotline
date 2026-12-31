import test from 'node:test'
import assert from 'node:assert/strict'
import {ward,scene} from './ward.ts'
import {vanFixture} from './van-fixture.ts'
import {oilFilter,oilPressure,oilStalled,engineHealth,oilFailure} from '../worldgen/van-oil.ts'
import {vanSpeedLimit,vanStatus} from '../worldgen/van-resources.ts'
import {boardVan,leaveVan} from '../worldgen/van-control.ts'
import {grant,carrying} from '../inventory/actors.ts'
import {garage} from '../inventory/service.ts'
import {serviceVanEngine} from '../inventory/van-engine-service.ts'
import {verify,fluid,touch,rootOf} from '../inventory/ledger.ts'
import {restore} from '../persistence.ts'
test('Actual low oil and damaged filter cause losses, persistent engine wear, derating and protective stall',()=>{
 const {w,s,p,run}=ward(2);const f=vanFixture(w,scene,'p','q');Object.assign(p,{x:f.start.x,y:f.start.y+1.52})
 const filter=oilFilter(w)!;filter.durability=0;s.van.oil=360;s.van.engineCondition=60;s.van.engineTemp=70
 const before=s.van.oil;run(60);assert.equal(s.van.oil,before);assert.equal(engineHealth(w),60)
 assert.ok(oilPressure(w)<.6);assert.ok(vanStatus(w)?.oilLeak);assert.ok(vanSpeedLimit(w,12)<6)
 assert.ok(boardVan(w,'p'));run(220);assert.ok(oilStalled(w));assert.equal(oilFailure(w),'oil');assert.ok(s.van.oil<150)
 assert.ok(engineHealth(w)<55);assert.equal(w.sites[1].speed,0);assert.equal(vanSpeedLimit(w,12),0)
 const fuel=s.van.fuel,health=engineHealth(w),oil=s.van.oil,battery=s.items[s.equipment.auto_01].charge;run(100)
 assert.equal(s.van.fuel,fuel);assert.equal(engineHealth(w),health);assert.equal(s.van.oil,oil);assert.equal(s.items[s.equipment.auto_01].charge,battery)
 assert.ok(leaveVan(w,'p'));assert.ok(!oilStalled(w));assert.equal(boardVan(w,'p'),false);assert.ok(w.fixed)
})
test('Real oil service uses an actual filter, oil, gasket, lubricant and tool without restoring engine magically',()=>{
 const {w,s,p}=ward(2);const f=vanFixture(w,scene,'p','q');Object.assign(p,{x:f.start.x,y:f.start.y+1.52})
 const old=oilFilter(w)!;old.durability=0;s.van.engineCondition=42;s.van.oil=140;s.van.engineTemp=104
 if(!carrying(s,'p','tools_04'))grant(w,'p','tools_04')
 const filter=grant(w,'p','auto_08'),can=grant(w,'p','camp_07'),gasket=grant(w,'p','salvage_14'),grease=grant(w,'p','salvage_16')
 can.fluid=fluid('garage_10',2000);touch(s,can)
 assert.match(garage(w,'p',filter)??'',/горячий/);assert.match(serviceVanEngine(w,'p',gasket),/горячий/)
 s.van.engineTemp=80;assert.match(serviceVanEngine(w,'p',gasket),/фильтр/)
 assert.equal(garage(w,'p',filter),'');assert.equal(s.equipment.auto_08,filter.id);assert.equal(rootOf(s,old).kind,'ground');assert.equal(s.van.oil,140);assert.equal(engineHealth(w),42)
 assert.match(serviceVanEngine(w,'p',gasket),/масла/);assert.equal(garage(w,'p',can),'');assert.equal(garage(w,'p',can),'');assert.equal(can.fluid,undefined);assert.equal(s.van.oil,2140)
 assert.equal(serviceVanEngine(w,'p',gasket),'');assert.equal(engineHealth(w),56);assert.equal(s.van.oil,1890);assert.equal(s.items[gasket.id],undefined);assert.equal(s.items[grease.id],undefined)
 assert.ok(boardVan(w,'p'));assert.ok(vanSpeedLimit(w,12)>8)
 const saved=restore(JSON.parse(JSON.stringify(w)),'training',scene);assert.equal(saved.store!.equipment.auto_08,filter.id);assert.equal(saved.store!.van.oil,1890);assert.equal(saved.store!.van.engineCondition,56);assert.ok(verify(saved.store!))
 const historical=JSON.parse(JSON.stringify(saved)),hs=historical.store,oldID=hs.equipment.auto_08;delete hs.items[oldID];delete hs.equipment.auto_08;hs.roots['van/installed'].contents=hs.roots['van/installed'].contents.filter((k:string)=>k!==oldID)
 const migrated=restore(historical,'training',scene),again=restore(JSON.parse(JSON.stringify(migrated)),'training',scene);assert.equal(again.store!.equipment.auto_08,migrated.store!.equipment.auto_08);assert.equal(again.store!.van.oil,1890);assert.equal(again.store!.van.engineCondition,56)
})
