import test from 'node:test'
import assert from 'node:assert/strict'
import {bridgeFixture} from './infected-bridge-fixture.ts'
import {moveInScene,ordinaryWalk,runningSpeed,slowWalk,quietWalk} from '../worldgen/locomotion.ts'
import {axis,leftNormal,offset,lerp,fraction,distance2} from '../worldgen/shape.ts'
import {around,cells,distance} from '../worldgen/spatial.ts'
import {trackOf} from '../worldgen/transport.ts'
import type {Position} from '../worldgen/scene.ts'
import {previewFoot,footCorrectionSafe,publicFootEligible} from '../network/preview-foot.ts'
import {continuousPrediction} from '../network/continuous-prediction.ts'
const fixture=()=>bridgeFixture(['a','b'],0)
const controls=(direction:{x:number,y:number})=>({...direction,run:false,slow:false,quiet:false})

test('actual published pedestrian bridge: exact native lane movement and rail, no extra track or mutable state',()=>{
 const {w,scene,bridge}=fixture(),lane=bridge.lane,track=trackOf(lane),u=axis(lane.a,lane.b),side=leftNormal(u)
 const base:Position={...bridge.mid,level:0,track},client={...scene,warm:new Set(cells(around(base,128)))}
 Object.assign(w.players.a,base)
 assert(!publicFootEligible(w,'a'),'track without actual client geometry stays confirmed only')
 assert(publicFootEligible(w,'a',client),'confirmed actual open, warm pedestrian bridge')
 const before=JSON.stringify(w)
 for(const speed of [ordinaryWalk,runningSpeed,slowWalk,quietWalk]){
  const original={...base},predicted={...base}
  for(let i=0;i<5;i++){
   moveInScene(scene,w,original,u,speed)
   const next=previewFoot(client,w,base,predicted,controls(u),50,speed);assert(next)
   Object.assign(predicted,next)
   assert(distance(original,predicted)<1e-8,'same native fixed step in actual lane')
   assert.deepEqual(predicted.track,track)
   assert(footCorrectionSafe(client,w,base,base,predicted))
  }
 }
 const rail:Position={...offset(lerp(lane.a,lane.b,.5),side,lane.width/2-.32-.025),level:0,track}
 const native={...rail},preview=previewFoot(client,w,rail,rail,controls(side),50,ordinaryWalk);assert(preview)
 moveInScene(scene,w,native,side,ordinaryWalk)
 assert(distance(native,preview)<1e-8,'native actual rail and axis fallback unchanged')
 assert(distance2(preview,lane.a,lane.b)<=(lane.width/2-.32)**2+1e-8)
 assert(!footCorrectionSafe(client,w,rail,rail,{...offset(rail,side,.7),level:0,track}),'no correction through native rail')
 assert(!footCorrectionSafe(client,w,base,base,{...base,track:undefined}),'no correction across ground/deck')
 assert(!footCorrectionSafe(client,w,base,base,{...base,track:{lane:track.lane,deck:track.deck+1}}),'same geometry never grants another deck')
 assert.equal(JSON.stringify(w),before,'no world/ledger mutations by local movement/correction')
})

test('actual bridge endpoint, closed/unknown/cold lane and cart/drag rejected; no speculative connector',()=>{
 const {w,scene,bridge}=fixture(),lane=bridge.lane,track=trackOf(lane),u=axis(lane.a,lane.b)
 const nearEnd:Position={...offset(lane.b,{x:-u.x,y:-u.y},.56),level:0,track}
 const client={...scene,warm:new Set(cells(around(nearEnd,128)))},p=w.players.a
 Object.assign(p,nearEnd)
 assert(publicFootEligible(w,'a',client))
 const original={...nearEnd};moveInScene(scene,w,original,u,ordinaryWalk)
 assert(distance(original,nearEnd)>.15,'server is allowed to approach real exit')
 const hold=previewFoot(client,w,nearEnd,nearEnd,controls(u),50,ordinaryWalk);assert(hold)
 assert(distance(hold,nearEnd)<1e-8&&hold.track&&fraction(hold,lane.a,lane.b)>.5,'preview holds at actual guarded end until authority')
 assert(!footCorrectionSafe(client,w,nearEnd,nearEnd,original),'no visual correction into exit guard')
 const cold={...client,warm:new Set<string>()}
 assert(!publicFootEligible(w,'a',cold));assert.equal(previewFoot(cold,w,nearEnd,nearEnd,controls(u),50,ordinaryWalk),undefined)
 w.geo!.blocked.push(lane.way);assert(!publicFootEligible(w,'a',client));assert.equal(previewFoot(client,w,nearEnd,nearEnd,controls(u),50,ordinaryWalk),undefined);w.geo!.blocked.pop()
 p.track={lane:'unknown',deck:track.deck};assert(!publicFootEligible(w,'a',client));p.track=track
 p.carry.cart=true;assert(!publicFootEligible(w,'a',client));assert.equal(previewFoot(client,w,nearEnd,nearEnd,controls(u),50,ordinaryWalk,true),undefined);p.carry.cart=false
 p.vital.drag='unknown';assert(!publicFootEligible(w,'a',client));delete p.vital.drag
})

test('same-lane authority replay is bounded, actual track/deck/exit are hard resets and never replay old position',()=>{
 const {w,scene,bridge}=fixture(),lane=bridge.lane,track=trackOf(lane),u=axis(lane.a,lane.b)
 const base={...bridge.mid,level:0,track},client={...scene,warm:new Set(cells(around(base,128)))}
 const r=continuousPrediction(),motion={yaw:0,step:0,pace:0,crouch:0},authority=(tick:number,ack:number,point:Position,eligible=true)=>({point,tick,ack,serial:1,life:1,topology:'bridge',eligible,motion})
 let anchor:Position=base
 const advance=(from:Parameters<typeof previewFoot>[3],control:Parameters<typeof previewFoot>[4],dt:number)=>previewFoot(client,w,anchor,from,control,dt,ordinaryWalk)
 const guard=(a:Parameters<typeof footCorrectionSafe>[3],b:Parameters<typeof footCorrectionSafe>[4])=>footCorrectionSafe(client,w,anchor,a,b)
 r.record(1,controls({x:0,y:0}),0);r.accept(authority(1,1,base),0);assert(r.pose(0,advance,guard))
 r.record(2,controls(u),0)
 for(let t=16;t<=320;t+=16)r.pose(t,advance,guard)
 const shown=r.pose(320,advance,guard)!;assert(distance(shown,base)>.85);assert.deepEqual(shown.track,track)
 anchor={...offset(base,u,.72),level:0,track};r.accept(authority(5,2,anchor),325)
 const rebased=r.pose(325,advance,guard)!;assert(distance(rebased,shown)<.05)
 r.record(3,controls({x:0,y:0}),326);const stop=r.pose(342,advance,guard)!;assert.equal(stop.motion.pace,0)
 const ground={...bridge.end,level:0};anchor=ground
 r.accept(authority(6,3,ground),380)
 const exited=r.pose(380,advance,guard)!;assert(distance(exited,ground)<1e-8);assert.equal(exited.track,undefined)
 const wrong={...base,track:{lane:track.lane,deck:track.deck+1}};r.accept(authority(7,3,wrong,false),400)
 assert.equal(r.pose(400,advance,guard),undefined);r.reset();assert(!r.active(500))
})
