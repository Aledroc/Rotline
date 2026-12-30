import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import test from 'node:test'
import {grant} from '../inventory/actors.ts'
import {loadWeapon} from '../inventory/loadout.ts'
import {initialize} from '../inventory/state.ts'
import {action,district,spawnHero,tick} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {roomTest} from './room.ts'

test('Магазин WS · выбранный экземпляр переживает отключение и рестарт',async()=>{
 const w=district('training',buildScene('training')),id=randomUUID(),other=randomUUID()
 w.players[id]=spawnHero(w,'mechanic');w.players[other]=spawnHero(w,'medic')
 Object.assign(w.players[id],{x:930,y:910});Object.assign(w.players[other],{x:930,y:912})
 w.mobs=[];initialize(w,'magazine-reserve-network')
 grant(w,id,'ranged_01');const old=grant(w,id,'ammo_08')
 grant(w,id,'ammo_01',3);assert.equal(loadWeapon(w,id),'')
 const spare=grant(w,id,'ammo_08');grant(w,id,'ammo_01',12)
 action(w,id,'KeyR',{x:0,y:0})
 const inputs=new Map([[id,{x:0,y:0,run:false,slow:false}]])
 for(let n=0;n<15;n++)tick(w,inputs)
 action(w,id,'KeyR',{x:0,y:0})
 assert.equal(w.players[id].progress,750);assert.equal(w.players[id].reloadMag,spare.id)
 const room=await roomTest(w,5281)
 try{
  const c=await room.join(id),peer=await room.join(other)
  assert.equal('reloadMag' in peer.world!.players[id],false)
  assert.equal(c.world!.players[id].progress,750)
  c.ws.close()
  await room.until(()=>room.read().players[id].online===false,'Отключение сохранено')
  await room.restart()
  const again=await room.join(id)
  assert.equal(again.world!.players[id].progress,750)
  again.send({x:0,y:0,key:'KeyR',inputSeq:1})
  await room.until(()=>again.world!.players[id].progress===0&&!again.world!.players[id].reloading,'Смена завершена')
  again.ws.close()
  await room.until(()=>room.read().players[id].online===false,'Итог сохранён')
  const state=room.read(),loaded=state.store!.roots['p/'+id+'/loaded']
  assert.equal(state.store!.items[spare.id].parent,loaded.id)
  assert.notEqual(state.store!.items[old.id].parent,loaded.id)
  assert.equal(state.players[id].ammo,13)
  assert.equal(state.players[id].reloadMag,undefined)
 }finally{await room.dispose()}
})
