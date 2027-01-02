import test from 'node:test'
import assert from 'node:assert/strict'
import {advanceVan,gddWheelLimit,gddWheelLock,normalizeYaw,type VanPose} from '../worldgen/van-dynamics.ts'
import {roadKinds,roadPrototype,roadWheelbase} from '../worldgen/road-prototypes.ts'
import {tractionFor} from '../worldgen/vehicle-traction.ts'
import {roadSteeringFixture} from './road-steering-fixture.ts'
import {boardRoad,driveRoad,leaveRoad} from '../worldgen/road-control.ts'
import {roadMotionRead,roadPreviewRequested} from '../network/road-driver-basis.ts'
import {ownRoadBasis,previewRoad,roadCorrectionSafe} from '../network/preview-road.ts'
import {worldFrame} from '../inventory/public.ts'
import {around,cells,distance} from '../worldgen/spatial.ts'
import {wheelSteerLook} from '../worldgen/vehicle-steering-art.ts'
import type {World} from '../sim.ts'
import {restore} from '../persistence.ts'
import {verify} from '../inventory/ledger.ts'
const degree=180/Math.PI,neutral={x:0,y:0,resist:false},clear=()=>({level:0})
const sameOld=(a:VanPose,b:VanPose)=>{const {wheelAngle,...old}=b;assert.deepEqual(a,old);assert.equal(wheelAngle,0)}
test('GDD actual native axle lengths and 34 to 11 degree speed cap, .35 s return at 20Hz, signed reverse and no stationary body turn; legacy straight/gear/brake exact',()=>{
 const sedan=roadPrototype('sedan'),wheelbase=roadWheelbase('sedan'),grip=tractionFor('asphalt',0,20)
 assert(Math.abs(wheelbase-2.69)<1e-10);assert(Math.abs(gddWheelLimit(0)*degree-34)<1e-10);assert(Math.abs(gddWheelLimit(40/3.6)*degree-22.5)<1e-10);assert(Math.abs(gddWheelLimit(80/3.6)*degree-11)<1e-10);assert.equal(gddWheelLimit(100/3.6),gddWheelLimit(80/3.6))
 assert(roadKinds.every(k=>roadWheelbase(k)>2&&roadWheelbase(k)<4.2))
 const step=(p:VanPose,d:{x:number,y:number},brake=false,newMode=true)=>advanceVan(p,d,clear,sedan.speed,20,1,undefined,sedan.physics,undefined,grip,brake,true,false,newMode?wheelbase:undefined)
 let p:VanPose={x:100,y:100,level:0,yaw:0,speed:.5,wheelAngle:gddWheelLock}
 const before={...p},q=step(p,neutral),metres=(before.speed+q.speed)/40
 assert(q.wheelAngle!>0&&q.wheelAngle!<p.wheelAngle!)
 assert(Math.abs(normalizeYaw(q.yaw-p.yaw)-metres/wheelbase*Math.tan(q.wheelAngle!))<1e-10)
 for(let i=0;i<7;i++)p=step(p,neutral)
 assert.equal(p.wheelAngle,0);assert.equal(p.speed,0)
 const still={...p,wheelAngle:gddWheelLock},stopped=step(still,neutral);assert.equal(stopped.x,still.x);assert.equal(stopped.y,still.y);assert.equal(stopped.yaw,still.yaw)
 const forward=step({...still,wheelAngle:0,speed:2,yaw:0},{x:1,y:1}),back=step({...still,wheelAngle:0,speed:-2,yaw:0},{x:-1,y:-1})
 assert(forward.yaw>0&&forward.wheelAngle!>0&&back.yaw>0&&back.wheelAngle!<0);assert.equal(wheelSteerLook(forward.wheelAngle,0),1);assert.equal(wheelSteerLook(back.wheelAngle,0),-1);assert.equal(wheelSteerLook(0,-1),0);assert.equal(wheelSteerLook(undefined,-1),-1)
 const initial={x:100,y:100,level:0,yaw:0,speed:0},commands=[...Array.from({length:40},()=>({x:1,y:0,resist:false})),...Array.from({length:20},()=>({x:-1,y:0,resist:false})),...Array.from({length:40},()=>({x:0,y:0,resist:true}))]
 let old:VanPose=initial,next:VanPose=initial
 for(const d of commands){old=step(old,d,d.resist,false);next=step(next,d,d.resist);sameOld(old,next)}
 const high=step({...initial,speed:80/3.6,wheelAngle:gddWheelLock},{x:.7,y:.7});assert(Math.abs(high.wheelAngle!)<=gddWheelLimit(80/3.6)+1e-9);assert(Math.abs(high.yaw)<=grip.lateral/(80/3.6)/20+1e-9)
 console.log('ROTLINE_GDD_WHEEL_ANGLE '+JSON.stringify({speedKmh:[0,40,80,100],angle:[0,40,80,100].map(k=>gddWheelLimit(k/3.6)*degree),wheelbase,returnTicks:7,oldStraightGearBrakeSteps:commands.length,reverseAngle:back.wheelAngle!*degree,highAngle:high.wheelAngle!*degree,highYaw:high.yaw}))
})
test('actual mapped sedan: signed turn, exact v3 owner preview, actual return/swept geometry, private v1/v2 legacy and parked lifecycle',()=>{
 const {world:w,scene,v,key,turn,start,road,wheelbase}=roadSteeringFixture(['a','b'])
 assert(boardRoad(w,'a',v,0,v.revision));roadPreviewRequested(w,'a',true)
 const client={...scene,warm:new Set(cells(around(v,128)))}
 const step=(d:{x:number,y:number,resist?:boolean})=>{
  w.t++;driveRoad(w,'a',v,d,undefined,20)
 }
 step(neutral);let basis=roadMotionRead(w,'a');assert(basis?.v===3&&basis.pose.wheelAngle===0&&basis.pose.sideSpeed===0)
 let pub=JSON.parse(worldFrame(w,'a')) as World,context=ownRoadBasis(pub,'a',client,basis);assert(context)
 assert(!roadMotionRead(w,'b'));assert(!JSON.parse(worldFrame(w,'b')).roadMotion)
 assert(!ownRoadBasis(pub,'a',client,{...basis,v:1}));assert(!ownRoadBasis(pub,'a',client,{...basis,pose:{...basis.pose,sideSpeed:4}}));assert(!ownRoadBasis(pub,'a',client,{...basis,pose:{...basis.pose,wheelAngle:1.9}}))
 // Same genuine old v1 snapshot shape remains safe for a new client.
 const {wheelAngle:_,sideSpeed:__,...oldPose}=basis.pose,oldPublic=JSON.parse(JSON.stringify(pub)) as World,oldCar=oldPublic.roadVehicles!.find(a=>a.id===v.id)!
 delete oldCar.sideSpeed
 assert(ownRoadBasis(oldPublic,'a',client,{...basis,v:2,pose:{...oldPose,wheelAngle:0}}))
 delete oldCar.wheelAngle
 assert(ownRoadBasis(oldPublic,'a',client,{...basis,v:1,pose:oldPose}))
 let exact=0,maxAngle=0
 const move=(d:{x:number,y:number,resist?:boolean})=>{
  const b=roadMotionRead(w,'a');assert(b?.v===3)
  const p=JSON.parse(worldFrame(w,'a')) as World,c=ownRoadBasis(p,'a',client,b);assert(c)
  const bytes=JSON.stringify(p),q=previewRoad(client,p,c.car,b,b.pose,{...d,resist:!!d.resist},50);assert(q&&roadCorrectionSafe(client,p,c.car,b,b.pose,q))
  assert.equal(JSON.stringify(p),bytes);step(d)
  assert(distance(v,q)<.003&&Math.abs(normalizeYaw(v.yaw-q.yaw))<.003&&Math.abs(v.speed-q.speed)<.02&&Math.abs(v.wheelAngle!-q.wheelAngle!)<.003&&Math.abs(v.sideSpeed!-q.sideSpeed!)<.003)
  maxAngle=Math.max(maxAngle,Math.abs(v.wheelAngle!));exact++
 }
 for(let i=0;i<10;i++)move(key)
 const first={...v};for(let i=0;i<6;i++)move(turn)
 const turned={...v};assert(Math.abs(normalizeYaw(turned.yaw-first.yaw))>.07&&Math.abs(turned.wheelAngle!)>.07&&turned.speed>0&&Math.abs(turned.sideSpeed!)>.02&&distance(turned,first)>.5)
 let returnTicks=0;while(v.wheelAngle&&returnTicks<7){move(neutral);returnTicks++}
 assert.equal(v.wheelAngle,0);assert(returnTicks>0&&returnTicks<=7)
 for(let i=0;i<20&&v.speed>0;i++)step({...neutral,resist:true})
 const rest={...v};assert.equal(rest.speed,0);step(neutral);assert.equal(v.yaw,rest.yaw);assert.equal(v.x,rest.x);assert.equal(v.y,rest.y)
 assert(leaveRoad(w,'a'));assert(v.wheelAngle===undefined&&v.sideSpeed===undefined&&!roadMotionRead(w,'a'));assert(verify(w.store!))
 const restored=restore(JSON.parse(JSON.stringify(w)),w.region,scene),r=restored.roadVehicles!.find(a=>a.id===v.id)!;assert(!r.driver&&r.speed===0&&r.wheelAngle===undefined&&r.sideSpeed===undefined&&distance(v,r)<1e-10)
 console.log('ROTLINE_ACTUAL_WHEEL_ANGLE_FOCUS '+JSON.stringify({road,vehicle:v.id,wheelbase,exactSteps:exact,travel:distance(v,start),turnYaw:normalizeYaw(turned.yaw-first.yaw)*degree,turnAngle:turned.wheelAngle!*degree,maxAngle:maxAngle*degree,returnTicks,sideSpeed:turned.sideSpeed,privateV3:true,legacyV1V2:true,parked:true}))
})
