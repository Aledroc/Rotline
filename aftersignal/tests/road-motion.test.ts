import test from 'node:test'
import assert from 'node:assert/strict'
import {roadMotionFixture} from './road-motion-fixture.ts'
import {boardRoad,driveRoad,leaveRoad} from '../worldgen/road-control.ts'
import {roadPreviewRequested,roadMotionRead} from '../network/road-driver-basis.ts'
import {commonState,commonFrame,worldFrame} from '../inventory/public.ts'
import {roomSnapshots,snapshotReader} from '../network/snapshots.ts'
import {ownRoadBasis,previewRoad,roadCorrectionSafe,roadPreviewHorizon,roadPreviewLead} from '../network/preview-road.ts'
import {roadPrediction} from '../network/road-prediction.ts'
import {around,cells,distance} from '../worldgen/spatial.ts'
import {hullOverlap,roadBounds} from '../worldgen/road-vehicle-state.ts'
import type {World} from '../sim.ts'
import {verify} from '../inventory/ledger.ts'
const neutral={x:0,y:0,resist:false}
function setup(){
 const f=roadMotionFixture(['a','b']),{world:w,scene,v}=f
 assert(boardRoad(w,'a',v,0,v.revision));roadPreviewRequested(w,'a',true)
 const client={...scene,warm:new Set(cells(around(v,128)))}
 driveRoad(w,'a',v,neutral,undefined,20)
 const basis=roadMotionRead(w,'a');assert(basis,'actual current driver actual neutral physics basis')
 return {...f,w,client,basis}
}

test('actual private road driver basis only negotiated owner, native exact fixed-step and no state change; full/delta removes it',()=>{
 const {w,v,key,client,basis}=setup(),snapshots=roomSnapshots(),read=snapshotReader()
 assert.equal(roadMotionRead(w,'b'),undefined);assert(!('roadMotion' in commonState(w)))
 const current=snapshots.capture(commonFrame(w),w.t,true)!,full=JSON.parse(worldFrame(w,'a',current.full,1))
 assert.deepEqual(full.roadMotion,JSON.parse(JSON.stringify(basis)));assert(!('roadMotion' in JSON.parse(worldFrame(w,'b'))))
 assert(read.read(full)?.roadMotion)
 const publicWorld=JSON.parse(worldFrame(w,'a')) as World,context=ownRoadBasis(publicWorld,'a',client,basis);assert(context)
 assert(!ownRoadBasis(publicWorld,'b',client,basis))
 const bytes=JSON.stringify(w),publicBytes=JSON.stringify(publicWorld),q=previewRoad(client,publicWorld,context.car,basis,basis.pose,{...key,resist:false},50)
 assert(q&&q.speed>0&&distance(q,basis.pose)>.001);assert(roadCorrectionSafe(client,publicWorld,context.car,basis,basis.pose,q))
 assert.equal(JSON.stringify(w),bytes);assert.equal(JSON.stringify(publicWorld),publicBytes)
 w.t++;driveRoad(w,'a',v,key,undefined,20)
 assert(distance(v,q)<1e-8&&Math.abs(v.yaw-q.yaw)<1e-8&&Math.abs(v.speed-q.speed)<1e-8,'same actual native fixed-step, no speculative engine/stock effects')
 // No old witness survives a compact delta following real owner exit or
 // missing current authority. No cadence or shared baseline change.
 w.t++;const next=snapshots.capture(commonFrame(w),w.t,true)!,packet=JSON.parse(worldFrame(w,'a',next.compactFor(full.snapshotTick)??next.full,2))
 assert(!('roadMotion' in packet));const decoded=read.read(packet);assert(decoded&&!('roadMotion' in decoded))
 roadPreviewRequested(w,'a',false);driveRoad(w,'a',v,neutral,undefined,20);assert(!roadMotionRead(w,'a'))
 assert(verify(w.store!))
})

test('real road body/hull collision and exact physical coast/Space brake, unknown surface/tile and stale seat denied',()=>{
 const {w,scene,v,parked,key,client,basis}=setup()
 const control={...key,resist:false}
 let reached=false,compared=0
 for(let i=0;i<160;i++){
  const b=roadMotionRead(w,'a');if(!b)break
  const pub=JSON.parse(worldFrame(w,'a')) as World,c=ownRoadBasis(pub,'a',client,b);assert(c)
  const before=JSON.stringify(pub),q=previewRoad(client,pub,c.car,b,b.pose,control,50);assert(q)
  assert.equal(JSON.stringify(pub),before)
  assert(!hullOverlap(q,roadBounds(v),parked,roadBounds(parked)),'predicted legal whole OBB')
  w.t++;driveRoad(w,'a',v,key,undefined,20);compared++
  assert(distance(v,q)<.003&&Math.abs(v.speed-q.speed)<.02,'native swept state vs preview within current coefficients')
  if(v.speed===0&&Math.abs(b.pose.speed)>3){reached=true;assert(!roadMotionRead(w,'a'),'no witness for actual blocked impact');break}
 }
 assert(reached&&compared>12&&v.condition<100,'genuine parked body blocked same native vehicle, physical damage only on authority')
 assert(!hullOverlap(v,roadBounds(v),parked,roadBounds(parked)))
 // Same isolated initial exact witness cannot be reused against an older
 // or changed current pose/seat, unknown warm tiles or a different surface.
 const f=setup(),pub=JSON.parse(worldFrame(f.w,'a')) as World
 assert(!ownRoadBasis(pub,'a',{...f.client,warm:new Set()},f.basis))
 assert(!ownRoadBasis(pub,'a',f.client,{...f.basis,surface:'unknown'}))
 assert(!ownRoadBasis(pub,'a',f.client,{...f.basis,revision:f.basis.revision+1}))
 const c=ownRoadBasis(pub,'a',f.client,f.basis)!;assert(c)
 const moving=previewRoad(f.client,pub,c.car,c.basis,c.basis.pose,{...f.key,resist:false},50)!;assert(moving.speed>0)
 const coast=previewRoad(f.client,pub,c.car,c.basis,moving,neutral,20)!
 const brake=previewRoad(f.client,pub,c.car,c.basis,moving,{...neutral,resist:true},20)!
 assert(coast.speed>0&&coast.speed<moving.speed&&brake.speed<coast.speed,'actual sedan release uses rolling drag, explicit Space native service brake')
})

test('bounded independent road input clock and exact full sweep correction; life/seat and reconnect reset',()=>{
 const {w,v,key,client,basis}=setup(),pub=JSON.parse(worldFrame(w,'a')) as World,c=ownRoadBasis(pub,'a',client,basis)!
 const r=roadPrediction(),meta={basis,serial:1,life:1,topology:'same-ground'}
 const advance=(p:typeof basis.pose,d:typeof neutral,dt:number)=>previewRoad(client,pub,c.car,basis,p,d,dt)
 const guard=(a:typeof basis.pose,b:typeof basis.pose)=>roadCorrectionSafe(client,pub,c.car,basis,a,b)
 r.record(1,neutral,0);r.accept(meta,1,0);assert(r.pose(0,advance,guard))
 r.record(2,{...key,resist:false},0)
 for(let t=16;t<=144;t+=16)r.pose(t,advance,guard)
 const moving=r.pose(144,advance,guard)!;assert(moving.speed>.2&&distance(moving,basis.pose)>.03)
 r.record(3,neutral,145);const coast=r.pose(165,advance,guard)!;assert(coast.speed>0&&distance(coast,moving)>.001)
 r.record(4,{...neutral,resist:true},166);const brake=r.pose(185,advance,guard)!;assert(brake.speed<coast.speed)
 const stopped=r.pose(roadPreviewHorizon+1,advance,guard)!;assert(distance(stopped,basis.pose)<=roadPreviewLead)
 const frozen=r.pose(1000,advance,guard)!;assert.deepEqual(frozen,stopped);assert(!r.active(1000))
 r.suspend(1001);assert(!r.pose(1002,advance,guard));r.reset();assert(!r.pose(1003,advance,guard))
 assert.equal(v.x,basis.pose.x);assert.equal(v.y,basis.pose.y);assert.equal(v.speed,0)
 assert(leaveRoad(w,'a'));assert(!roadMotionRead(w,'a'))
})
