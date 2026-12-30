import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import test from 'node:test'
import {grant} from '../inventory/actors.ts'
import {loadWeapon} from '../inventory/loadout.ts'
import {initialize} from '../inventory/state.ts'
import {district,spawnHero,type Mob} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {roomTest} from './room.ts'

test('Оружие WS · задержка, устранение и выстрел после отключения',async()=>{
 const w=district('training',buildScene('training')),id=randomUUID()
 w.players[id]=spawnHero(w,'mechanic')
 Object.assign(w.players[id],{x:930,y:910})
 initialize(w,'jam-network')
 const gun=grant(w,id,'ranged_01')
 grant(w,id,'ammo_08');grant(w,id,'ammo_01',2)
 assert.equal(loadWeapon(w,id),'')
 gun.jammed=true
 const z:Mob={x:936,y:910,hp:100,cool:0,stagger:1000}
 w.mobs=[z]
 const room=await roomTest(w,5265)
 try{
  const c=await room.join(id)
  assert.equal(c.world!.players[id].weaponFault,'jammed')
  c.send({x:1,y:0,key:'hit',inputSeq:1})
  await room.until(()=>c.world!.players[id].cool>0,'Щелчок')
  assert.equal(c.world!.players[id].ammo,2)
  assert.equal(c.world!.mobs[0].hp,100)
  await room.until(()=>c.world!.players[id].cool===0,'Готовность к устранению')
  c.send({x:0,y:0,key:'KeyR',inputSeq:2})
  await room.until(()=>c.world!.players[id].weaponFault==='clearing','Устранение началось')
  assert.equal('clearJam' in c.world!.players[id],false)
  assert.equal('gunId' in c.world!.players[id],false)
  c.ws.close()
  await room.until(()=>room.read().players[id].online===false,'Отключение сохранено')
  await room.restart()
  const next=await room.join(id)
  assert.equal(next.world!.players[id].weaponFault,'jammed')
  next.send({x:0,y:0,key:'KeyR',inputSeq:3})
  await room.until(()=>next.world!.players[id].weaponFault==='clearing','Повторное устранение')
  await room.until(()=>!next.world!.players[id].weaponFault,'Задержка устранена')
  next.send({x:0,y:0,aiming:true,aimX:1,aimY:0})
  await room.until(()=>next.world!.players[id].aiming,'Прицел')
  await room.until(()=>Math.abs(next.world!.players[id].weaponYaw)<.01,'Ствол повернулся к цели')
  next.send({x:1,y:0,key:'hit',inputSeq:4})
  await room.until(()=>next.world!.mobs[0].hp===77,'Попадание')
  assert.equal(next.world!.players[id].ammo,1)
 }finally{await room.dispose()}
})
