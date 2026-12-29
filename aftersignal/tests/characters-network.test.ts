import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {baseProfile,encodeProfile} from '../characters/creation.ts'
import {jobs} from '../characters/catalog.ts'
import {district} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {roomTest} from './room.ts'

test('Профили WS • валидация, четыре журнала, повтор выбора, аварийная остановка и подмена кода',async()=>{
 const w=district('training',buildScene('training')),port=5247
 w.mobs=[]
 const room=await roomTest(w,port)
 try{
  for(const build of ['invalid','',encodeProfile(baseProfile('guard'))]){
   const ws=new WebSocket('ws://127.0.0.1:'+port+'/play?region=training&id='+randomUUID()+'&build='+build)
   const code=await new Promise<number>(resolve=>ws.onclose=e=>resolve(e.code))
   assert.equal(code,4004)
  }
  const profiles=Array.from({length:4},(_,i)=>baseProfile(i%2?'medic':'mechanic',i))
  const ids=profiles.map(()=>randomUUID())
  const clients=await Promise.all(profiles.map((profile,i)=>room.join(ids[i],'&build='+encodeProfile(profile))))
  const lookup=async(c:typeof clients[number])=>{
   c.send({type:'Journal',open:true})
   await room.until(()=>c.sheet&&c.world&&Object.keys(c.world.players).length===4,'Ожидался журнал и группа')
   return c.sheet!
  }
  const sheets=await Promise.all(clients.map(lookup))
  for(const [i,c] of clients.entries()){
   assert.deepEqual(sheets[i].profile,profiles[i])
   assert.equal(sheets[i].skills[jobs[profiles[i].role].primary].level,2)
   for(const p of Object.values(c.world!.players)){
    assert.ok(!('book' in p)&&!('skills' in p)&&!('knowledge' in p))
   }
  }
  const [a,b]=clients
  const pick={type:'Specialize',revision:sheets[0].revision,skill:'mechanics',tier:2,option:1}
  b.send({...pick,id:a.id})
  a.send({...pick,skill:'__proto__'})
  a.send({...pick,tier:10})
  a.send({...pick,revision:0,option:0})
  a.send(pick);a.send({...pick,option:0})
  await room.until(()=>a.sheet!.revision===sheets[0].revision+1,'Не дошёл выбор бонуса')
  assert.deepEqual(a.sheet!.skills.mechanics.perks,[1])
  assert.deepEqual(b.sheet!.skills.mechanics.perks,[])
  const saved=room.read()
  assert.equal(Object.keys(saved.players).length,4)
  assert.deepEqual(saved.players[a.id].skills,a.sheet!.skills)
  assert.equal(saved.players[b.id].book.revision,sheets[1].revision)
  const stock=Object.keys(saved.store!.items)
  await room.restart()
  const back=await room.join(a.id,'&build='+encodeProfile(baseProfile('medic')))
  const sheet=await lookup(back)
  assert.deepEqual(sheet,a.sheet)
  assert.deepEqual(back.world!.players[a.id].bag,saved.players[a.id].bag)
  back.send({type:'Specialize',skill:'mechanics',tier:2,option:0,revision:sheet.revision})
  back.send({type:'Specialize',skill:'mechanics',tier:4,option:1,revision:sheet.revision})
  const now=back.world!.t
  await room.until(()=>back.world!.t>now+4,'Нет следующего кадра')
  assert.deepEqual(back.sheet!.skills.mechanics.perks,[1])
  assert.deepEqual(Object.keys(room.read().store!.items),stock)
 }finally{await room.dispose()}
})
