import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import test from 'node:test'
import {grant} from '../inventory/actors.ts'
import {ref} from '../inventory/commands.ts'
import {verify} from '../inventory/ledger.ts'
import {initialize} from '../inventory/state.ts'
import {district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {roomTest} from './room.ts'

test('C24 WS · устаревшие ревизии сумки и магазина не списывают второй патрон',async()=>{
 const w=district('training',buildScene('training')),id=randomUUID()
 w.mobs=[]
 w.players[id]=spawnHero(w,'medic',0)
 initialize(w)
 const mag=grant(w,id,'ammo_09'),rounds=grant(w,id,'ammo_01',10)
 const room=await roomTest(w,15368)
 try{
  const c=await room.join(id)
  await c.open()
  const current=()=>c.view!.items.find(x=>x.id===mag.id)!
  const root=()=>ref(c.view!.roots.find(x=>x.id===current().parent)!)
  const original={type:'UseItem',option:'pack-magazine',v:1,count:1,itemId:mag.id,
   from:root(),itemRev:current().rev,inputSeq:1,commandId:'first'}
  c.send(original)
  await room.until(()=>c.receipt('first')&&current().magRounds===1,'Первый патрон')
  assert.equal(c.receipt('first')!.code,'OK')
  assert.ok(root().rev>original.from.rev&&current().rev>original.itemRev)
  const changed=current().rev
  for(const request of [
   {...original,commandId:'old-root',inputSeq:2,itemRev:changed},
   {...original,commandId:'old-item',inputSeq:3,from:root()}
  ]){
   c.send(request)
   await room.until(()=>c.receipt(request.commandId),'Отказ по ревизии')
   assert.equal(c.receipt(request.commandId)!.code,'STALE_CONTAINER')
  }
  await room.restart()
  const restored=await room.join(id)
  await restored.open()
  const store=room.read().store!
  assert.equal(store.items[mag.id].rev,changed)
  assert.equal(store.items[mag.id].magRounds,1)
  assert.equal(store.items[rounds.id].count,9)
  assert.ok(verify(store))
 }finally{await room.dispose()}
})
