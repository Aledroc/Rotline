import assert from 'node:assert/strict'
import test from 'node:test'
import {advanceVan,normalizeYaw,vanPhysics,vanVelocity,vanFitsLane,type VanPose} from '../worldgen/van-dynamics.ts'
import {visualHistory} from '../network/visual-history.ts'

test('Q2.2 • signed speed, curvature, braking, reverse and swept last valid pose',()=>{
 let from:VanPose={x:0,y:0,level:0,yaw:0,speed:0},checked=0
 const guard=(a:VanPose,b:VanPose)=>{
  const travel=Math.hypot(b.x-a.x,b.y-a.y),turn=Math.abs(normalizeYaw(b.yaw-a.yaw))
  assert.ok(travel+Math.hypot(vanPhysics.halfLength,vanPhysics.halfWidth)*turn<=vanPhysics.sweep+1e-8)
  assert.ok(turn<=travel/vanPhysics.minTurnRadius+1e-7)
  const half=a.yaw+normalizeYaw(b.yaw-a.yaw)/2
  // Translation is along the current heading (or backwards), never a
  // sideways fallback or diagonal drift.
  assert.ok(Math.abs((b.x-a.x)*-Math.sin(half)+(b.y-a.y)*Math.cos(half))<1e-8)
  checked++;return {level:0}
 }
 for(let i=0;i<30;i++)from=advanceVan(from,{x:1,y:1},guard)
 assert.ok(from.x>2&&from.y>0&&from.yaw>.35&&from.yaw<=Math.PI/4+.01)
 assert.ok(from.speed>1&&from.speed<=12)
 let old=from
 for(let i=0;i<40;i++){from=advanceVan(from,{x:-1,y:-1},guard);if(from.speed<-.3)break}
 assert.ok(from.speed<-.3&&from.speed>=-vanPhysics.maxReverse)
 assert.ok(Math.abs(normalizeYaw(from.yaw-old.yaw))<.5,'reverse kept the van body facing forward')
 for(let i=0;i<30;i++)from=advanceVan(from,{x:0,y:0},guard)
 assert.equal(from.speed,0);const parked=from
 assert.deepEqual(advanceVan(parked,{x:0,y:0},()=>{throw Error('idle queried geometry')}),parked)
 // A blocked small arc keeps the last verified exact pose and no hidden yaw.
 const blocked=advanceVan({x:0,y:0,level:0,yaw:0,speed:12},{x:1,y:1},(a,b)=>b.x>.25?undefined:{level:0})
 assert.equal(blocked.speed,0);assert.ok(blocked.x<=.25&&blocked.x>0)
 const blockedTurn=advanceVan(blocked,{x:1,y:1},()=>undefined)
 assert.deepEqual(blockedTurn,blocked);assert.ok(checked>30)
 const v=vanVelocity({yaw:Math.PI/2,speed:-4});assert.ok(Math.abs(v.x)<1e-8);assert.equal(v.y,-4)
 const lane={a:{x:0,y:0},b:{x:10,y:0},width:3},on={x:5,y:0,yaw:0,speed:2,level:0}
 assert.ok(vanFitsLane(on,lane));assert.ok(!vanFitsLane({...on,yaw:Math.PI/2},lane));assert.ok(!vanFitsLane({...on,y:.5},lane))
})
test('Q2.2 • vehicle yaw visual history takes the shortest confirmed arc; neither extrapolation nor input',()=>{
 const hist=visualHistory(),a={x:0,y:0,level:0},b={x:.2,y:0,level:0}
 const spec=(entity:typeof a,yaw:number)=>({key:'van',entity,kind:'vehicle' as const,identity:'driver',maxSpeed:12,local:true,motion:{yaw,step:0,pace:4,crouch:0}})
 hist.capture([spec(a,Math.PI-.08)],100,'scene')
 hist.capture([spec(b,-Math.PI+.08)],150,'scene')
 const mid=hist.pose(b,160),yaw=mid.motion!.yaw
 assert.ok(Math.abs(Math.abs(normalizeYaw(yaw))-Math.PI)<.08)
 assert.equal(hist.pose(b,1000).x,b.x)
 assert.equal(hist.pose(b,1000).motion!.yaw,-Math.PI+.08)
})
