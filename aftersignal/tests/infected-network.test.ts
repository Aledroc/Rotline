import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import test from 'node:test'
import {district,spawnHero,type Mob} from '../sim.ts'
import {populate} from '../infected/origin.ts'
import {initialize} from '../inventory/state.ts'
import {inside,rootOf,verify} from '../inventory/ledger.ts'
import {ref} from '../inventory/commands.ts'
import {cellId} from '../worldgen/spatial.ts'
import {buildScene} from '../worldgen/loader.ts'
import {roomTest} from './room.ts'

test('AI-03 WS · преследование через границу, рестарт и гонка за единственный ключ',async()=>{
 const scene=buildScene('training'),w=district('training',scene)
 const ids=[randomUUID(),randomUUID()]
 for(const [i,id] of ids.entries()){
  const p=w.players[id]=spawnHero(w,'mechanic',i)
  Object.assign(p,{x:963,y:910+i*.2,ammo:0})
 }
 const s=initialize(w)
 let mob:Mob|undefined,key:string|undefined
 for(let i=0;i<200;i++){
  s.seed='network-origin-'+i
  const z:Mob={x:959.2,y:910,hp:1,cool:0}
  populate(w,z,3)
  const v=inside(s,s.roots[z.lootRoot!]).find(item=>item.definitionId==='pocket_03')
  if(v){mob=z;key=v.id;break}
 }
 assert.ok(mob&&key)
 w.mobs=[mob]
 const root=mob.lootRoot!,firstCell=cellId(mob),owner=s.items[key].keyOwner
 const room=await roomTest(w,5251)
 try{
  const seen:string[]=[]
  const inspect=(wire:string)=>{
   if(wire.includes('"lootRoot"')||wire.includes('"heardSeq"')||wire.includes('"sight"'))seen.push(wire)
  }
  const [a,b]=await Promise.all(ids.map(id=>room.join(id,'',inspect)))
  await Promise.all([a.open(),b.open()])
  assert.ok(!a.view!.items.some(v=>v.id===key))
  await room.until(()=>{
   const z=a.world!.mobs[0]
   return z&&cellId(z)!==firstCell&&Math.abs(z.x-a.world!.players[ids[0]].x)<2.2
  },'Заражённый не перешёл границу')
  await room.until(()=>cellId(room.read().mobs[0])!==firstCell,'Пересечение не сохранено')
  await room.restart()
  const [again,rival]=await Promise.all(ids.map(id=>room.join(id,'',inspect)))
  assert.notEqual(cellId(again.world!.mobs[0]),firstCell)
  assert.equal(again.world!.mobs[0].origin,'officer')
  assert.equal(again.world!.mobs[0].hp,1)
  const saved=room.read(),at=saved.mobs[0]
  assert.equal(saved.store!.roots[root].where!.x,at.x)
  assert.equal(saved.store!.items[key].keyOwner,owner)
  await room.until(()=>{
   const z=again.world!.mobs[0],p=again.world!.players[again.id]
   return z&&Math.hypot(z.x-p.x,z.y-p.y)<2.1
  },'Заражённый не подошёл после рестарта')
  again.send({x:-1,y:0,key:'hit',inputSeq:1})
  await room.until(()=>again.world!.mobs.length===0,'Удар по заражённому')
  const where=room.read().store!.roots[root].where!
  again.send({x:-1,y:0,run:false,inputSeq:2})
  rival.send({x:-1,y:0,run:false,inputSeq:1})
  await room.until(()=>[again,rival].every(c=>Math.hypot(c.world!.players[c.id].x-where.x,c.world!.players[c.id].y-where.y)<1.1),'Подойти к телу')
  again.send({x:0,y:0,inputSeq:3})
  rival.send({x:0,y:0,inputSeq:2})
  await Promise.all([again.open(),rival.open()])
  await room.until(()=>again.view!.roots.some(v=>v.id===root)&&rival.view!.roots.some(v=>v.id===root),'Вещи после гибели')
  const from=again.view!.roots.find(v=>v.id===root)!,v=again.view!.items.find(x=>x.id===key)!
  const cmd={type:'Retrieve',v:1,commandId:'take-key',inputSeq:4,from:ref(from),itemId:key,itemRev:v.rev,count:1}
  again.send(cmd);rival.send(cmd)
  await room.until(()=>again.receipt('take-key')&&rival.receipt('take-key'),'Результат гонки')
  const winner=again.receipt('take-key')!.code==='OK'?again:rival
  const loser=winner===again?rival:again
  assert.equal(loser.receipt('take-key')!.code,'STALE_CONTAINER')
  const receipt=winner.receipt('take-key')!
  await room.restart()
  const restored=await room.join(winner.id,'',inspect)
  await restored.open()
  restored.send(cmd)
  await room.until(()=>restored.receipt('take-key'),'Повтор после рестарта')
  assert.deepEqual(restored.receipt('take-key'),receipt)
  const final=room.read().store!
  assert.equal(rootOf(final,final.items[key]).owner,winner.id)
  assert.equal(Object.values(final.items).filter(v=>v.id===key).length,1)
  assert.ok(verify(final))
  assert.deepEqual(seen,[])
  a.ws.close();b.ws.close()
 }finally{await room.dispose()}
})
