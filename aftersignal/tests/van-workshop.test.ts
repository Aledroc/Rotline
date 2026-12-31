import assert from 'node:assert/strict'
import test from 'node:test'
import {ward,scene} from './ward.ts'
import {vanFixture} from './van-fixture.ts'
import {boardVan} from '../worldgen/van-control.ts'
import {starterFailed} from '../worldgen/van-resources.ts'
import {roomOptions,useRoom,workRoom,intentOf} from '../interiors/actions.ts'
import {grant,refresh} from '../inventory/actors.ts'
import {garage} from '../inventory/service.ts'
import {restore} from '../persistence.ts'
import {verify} from '../inventory/ledger.ts'
test('Inspect ranges, require a real meter, interrupt safely, then measure, replace and retain both components',()=>{
 const {w,p}=ward(2),f=vanFixture(w,scene,'p','q'),s=w.store!,old=s.items[s.equipment.auto_04]
 Object.assign(p,{x:f.start.x,y:f.start.y+1.50});old.durability=9;s.items[s.equipment.auto_01].charge=80
 assert.equal(boardVan(w,'p'),false)
 const select=(op:string)=>roomOptions(w,'p').find(o=>o.op===op)!
 assert.ok(select('van-inspect')); assert.ok(select('van-measure').reason)
 const simple=intentOf(select('van-inspect'));assert.ok(useRoom(w,'p',simple))
 workRoom(w,'p',true);assert.ok(!p.job);assert.equal(p.notes?.length??0,0)
 assert.ok(useRoom(w,'p',simple));w.t+=60;workRoom(w,'p',false)
 assert.match(p.notes!.at(-1)!,/критический/);assert.doesNotMatch(p.notes!.at(-1)!,/9%/)
 const meter=grant(w,'p','tools_16');refresh(w,'p')
 const full=intentOf(select('van-measure'));assert.equal(select('van-measure').reason,undefined)
 assert.ok(useRoom(w,'p',full));w.t+=120;workRoom(w,'p',false)
 assert.match(p.notes!.at(-1)!,/Стартер: ресурс 9%/);assert.ok(meter.durability<100)
 const wrench=grant(w,'p','tools_04'),spare=grant(w,'p','auto_04');spare.durability=86
 assert.ok(wrench);assert.equal(garage(w,'p',spare),'');assert.equal(s.equipment.auto_04,spare.id)
 assert.equal(s.roots[old.parent].kind,'ground');assert.equal(s.roots[old.parent].where!.x,p.x)
 assert.equal(starterFailed(w),false);assert.ok(boardVan(w,'p'));assert.equal(spare.durability,85.6)
 const back=restore(JSON.parse(JSON.stringify(w)),'training',scene);assert.equal(back.store!.equipment.auto_04,spare.id);assert.ok(verify(back.store!))
})
test('Older geographic saves without a starter gain exactly one factory unit',()=>{
 const {w}=ward(2);const s=w.store!,id=s.equipment.auto_04,b=s.roots['van/installed'];b.contents=b.contents.filter(i=>i!==id);delete s.items[id];delete s.equipment.auto_04
 const back=restore(JSON.parse(JSON.stringify(w)),'training',scene),next=restore(JSON.parse(JSON.stringify(back)),'training',scene);assert.ok(back.store!.equipment.auto_04);assert.equal(next.store!.equipment.auto_04,back.store!.equipment.auto_04)
})
