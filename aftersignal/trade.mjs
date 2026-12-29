import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {randomUUID} from 'node:crypto'
import {unlinkSync,existsSync,writeFileSync,readFileSync} from 'node:fs'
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

const ids=[randomUUID(),randomUUID()]
const pair=()=>Promise.all(ids.map(id=>join(id)))
const check=(w)=>assert.deepEqual(ids.map(id=>w.players[id].bag.drink_01),[0,2])
const key=(socket,key,extra)=>socket.send(JSON.stringify({x:0,y:0,key,...extra}))
try{
 await start()
 const [a,b]=await pair()
 while(a.world.t<22)await once(a,'message')
 key(a,'KeyP',{item:'drink_01'})
 await delay(110)
 const serial=b.world.offers[0].serial
 key(b,'KeyY',{serial})
 await delay(110)
 check(b.world)
 assert.ok(existsSync(SAVE+'.wal'))
 assert.equal(JSON.parse(readFileSync(SAVE)).players[ids[0]].bag.drink_01,1)
 await stop()
 await start()
 const [c,d]=await pair()
 check(c.world)
 key(d,'KeyY',{serial})
 await delay(120)
 check(d.world)
 c.close();d.close();await delay(200)
 assert.ok(!existsSync(SAVE+'.wal'))
 check(JSON.parse(readFileSync(SAVE)))
 console.log('SAVE-01 • передача, аварийный рестарт, повтор и снимок')
}finally{
 if(server?.exitCode===null&&!server.killed)await stop()
 for(const suffix of ['','.tmp','.wal','.wal.tmp'])if(existsSync(SAVE+suffix))unlinkSync(SAVE+suffix)
}
