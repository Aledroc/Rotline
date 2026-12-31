import {test} from 'node:test'
import assert from 'node:assert/strict'
import {district,spawnHero,canSleep} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {initialize,readyActor} from '../inventory/state.ts'
import {grant,rollDrops,personal} from '../inventory/actors.ts'
import {rootOf,verify,move} from '../inventory/ledger.ts'
import {deployBed,attachBed,detachBed,foldBed,sleepBed} from '../inventory/bedding.ts'
import {bedAt,bedComfort,bedWarmth,bedPoint} from '../inventory/bedding-shape.ts'
import {sheltered} from '../survival/conditions.ts'
test('physical base + blanket + pillow, true recovery and scoped rain/occupancy without duplicates',()=>{
 const w=district('training',buildScene('training'));w.mobs=[]
 for(const [i,id] of ['a','b'].entries()){w.players[id]=spawnHero(w,'mechanic',i);Object.assign(w.players[id],{x:900-i*1.2,y:908+i*.15,level:0,online:true,energy:40,alertness:55})}
 const s=initialize(w,'bed-test');for(const id of ['a','b'])readyActor(w,id)
 const p=w.players.a,q=w.players.b,v=grant(w,'a','camp_02'),blanket=grant(w,'b','camp_14'),pillow=grant(w,'b','home_02'),energy=p.energy
 assert.equal(deployBed(w,'a',v),'');assert.equal(p.energy,energy);assert.equal(p.heatUntil,undefined)
 const root=rootOf(s,v),pose=bedAt(w,p);assert.ok(pose);assert.equal(bedComfort(pose.bedding),.86);assert.ok(!sheltered(w,p));assert.ok(verify(s))
 // No sleeping in rain even with a mattress/blanket; shelter is a different object.
 w.settlement.day={rain:1,tempC:15};assert.equal(canSleep(w,p),false);w.settlement.day={rain:0,tempC:15}
 Object.assign(p,bedPoint(pose,0,.62));Object.assign(q,bedPoint(pose,0,-.62));assert.equal(attachBed(w,'b',blanket,v),'');assert.equal(attachBed(w,'b',pillow,v),'');assert.deepEqual(root.contents,[v.id,blanket.id,pillow.id]);assert.equal(move(s,blanket,personal(s,'b','hands')).code,'RESERVED');assert.ok(verify(s))
 Object.assign(p,{...root.where});const furnished=bedAt(w,p)!;assert.ok(bedComfort(furnished.bedding)>.95);assert.equal(bedWarmth(furnished.bedding),4);assert.ok(canSleep(w,p));assert.equal(sleepBed(w,'a',v),'');assert.ok(p.wake>0);assert.match(detachBed(w,'b',pillow),/Освободите/);assert.match(foldBed(w,'b',v),/освободите/)
 Object.assign(q,{...root.where});assert.equal(canSleep(w,q),false);Object.assign(q,bedPoint(pose,0,-.62));Object.assign(p,{...bedPoint(pose,0,.62),wake:0});const loaded=structuredClone(w);rollDrops(loaded);assert.ok(verify(loaded.store!));assert.equal(bedAt(loaded,root.where!)?.bedding.pillow,true)
 assert.equal(detachBed(w,'b',pillow),'');assert.equal(!!bedAt(w,root.where!)?.bedding.pillow,false);assert.equal(foldBed(w,'a',v),'');assert.equal(root.bedYaw,undefined);assert.ok(!bedAt(w,root.where!));assert.equal(root.contents[0],v.id);assert.equal(root.contents[1],blanket.id);assert.ok(verify(s));assert.ok(s.items[pillow.id]);assert.equal(Object.values(s.items).filter(x=>[v.id,blanket.id,pillow.id].includes(x.id)).length,3)
})
