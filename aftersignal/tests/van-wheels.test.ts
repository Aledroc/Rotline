import test from 'node:test'
import assert from 'node:assert/strict'
import {ward,scene} from './ward.ts'
import {vanFixture} from './van-fixture.ts'
import {wheelSlots,wheelAt,syncWheelCondition,wheelOption,accumulateWheelWear,flushWheelWear,initializeWheels,vanWheelLooks} from '../worldgen/van-wheels.ts'
import {vanSpeedLimit,vanStatus} from '../worldgen/van-resources.ts'
import {wheelLookAt} from '../worldgen/vehicle-art.ts'
import {grant,refresh,carrying} from '../inventory/actors.ts'
import {verify,rootOf,issue} from '../inventory/ledger.ts'
import {garage} from '../inventory/service.ts'
import {wheelService,vanWheelView} from '../inventory/van-wheel-service.ts'
import {vanShockPoint} from '../inventory/shock-service.ts'
import {brakeFixture} from './van-brake-fixture.ts'
import {restore} from '../persistence.ts'
import {vehicleWorkshopView} from '../inventory/van-workshop-view.ts'

test('Each wheel is physical; the weakest limits speed; travel wear is batched by distance, not counted every frame',()=>{
 const {w,s,p}=ward(2);const f=vanFixture(w,scene,'p','q');Object.assign(p,{x:f.start.x+2.85,y:f.start.y})
 assert.equal(new Set(wheelSlots.map(k=>wheelAt(s,k)!.id)).size,4)
 assert.ok(wheelSlots.every(k=>wheelAt(s,k)!.parent==='van/installed'))
 assert.deepEqual(vanWheelLooks(s),[0,0,0,0])
 const map=[1,2,0,1] as const
 assert.deepEqual([wheelLookAt(map,1.43,1),wheelLookAt(map,1.43,-1),wheelLookAt(map,-1.47,1),wheelLookAt(map,-1.47,-1)],[1,2,0,1])
 const before=s.rev;accumulateWheelWear(s,.08);assert.equal(s.rev,before);assert.equal(wheelAt(s,'fl')!.durability,100)
 accumulateWheelWear(s,.06);assert.ok(wheelAt(s,'fl')!.durability<wheelAt(s,'rl')!.durability);assert.equal(s.van.wheelWear,0)
 wheelAt(s,'rr')!.durability=0;syncWheelCondition(s);assert.equal(vanStatus(w)?.tyre,0);assert.deepEqual(vanStatus(w)?.wheelLooks,[0,0,0,2]);assert.ok(vanSpeedLimit(w,12)<4)
 const report=vehicleWorkshopView(w,'p')!;assert.equal(report.rows.filter(x=>x.kind==='wheel').length,4);assert.equal(report.rows.find(x=>x.key==='wheel-rr')?.value,0)
 accumulateWheelWear(s,.08)
 const back=restore(JSON.parse(JSON.stringify(w)),'training',scene)
 assert.equal(back.store!.van.wheelWear,0);assert.equal(back.store!.van.wheels!.rr,s.van.wheels!.rr);assert.ok(verify(back.store!))
})
test('Targeted physical replacement requires exact real wheel reach, tools and matching tyre; stale command and patch consume no wrong item',()=>{
 const {w,s,p}=ward(2);w.fixed=true;s.items[s.equipment.auto_01].charge=80;brakeFixture(w,scene,'p');Object.assign(p,vanShockPoint(w,'rl'))
 const original=wheelAt(s,'rl')!;original.durability=0;wheelAt(s,'fl')!.durability=18;syncWheelCondition(s)
 assert.deepEqual(vanStatus(w)?.wheelLooks,[1,0,2,0]);const spare=grant(w,'p','auto_15');spare.durability=92
 const report=vanWheelView(w,'p')!;assert.equal(report.slot,'rl');const option=report.option;assert.match(wheelService(w,'p',spare,option),/домкрат/);assert.notEqual(garage(w,'p',spare,wheelOption('rl',0)),'')
 const jack=grant(w,'p','garage_01');if(!carrying(s,'p','tools_04'))grant(w,'p','tools_04')
 assert.equal(wheelService(w,'p',spare,option),'');assert.equal(wheelAt(s,'rl')!.id,spare.id);assert.equal(rootOf(s,original).kind,'ground')
 assert.ok(jack.durability<100);assert.equal(wheelAt(s,'fl')!.durability,18);assert.equal(wheelAt(s,'rr')!.durability,100);assert.deepEqual(vanStatus(w)?.wheelLooks,[1,0,0,0])
 const kit=grant(w,'p','garage_06');assert.equal(wheelService(w,'p',kit,option),'STALE_CONTAINER');assert.ok(s.items[kit.id]);Object.assign(p,vanShockPoint(w,'fl'));const current=vanWheelView(w,'p')!;assert.equal(current.slot,'fl');const target=wheelAt(s,'fl')!;assert.equal(wheelService(w,'p',kit,current.option),'');assert.equal(wheelAt(s,'fl')!.id,target.id);assert.equal(target.durability,38);assert.equal(s.items[kit.id],undefined)
 assert.deepEqual(vanStatus(w)?.wheelLooks,[0,0,0,0]);assert.ok(vanSpeedLimit(w,12)>10);assert.ok(verify(s))
})
test('An old aggregate remains mounted at the same condition after one migration; no extra portable spares or refreshed wheels on reload',()=>{
 const {w,s}=ward(2),ids=[...Object.values(s.van.wheels!),...Object.values(s.van.hardware!.hubs),...Object.values(s.van.hardware!.rims)],base=s.roots['van/installed']
 for(const id of ids){base.contents=base.contents.filter(x=>x!==id);delete s.items[id]}
 delete s.van.hardware;delete s.van.wheels;delete s.van.wheelGeneration;delete s.van.wheelMin;delete s.van.wheelWear
 assert.equal(vanWheelLooks(s),undefined)
 const old=issue(s,base,'auto_15');old.durability=24;old.maxDurability=78;s.equipment.auto_15=old.id
 const back=restore(JSON.parse(JSON.stringify(w)),'training',scene),b=back.store!
 assert.equal(wheelAt(b,'fl')!.id,old.id);assert.equal(b.equipment.auto_15,undefined)
 assert.deepEqual(wheelSlots.map(k=>wheelAt(b,k)!.durability),[24,24,24,24]);assert.deepEqual(vanWheelLooks(b),[1,1,1,1])
 assert.ok(wheelSlots.every(k=>wheelAt(b,k)!.maxDurability===78&&rootOf(b,wheelAt(b,k)!).kind==='installed'))
 const count=Object.keys(b.items).length
 const again=restore(JSON.parse(JSON.stringify(back)),'training',scene)
 assert.deepEqual(again.store!.van.wheels,b.van.wheels);assert.equal(Object.keys(again.store!.items).length,count);assert.ok(verify(again.store!))
})
