import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import test from 'node:test'
import {grant} from '../inventory/actors.ts'
import {loadWeapon} from '../inventory/loadout.ts'
import {initialize} from '../inventory/state.ts'
import {district,spawnHero,type Mob} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {roomTest} from './room.ts'

test('Выстрел WS · союзник останавливает луч и расходует патрон',async()=>{
 const w=district('training',buildScene('training')),shooter=randomUUID(),ally=randomUUID()
 w.players[shooter]=spawnHero(w,'mechanic')
 w.players[ally]=spawnHero(w,'medic')
 Object.assign(w.players[shooter],{x:930,y:910})
 Object.assign(w.players[ally],{x:933,y:910})
 initialize(w,'combat-network')
 grant(w,shooter,'ranged_01');grant(w,shooter,'ammo_08');grant(w,shooter,'ammo_01',2)
 assert.equal(loadWeapon(w,shooter),'')
 const mob:Mob={x:936,y:910,hp:100,cool:0,stagger:1000}
 w.mobs=[mob]
 const room=await roomTest(w,5264)
 try{
  const a=await room.join(shooter),b=await room.join(ally)
  await room.until(()=>a.world!.players[ally]?.online,'Союзник подключился')
  a.send({x:0,y:0,aiming:true,aimX:1,aimY:0})
  await room.until(()=>a.world!.players[shooter].aiming,'Прицел')
  await room.until(()=>Math.abs(a.world!.players[shooter].weaponYaw)<.01,'Ствол повернулся к цели')
  a.send({x:1,y:0,key:'hit',inputSeq:1})
  await room.until(()=>a.world!.players[shooter].ammo===1,'Первый выстрел')
  assert.equal(a.world!.mobs[0].hp,100)
  assert.equal(a.world!.players[ally].hp,100)
  b.ws.close()
  await room.until(()=>!a.world!.players[ally].online&&a.world!.players[shooter].cool===0,'Линия свободна')
  a.send({x:1,y:0,key:'hit',inputSeq:2})
  await room.until(()=>a.world!.mobs[0].hp===77,'Попадание после ухода союзника')
  assert.equal(a.world!.players[shooter].ammo,0)
 }finally{await room.dispose()}
})
