import test from 'node:test'
import assert from 'node:assert/strict'
import {continuousPrediction,continuousLead,continuousHorizonMs,type FootControl} from '../network/continuous-prediction.ts'
import type {MotionPoint} from '../network/local-prediction.ts'
const zero={x:0,y:0},right={x:1,y:0},motion={yaw:0,step:0,pace:0,crouch:0,distance:0,quiet:false} // actual full server motion shape
const meta=(tick:number,ack:number,x=0,serial=1,life=1,topology='door0',level=0,eligible=true)=>({point:{x,y:0,level},tick,ack,serial,life,topology,eligible,motion})
const speed=(c:FootControl)=>c.quiet?.9:c.slow?1.7:c.run?6:3.6
const advance=(p:MotionPoint,c:FootControl,ms:number)=>({...p,x:Math.min(continuousLead,p.x+c.x*speed(c)*ms/1000/(Math.hypot(c.x,c.y)||1)),y:p.y+c.y*speed(c)*ms/1000/(Math.hypot(c.x,c.y)||1)})
const safe=()=>true
const close=(a:number,b:number,e=.002)=>assert(Math.abs(a-b)<e,`${a} != ${b}`)
test('actual held client clock independent of snapshots: 750ms bound, gait, repeated heartbeat and release',()=>{
 const r=continuousPrediction(),a=meta(1,1);Object.freeze(a.point)
 r.record(1,zero,0);r.accept(a,0);assert(r.pose(0,advance,safe),'native motion.quiet boolean is not a numeric pose field');assert(!r.active(0))
 r.record(2,right,5)
 const first=r.pose(21,advance,safe)!;close(first.x,.0576);assert(first.motion.pace>2.5&&first.motion.pace<3.6);assert(first.motion.step>0)
 for(let t=37;t<=500;t+=16){if(t%64===37)r.record(100+t,right,t);r.pose(t,advance,safe)}
 const end=r.pose(505,advance,safe)!;close(end.x,1.8);assert(end.motion.pace>3)
 // Same held packet makes no additional fixed movement.
 r.record(1000,right,505);close(r.pose(505,advance,safe)!.x,1.8)
 r.record(1001,zero,505);const stop=r.pose(521,advance,safe)!;close(stop.x,1.8);assert.equal(stop.motion.pace,0)
 close(r.pose(640,advance,safe)!.x,1.8);assert.equal(a.point.x,0)
 const stalled=continuousPrediction();stalled.record(1,zero,0);stalled.accept(meta(1,1),0);stalled.pose(0,advance,safe);stalled.record(2,right,0)
 for(let t=16;t<continuousHorizonMs;t+=16)stalled.pose(t,advance,safe)
 const frozen=stalled.pose(continuousHorizonMs+10,advance,safe)!;close(frozen.x,continuousLead);const later=stalled.pose(1250,advance,safe)!;close(later.x,frozen.x);assert.equal(later.motion.pace,0);assert(!stalled.active(1250))
})
test('continuous authority correction stays bounded and does not replay ACKed heartbeat',()=>{
 const r=continuousPrediction();r.record(1,zero,0);r.accept(meta(1,1),0);r.pose(0,advance,safe)
 r.record(2,right,0);r.record(3,right,100)
 for(let t=16;t<=320;t+=16)r.pose(t,advance,safe)
 const before=r.pose(320,advance,safe)!
 r.accept(meta(5,3,.72),325) // acknowledged accepted input, real server behind client
 const at=r.pose(325,advance,safe)!;assert(Math.abs(at.x-before.x)<.05,'no backward teleport on ordinary delayed authority')
 let last=at.x
 for(let t=341;t<=450;t+=16){const q=r.pose(t,advance,safe)!;assert(q.x>=last-.001&&q.x-last<.15,'held visual movement remains forward');last=q.x}
 r.record(4,zero,451);const released=r.pose(467,advance,safe)!;assert.equal(released.motion.pace,0)
 r.accept(meta(9,4,1.44),490)
 const corrected=r.pose(490,advance,safe)!;assert(Math.abs(corrected.x-released.x)<.2,'bounded release correction')
 // Life/floor/topology are hard native authority changes, not cross-surface lerps.
 r.accept(meta(10,4,2,2,2,'other',1),540)
 const hard=r.pose(540,advance,safe)!;assert.equal(hard.level,1);close(hard.x,2)
})
test('legal wall stops gait, sprint and crouch use their own actual measured stride, hard focus never replays input',()=>{
 const r=continuousPrediction();r.record(1,zero,0);r.accept(meta(1,1),0);r.pose(0,advance,safe);r.record(2,right,0)
 const wall=(p:MotionPoint,c:FootControl,ms:number)=>({...advance(p,c,ms),x:Math.min(.4,advance(p,c,ms).x)})
 for(let t=16;t<=240;t+=16)r.pose(t,wall,(_,q)=>q.x<=.4)
 const hit=r.pose(250,wall,(_,q)=>q.x<=.4)!;close(hit.x,.4);assert.equal(hit.motion.pace,0);const phase=hit.motion.step
 assert.equal(r.pose(300,wall,(_,q)=>q.x<=.4)!.motion.step,phase,'no foot sliding against actual stop')
 r.suspend(300);assert.equal(r.pose(301,advance,safe),undefined);r.record(3,zero,302)
 r.accept(meta(2,2,.4),350);assert.equal(r.pose(350,advance,safe),undefined)
 r.accept(meta(3,3,.4),410);close(r.pose(410,advance,safe)!.x,.4);assert.equal(r.pose(440,advance,safe)!.motion.pace,0)
 r.record(4,{...right,slow:true},440);const crouch=r.pose(490,advance,safe)!;close(crouch.x,.485);assert(crouch.motion.crouch>0);close(crouch.motion.pace,1.7)
 r.record(5,{...right,run:true},490);const run=r.pose(540,advance,safe)!;close(run.x,.785);close(run.motion.pace,6)
 r.record(6,{...right,aiming:true},541)
 const aim=r.pose(557,advance,safe)!;assert(aim.x>run.x);assert.equal(aim.motion.yaw,motion.yaw,'aimed local gait preserves confirmed world weapon yaw')
 r.record(7,{...right,resist:true},558);assert.equal(r.pose(559,advance,safe),undefined)
 r.reset();assert(!r.active(800));assert.equal(r.pose(800,advance,safe),undefined)
})
