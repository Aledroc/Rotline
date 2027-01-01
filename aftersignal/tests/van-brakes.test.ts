import test from 'node:test'
import assert from 'node:assert/strict'
import {ward,scene} from './ward.ts'
import {brakeFixture} from './van-brake-fixture.ts'
import {advanceVan,type VanPose} from '../worldgen/van-dynamics.ts'
import {boardVan,driveVan,leaveVan,parkVan} from '../worldgen/van-control.ts'
import {brakeCondition,brakeFactor,brakePart,flushBrakeWear,wearBrakes} from '../worldgen/van-brakes.ts'
import {grant,owned,refresh} from '../inventory/actors.ts'
import {brakeService,vanBrakeView} from '../inventory/van-brake-service.ts'
import {vanShockPoint} from '../inventory/shock-service.ts'
import {garage} from '../inventory/service.ts'
import {rootOf,verify} from '../inventory/ledger.ts'
import {restore} from '../persistence.ts'
import {vanStatus} from '../worldgen/van-resources.ts'
import {view} from '../inventory/access.ts'
import {quickOptions} from '../hud/quick-actions.ts'

test('Original van actual independent front/rear stops, energy work only, geometry absolute',()=>{
 const {w,s,p}=ward(2);s.items[s.equipment.auto_01].charge=80;w.fixed=true
 const f=brakeFixture(w,scene,'p'),van=w.sites[1];assert.ok(boardVan(w,'p'));const front=brakePart(s,'front')!,rear=brakePart(s,'rear')!
 function stop(fc:number,rc:number){s.van.brakeWear=0;s.van.rearBrake!.wear=0;front.durability=fc;rear.durability=rc;Object.assign(van,f.start,{yaw:f.yaw,speed:10,track:undefined});let steps=0;while(van.speed&&steps++<100)driveVan(w,'p',{x:0,y:0},undefined,12,20);assert.equal(van.speed,0);parkVan(w);const d=Math.hypot(van.x-f.start.x,van.y-f.start.y);assert.ok(brakeCondition(s,'front')!<fc&&brakeCondition(s,'rear')!<rc);return {d,steps}}
 const weak=stop(12,100),rearWeak=stop(100,24),good=stop(96,96);assert.ok(weak.d>good.d*1.25&&rearWeak.d>good.d*1.1,JSON.stringify({weak,rearWeak,good}));const before=brakeCondition(s,'front');Object.assign(van,f.start,{speed:0,yaw:f.yaw,track:undefined});for(let i=0;i<10;i++)driveVan(w,'p',f.dir,undefined,12,20);assert.equal(brakeCondition(s,'front'),before)
 let called=0;const hit=advanceVan({x:0,y:0,yaw:0,speed:12} as VanPose,{x:0,y:0},(_a,b)=>b.x>.2?undefined:{level:0},12,20,.28,()=>called++);assert.equal(hit.speed,0);assert.equal(called,0);assert.equal(p.x,van.x);assert.ok(leaveVan(w,'p'));console.log('ROTLINE_VAN_AXLES '+JSON.stringify({weak,rearWeak,good}))
})
test('Original physical rear service reachable at actual axle, no hood repair, stale/other peer; exact independent old ID and persisted parts',()=>{
 const {w,s,p,q}=ward(2);s.items[s.equipment.auto_01].charge=80;w.fixed=true;const f=brakeFixture(w,scene,'p'),old=brakePart(s,'rear')!,front=brakePart(s,'front')!;old.durability=12;wearBrakes(s,10);assert.ok(s.van.rearBrake!.wear>0)
 const saved=restore(JSON.parse(JSON.stringify(w)),'training',scene);assert.equal(saved.store!.van.rearBrake!.part,old.id);assert.ok(Math.abs(brakeCondition(saved.store!,'rear')!-11.9848)<.001);const frontMount=structuredClone({part:s.equipment.auto_11,g:s.van.brakeGeneration,w:s.van.brakeWear})
 Object.assign(q,f.at(-6,2));Object.assign(p,vanShockPoint(w,'rl'));const key=owned(s,'p','tools_04')[0]??grant(w,'p','tools_04'),spare=grant(w,'p','auto_11');spare.durability=93;assert.equal(rootOf(s,spare).owner,'p');const initial=vanBrakeView(w,'p')!;assert.equal(initial.axle,'rear');assert.match(brakeService(w,'p',spare,initial.option),/домкрат/);assert.notEqual(garage(w,'p',spare),'')
 const jack=grant(w,'p','garage_01');refresh(w,'p');Object.assign(p,vanShockPoint(w,'fl'));assert.notEqual(brakeService(w,'p',spare,initial.option),'');Object.assign(p,vanShockPoint(w,'rl'));assert.ok(quickOptions(w,'p',view(w,'p'),false).options.find(o=>o.id==='van-brakes')?.action);assert.notEqual(brakeService(w,'q',spare,initial.option),'')
 assert.equal(brakeService(w,'p',spare,initial.option),'');assert.equal(s.van.rearBrake!.part,spare.id);assert.equal(rootOf(s,old).kind,'ground');assert.ok(old.durability<12&&key.durability<100&&jack.durability<100);assert.equal(brakePart(s,'front')!.id,front.id);assert.deepEqual({part:s.equipment.auto_11,g:s.van.brakeGeneration,w:s.van.brakeWear},frontMount);assert.equal(brakeFactor(w),1);assert.equal(vanStatus(w)?.brakeRearCondition,93);assert.notEqual(brakeService(w,'p',spare,initial.option),'');assert.ok(verify(s))
 const again=restore(JSON.parse(JSON.stringify(w)),'training',scene);assert.equal(again.store!.van.rearBrake!.part,spare.id);assert.equal(brakeCondition(again.store!,'rear'),93);assert.deepEqual(again.store!.van.rearBrake,s.van.rearBrake);flushBrakeWear(s);assert.ok(verify(s))
})
