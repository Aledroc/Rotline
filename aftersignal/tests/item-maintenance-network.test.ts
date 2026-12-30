import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import test from 'node:test'
import {grant,ground,rollDrops} from '../inventory/actors.ts'
import {ref} from '../inventory/commands.ts'
import {bin,issue,verify} from '../inventory/ledger.ts'
import {initialize} from '../inventory/state.ts'
import {district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {roomTest} from './room.ts'

test('Ремонт WS · отмена при разрыве, спор двух игроков и единый предел',async()=>{
 const map=buildScene('training'),w=district('training',map),ids=[randomUUID(),randomUUID()]
 for(const [i,id] of ids.entries()){
  const p=w.players[id]=spawnHero(w,i?'medic':'mechanic',i)
  Object.assign(p,{x:930,y:910+i*.4})
 }
 w.mobs=[];const s=initialize(w,'repair-network')
 const tools=ids.map(id=>grant(w,id,'tools_02'))
 const gun=issue(s,ground(s,w.players[ids[0]]),'ranged_01');gun.durability=20;rollDrops(w)
 const room=await roomTest(w,5283)
 try{
  const first=await room.join(ids[0]);await first.open()
  const from=first.view!.roots.find(r=>r.id===tools[0].parent)!,target=first.view!.items.find(v=>v.id===gun.id)!
  const interrupted={type:'UseItem',v:1,inputSeq:1,commandId:'interrupted-repair',from:ref(from),itemId:tools[0].id,itemRev:tools[0].rev,other:ref(target)}
  first.send(interrupted)
  await room.until(()=>first.world!.players[ids[0]].packing,'Начало ремонта')
  first.ws.close()
  await room.until(()=>!room.read().players[ids[0]].online,'Отмена сохранена')
  let snapshot=room.read().store!
  assert.equal(snapshot.items[gun.id].durability,20);assert.equal(snapshot.items[gun.id].maxDurability,undefined)
  assert.equal(snapshot.items[tools[0].id].durability,100)
  await room.restart()
  const [a,b]=await Promise.all(ids.map(id=>room.join(id)))
  await Promise.all([a.open(),b.open()])
  a.send(interrupted)
  await room.until(()=>a.receipt('interrupted-repair'),'Повтор прерванной работы')
  assert.equal(a.receipt('interrupted-repair')!.code,'INTERRUPTED')
  const make=(c:typeof a,index:number)=>{
   const tool=c.view!.items.find(v=>v.id===tools[index].id)!,item=c.view!.items.find(v=>v.id===gun.id)!
   const parent=c.view!.roots.find(v=>v.id===tool.parent)??c.view!.items.find(v=>v.id===tool.parent)!
   return {type:'UseItem',v:1,inputSeq:2,commandId:'competing-repair',from:ref(parent),itemId:tool.id,itemRev:tool.rev,other:ref(item)}
  }
  a.send(make(a,0));b.send(make(b,1))
  await room.until(()=>a.receipt('competing-repair')&&b.receipt('competing-repair'),'Два ответа')
  const codes=[a.receipt('competing-repair')!.code,b.receipt('competing-repair')!.code].sort()
  assert.deepEqual(codes,['OK','STALE_CONTAINER'])
  const winner=a.receipt('competing-repair')!.code==='OK'?a:b
  snapshot=room.read().store!
  assert.equal(snapshot.items[gun.id].durability,28);assert.equal(snapshot.items[gun.id].maxDurability,95)
  assert.equal(snapshot.items[gun.id].severeRepair,true);assert.ok(verify(snapshot))
  await room.restart()
  const again=await room.join(winner.id);await again.open()
  const after=room.read().store!
  assert.equal(after.items[gun.id].durability,28);assert.equal(after.items[gun.id].maxDurability,95)
  const index=winner.id===ids[0]?0:1,tool=again.view!.items.find(v=>v.id===tools[index].id)!,target2=again.view!.items.find(v=>v.id===gun.id)!
  const parent=bin(after,tool.parent)!
  again.send({type:'UseItem',v:1,inputSeq:3,commandId:'continue-repair',from:ref(parent),itemId:tool.id,itemRev:tool.rev,other:ref(target2)})
  await room.until(()=>again.receipt('continue-repair'),'Продолжение ремонта')
  assert.equal(again.receipt('continue-repair')!.code,'OK')
  const end=room.read().store!
  assert.equal(end.items[gun.id].durability,36);assert.equal(end.items[gun.id].maxDurability,95)
  assert.equal(end.items[gun.id].severeRepair,undefined);assert.ok(verify(end))
 }finally{await room.dispose()}
})
