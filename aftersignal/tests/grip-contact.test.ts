import test from 'node:test'
import assert from 'node:assert/strict'
import {graspMotionFixture} from './grasp-motion-fixture.ts'
import {beginGrasp,clearGrasp,advanceGrasp,graspWindupTicks} from '../infected/grapple.ts'
import {commonState,commonFrame,worldFrame} from '../inventory/public.ts'
import {roomSnapshots,snapshotReader} from '../network/snapshots.ts'
const idle={x:0,y:0,run:false,slow:false,quiet:false}
test('only the current actual locked working arm is a public articulation witness; compact lock and release are exact',()=>{
 const {world:w,p,z}=graspMotionFixture(['a','b'])
 clearGrasp(w,z);z.arms=[45,0];z.legs=[45,0];z.form='crawling';z.appearanceForm='ordinary'
 assert(beginGrasp(w,z,'a'));assert.equal(z.grasp?.arm,1)
 const projected=()=>commonState(w).mobs[0].grab
 assert.deepEqual(projected(),{target:'a',locked:false,windupUntil:w.t+graspWindupTicks})
 const snapshots=roomSnapshots(),read=snapshotReader(),first=snapshots.capture(commonFrame(w),w.t,true)!,full=JSON.parse(worldFrame(w,'b',first.full,1))
 assert.equal(read.read(full)?.mobs[0].grab.arm,undefined)
 for(let i=0;i<graspWindupTicks;i++){w.t++;advanceGrasp(w,z,new Map([['a',idle]]))}
 assert.equal(z.grasp?.lockedAt,w.t);const before=JSON.stringify(w)
 assert.deepEqual(projected(),{target:'a',locked:true,arm:1});assert.equal(JSON.stringify(w),before)
 for(const id of ['a','b']){const publicMob=JSON.parse(worldFrame(w,id)).mobs[0];assert.deepEqual(publicMob.grab,{target:'a',locked:true,arm:1});assert(!('grasp' in publicMob));assert(!('progress' in publicMob.grab))}
 const next=snapshots.capture(commonFrame(w),w.t,true)!,delta=JSON.parse(worldFrame(w,'b',next.compactFor(full.snapshotTick)??next.full,2))
 assert.deepEqual(read.read(delta)?.mobs[0].grab,{target:'a',locked:true,arm:1})
 p.online=false;assert.deepEqual(projected(),{target:'a',locked:true});p.online=true
 z.arms[1]=45;assert.deepEqual(projected(),{target:'a',locked:true});z.arms[1]=0
 const life=p.vital.life;p.vital.life++;assert.deepEqual(projected(),{target:'a',locked:true});p.vital.life=life
 for(let i=0;i<36&&z.grasp;i++){w.t++;advanceGrasp(w,z,new Map([['a',{...idle,resist:true}]]))}
 assert.equal(z.grasp,undefined);assert.equal(projected(),undefined)
 const last=snapshots.capture(commonFrame(w),w.t,true)!,release=JSON.parse(worldFrame(w,'b',last.compactFor(delta.snapshotTick)??last.full,3))
 assert.equal(read.read(release)?.mobs[0].grab,undefined)
 z.grab={target:'a',locked:true,arm:1};assert.deepEqual(projected(),{target:'a',locked:true},'raw legacy marker cannot create a new arm witness')
})
