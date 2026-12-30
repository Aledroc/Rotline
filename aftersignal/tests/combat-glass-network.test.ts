import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import test from 'node:test'
import {grant} from '../inventory/actors.ts'
import {loadWeapon} from '../inventory/loadout.ts'
import {initialize} from '../inventory/state.ts'
import {district,spawnHero,type Mob} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {paneFixture} from './glass-fixture.ts'
import {roomTest} from './room.ts'

test('Стекло WS · окно, ослабленный выстрел и состояние после перезапуска',async()=>{
 const map=buildScene('training'),w=district('training',map),id=randomUUID(),other=randomUUID()
 w.players[id]=spawnHero(w,'mechanic');w.players[other]=spawnHero(w,'medic')
 const fixture=paneFixture(w,map,'window')
 Object.assign(w.players[id],fixture.from)
 const d={x:fixture.to.x-fixture.from.x,y:fixture.to.y-fixture.from.y},len=Math.hypot(d.x,d.y)
 Object.assign(w.players[other],{x:fixture.from.x-d.y/len*2,y:fixture.from.y+d.x/len*2,level:fixture.from.level})
 initialize(w,'glass-network')
 grant(w,id,'ranged_01');grant(w,id,'ammo_08');grant(w,id,'ammo_01',4)
 assert.equal(loadWeapon(w,id),'')
 const mob:Mob={...fixture.to,hp:100,cool:0,stagger:1000}
 w.mobs=[mob]
 const room=await roomTest(w,5271)
 try{
  const c=await room.join(id),peer=await room.join(other)
  c.send({x:d.x,y:d.y,key:'hit',inputSeq:1})
  await room.until(()=>peer.world!.geo?.changes[fixture.piece.id]?.broken&&Math.abs(peer.world!.mobs[0].hp-82.75)<1e-8,'Окно и попадание у напарника')
  assert.equal(peer.world!.players[id].ammo,3)
  await room.until(()=>room.read().geo?.changes[fixture.piece.id]?.broken,'Стекло сохранено')
  await room.restart()
  const again=await room.join(id)
  assert.equal(again.world!.geo!.changes[fixture.piece.id].broken,true)
  assert.ok(Math.abs(again.world!.mobs[0].hp-82.75)<1e-8)
  await room.until(()=>again.world!.players[id].cool===0,'Готовность к повтору')
  again.send({x:d.x,y:d.y,key:'hit',inputSeq:1})
  await room.until(()=>Math.abs(again.world!.mobs[0].hp-59.75)<1e-8,'Выстрел через разбитое окно')
  assert.equal(again.world!.players[id].ammo,2)
 }finally{await room.dispose()}
})
