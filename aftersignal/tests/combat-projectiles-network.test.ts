import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import test from 'node:test'
import {grant} from '../inventory/actors.ts'
import {loadWeapon} from '../inventory/loadout.ts'
import {initialize} from '../inventory/state.ts'
import {district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {roomTest} from './room.ts'

test('Снаряд WS · два игрока видят итог и сохранение после перезапуска',async()=>{
 const map=buildScene('training'),w=district('training',map),id=randomUUID(),other=randomUUID()
 w.players[id]=spawnHero(w,'mechanic');w.players[other]=spawnHero(w,'medic')
 Object.assign(w.players[id],{x:930,y:910});Object.assign(w.players[other],{x:930,y:908})
 initialize(w,'projectile-network')
 const gun=grant(w,id,'ranged_09');w.players[id].gunId=gun.id
 grant(w,id,'ammo_06',1);assert.equal(loadWeapon(w,id),'')
 w.mobs=[{x:934,y:910,hp:100,cool:0,stagger:1000}]
 const room=await roomTest(w,5275)
 try{
  const c=await room.join(id),peer=await room.join(other)
  c.send({x:1,y:0,key:'hit',inputSeq:1})
  await room.until(()=>peer.world!.mobs[0]?.hp===64,'Попадание у напарника')
  assert.equal(peer.world!.players[id].ammo,0)
  assert.equal(room.read().mobs[0].hp,64,'Попадание сохранено до сетевого кадра')
  assert.equal(room.read().projectiles.length,0)
  await room.restart()
  const again=await room.join(id)
  assert.equal(again.world!.mobs[0].hp,64)
  assert.equal(again.world!.players[id].ammo,0)
  assert.equal(again.world!.projectiles.length,0)
  const after=again.world!.t
  await room.until(()=>again.world!.t>=after+10,'Тики после перезапуска')
  assert.equal(again.world!.mobs[0].hp,64,'Повторного попадания нет')
 }finally{await room.dispose()}
})
