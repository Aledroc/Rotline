import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {once} from 'node:events'
import test from 'node:test'
import {district} from '../sim.ts'
import {initialize} from '../inventory/state.ts'
import {roomTest} from './room.ts'
import type {World} from '../sim.ts'

test('NET · more than four players, distinct spawn, duplicate id and reconnect',async()=>{
 const world=district('');world.mobs=[];initialize(world)
 const room=await roomTest(world,5396)
 const ids=Array.from({length:16},()=>randomUUID())
 const clients:Awaited<ReturnType<typeof room.join>>[]=[]
 try{
  for(const id of ids)clients.push(await room.join(id))
  const observer=clients[0]
  const current=()=>observer.world! as World&{roomCapacity?:number}
  await room.until(()=>Object.values(current().players).filter(p=>p.online).length===ids.length,'Не все игроки вошли')
  assert.equal(current().roomCapacity,0)
  const positions=ids.map(id=>current().players[id])
  for(let i=0;i<positions.length;i++)for(let j=0;j<i;j++)
   assert.ok(Math.hypot(positions[i].x-positions[j].x,positions[i].y-positions[j].y)>.6,'Игроки появились друг в друге')
  const duplicate=new WebSocket('ws://127.0.0.1:5396/play?id='+ids[1])
  const [event]=await once(duplicate,'close') as unknown as [{code:number}]
  assert.equal(event.code,4001)
  const departed=clients.at(-1)!,id=departed.id
  const {x,y}=current().players[id]
  departed.ws.close()
  await room.until(()=>!current().players[id].online,'Игрок не отключился')
  const again=await room.join(id);clients.push(again)
  assert.equal(again.world!.players[id].x,x);assert.equal(again.world!.players[id].y,y)
  assert.equal(Object.keys(again.world!.players).length,16)
 }finally{
  for(const c of clients)c.ws.close()
  await room.dispose()
 }
})
