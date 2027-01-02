import test from 'node:test'
import assert from 'node:assert/strict'
import {graspMotionFixture} from './grasp-motion-fixture.ts'
import {advanceGrasp,graspWindupTicks,held,clearGrasp} from '../infected/grapple.ts'
import {commonFrame,commonState,worldFrame} from '../inventory/public.ts'
import {roomSnapshots,snapshotReader} from '../network/snapshots.ts'
import {publicFootGrasp,publicFootEligible,previewFoot,footCorrectionSafe} from '../network/preview-foot.ts'
import {continuousPrediction,pendingGraspHorizonMs,pendingGraspLead} from '../network/continuous-prediction.ts'
import {moveInScene,ordinaryWalk,runningSpeed} from '../worldgen/locomotion.ts'
import {distance,around,cells} from '../worldgen/spatial.ts'
import type {World} from '../sim.ts'
const publicWorld=(w:World,id='a')=>JSON.parse(worldFrame(w,id)) as World
const zero={x:0,y:0,run:false,slow:false,quiet:false}
test('actual native grasp deadline only confirmed public pending, unknown/multiple/late/locked reject and compact transition is exact',()=>{
 const {world:w,scene,p,z}=graspMotionFixture(['a','b']),client={...scene,warm:new Set(cells(around(p,128)))}
 assert.equal(graspWindupTicks,16);assert.equal(held(w,'a'),false)
 const s=publicWorld(w),mode=publicFootGrasp(s,'a')
 assert.equal(mode.mode,'pending');assert.equal(mode.until,w.t+16)
 assert.deepEqual(s.mobs[0].grab,{target:'a',locked:false,windupUntil:w.t+16});assert(!('grasp' in s.mobs[0]))
 assert(publicFootEligible(s,'a',client,mode));assert(!publicFootEligible(w,'a',client),'raw/unknown is not a public timing witness')
 const old=structuredClone(s);delete old.mobs[0].grab!.windupUntil;assert.equal(publicFootGrasp(old,'a').mode,'blocked')
 const late=structuredClone(s);late.t=mode.until!-5;assert.equal(publicFootGrasp(late,'a').mode,'blocked');assert(!publicFootEligible(late,'a',client))
 const two=structuredClone(s);two.mobs.push({...two.mobs[0],uid:'second'}) 
 assert.equal(publicFootGrasp(two,'a').mode,'blocked')
 const cart=structuredClone(s);cart.players.a.carry.cart=true;assert(!publicFootEligible(cart,'a',client))
 const track=structuredClone(s);track.players.a.track={lane:'unknown',deck:1};assert(!publicFootEligible(track,'a',client))
 const snapshots=roomSnapshots(),read=snapshotReader(),first=snapshots.capture(commonFrame(w),w.t,true)!,full=JSON.parse(worldFrame(w,'a',first.full,1))
 assert.equal(read.read(full)?.mobs[0].grab.windupUntil,mode.until)
 const inputs=new Map([['a',zero]])
 for(let i=0;i<16;i++){w.t++;advanceGrasp(w,z,inputs)}
 assert(held(w,'a'));const locked=publicWorld(w)
 assert.equal(publicFootGrasp(locked,'a').mode,'blocked')
 assert.deepEqual(locked.mobs[0].grab,{target:'a',locked:true,arm:0});assert(!publicFootEligible(locked,'a',client))
 const next=snapshots.capture(commonFrame(w),w.t,true)!,packet=JSON.parse(worldFrame(w,'a',next.compactFor(full.snapshotTick)??next.full,2)),decoded=read.read(packet)
 assert.deepEqual(decoded?.mobs[0].grab,{target:'a',locked:true,arm:0})
 clearGrasp(w,z);w.t++
 assert.equal(publicFootGrasp(publicWorld(w),'a').mode,'none')
 // A raw legacy/forged presentation marker never gains a current deadline.
 z.grab={target:'a',locked:false,windupUntil:w.t+16}
 assert.deepEqual((commonState(w).mobs[0] as typeof z).grab,{target:'a',locked:false})
})
test('actual mobile pending same native capsule, short 100ms/.45m clock stop, exact lock and fresh clear fence without predicted escape',()=>{
 const {world:w,scene,p,control,z}=graspMotionFixture(['a','b']),client={...scene,warm:new Set(cells(around(p,128)))},pub=publicWorld(w),mode=publicFootGrasp(pub,'a')
 const base={x:p.x,y:p.y,level:0},original={...base},before=JSON.stringify(pub)
 assert(publicFootEligible(pub,'a',client,mode));assert(!held(w,'a'))
 moveInScene(scene,w,original,control,ordinaryWalk)
 const predicted=previewFoot(client,pub,base,base,control,50,ordinaryWalk);assert(predicted&&distance(predicted,original)<1e-8)
 assert.equal(JSON.stringify(pub),before,'display cannot mutate grab, actor HP/energy, position, gear or any saved state')
 const rig=continuousPrediction(),motion=p.motion,meta=(tick:number,ack:number,point=base,pending:string|null=mode.key??null,eligible=true)=>({point,tick,ack,serial:1,life:p.vital.life,topology:'same',eligible,motion,pendingGrasp:pending??undefined})
 const advance=(from:Parameters<typeof previewFoot>[3],d:Parameters<typeof previewFoot>[4],ms:number)=>previewFoot(client,pub,base,from,d,ms,d.run?runningSpeed:ordinaryWalk)
 const guard=(a:Parameters<typeof footCorrectionSafe>[3],b:Parameters<typeof footCorrectionSafe>[4])=>footCorrectionSafe(client,pub,base,a,b)
 rig.record(1,zero,0);rig.accept(meta(w.t,1),0);assert(rig.pose(0,advance,guard))
 rig.record(2,{...control,run:true},0)
 for(let t=16;t<=pendingGraspHorizonMs;t+=16)rig.pose(t,advance,guard)
 const capped=rig.pose(101,advance,guard)!;assert(distance(capped,base)>.2&&distance(capped,base)<=pendingGraspLead+.0001)
 const stopped=rig.pose(160,advance,guard)!;assert(distance(capped,stopped)<1e-8&&stopped.motion.pace===0)
 // A geometry correction failure after the short horizon must never
 // run a fresh speculative fallback step from the displayed point.
 const fenced=continuousPrediction();fenced.record(1,zero,0);fenced.accept(meta(w.t,1),0)
 fenced.pose(0,advance,guard);fenced.record(2,control,0);fenced.pose(100,advance,guard)
 let lateAdvances=0;fenced.pose(120,(p,c,ms)=>{lateAdvances++;return advance(p,c,ms)},()=>false)
 assert.equal(lateAdvances,0,'no new fallback movement after pending horizon')
 assert.equal(p.x,base.x);assert.equal(p.hp,100);assert(z.grasp)
 // Authority actually locks: the visual predictor cannot continue stale
 // pending inputs. An actual clear starts from the new confirmed anchor.
 rig.accept(meta(w.t+16,2,base,null,false),170);assert.equal(rig.pose(170,advance,guard),undefined)
 rig.record(3,zero,171);rig.accept(meta(w.t+17,3,base,null,true),180)
 const fresh=rig.pose(180,advance,guard)!;assert(distance(fresh,base)<1e-8)
 assert.equal(fresh.motion.pace,0);rig.reset();assert(!rig.active(190))
 // A genuine actual server-side movement out of reach cancels windup
 // independently of the read-only local display.
 moveInScene(scene,w,p,control,ordinaryWalk);moveInScene(scene,w,p,control,ordinaryWalk)
 advanceGrasp(w,z,new Map([['a',control]]));assert(!z.grasp,'physical authorized actual escape')
})
