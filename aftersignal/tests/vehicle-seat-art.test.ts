import test from 'node:test'
import assert from 'node:assert/strict'
import {figure,type Pose,type Piece} from '../characters/rig.ts'
import {defaultLook,outfit} from '../characters/catalog.ts'
const base:Pose={turn:0,time:0,step:0,walk:0,crouch:0},clothing={...outfit(defaultLook),back:''}
test('Native seated bodies across all headings: flexed legs, distinct driver grips and relaxed passenger',()=>{
 for(let turn=0;turn<8;turn++){
  const p={...base,turn},standing=figure(defaultLook,clothing,p),pass=figure(defaultLook,clothing,{...p,vehicleSeat:'passenger'}),drive=figure(defaultLook,clothing,{...p,vehicleSeat:'driver',vehicleSteer:0})
  assert.notDeepEqual(pass.filter(v=>v.id==='thigh'||v.id==='shin'),standing.filter(v=>v.id==='thigh'||v.id==='shin'),`actual knees bent ${turn}`)
  assert.deepEqual(drive.filter(v=>v.id==='thigh'||v.id==='shin'),pass.filter(v=>v.id==='thigh'||v.id==='shin'))
  const hands=(x:readonly Piece[])=>x.filter(v=>v.id==='hand'||v.id==='glove');assert.equal(hands(pass).length,2);assert.equal(hands(drive).length,2);assert.notDeepEqual(hands(drive),hands(pass))
  const ring=drive.find(v=>v.id==='steeringWheel');assert.ok(ring);assert.ok(!pass.some(v=>v.id==='steeringWheel'));assert.ok(!standing.some(v=>v.id==='steeringWheel'))
  for(const band of [-1,0,1] as const){
   const pose=figure(defaultLook,clothing,{...p,vehicleSeat:'driver',vehicleSteer:band}),wheel=pose.find(v=>v.id==='steeringWheel')!,hand=hands(pose)
   assert.equal(Math.sign(wheel.rotation)||0,band*(Math.cos(turn*Math.PI/4)<0?-1:1)||0)
   // The projected grip is on the drawn ring, not floating near a window.
   const cs=Math.cos(wheel.rotation),sn=Math.sin(wheel.rotation)
   for(const h of hand){const dx=h.x-wheel.x,dy=h.y-wheel.y,localX=(dx*cs+dy*sn)/wheel.sx,localY=(-dx*sn+dy*cs)/wheel.sy;assert.ok(Math.abs(Math.abs(localX)-10.4)<.035&&Math.abs(localY+4.4)<.035,`native grip ${turn}/${band}`)}
   if(band!==0)assert.notDeepEqual(hand,hands(drive))
   assert.deepEqual(pose.filter(v=>v.id==='face'||v.id==='torso'),drive.filter(v=>v.id==='face'||v.id==='torso'),'steering does not move body or head')
   assert.deepEqual(figure(defaultLook,clothing,{...p,vehicleSeat:'passenger',vehicleSteer:band}),pass,'passenger never drives the wheel')
  }
 }
})
