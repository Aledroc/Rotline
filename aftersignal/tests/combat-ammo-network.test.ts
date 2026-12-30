import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import test from 'node:test'
import {grant,refresh} from '../inventory/actors.ts'
import {arm} from '../inventory/loadout.ts'
import {initialize} from '../inventory/state.ts'
import {district,spawnHero,type Mob} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {roomTest} from './room.ts'

test('Оружие WS · пустой патронник, перезарядка и видимый обоим выстрел',async()=>{
 const w=district('training',buildScene('training')),id=randomUUID(),other=randomUUID()
 w.players[id]=spawnHero(w,'mechanic');w.players[other]=spawnHero(w,'medic')
 Object.assign(w.players[id],{x:930,y:910})
 Object.assign(w.players[other],{x:930,y:915})
 initialize(w,'ammo-network')
 const gun=grant(w,id,'ranged_01')
 grant(w,id,'ammo_08');grant(w,id,'ammo_01',2)
 assert.equal(arm(w,id,gun),'')
 refresh(w,id)
 const z:Mob={x:931.7,y:910,hp:100,cool:0,stagger:1000}
 w.mobs=[z]
 const room=await roomTest(w,5267)
 try{
  const c=await room.join(id),peer=await room.join(other)
  assert.equal(c.world!.players[id].weaponDef,'ranged_01')
  assert.equal(c.world!.players[id].weaponAmmo,'ammo_01')
  c.send({x:1,y:0,key:'hit',inputSeq:1})
  await room.until(()=>c.world!.players[id].cool>0,'Пустой спуск')
  assert.equal(c.world!.mobs[0].hp,100)
  assert.equal(c.world!.players[id].ammo,0)
  await room.until(()=>c.world!.players[id].cool===0,'Готовность к перезарядке')
  c.send({x:0,y:0,key:'KeyR',inputSeq:2})
  await room.until(()=>c.world!.players[id].reloading,'Перезарядка началась')
  await room.until(()=>c.world!.players[id].ammo===2&&c.world!.players[id].chamber&&!c.world!.players[id].reloading,'Оружие заряжено')
  c.send({x:1,y:0,key:'hit',inputSeq:3})
  await room.until(()=>peer.world!.mobs[0].hp===77,'Попадание у второго игрока')
  assert.equal(c.world!.players[id].ammo,1)
  await room.until(()=>room.read().players[id].ammo===1,'Заряд сохранён')
  await room.restart()
  const again=await room.join(id)
  assert.equal(again.world!.players[id].ammo,1)
  assert.equal(again.world!.players[id].weaponDef,'ranged_01')
 }finally{await room.dispose()}
})
