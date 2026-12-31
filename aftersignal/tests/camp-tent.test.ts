import {test} from 'node:test'
import assert from 'node:assert/strict'
import {district,spawnHero,canSleep} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {readyActor,initialize} from '../inventory/state.ts'
import {grant,rollDrops} from '../inventory/actors.ts'
import {verify,move,rootOf} from '../inventory/ledger.ts'
import {deployTent,foldTent,sleepTent,tentPlacement} from '../inventory/tent.ts'
import {tentAt,tentPoint,underTent,type TentPose} from '../inventory/tent-shape.ts'
import {sheltered,warmth} from '../survival/conditions.ts'
import {personal} from '../inventory/actors.ts'
test('one physical tent, shared scoped roof, no free energy/heat and guarded fold/reload',()=>{
 const w=district('training',buildScene('training'));w.mobs=[]
 for(const [i,id] of ['a','b'].entries()){w.players[id]=spawnHero(w,'mechanic',i);Object.assign(w.players[id],{x:900-i*.35,y:908+i*.15,level:0,online:true,energy:41})}
 const s=initialize(w,'tent-test');for(const id of ['a','b'])readyActor(w,id)
 const p=w.players.a,q=w.players.b,v=grant(w,'a','camp_01'),energy=p.energy
 assert.ok(tentPlacement(w,'a'));assert.equal(deployTent(w,'a',v),'');assert.equal(p.energy,energy);assert.equal(p.heatUntil,undefined);assert.ok(!warmth(w,p))
 const b=rootOf(s,v);assert.equal(b.object,'camp-shelter');assert.equal(b.contents[0],v.id);assert.equal(v.bound,'deployed-tent');assert.ok(verify(s));assert.equal(move(s,v,personal(s,'a','hands')).code,'RESERVED')
 const pose={...b.where!,tentYaw:b.tentYaw!};assert.ok(!sheltered(w,p));Object.assign(q,pose);assert.ok(sheltered(w,q));assert.ok(!warmth(w,q));assert.ok(canSleep(w,q));assert.equal(sleepTent(w,'b',v),'');assert.ok(q.wake>0)
 assert.match(foldTent(w,'a',v),/освободите/);assert.equal(b.contents[0],v.id)
 const restored=structuredClone(w);rollDrops(restored);assert.ok(tentAt(restored,q));assert.ok(verify(restored.store!));assert.ok(underTent(pose,tentPoint(pose,0,0)));assert.ok(!underTent(pose,tentPoint(pose,1.2,0)));assert.ok(!underTent(pose,{...q,level:1}));assert.ok(!underTent(pose,{...q,track:{deck:1} as never}))
 Object.assign(q,{x:p.x-.35,y:p.y+.1,wake:0});assert.equal(foldTent(w,'a',v),'');assert.equal(rootOf(s,v).id,b.id);assert.ok(!tentAt(w,pose));assert.equal(move(s,v,personal(s,'a','hands')).code,'');assert.ok(verify(s));assert.equal(rootOf(s,v).owner,'a')
})
