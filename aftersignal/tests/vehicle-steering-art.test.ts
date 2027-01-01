import test from 'node:test'
import assert from 'node:assert/strict'
import {advanceVan,type VanPose} from '../worldgen/van-dynamics.ts'
import {vehicleSteering,type SteeringPose} from '../worldgen/vehicle-steering-art.ts'
import {roadPrototype} from '../worldgen/road-prototypes.ts'
import {roadKinds} from '../worldgen/road-vehicle-state.ts'
const base:VanPose={x:100,y:100,level:0,yaw:0,speed:5}
const pose=(v:VanPose,key='van',driver='pilot',maxSpeed=12):SteeringPose=>({key,x:v.x,y:v.y,yaw:v.yaw,speed:v.speed,level:v.level??0,deck:v.track?.deck??0,driver,maxSpeed})
const guard=()=>({level:0})
test('Native fixed-step swept kernel yields signed visual front steering, including reverse and neutral stop',()=>{
 const view=vehicleSteering(),f=advanceVan(base,{x:0,y:1},guard),reverse={...base,speed:-2},b=advanceVan(reverse,{x:-1,y:-1},guard)
 assert.ok(f.yaw>0&&f.speed>0&&b.yaw>0&&b.speed<0)
 view.observe([pose(base),pose(reverse,'road')],1);assert.equal(view.look('van'),0)
 view.observe([pose(f),pose(b,'road')],2);assert.equal(view.look('van'),1);assert.equal(view.look('road'),-1)
 const straight=advanceVan(f,{x:Math.cos(f.yaw),y:Math.sin(f.yaw)},guard)
 view.observe([pose(straight),pose({...b,speed:0},'road')],3);assert.equal(view.look('van'),0);assert.equal(view.look('road'),0)
 const stopped={...straight,speed:0},idle=advanceVan(stopped,{x:0,y:0},guard)
 view.observe([pose(stopped)],4);view.observe([pose(idle)],5);assert.equal(view.look('van'),0);assert.equal(view.look('road'),0)
})
test('All eleven actual road physics prototypes yield steering independent of camera or occupant, invalid transitions neutral',()=>{
 for(const kind of roadKinds){
  const spec=roadPrototype(kind),p={...base,speed:spec.speed},right=advanceVan(p,{x:0,y:-1},guard,spec.speed,20,1,undefined,spec.physics)
  const view=vehicleSteering(),a={...pose(p,kind,'driver',spec.speed),maxYawRate:spec.physics.maxYawRate},b={...pose(right,kind,'driver',spec.speed),maxYawRate:spec.physics.maxYawRate}
  view.observe([a],1);view.observe([b],2);assert.equal(view.look(kind),-1,kind)
  view.observe([{...b,driver:'other'}],3);assert.equal(view.look(kind),0,kind+' occupant transfer')
  view.observe([a],4);view.observe([{...b,x:b.x+100}],5);assert.equal(view.look(kind),0,kind+' teleport')
  view.observe([a],6);view.observe([b],18);assert.equal(view.look(kind),0,kind+' skipped stale sample')
  view.observe([a],19);view.observe([{...b,deck:1}],20);assert.equal(view.look(kind),0,kind+' deck boundary')
  view.reset();assert.equal(view.look(kind),0)
 }
})
