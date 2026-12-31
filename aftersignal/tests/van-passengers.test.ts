import assert from 'node:assert/strict'
import test from 'node:test'
import {action,tick} from '../sim.ts'
import {restore} from '../persistence.ts'
import {boardVan,boardPassenger,driveVan,vanExitPoint,leaveVan,parkVan} from '../worldgen/van-control.ts'
import {inVan,vanCount,passengerSeat} from '../worldgen/van-seats.ts'
import {vanFixture} from './van-fixture.ts'
import {inShape,orientedBox} from '../worldgen/shape.ts'
import {ward,scene,idle} from './ward.ts'

test('Фургон: два пассажирских места, один водитель, независимый ввод и безопасный выход/restore',()=>{
 const {w,s,inputs}=ward(4);vanFixture(w,scene,'p','q');s.van.fuel=5000
 const v=w.sites[1];assert.ok(boardVan(w,'p'))
 for(const id of ['q','r','s']){const point=vanExitPoint(w,id);assert.ok(point);Object.assign(w.players[id],point)}
 assert.ok(boardPassenger(w,'q'));assert.ok(boardPassenger(w,'r'));assert.equal(passengerSeat(w,'q'),1);assert.equal(passengerSeat(w,'r'),2);assert.equal(vanCount(w),3);assert.equal(boardPassenger(w,'s'),false)
 for(let i=0;i<24;i++)driveVan(w,'p',{x:1,y:1},undefined,12,20)
 assert.ok(v.speed!>1);assert.equal(w.players.q.x,v.x);assert.equal(w.players.r.y,v.y)
 assert.equal(leaveVan(w,'q'),false);action(w,'q','KeyE',{x:0,y:0});assert.ok(inVan(w,'q'))
 inputs.set('p',{...idle});inputs.set('q',{...idle,x:-1,y:1});inputs.set('r',{...idle,x:1,y:-1})
 for(let i=0;i<30;i++)tick(w,inputs)
 assert.equal(v.speed,0);assert.equal(w.driver,'p');assert.equal(w.players.q.x,v.x);assert.equal(w.players.q.y,v.y)
 const exit=vanExitPoint(w,'q')!;assert.ok(exit);assert.ok(leaveVan(w,'q'));assert.ok(!inVan(w,'q'));assert.ok(inVan(w,'r'))
 assert.ok(!inShape(w.players.q,orientedBox(v,{x:Math.cos(v.yaw!),y:Math.sin(v.yaw!)},2.4,1.04)))
 // Actual empty seat can be taken again, but the same actor cannot occupy two.
 assert.ok(boardPassenger(w,'q'));assert.equal(boardPassenger(w,'q'),false);assert.equal(vanCount(w),3)
 const restored=restore(JSON.parse(JSON.stringify(w)),'training',scene)
 assert.equal(restored.driver,'');assert.equal(vanCount(restored),0);assert.equal(restored.sites[1].speed,0)
 assert.deepEqual({x:restored.sites[1].x,y:restored.sites[1].y,yaw:restored.sites[1].yaw},{x:v.x,y:v.y,yaw:v.yaw})
 assert.ok(Object.values(restored.players).every(p=>!p.online))
})
