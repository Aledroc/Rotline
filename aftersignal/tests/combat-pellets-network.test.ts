import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import test from 'node:test'
import {grant} from '../inventory/actors.ts'
import {loadWeapon} from '../inventory/loadout.ts'
import {initialize} from '../inventory/state.ts'
import {district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {roomTest} from './room.ts'

test('Дробь WS · один патрон, общий урон и сохранение после перезапуска',async()=>{
 const map=buildScene('training'),w=district('training',map),id=randomUUID(),other=randomUUID()
 w.players[id]=spawnHero(w,'mechanic');w.players[other]=spawnHero(w,'medic')
 Object.assign(w.players[id],{x:930,y:910});Object.assign(w.players[other],{x:930,y:908})
 initialize(w,'pellets-network')
 const gun=grant(w,id,'ranged_03');w.players[id].gunId=gun.id
 grant(w,id,'ammo_04',2);assert.equal(loadWeapon(w,id),'');assert.equal(loadWeapon(w,id),'')
 w.mobs=[{x:932,y:910,hp:200,cool:0,stagger:1000}]
 const room=await roomTest(w,5273)
 try{
  const c=await room.join(id),peer=await room.join(other)
  c.send({x:0,y:0,aiming:true,aimX:1,aimY:0})
  await room.until(()=>c.world!.players[id].aiming,'Прицел')
  await room.until(()=>Math.abs(c.world!.players[id].weaponYaw)<.01,'Ствол повернулся к цели')
  c.send({x:1,y:0,key:'hit',inputSeq:1})
  await room.until(()=>peer.world!.mobs[0]?.hp===120,'Суммарный урон у напарника')
  assert.equal(c.world!.players[id].ammo,1)
  await room.until(()=>room.read().mobs[0]?.hp===120,'Урон сохранён')
  await room.restart()
  const again=await room.join(id)
  assert.equal(again.world!.mobs[0].hp,120)
  assert.equal(again.world!.players[id].ammo,1)
 }finally{await room.dispose()}
})
