import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import test from 'node:test'
import {grant} from '../inventory/actors.ts'
import {ref} from '../inventory/commands.ts'
import {rootOf,verify} from '../inventory/ledger.ts'
import {loadWeapon} from '../inventory/loadout.ts'
import {initialize} from '../inventory/state.ts'
import {action,district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {roomTest} from './room.ts'

test('Стрелы WS · два игрока соревнуются за одну стрелу и рестарт не создаёт копию',async()=>{
 const map=buildScene('training'),w=district('training',map),ids=[randomUUID(),randomUUID()]
 for(const [i,id] of ids.entries()){
  const p=w.players[id]=spawnHero(w,i?'medic':'mechanic',i)
  Object.assign(p,{x:930,y:910+(i?.45:0)})
 }
 initialize(w,'arrow-recovery-network')
 const gun=grant(w,ids[0],'ranged_09');w.players[ids[0]].gunId=gun.id
 grant(w,ids[0],'ammo_06',1);assert.equal(loadWeapon(w,ids[0]),'')
 w.mobs=[{x:931.6,y:910,hp:100,cool:0,stagger:1000}]
 const random=Math.random
 try{Math.random=()=>.1;action(w,ids[0],'hit',{x:1,y:0})}finally{Math.random=random}
 assert.equal(w.projectiles[0].recoverable,true)
 const room=await roomTest(w,5277)
 try{
  const [a,b]=await Promise.all(ids.map(id=>room.join(id)))
  await room.until(()=>a.world!.drops.some(d=>d.definitionId==='ammo_06'),'Стрела на земле')
  await Promise.all([a.open(),b.open()])
  await room.until(()=>[a,b].every(c=>c.view!.items.some(v=>v.definitionId==='ammo_06')),'Стрела видна двум игрокам')
  const v=a.view!.items.find(v=>v.definitionId==='ammo_06')!
  const root=a.view!.roots.find(r=>r.id===v.parent)!
  const take={type:'Retrieve',v:1,inputSeq:1,commandId:'arrow-take',from:ref(root),itemId:v.id,itemRev:v.rev,count:1}
  a.send(take);b.send(take)
  await room.until(()=>a.receipt('arrow-take')&&b.receipt('arrow-take'),'Два ответа')
  const [winner,other]=a.receipt('arrow-take')!.code==='OK'?[a,b]:[b,a]
  assert.ok(['STALE_CONTAINER','NO_ACCESS'].includes(other.receipt('arrow-take')!.code))
  const receipt=winner.receipt('arrow-take')!,before=room.read().store!
  assert.equal(rootOf(before,before.items[v.id]).owner,winner.id)
  assert.ok(verify(before))
  await room.restart()
  const again=await room.join(winner.id);await again.open();again.send(take)
  await room.until(()=>again.receipt('arrow-take'),'Повтор после рестарта')
  assert.deepEqual(again.receipt('arrow-take'),receipt)
  const after=room.read().store!
  assert.equal(Object.values(after.items).filter(x=>x.definitionId==='ammo_06').reduce((n,x)=>n+x.count,0),1)
  assert.equal(rootOf(after,after.items[v.id]).owner,winner.id)
  assert.ok(verify(after))
 }finally{await room.dispose()}
})
