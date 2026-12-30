import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import test from 'node:test'
import {grant,refresh} from '../inventory/actors.ts'
import {arm} from '../inventory/loadout.ts'
import {initialize} from '../inventory/state.ts'
import {district,spawnHero,type Mob} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {roomTest} from './room.ts'

test('Ближний бой WS · замах, попадание у напарника и отмена при отключении',async()=>{
 const w=district('training',buildScene('training')),id=randomUUID(),other=randomUUID()
 w.players[id]=spawnHero(w,'mechanic');w.players[other]=spawnHero(w,'medic')
 Object.assign(w.players[id],{x:930,y:910});Object.assign(w.players[other],{x:930,y:915})
 initialize(w,'melee-network')
 const bat=grant(w,id,'melee_02')
 assert.equal(arm(w,id,bat),'')
 refresh(w,id)
 const mob:Mob={x:931,y:910,hp:100,cool:0,stagger:1000}
 w.mobs=[mob]
 const room=await roomTest(w,5269)
 try{
  const c=await room.join(id),peer=await room.join(other)
  c.send({x:1,y:0,key:'hit',inputSeq:1})
  await room.until(()=>peer.world!.players[id].swing,'Замах у второго игрока')
  const swing=peer.world!.players[id].swing!
  assert.equal(swing.weaponDef,'melee_02')
  assert.equal('weapon' in swing,false)
  assert.equal('hit' in swing,false)
  assert.equal(peer.world!.mobs[0].hp,100)
  await room.until(()=>peer.world!.mobs[0].hp===73,'Попадание у второго игрока')
  await room.until(()=>c.world!.players[id].cool===0&&!c.world!.players[id].swing,'Возврат стойки')
  c.send({x:1,y:0,key:'hit',inputSeq:2})
  await room.until(()=>c.world!.players[id].swing,'Повторный замах')
  c.ws.close()
  await room.until(()=>room.read().players[id].online===false,'Отключение сохранено')
  await room.restart()
  const again=await room.join(id)
  assert.equal(again.world!.players[id].swing,undefined)
  assert.equal(again.world!.mobs[0].hp,73)
 }finally{await room.dispose()}
})
