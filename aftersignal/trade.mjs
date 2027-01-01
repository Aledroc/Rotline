import {readCheckpoint} from './persistence/checkpoint-record.ts'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {randomUUID} from 'node:crypto'
import {unlinkSync,existsSync,readFileSync} from 'node:fs'
import {setTimeout as delay} from 'node:timers/promises'
import assert from 'node:assert/strict'
const SAVE='test-'+randomUUID()+'-world.json'
let server
async function start(){
server=spawn(process.execPath,['server.ts'],{env:{...process.env,SIM_ONLY:'1',PORT:'5196',SAVE},windowsHide:true,stdio:['ignore','pipe','inherit']})
await Promise.race([once(server.stdout,'data'),once(server,'exit').then(()=>{throw Error('server stopped')})])
}
async function stop(){server.kill();await once(server,'exit')}
async function join(id,key=""){
 const socket=new WebSocket('ws://127.0.0.1:5196/play?id='+id+'&region='+key)
 socket.conflicts=0
 socket.onmessage=e=>{const packet=JSON.parse(e.data);if(packet.conflict)socket.conflicts++;else socket.world=packet}
 await once(socket,'message')
 return socket
}

async function until(socket,condition){
 const signal=AbortSignal.timeout(6000)
 while(!condition(socket.world))await once(socket,'message',{signal})
}
const ids=[randomUUID(),randomUUID()]
const pair=()=>Promise.all(ids.map(id=>join(id)))
const check=(w)=>assert.deepEqual(ids.map(id=>w.players[id].bag.drink_01),[0,2])
const key=(socket,key,extra)=>socket.send(JSON.stringify({x:0,y:0,key,...extra}))
try{
 await start()
 const [a,b]=await pair()
 await until(a,w=>w.t>=22&&w.t%20<5)
 key(a,'KeyP',{item:'drink_01'})
 await until(b,w=>w.offers.some(o=>o.from===ids[0]&&o.to===ids[1]&&o.item==='drink_01'))
 const serial=b.world.offers[0].serial
 key(b,'KeyY',{serial})
 await until(b,w=>w.players[ids[1]].bag.drink_01===2&&!w.offers.length)
 check(b.world)
 check(JSON.parse(readFileSync(SAVE+'.wal')))
 assert.ok(existsSync(SAVE+'.wal'))
 assert.equal(readCheckpoint(SAVE).state.players[ids[0]].bag.drink_01,1)
 await stop()
 await start()
 const [c,d]=await pair()
 check(c.world)
 const before=d.world.t
 key(d,'KeyY',{serial})
 await until(d,w=>w.t>=before+3)
 check(d.world)
 await Promise.all([c,d].map(async socket=>{
  const closed=once(socket,'close')
  socket.close();await closed
 }))
 // A local close frame can arrive before the server's close listener commits the snapshot.
 const limit=performance.now()+5000
 while(performance.now()<limit){
  const current=readCheckpoint(SAVE).state
  if(!existsSync(SAVE+'.wal')&&ids.every(id=>!current.players[id].online))break
  await delay(15)
 }
 assert.ok(!existsSync(SAVE+'.wal'))
 assert.ok(ids.every(id=>!readCheckpoint(SAVE).state.players[id].online))
 check(readCheckpoint(SAVE).state)
 console.log('SAVE-01 • передача, аварийный рестарт, повтор и снимок')
}finally{
 if(server?.exitCode===null&&!server.killed)await stop()
 for(const suffix of ['','.tmp','.wal','.wal.tmp'])if(existsSync(SAVE+suffix))unlinkSync(SAVE+suffix)
}
