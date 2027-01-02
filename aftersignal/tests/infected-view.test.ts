import assert from 'node:assert/strict'
import test from 'node:test'
import {infectedOpenViewFixture,infectedWallViewFixture} from './infected-view-fixture.ts'
import {livingViewCone,inLivingView,calmViewRange,aimViewRange,nearViewRange} from '../infected/view-cone.ts'
import {visible} from '../sim.ts'
import {change} from '../worldgen/scene.ts'
import {visualHistory} from '../network/visual-history.ts'

test('Living infected native view: 150°/32m, aim90°/42m, true near circle, no stale capture, actual same-level wall remains authoritative',()=>{
 const {w,p,front,rear,flank,near,yaw}=infectedOpenViewFixture('p'),before=JSON.stringify(w)
 const sees=(cone:ReturnType<typeof livingViewCone>,q:typeof front)=>inLivingView(cone,q)&&visible(w,p,q)
 const calm=livingViewCone(p,yaw,false),aim=livingViewCone(p,yaw,true),turned=livingViewCone(p,yaw+Math.PI,false)
 assert.deepEqual([front,rear,flank,near].map(q=>sees(calm,q)),[true,false,true,true]);assert.deepEqual([front,rear,flank,near].map(q=>sees(aim,q)),[true,false,false,true]);assert.deepEqual([front,rear,flank,near].map(q=>sees(turned,q)),[false,true,false,true]);assert.equal(JSON.stringify(w),before)
 for(const a of [0,Math.PI/4,Math.PI/2,Math.PI,-Math.PI/2]){
  const calm=livingViewCone(p,a,false),aim=livingViewCone(p,a,true),at=(d:number,offset:number)=>({x:p.x+d*Math.cos(a+offset*Math.PI/180),y:p.y+d*Math.sin(a+offset*Math.PI/180),level:p.level})
  assert.ok(inLivingView(calm,at(calmViewRange,0)));assert.ok(!inLivingView(calm,at(calmViewRange+.001,0)));assert.ok(inLivingView(aim,at(aimViewRange,0)));assert.ok(!inLivingView(aim,at(aimViewRange+.001,0)))
  assert.ok(inLivingView(calm,at(18,75))&&inLivingView(calm,at(18,-75))&&!inLivingView(calm,at(18,75.01)));assert.ok(inLivingView(aim,at(18,45))&&inLivingView(aim,at(18,-45))&&!inLivingView(aim,at(18,45.01)))
  assert.ok(inLivingView(calm,at(nearViewRange,180))&&inLivingView(aim,at(nearViewRange,180)));assert.ok(!inLivingView(calm,at(nearViewRange+.001,180)));assert.ok(!inLivingView(aim,{...at(.1,0),level:(p.level??0)+1}));assert.ok(!inLivingView(aim,{...at(.1,0),track:{lane:'different',deck:1}}))
 }
 const present=visualHistory(),entity={...front},spec={key:'z:'+front.uid,kind:'mob' as const,maxSpeed:3.6,entity,identity:'ordinary',allowExtra:true};present.capture([spec],100,'same');const second={...front,x:front.x+.08};present.capture([{...spec,entity:second}],150,'same');assert.ok(inLivingView(calm,second));assert.ok(!inLivingView(turned,second));present.capture([],200,'same');assert.equal(present.pose(second,220),second);present.capture([{...spec,entity:second}],250,'same');assert.equal(present.pose(second,251).x,second.x)
 const f=infectedWallViewFixture('p'),nearCone=livingViewCone(f.p,f.yaw,false);assert.ok(inLivingView(nearCone,f.z));assert.ok(!visible(f.w,f.p,f.z));change(f.w,f.door.id,{open:true});assert.ok(inLivingView(nearCone,f.z)&&visible(f.w,f.p,f.z));change(f.w,f.door.id,{open:false});assert.ok(!visible(f.w,f.p,f.z))
 console.log('ROTLINE_REAL_INFECTED_VIEW '+JSON.stringify({calm:[true,false,true,true],aim:[true,false,false,true],turned:[false,true,false,true],range:[32,42],angles:[150,90],near:1.5,actualWall:f.door.id,wallOpenClose:true,sameWorld:true,staleCaptureRemoved:true}))
})
