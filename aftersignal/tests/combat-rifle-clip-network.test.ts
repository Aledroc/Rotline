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

test('Обойма R5 WS · частичная зарядка, два клиента и перезапуск',async()=>{
 const w=district('training',buildScene('training')),id=randomUUID(),other=randomUUID()
 w.players[id]=spawnHero(w,'mechanic');w.players[other]=spawnHero(w,'medic')
 Object.assign(w.players[id],{x:930,y:910});Object.assign(w.players[other],{x:930,y:912})
 w.mobs=[];initialize(w,'rifle-clip-network')
 const gun=grant(w,id,'ranged_06');w.players[id].gunId=gun.id
 grant(w,id,'ammo_03',3)
 for(let n=0;n<3;n++)assert.equal(loadWeapon(w,id),'')
 const clip=grant(w,id,'ammo_11');grant(w,id,'ammo_03',4);assert.equal(fillMagazine(w,id,clip),'')
 const source=clip.parent,room=await roomTest(w,5289)
 try{
  const c=await room.join(id),peer=await room.join(other)
  c.send({x:0,y:0,key:'KeyR',inputSeq:1})
  await room.until(()=>peer.world!.players[id].ammo===5,'Заряд виден второму игроку')
  assert.equal(peer.world!.players[id].weaponReserve,2)
  assert.equal(peer.world!.players[id].inserted,false)
  c.ws.close()
  await room.until(()=>room.read().players[id].online===false,'Состояние сохранено')
  await room.restart()
  const again=await room.join(id)
  assert.equal(again.world!.players[id].ammo,5)
  assert.equal(room.read().store!.items[clip.id].magRounds,2)
  assert.equal(room.read().store!.items[clip.id].parent,source)
  await again.open()
  assert.equal(again.view!.items.find(v=>v.id===clip.id)?.magRounds,2)
 }finally{await room.dispose()}
})

test('Егерь WS · повтор пакета не добавляет второй одиночный патрон',async()=>{
 const w=district('training',buildScene('training')),id=randomUUID()
 w.players[id]=spawnHero(w,'mechanic');Object.assign(w.players[id],{x:930,y:910})
 w.mobs=[];initialize(w,'rifle-single-network')
 const gun=grant(w,id,'ranged_06');w.players[id].gunId=gun.id;grant(w,id,'ammo_03',3)
 const room=await roomTest(w,5291)
 try{
  const c=await room.join(id)
  c.send({x:0,y:0,key:'KeyR',inputSeq:1})
  await room.until(()=>c.world!.players[id].ammo===1,'Первый патрон')
  const at=c.world!.t
  c.send({x:0,y:0,key:'KeyR',inputSeq:1})
  await room.until(()=>c.world!.t>=at+6,'Время после повтора')
  assert.equal(c.world!.players[id].ammo,1)
  c.send({x:0,y:0,key:'KeyR',inputSeq:2})
  await room.until(()=>c.world!.players[id].ammo===2,'Второй патрон')
  c.ws.close()
  await room.until(()=>room.read().players[id].online===false,'Состояние сохранено')
  await room.restart()
  const again=await room.join(id)
  assert.equal(again.world!.players[id].ammo,2)
 }finally{await room.dispose()}
})
