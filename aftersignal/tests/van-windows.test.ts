import test from 'node:test'
import assert from 'node:assert/strict'
import {ward,scene} from './ward.ts'
import {brakeFixture} from './van-brake-fixture.ts'
import {vanWindowPart,vanWindowRead,vanWindowPoint,damageVanWindow,cabinWindowLeak} from '../worldgen/van-windows.ts'
import {reachableVanWindow,serviceVanWindow} from '../inventory/van-window-service.ts'
import {roomOptions,exactIntentOf,useRoom} from '../interiors/actions.ts'
import {startSwing,advanceSwing} from '../combat/melee.ts'
import {grant,owned,personal,refresh,ground} from '../inventory/actors.ts'
import {move,rootOf,verify} from '../inventory/ledger.ts'
import {boardVan,boardPassenger,leaveVan} from '../worldgen/van-control.ts'
import {restore} from '../persistence.ts'
import {vehicleWorkshopView} from '../inventory/van-workshop-view.ts'
import {metabolism} from '../survival/conditions.ts'

function fixture(){
 const r=ward(2),{w,s,p,q}=r
 w.fixed=true;s.items[s.equipment.auto_01].charge=80
 const f=brakeFixture(w,scene,'p')
 Object.assign(p,f.at(.72,1.55));Object.assign(q,f.at(.72,-1.55))
 return {...r,f,van:w.sites[1],left:vanWindowPart(s,'left')!,right:vanWindowPart(s,'right')!}
}
test('Independent physical door glass; real melee swing and contextual damage, stale options and side-only physical replacement',()=>{
 const {w,s,p,q,f,left,right,run}=fixture()
 assert.notEqual(left.id,right.id);assert.equal(reachableVanWindow(w,'p'),'left');assert.equal(reachableVanWindow(w,'q'),'right')
 const bat=grant(w,'p','melee_01');assert.equal(move(s,bat,personal(s,'p','hands')).code,'');refresh(w,'p')
 const aim=vanWindowPoint(w,'left')
 assert.ok(startSwing(w,'p',bat,{x:aim.x-p.x,y:aim.y-p.y}))
 w.t+=p.swing!.windup;advanceSwing(w,'p')
 assert.ok(left.durability>0&&left.durability<65);assert.equal(right.durability,100)
 const generation=vanWindowRead(w,'left').generation
 w.t+=1;advanceSwing(w,'p');assert.equal(vanWindowRead(w,'left').generation,generation)
 delete p.swing;p.cool=0
 const action=roomOptions(w,'p').find(x=>x.op==='van-window-smash')
 assert.ok(action);assert.ok(useRoom(w,'p',exactIntentOf(action)));run(30)
 assert.equal(left.durability,0);assert.equal(right.durability,100);assert.ok(vanWindowRead(w,'left').open)
 assert.ok(!useRoom(w,'p',exactIntentOf(action)))
 assert.equal(move(s,bat,ground(s,p)).code,'');refresh(w,'p')
 // Physically different right glass is inaccessible from the left door.
 const spare=grant(w,'p','auto_20');spare.durability=94
 const tool=owned(s,'p','tools_02')[0]??grant(w,'p','tools_02'),key=owned(s,'p','tools_04')[0]??grant(w,'p','tools_04')
 const selected='glass:left:'+vanWindowRead(w,'left').generation
 assert.match(serviceVanWindow(w,'p',spare,'glass:right:0'),/STALE/)
 assert.equal(serviceVanWindow(w,'p',spare,selected),'');assert.equal(s.van.windows!.left,spare.id);assert.equal(vanWindowRead(w,'left').condition,94)
 assert.equal(rootOf(s,left).kind,'ground');assert.equal(right.durability,100);assert.equal(vanWindowRead(w,'left').open,false);assert.ok(tool.durability<100&&key.durability<100);assert.ok(verify(s))
 const saved=restore(JSON.parse(JSON.stringify(w)),'training',scene)
 assert.equal(saved.store!.van.windows!.left,spare.id);assert.equal(saved.store!.van.windows!.right,right.id)
 assert.equal(vanWindowRead(saved,'left').condition,94)
 Object.assign(p,f.at(2.8,0));assert.equal(reachableVanWindow(w,'p'),undefined);const report=vehicleWorkshopView(w,'p');assert.equal(report?.rows.find(row=>row.key==='glass-left')?.value,94);assert.equal(report?.rows.find(row=>row.key==='glass-right')?.value,100)
 // Previously installed aggregate is kept; only an implicit mounted slot is created.
 const legacy=JSON.parse(JSON.stringify(saved)),ls=legacy.store
 const previous=ls.van.windows.right;delete ls.items[previous];ls.roots['van/installed'].contents=ls.roots['van/installed'].contents.filter((k:string)=>k!==previous);ls.equipment.auto_20=spare.id;delete ls.van.windows;delete ls.van.windowGeneration;delete ls.van.windowOpen
 const migrated=restore(legacy,'training',scene),again=restore(JSON.parse(JSON.stringify(migrated)),'training',scene)
 assert.equal(again.store!.van.windows!.left,spare.id);assert.equal(vanWindowRead(again,'right').condition,94);assert.deepEqual(again.store!.van.windows,migrated.store!.van.windows)
})
test('Existing weather once-second survival update leaks through the adjacent broken window, closed other side is partly protected and repair restores cabin',()=>{
 const {w,s,p,q,f}=fixture();w.settlement.day={rain:1,tempC:0,windX:1,windY:0}
 assert.ok(damageVanWindow(w,'left',100));assert.ok(boardVan(w,'p'));assert.ok(boardPassenger(w,'q'))
 assert.equal(cabinWindowLeak(w,'p'),.6);assert.equal(cabinWindowLeak(w,'q'),.22)
 p.vital.wet=0;q.vital.wet=0;p.vital.cold=0;q.vital.cold=0
 for(let n=0;n<150;n++){w.t+=20;metabolism(w,'p',false,false);metabolism(w,'q',false,false)}
 assert.ok(p.vital.wet>q.vital.wet&&p.vital.wet>0);assert.ok(p.vital.cold>q.vital.cold)
 assert.ok(leaveVan(w,'q'));assert.ok(leaveVan(w,'p'));Object.assign(p,f.at(.72,1.55))
 const spare=grant(w,'p','auto_20');grant(w,'p','tools_02');if(!owned(s,'p','tools_04').length)grant(w,'p','tools_04')
 assert.equal(serviceVanWindow(w,'p',spare),'');assert.ok(boardVan(w,'p'));assert.equal(cabinWindowLeak(w,'p'),0)
 const wet=p.vital.wet;for(let n=0;n<50;n++){w.t+=20;metabolism(w,'p',false,false)}
 assert.ok(p.vital.wet<wet);assert.ok(verify(s))
})
