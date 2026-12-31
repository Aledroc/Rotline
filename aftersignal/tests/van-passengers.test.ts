import assert from 'node:assert/strict'
import test from 'node:test'
import {action,tick} from '../sim.ts'
import {restore} from '../persistence.ts'
import {boardVan,boardPassenger,driveVan,vanExitPoint,leaveVan,parkVan,switchVanSeat,switchVanSeatReason} from '../worldgen/van-control.ts'
import {inVan,vanCount,passengerSeat,vanSeat,seatRevision} from '../worldgen/van-seats.ts'
import {vanDoorSeat} from '../worldgen/van-seat-door.ts'
import {brakeFixture} from './van-brake-fixture.ts'
import {roomOptions,exactIntentOf,useRoom} from '../interiors/actions.ts'
import {inShape,orientedBox} from '../worldgen/shape.ts'
import {ward,scene,idle} from './ward.ts'

test('Фургон: два пассажирских места, один водитель, независимый ввод и безопасный выход/restore',()=>{
 const {w,s,inputs}=ward(4);w.fixed=true;s.items[s.equipment.auto_01].charge=80;const f=brakeFixture(w,scene,'p');s.van.fuel=5000
 Object.assign(w.players.q,f.at(.72,-1.55));Object.assign(w.players.r,f.at(-1.15,1.55));Object.assign(w.players.s,f.at(.72,-1.55))
 assert.equal(vanDoorSeat(w,w.players.p),0);assert.equal(vanDoorSeat(w,w.players.q),1);assert.equal(vanDoorSeat(w,w.players.r),2)
 assert.equal(boardVan(w,'q'),false);assert.ok(boardPassenger(w,'q'));assert.equal(passengerSeat(w,'q'),1)
 const v=w.sites[1];assert.ok(boardVan(w,'p'))
 assert.ok(boardPassenger(w,'r'));assert.equal(passengerSeat(w,'q'),1);assert.equal(passengerSeat(w,'r'),2);assert.equal(vanCount(w),3);assert.equal(boardPassenger(w,'s'),false)
 for(let i=0;i<24;i++)driveVan(w,'p',{x:1,y:1},undefined,12,20)
 assert.ok(v.speed!>1);assert.equal(w.players.q.x,v.x);assert.equal(w.players.r.y,v.y)
 assert.equal(leaveVan(w,'q'),false);assert.ok(switchVanSeatReason(w,'q',2));assert.equal(switchVanSeat(w,'q',2,seatRevision(w)),false);action(w,'q','KeyE',{x:0,y:0});assert.ok(inVan(w,'q'))
 inputs.set('p',{...idle});inputs.set('q',{...idle,x:-1,y:1});inputs.set('r',{...idle,x:1,y:-1})
 for(let i=0;i<30;i++)tick(w,inputs)
 assert.equal(v.speed,0);assert.equal(w.driver,'p');assert.equal(w.players.q.x,v.x);assert.equal(w.players.q.y,v.y)
 const exit=vanExitPoint(w,'q')!;assert.ok(exit);assert.ok(leaveVan(w,'q'));assert.ok(!inVan(w,'q'));assert.ok(inVan(w,'r'))
 assert.ok(!inShape(w.players.q,orientedBox(v,{x:Math.cos(v.yaw!),y:Math.sin(v.yaw!)},2.4,1.04)))
 // Actual empty seat can be taken again, but the same actor cannot occupy two.
 assert.ok(boardPassenger(w,'q'));assert.equal(boardPassenger(w,'q'),false);assert.equal(vanCount(w),3)
 assert.equal(vanDoorSeat(w,exit),1)
 assert.ok(leaveVan(w,'r'));const revision=seatRevision(w),option=roomOptions(w,'q').find(o=>o.op==='van-seat-2')!;assert.equal(option.reason,undefined)
 assert.ok(useRoom(w,'q',exactIntentOf(option)));assert.equal(passengerSeat(w,'q'),2);assert.equal(switchVanSeat(w,'q',1,revision),false)
 assert.ok(switchVanSeat(w,'p',1,seatRevision(w)));assert.equal(w.driver,'');assert.equal(vanSeat(w,'p'),1)
 const charge=s.items[s.equipment.auto_01].charge;assert.ok(switchVanSeat(w,'q',0,seatRevision(w)));assert.equal(w.driver,'q');assert.ok(s.items[s.equipment.auto_01].charge<charge)
 const restored=restore(JSON.parse(JSON.stringify(w)),'training',scene)
 assert.equal(restored.driver,'');assert.equal(vanCount(restored),0);assert.equal(restored.sites[1].speed,0)
 assert.deepEqual({x:restored.sites[1].x,y:restored.sites[1].y,yaw:restored.sites[1].yaw},{x:v.x,y:v.y,yaw:v.yaw})
 assert.ok(Object.values(restored.players).every(p=>!p.online))
})
