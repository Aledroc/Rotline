import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import test from 'node:test'
import {grant} from '../inventory/actors.ts'
import {loadWeapon} from '../inventory/loadout.ts'
import {fillMagazine} from '../inventory/magazine.ts'
import {initialize} from '../inventory/state.ts'
import {district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {roomTest} from './room.ts'

test('Магазин L20 WS · смена, второй клиент и перезапуск',async()=>{
 const w=district('training',buildScene('training')),id=randomUUID(),other=randomUUID()
 w.players[id]=spawnHero(w,'mechanic');w.players[other]=spawnHero(w,'medic')
 Object.assign(w.players[id],{x:930,y:910});Object.assign(w.players[other],{x:930,y:912})
 w.mobs=[];initialize(w,'long-mag-network')
 const gun=grant(w,id,'ranged_07'),old=grant(w,id,'ammo_10');w.players[id].gunId=gun.id
 grant(w,id,'ammo_05',3);assert.equal(loadWeapon(w,id),'')
 const spare=grant(w,id,'ammo_10');grant(w,id,'ammo_05',4);assert.equal(fillMagazine(w,id,spare),'')
 const room=await roomTest(w,5287)
 try{
  const c=await room.join(id),peer=await room.join(other)
  c.send({x:0,y:0,key:'KeyR',inputSeq:1})
  await room.until(()=>peer.world!.players[id].ammo===5,'Смена видна второму игроку')
  assert.equal(peer.world!.players[id].weaponReserve,2)
  c.ws.close()
  await room.until(()=>room.read().players[id].online===false,'Состояние сохранено')
  await room.restart()
  const again=await room.join(id)
  assert.equal(again.world!.players[id].ammo,5)
  assert.equal(room.read().store!.items[old.id].magRounds,2)
  assert.equal(room.read().store!.items[spare.id].magRounds,undefined)
  await again.open()
  assert.equal(again.view!.items.find(v=>v.id===old.id)?.magRounds,2)
 }finally{await room.dispose()}
})
