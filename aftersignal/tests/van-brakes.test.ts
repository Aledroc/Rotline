import test from 'node:test'
import assert from 'node:assert/strict'
import {ward,scene} from './ward.ts'
import {brakeFixture} from './van-brake-fixture.ts'
import {advanceVan,type VanPose} from '../worldgen/van-dynamics.ts'
import {boardVan,driveVan,leaveVan,parkVan} from '../worldgen/van-control.ts'
import {brakeCondition,brakeFactor,brakePart,brakeOption,flushBrakeWear,wearBrakes} from '../worldgen/van-brakes.ts'
import {grant,owned,refresh} from '../inventory/actors.ts'
import {garage} from '../inventory/service.ts'
import {rootOf,verify} from '../inventory/ledger.ts'
import {restore} from '../persistence.ts'
import {vanStatus} from '../worldgen/van-resources.ts'

test('Low physical brake condition changes braking distance and work, hard geometry still stops immediately',()=>{
 const {w,s,p}=ward(2)
 s.items[s.equipment.auto_01].charge=80;w.fixed=true
 const f=brakeFixture(w,scene,'p'),van=w.sites[1]
 assert.ok(boardVan(w,'p'))
 const part=brakePart(s)!
 function stop(condition:number){
  s.van.brakeWear=0;part.durability=condition
  Object.assign(van,f.start,{yaw:f.yaw,speed:10,track:undefined})
  let steps=0
  while(van.speed&&steps++<100)driveVan(w,'p',{x:0,y:0},undefined,12,20)
  assert.equal(van.speed,0);parkVan(w)
  const d=Math.hypot(van.x-f.start.x,van.y-f.start.y)
  assert.ok(brakeCondition(s)!<condition)
  return {d,steps}
 }
 const weak=stop(12),good=stop(96)
 assert.ok(weak.d>good.d*2);assert.ok(weak.steps>good.steps*2)
 const before=brakeCondition(s)
 Object.assign(van,f.start,{speed:0,yaw:f.yaw,track:undefined})
 for(let i=0;i<10;i++)driveVan(w,'p',f.dir,undefined,12,20)
 assert.equal(brakeCondition(s),before,'accelerating should not consume brakes')
 let called=0
 const hit=advanceVan({x:0,y:0,yaw:0,speed:12} as VanPose,{x:0,y:0},(_a,b)=>b.x>.2?undefined:{level:0},12,20,.28,()=>called++)
 assert.equal(hit.speed,0);assert.ok(hit.x<=.2);assert.equal(called,0)
 assert.equal(p.x,van.x);assert.ok(leaveVan(w,'p'))
})
test('Actual kit, jack/key, owner, parked state and revision-safe replacement; exact persisted part and residual wear',()=>{
 const {w,s,p,q}=ward(2)
 s.items[s.equipment.auto_01].charge=80;w.fixed=true
 const f=brakeFixture(w,scene,'p'),old=brakePart(s)!
 old.durability=12;wearBrakes(s,10);assert.ok(s.van.brakeWear!>0)
 const saved=restore(JSON.parse(JSON.stringify(w)),'training',scene)
 assert.equal(saved.store!.equipment.auto_11,old.id);assert.ok(Math.abs(brakeCondition(saved.store!)!-11.96)<.001)
 Object.assign(q,f.at(-6,2));Object.assign(p,f.at(0,1.55))
 const key=owned(s,'p','tools_04')[0]??grant(w,'p','tools_04')
 const spare=grant(w,'p','auto_11');spare.durability=93;assert.equal(rootOf(s,spare).owner,'p')
 assert.match(garage(w,'p',spare)??'',/домкрат/)
 const jack=grant(w,'p','garage_01');assert.equal(rootOf(s,jack).owner,'p');refresh(w,'p')
 const rev=brakeOption(s);assert.ok(boardVan(w,'p'));assert.notEqual(garage(w,'p',spare,rev),'')
 assert.ok(leaveVan(w,'p'));Object.assign(q,f.at(0,-1.55));assert.notEqual(garage(w,'q',spare,rev),'')
 assert.equal(garage(w,'p',spare,rev),'');assert.equal(s.equipment.auto_11,spare.id);assert.equal(rootOf(s,old).kind,'ground');assert.ok(old.durability<12)
 assert.ok(key.durability<100&&jack.durability<100);assert.equal(brakeCondition(s),93);assert.equal(brakeFactor(w),1);assert.equal(vanStatus(w)?.brakeCondition,93)
 assert.notEqual(brakeOption(s),rev);assert.ok(verify(s))
 const again=restore(JSON.parse(JSON.stringify(w)),'training',scene);assert.equal(again.store!.equipment.auto_11,spare.id);assert.equal(brakeCondition(again.store!),93);assert.equal(brakeOption(again.store!),brakeOption(s))
 const legacy=JSON.parse(JSON.stringify(w)),ls=legacy.store;delete ls.items[spare.id];delete ls.equipment.auto_11;delete ls.van.brakeWear;delete ls.van.brakeGeneration
 ls.roots['van/installed'].contents=ls.roots['van/installed'].contents.filter((k:string)=>k!==spare.id)
 const migrated=restore(legacy,'training',scene),second=restore(JSON.parse(JSON.stringify(migrated)),'training',scene)
 assert.equal(migrated.store!.equipment.auto_11,second.store!.equipment.auto_11);assert.equal(brakeCondition(second.store!),100)
 flushBrakeWear(s);assert.ok(verify(s))
})
