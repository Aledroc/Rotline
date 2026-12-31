import assert from 'node:assert/strict'
import test from 'node:test'
import {localPrediction,type MotionPoint,type MotionGrant,type Control} from '../network/local-prediction.ts'

const zero={x:0,y:0},right={x:1,y:0},down={x:0,y:1}
const close=(a:number,b:number)=>assert(Math.abs(a-b)<1e-8,`${a} != ${b}`)
const meta=(tick:number,ack:number,x=0,y=0,serial=1,life=1,topology='door0')=>({point:{x,y,level:0},tick,ack,serial,life,topology})
const grant=(tick:number,ack:number,control:Control,serial=1,life=1):MotionGrant=>({v:1,tick,ack,control,serial,life})
const advance=(p:MotionPoint,d:Control,ms:number)=>({...p,x:p.x+d.x*3.6*ms/1000,y:p.y+d.y*3.6*ms/1000})
test('held control replay: immediate fractional pose, ACK pruning, heartbeat not a tick, stop and cap',()=>{
 const r=localPrediction(),initial=meta(1,1)
 Object.freeze(initial.point)
 r.record(1,zero,0);r.accept(initial,grant(1,1,zero),0)
 assert(!r.active(0));close(r.pose(0,advance)!.x,0)
 r.record(2,right,5);assert(r.active(21));close(r.pose(21,advance)!.x,.0576)
 r.record(3,right,25);close(r.pose(45,advance)!.x,.144) // no extra step per heartbeat
 r.accept(meta(2,2,.18),grant(2,2,right),55)
 close(r.pose(70,advance)!.x,.234)
 r.record(4,down,75);const corner=r.pose(95,advance)!;close(corner.x,.252);close(corner.y,.072)
 r.record(5,zero,100);const stop=r.pose(110,advance)!;close(stop.x,.252);close(stop.y,.09)
 r.accept(meta(3,5,.36),grant(3,5,zero),115);close(r.pose(130,advance)!.x,.36);assert(!r.active(130))
 r.record(6,right,130);const max=r.pose(215,advance)!;close(max.x,.36+.085*3.6)
 assert.equal(r.pose(216,advance),undefined) // grant no longer fresh
 assert.equal(initial.point.x,0)
 // Unsupported state, geometry refusal and invalidated ACK cannot produce a local pose.
 r.accept(meta(4,6,.45),grant(4,6,right),220);r.record(7,{...right,run:true},225)
 assert.equal(r.pose(230,advance),undefined)
 r.record(8,right,235);r.accept(meta(5,8,.50),grant(5,8,right),240)
 assert.equal(r.pose(250,()=>undefined),undefined) // collision/geometry veto
 r.accept(meta(6,8,.52,0,2,1,'door1'),grant(6,8,right,2),260)
 assert.equal(r.pose(261,advance),undefined) // map/topology changed
 r.accept(meta(7,8,.54,0,2,1,'door1'),grant(7,8,right,2),310)
 assert(r.pose(320,advance))
 r.suspend(320);assert.equal(r.pose(321,advance),undefined)
 r.reset();assert(!r.active(400))
})

