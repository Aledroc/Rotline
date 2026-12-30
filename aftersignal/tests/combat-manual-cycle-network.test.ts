import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import test from 'node:test'
import {grant} from '../inventory/actors.ts'
import {loadWeapon} from '../inventory/loadout.ts'
import {initialize} from '../inventory/state.ts'
import {district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {roomTest} from './room.ts'

test('Ручной затвор WS · два клиента, отключение и восстановление',async()=>{
 const w=district('training',buildScene('training')),id=randomUUID(),other=randomUUID()
 w.players[id]=spawnHero(w,'mechanic');w.players[other]=spawnHero(w,'medic')
 Object.assign(w.players[id],{x:930,y:910});Object.assign(w.players[other],{x:930,y:912})
 w.mobs=[];initialize(w,'manual-cycle-network')
 const gun=grant(w,id,'ranged_04');w.players[id].gunId=gun.id
 grant(w,id,'ammo_04',2);assert.equal(loadWeapon(w,id),'');assert.equal(loadWeapon(w,id),'')
 const room=await roomTest(w,5278)
 try{
  const c=await room.join(id),peer=await room.join(other)
  c.send({x:1,y:0,key:'hit',inputSeq:1})
  await room.until(()=>peer.world!.players[id].weaponCycle==='needed','Затвор после выстрела у второго игрока')
  assert.equal(peer.world!.players[id].ammo,1)
  await room.until(()=>c.world!.players[id].weaponCycle==='needed'&&c.world!.players[id].cool===0,'Готовность к досыланию')
  c.send({x:0,y:0,key:'KeyR',inputSeq:2})
  await room.until(()=>peer.world!.players[id].weaponCycle==='cycling','Досылание у второго игрока')
  c.ws.close()
  await room.until(()=>room.read().players[id].online===false,'Отключение сохранено')
  await room.restart()
  const again=await room.join(id)
  assert.equal(again.world!.players[id].weaponCycle,'needed')
  assert.equal(again.world!.players[id].ammo,1)
  assert.equal(again.world!.players[id].chamber,false)
  assert.equal('cycleWeapon' in again.world!.players[id],false)
  again.send({x:0,y:0,key:'KeyR',inputSeq:3})
  await room.until(()=>again.world!.players[id].chamber&&!again.world!.players[id].weaponCycle,'Досылание завершено')
  assert.equal(again.world!.players[id].ammo,1)
 }finally{await room.dispose()}
})
