import test from 'node:test'
import assert from 'node:assert/strict'
import {ward,scene} from './ward.ts'
import {vanFixture} from './van-fixture.ts'
import {boardVan,leaveVan,driveVan} from '../worldgen/van-control.ts'
import {batteryPart,batteryFailure,batteryCapacity,electricalStalled} from '../worldgen/van-electrical.ts'
import {vanStatus} from '../worldgen/van-resources.ts'
import {garage} from '../inventory/service.ts'
import {grant,carrying} from '../inventory/actors.ts'
import {verify,rootOf} from '../inventory/ledger.ts'
import {restore} from '../persistence.ts'
test('An old fixed flag cannot start an empty physical battery; cold start spends 3 points; engine charging requires fuel and intact belt',()=>{
 const {w,s,run,p}=ward(2);const f=vanFixture(w,scene,'p','q');Object.assign(p,{x:f.start.x,y:f.start.y+1.52})
 const b=batteryPart(w)!,belt=s.items[s.equipment.auto_03];b.charge=10
 assert.equal(w.fixed,true);assert.equal(batteryFailure(w),'charge');assert.equal(boardVan(w,'p'),false);assert.equal(b.charge,10)
 run(100);assert.equal(b.charge,10)
 b.charge=22;assert.ok(boardVan(w,'p'));assert.equal(b.charge,19)
 run(120);assert.ok(b.charge>19);assert.ok(vanStatus(w)?.charging)
 const after=b.charge;s.van.fuel=0;run(100);assert.equal(b.charge,after);assert.equal(vanStatus(w)?.charging,undefined)
 assert.ok(leaveVan(w,'p'))
 s.van.fuel=2000;belt.durability=0;b.charge=15.5;assert.ok(boardVan(w,'p'));assert.equal(b.charge,12.5)
 run(1000);assert.ok(electricalStalled(w));assert.equal(b.charge,0);assert.equal(w.sites[1].speed,0)
 const fuel=s.van.fuel;run(100);assert.equal(s.van.fuel,fuel);assert.ok(!vanStatus(w)?.charging)
 assert.ok(leaveVan(w,'p'));assert.ok(!electricalStalled(w));assert.equal(boardVan(w,'p'),false)
})
test('Physical finite pack, health limits, belt replacement and migration preserve actual item state',()=>{
 const {w,s,p,run}=ward(2);const f=vanFixture(w,scene,'p','q');Object.assign(p,{x:f.start.x,y:f.start.y+1.52})
 const b=batteryPart(w)!,oldBelt=s.items[s.equipment.auto_03];b.charge=3;b.durability=40;oldBelt.durability=0
 const block=grant(w,'p','garage_12');assert.equal(block.charge,2)
 assert.equal(garage(w,'p',block),'');assert.equal(block.charge,1);assert.ok(b.charge>15)
 assert.equal(garage(w,'p',block),'');assert.ok(!s.items[block.id]);assert.ok(b.charge<=batteryCapacity(b))
 const empty=grant(w,'p','garage_12');empty.charge=0;const prior=b.charge;assert.equal(garage(w,'p',empty),'NO_CHARGE');assert.equal(b.charge,prior);assert.ok(s.items[empty.id])
 if(!carrying(s,'p','tools_04'))grant(w,'p','tools_04')
 const spare=grant(w,'p','auto_03');spare.durability=90
 assert.equal(garage(w,'p',spare),'');assert.equal(s.equipment.auto_03,spare.id);assert.equal(rootOf(s,oldBelt).kind,'ground')
 assert.ok(boardVan(w,'p'));const before=b.charge;run(140);assert.ok(b.charge>before)
 const saved=restore(JSON.parse(JSON.stringify(w)),'training',scene);assert.equal(saved.store!.equipment.auto_01,b.id);assert.equal(saved.store!.items[b.id].charge,b.charge);assert.equal(saved.store!.equipment.auto_03,spare.id);assert.ok(verify(saved.store!))
 const historical=JSON.parse(JSON.stringify(saved)),hs=historical.store,id=hs.equipment.auto_03;delete hs.items[id];delete hs.equipment.auto_03;hs.roots['van/installed'].contents=hs.roots['van/installed'].contents.filter((k:string)=>k!==id)
 const migrated=restore(historical,'training',scene),again=restore(JSON.parse(JSON.stringify(migrated)),'training',scene)
 assert.equal(again.store!.equipment.auto_03,migrated.store!.equipment.auto_03);assert.equal(again.store!.items[b.id].charge,b.charge)
})
