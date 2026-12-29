import {randomUUID} from 'node:crypto'
import test from 'node:test'
import assert from 'node:assert/strict'
import {district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {floorOf} from '../interiors/layout.ts'
import {materialize} from '../interiors/supplies.ts'
import {initialize} from '../inventory/state.ts'
import {ground,personal,rollDrops} from '../inventory/actors.ts'
import {ref} from '../inventory/commands.ts'
import {children,issue,rootOf,verify} from '../inventory/ledger.ts'
import {roomTest} from './room.ts'

test('LOOT-02 • 4 сокета, закрытые секции, гонка, повтор до и после SIGKILL',async()=>{
 const scene=buildScene('training'),w=district('training',scene)
 const hospital=floorOf(scene,scene.plans.get(w.sites[4].plan!)!)!
 const cart=hospital.fixtures.find(v=>v.kind==='trolley')!
 const ids=[randomUUID(),randomUUID(),randomUUID(),randomUUID()]
 w.mobs=[]
 for(const [i,id] of ids.entries()){
  const p=w.players[id]=spawnHero(w,i%2?'medic':'mechanic',i)
  if(i<2)Object.assign(p,cart.stand)
 }
 const s=initialize(w,'private-key-'+randomUUID())
 const [first,behind]=materialize(w,hospital,cart)
 const secret=issue(s,behind,'signal_02'),v=children(s,first)[0]
 const drop=ground(s,cart.stand)
 issue(s,drop,'carry_02')
 rollDrops(w)
 const room=await roomTest(w,5245)
 const leaks:string[]=[]
 function inspect(wire:string){
  for(const key of [s.seed,secret.id,behind.id,'store','misses','intent','receipts'])if(wire.includes(JSON.stringify(key)))leaks.push(key)
 }
 try{
  const [a,b,c]=await Promise.all(ids.slice(0,3).map(id=>room.join(id,'',inspect)))
  await Promise.all([a.open(),b.open(),c.open()])
  assert.ok(!a.view!.items.some(x=>x.id===v.id))
  assert.ok(a.world!.drops.some(b=>b.id===drop.id))
  assert.ok(!c.world!.drops.length)
  const contact=a.view!.contacts.find(b=>b.id===cart.id&&b.section===0)!
  const search={type:'Search',v:1,inputSeq:1,commandId:'search',from:ref(contact),option:'0'}
  a.send(search);a.send(search)
  const d=await room.join(ids[3],'',inspect)
  await d.open()
  const forge={type:'Retrieve',v:1,inputSeq:1,commandId:'guess',from:ref(behind),itemId:secret.id,count:1}
  c.send(forge)
  d.send({...forge,commandId:'identity',from:ref(personal(s,ids[0],'belt')),itemId:personal(s,ids[0],'belt').contents[0],actor:ids[0]})
  await room.until(()=>a.receipt('search')&&c.receipt('guess')&&d.receipt('identity')&&
   [a,b].every(conn=>conn.view!.items.some(x=>x.id===v.id)),'Открытие одной секции')
  assert.equal(c.receipt('guess')!.code,'NO_ACCESS')
  assert.equal(c.receipt('guess')!.from,undefined)
  assert.equal(d.receipt('identity')!.code,'NO_ACCESS')
  assert.ok([c,d].every(conn=>!conn.view!.items.some(x=>x.id===v.id)))
  assert.equal(a.receipts.length,1)
  assert.equal(a.receipt('search')!.code,'OK')
  const stock=a.view!.roots.find(q=>q.id===first.id)!
  const take={type:'Retrieve',v:1,commandId:'lease',inputSeq:2,from:ref(stock),itemId:v.id,itemRev:v.rev,count:1}
  for(const conn of [a,b]){conn.send(take);conn.send(take)}
  await room.until(()=>a.receipt('lease')&&b.receipt('lease'),'Нет двух ответов')
  const [winner,other]=a.receipt('lease')!.code==='OK'?[a,b]:[b,a]
  assert.equal(other.receipt('lease')!.code,'STALE_CONTAINER')
  const paid=winner.receipt('lease')!
  assert.equal(paid.code,'OK')
  assert.deepEqual(leaks,[])
  const before=room.read()
  assert.equal(rootOf(before.store!,before.store!.items[v.id]).owner,winner.id)
  await room.restart()
  const again=await room.join(winner.id,'',inspect)
  await again.open()
  again.send(take)
  await room.until(()=>again.receipt('lease'),'Повторная квитанция')
  assert.deepEqual(again.receipt('lease'),paid)
  assert.equal(again.view!.items.filter(x=>x.id===v.id).length,1)
  again.send({...take,inputSeq:1,commandId:'old-slot'})
  await room.until(()=>again.receipt('old-slot'),'Новый запрос со старой ревизией')
  assert.equal(again.receipt('old-slot')!.code,'STALE_CONTAINER')
  const after=room.read().store!
  assert.equal(after.seed,s.seed)
  assert.equal(rootOf(after,after.items[v.id]).owner,winner.id)
  assert.equal(rootOf(after,after.items[secret.id]).id,behind.id)
  assert.equal(after.roots[behind.id].opened,false)
  assert.equal(Object.keys(after.items).length,Object.keys(s.items).length)
  assert.ok(verify(after))
  assert.deepEqual(leaks,[])
 }finally{await room.dispose()}
})
