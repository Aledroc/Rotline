import assert from 'node:assert/strict'
import test from 'node:test'
import {ward,scene} from './ward.ts'
import {vanFixture} from './van-fixture.ts'
import {vanSpeedLimit,vanStatus} from '../worldgen/van-resources.ts'
import {boardVan,leaveVan,driveVan} from '../worldgen/van-control.ts'
import {advanceVanCooling,coolingTemperature,vanHeatLocked} from '../worldgen/van-cooling.ts'
import {grant,refresh,carrying} from '../inventory/actors.ts'
import {garage} from '../inventory/service.ts'
import {fluid,touch,verify,rootOf} from '../inventory/ledger.ts'
import {restore} from '../persistence.ts'

test('A worn physical radiator loses finite fluid only with the engine on, derates, stalls and remains parked until exit and cooling',()=>{
 const {w,s,run,p}=ward(2),f=vanFixture(w,scene,'p','q'),rad=s.items[s.equipment.auto_05]
 Object.assign(p,{x:f.start.x,y:f.start.y+1.5});rad.durability=10;s.van.coolant=350;s.van.engineTemp=88
 for(let i=0;i<5;i++)advanceVanCooling(w);assert.equal(s.van.coolant,350)
 assert.ok(boardVan(w,'p'))
 run(200);assert.ok(s.van.coolant<350);assert.ok(coolingTemperature(w)>100)
 assert.ok(vanHeatLocked(w));assert.equal(vanSpeedLimit(w,12),0)
 const fuel=s.van.fuel;driveVan(w,'p',{x:1,y:0},undefined,12,20);run(80)
 assert.equal(w.sites[1].speed,0);assert.equal(fuel,s.van.fuel)
 run(220);assert.ok(vanHeatLocked(w),'cool interior must not remotely restart a seated driver')
 assert.ok(leaveVan(w,'p'));run(20);assert.ok(!vanHeatLocked(w));assert.ok(boardVan(w,'p'))
})
test('Cooling service moves the actual spare, preserves the old radiator, and consumes actual coolant only',()=>{
 const {w,s,run,p}=ward(2),f=vanFixture(w,scene,'p','q'),old=s.items[s.equipment.auto_05]
 Object.assign(p,{x:f.start.x,y:f.start.y+1.5});s.van.engineTemp=104;s.van.coolant=40;old.durability=9
 if(!carrying(s,'p','tools_04'))grant(w,'p','tools_04')
 const spare=grant(w,'p','auto_05'),can=grant(w,'p','camp_07');can.fluid=fluid('garage_11',1000);touch(s,can);refresh(w,'p')
 assert.match(garage(w,'p',spare)??'',/горячий/); // thermal interlock, not a no-op from missing parts
 assert.match(garage(w,'p',can)??'',/горячий/)
 assert.equal(s.equipment.auto_05,old.id);assert.equal(can.fluid.ml,1000)
 s.van.engineTemp=74;assert.equal(garage(w,'p',spare),'');assert.equal(s.equipment.auto_05,spare.id);assert.equal(rootOf(s,old).kind,'ground');assert.equal(s.van.coolant,40)
 assert.equal(garage(w,'p',can),'');assert.equal(s.van.coolant,1040);assert.equal(can.fluid,undefined);assert.ok(boardVan(w,'p'))
 run(120);assert.ok(!vanHeatLocked(w));assert.equal(s.van.coolant,1040);assert.equal(vanStatus(w)?.coolantLeak,undefined)
 const saved=restore(JSON.parse(JSON.stringify(w)),'training',scene);assert.equal(saved.store!.van.coolant,1040);assert.equal(saved.store!.van.engineTemp,s.van.engineTemp);assert.equal(saved.store!.equipment.auto_05,spare.id);assert.ok(verify(saved.store!))
})
