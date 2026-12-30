import assert from 'node:assert/strict'
import test from 'node:test'
import {grant,personal} from '../inventory/actors.ts'
import {loadWeapon,unload} from '../inventory/loadout.ts'
import {move,verify} from '../inventory/ledger.ts'
import {commonFrame} from '../inventory/public.ts'
import {restore} from '../persistence.ts'
import {action,tick} from '../sim.ts'
import {idle,scene,ward} from './ward.ts'

for(const [model,round] of [['ranged_04','ammo_04'],['ranged_06','ammo_03']] as const){
 test('Ручной затвор · действие, прерывание и восстановление '+model,()=>{
  const {w,p,s,inputs}=ward(1),gun=grant(w,'p',model)
  Object.assign(p,{x:930,y:910,gunId:gun.id})
  grant(w,'p',round,2)
  assert.equal(loadWeapon(w,'p'),'')
  assert.equal(loadWeapon(w,'p'),'')
  action(w,'p','hit',{x:1,y:0},false,undefined,()=>.5)
  assert.equal(p.ammo,1);assert.equal(p.chamber,false);assert.equal(gun.needsCycle,true)
  assert.equal(loadWeapon(w,'p'),'Требуется передёрнуть затвор · R')
  assert.equal(JSON.parse(commonFrame(w)+'}').players.p.weaponCycle,'needed')
  p.cool=0
  action(w,'p','hit',{x:1,y:0},false,undefined,()=>.5)
  assert.equal(p.ammo,1);assert.equal(p.notice?.text,'Требуется передёрнуть затвор · R')
  p.cool=0;action(w,'p','KeyR',{x:1,y:0})
  assert.equal(p.cycleWeapon?.gun,gun.id)
  tick(w,new Map([['p',{...idle,x:1}]]))
  assert.equal(p.cycleWeapon,undefined);assert.equal(gun.needsCycle,true)
  action(w,'p','KeyR',{x:1,y:0})
  const next=restore(JSON.parse(JSON.stringify(w)),'training',scene)
  assert.equal(next.players.p.cycleWeapon,undefined)
  assert.equal(next.store!.items[gun.id].needsCycle,true)
  assert.equal(next.players.p.chamber,false)
  action(w,'p','Escape',{x:0,y:0})
  action(w,'p','KeyR',{x:1,y:0})
  for(let n=0;n<11;n++)tick(w,inputs)
  assert.equal(p.chamber,false);assert.equal(gun.needsCycle,true)
  tick(w,inputs)
  assert.equal(p.chamber,true);assert.equal(gun.needsCycle,undefined);assert.equal(p.ammo,1)
  action(w,'p','hit',{x:1,y:0},false,undefined,()=>.5)
  assert.equal(p.ammo,0);assert.equal(p.chamber,false)
  assert.ok(verify(s))
 })
}

test('Ручной затвор · разрядка отменяет необходимость досылания',()=>{
 const {w,p,s}=ward(1),gun=grant(w,'p','ranged_04')
 Object.assign(p,{x:930,y:910,gunId:gun.id});grant(w,'p','ammo_04',2)
 assert.equal(loadWeapon(w,'p'),'');assert.equal(loadWeapon(w,'p'),'')
 action(w,'p','hit',{x:1,y:0},false,undefined,()=>.5)
 assert.equal(gun.needsCycle,true)
 assert.equal(unload(w,'p'),'')
 assert.equal(gun.needsCycle,undefined);assert.equal(p.ammo,0)
 assert.ok(verify(s))
})

test('Ручной затвор · ранение прерывает действие без потери патрона',()=>{
 const {w,p,inputs}=ward(1),gun=grant(w,'p','ranged_04')
 Object.assign(p,{x:930,y:910,gunId:gun.id});grant(w,'p','ammo_04',2)
 assert.equal(loadWeapon(w,'p'),'');assert.equal(loadWeapon(w,'p'),'')
 action(w,'p','hit',{x:1,y:0},false,undefined,()=>.5)
 p.cool=0;action(w,'p','KeyR',{x:1,y:0});p.hp--
 tick(w,inputs)
 assert.equal(p.cycleWeapon,undefined);assert.equal(gun.needsCycle,true)
 assert.equal(p.ammo,1);assert.equal(p.chamber,false)
})

test('Ручной затвор · оставшееся без патронов оружие можно снова зарядить',()=>{
 const {w,p,s}=ward(1),gun=grant(w,'p','ranged_04')
 gun.needsCycle=true;p.gunId=gun.id;grant(w,'p','ammo_04',1)
 assert.equal(loadWeapon(w,'p'),'')
 assert.equal(gun.needsCycle,undefined);assert.equal(p.ammo,1);assert.equal(p.chamber,true)
 assert.ok(verify(s))
})

test('Ручной затвор · предмет в другой руке не превращает выстрел в удар',()=>{
 const {w,p,s}=ward(1),gun=grant(w,'p','ranged_04')
 Object.assign(p,{x:930,y:910,gunId:gun.id});grant(w,'p','ammo_04',2)
 assert.equal(loadWeapon(w,'p'),'');assert.equal(loadWeapon(w,'p'),'')
 action(w,'p','hit',{x:1,y:0},false,undefined,()=>.5)
 const light=grant(w,'p','power_13')
 assert.equal(move(s,light,personal(s,'p','hands')).code,'')
 w.mobs=[{x:931,y:910,hp:100,cool:0,stagger:1000}]
 p.cool=0;action(w,'p','hit',{x:1,y:0},false,undefined,()=>.5)
 assert.equal(w.mobs[0].hp,100);assert.equal(p.ammo,1)
 assert.equal(p.notice?.text,'Требуется передёрнуть затвор · R')
})
