import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import test from 'node:test'
import {grant} from '../inventory/actors.ts'
import {loadWeapon} from '../inventory/loadout.ts'
import {initialize} from '../inventory/state.ts'
import {district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {roomTest} from './room.ts'

test('Прицел WS · режим, ходьба, отдача и сброс при отключении',async()=>{
 const map=buildScene('training'),w=district('training',map),id=randomUUID(),other=randomUUID()
 w.players[id]=spawnHero(w,'mechanic');w.players[other]=spawnHero(w,'medic')
 Object.assign(w.players[id],{x:930,y:910});Object.assign(w.players[other],{x:930,y:908})
 initialize(w,'aim-network')
 grant(w,id,'ranged_01');grant(w,id,'ammo_08');grant(w,id,'ammo_01',2)
 assert.equal(loadWeapon(w,id),'')
 w.mobs=[{x:931.6,y:910,hp:100,cool:0,stagger:1000}]
 const room=await roomTest(w,5279)
 try{
  const c=await room.join(id),peer=await room.join(other)
  const hip=c.world!.players[id].weaponSpread!
  c.send({x:0,y:0,aiming:true,aimX:1,aimY:0})
  await room.until(()=>peer.world!.players[id].aiming,'Прицел у второго игрока')
  await room.until(()=>c.world!.players[id].aiming&&c.world!.players[id].motion.pace===0,'Прицел стоя')
  await room.until(()=>Math.abs(c.world!.players[id].weaponYaw)<.01,'Ствол повернулся к цели')
  const actor=c.world!.players[id],skill=w.players[id].skills.shooting.level
  const expected=1.6*(1+Math.min(100,Math.max(0,actor.panic??0))/150)*(1-.04*skill)+actor.recoil
  assert.ok(Math.abs(actor.weaponSpread!-Math.max(.15,expected))<.001)
  assert.ok(actor.weaponSpread!<hip)
  const aimed=actor.weaponSpread!
  c.send({x:0,y:1,run:true,slow:false,aiming:true,aimX:1,aimY:0})
  await room.until(()=>c.world!.players[id].motion.pace>1,'Движение с прицелом')
  assert.ok(c.world!.players[id].motion.pace<=3.61)
  assert.ok(Math.abs(c.world!.players[id].motion.yaw)<.01)
  assert.ok(c.world!.players[id].weaponSpread!>aimed)
  c.send({x:0,y:0,aiming:true,aimX:1,aimY:0})
  await room.until(()=>c.world!.players[id].motion.pace===0,'Остановка')
  c.send({x:1,y:0,key:'hit',inputSeq:1})
  await room.until(()=>peer.world!.players[id].ammo===1,'Расход патрона')
  assert.ok(peer.world!.players[id].recoil>0)
  c.ws.close()
  await room.until(()=>!peer.world!.players[id].online,'Отключение')
  assert.equal(peer.world!.players[id].aiming,false)
  await room.restart()
  const next=await room.join(id)
  assert.equal(next.world!.players[id].aiming,false)
 }finally{await room.dispose()}
})
