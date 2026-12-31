import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {mkdtempSync,readFileSync,rmSync,existsSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join as path} from 'node:path'
import {setTimeout as delay} from 'node:timers/promises'
import {WebSocket} from 'ws'
import {snapshotReader} from '../network/snapshots.ts'
import {verify} from '../inventory/ledger.ts'

const dir=mkdtempSync(path(tmpdir(),'rotline-lease-')),SAVE=path(dir,'world.json'),port=5276
const ids=[randomUUID(),randomUUID()],errors=[],peers=[]
let server,silent=false
async function wait(check,label,ms=8000){
 const end=performance.now()+ms
 while(!check()){
  assert.deepEqual(errors,[])
  if(performance.now()>end)assert.fail(label)
  await delay(25)
 }
}
async function start(){
 server=spawn(process.execPath,['server.ts'],{env:{...process.env,SIM_ONLY:'1',FAST_TEST:'',NODE_ENV:'development',PORT:String(port),SAVE,ROTLINE_ROOM_LIMIT:'2',
  ROTLINE_WS_LEASE_PROBE_MS:'250',ROTLINE_WS_LEASE_TIMEOUT_MS:'750'},stdio:['ignore','pipe','pipe'],windowsHide:true})
 server.stderr.on('data',data=>errors.push(String(data)))
 await Promise.race([once(server.stdout,'data'),once(server,'exit').then(()=>{throw Error('server exit')})])
}
async function stop(){if(server&&server.exitCode===null&&!server.signalCode){server.kill();await once(server,'exit')}}
function socket(id,options={},query=''){
 const ws=new WebSocket('ws://127.0.0.1:'+port+'/play?id='+id+query,options),view={ws,frames:0,world:undefined,code:undefined}
 const snapshots=snapshotReader()
 peers.push(ws)
 ws.on('error',error=>errors.push(String(error)))
 ws.on('message',raw=>{
  let value=JSON.parse(raw.toString())
  if(value.snapshotV1===1)value=snapshots.read(value)
  if(value?.players){view.world=value;view.frames++}
 })
 ws.on('close',code=>view.code=code)
 return view
}
const pos=(p)=>[p.x,p.y]
try{
 await start()
 const healthy=socket(ids[1]),ghost=socket(ids[0],{autoPong:false},'&control=2')
 ghost.ws.on('ping',data=>{if(!silent&&ghost.ws.readyState===1)ghost.ws.pong(data)})
 await wait(()=>healthy.world?.players[ids[0]]?.online&&ghost.world?.players[ids[1]]?.online,'both profiles')
 // Old full-snapshot protocol and current sequenced input without any new app message.
 ghost.ws.send(JSON.stringify({x:0,y:0,key:'KeyE',inputSeq:1}))
 await wait(()=>healthy.world.sites[0].open&&ghost.world.inputAck===1,'committed actual door')
 const duplicate=socket(ids[0])
 await wait(()=>duplicate.code!==undefined,'duplicate protected')
 assert.equal(duplicate.code,4001)
 const initial=ghost.world.players[ids[0]],previous=pos(initial)
 ghost.ws.send(JSON.stringify({x:0,y:1,inputSeq:2}))
 await wait(()=>ghost.world.inputAck===2,'current movement acknowledged')
 await wait(()=>Math.hypot(...pos(ghost.world.players[ids[0]]).map((v,i)=>v-previous[i]))>.02,'actual movement')
 await delay(350)
 const stopped=pos(healthy.world.players[ids[0]])
 await delay(150)
 assert.deepEqual(pos(healthy.world.players[ids[0]]),stopped,'control watchdog stopped movement before transport expiry')
 const before=healthy.frames
 const bag=JSON.parse(JSON.stringify(healthy.world.players[ids[0]].bag))
 const at=performance.now()
 silent=true
 await wait(()=>ghost.code!==undefined&&!healthy.world.players[ids[0]].online,'silent half-open lease terminates and frees its profile')
 const elapsed=performance.now()-at
 assert.equal(ghost.code,1006);assert.ok(elapsed>=250&&elapsed<4000,elapsed)
 assert.ok(healthy.frames>before&&healthy.ws.readyState===1)
 assert.deepEqual(pos(healthy.world.players[ids[0]]),stopped)
 assert.ok(existsSync(SAVE))
 await wait(()=>JSON.parse(readFileSync(SAVE,'utf8')).players[ids[0]].online===false,'offline saved by existing close path')
 const offline=JSON.parse(readFileSync(SAVE,'utf8'))
 assert.ok(offline.sites[0].open);assert.ok(verify(offline.store))
 assert.deepEqual(offline.players[ids[0]].bag,bag)
 const again=socket(ids[0],{},'&snapshot=1&control=2')
 await wait(()=>again.world?.players[ids[0]]?.online,'same slot after lease')
 assert.ok(!('inputAck' in again.world))
 assert.ok(again.world.sites[0].open)
 assert.deepEqual(again.world.players[ids[0]].bag,bag)
 assert.deepEqual(pos(again.world.players[ids[0]]),stopped)
 again.ws.send(JSON.stringify({x:0,y:0,inputSeq:1}))
 await wait(()=>again.world.inputAck===1,'new connection sequence reset')
 await delay(150);assert.ok(again.world.sites[0].open)
 assert.deepEqual(pos(again.world.players[ids[0]]),stopped)
 again.ws.close(1000,'Leaving')
 await wait(()=>!healthy.world.players[ids[0]].online,'clean manual leave')
 healthy.ws.close(1000,'Leaving')
 await wait(()=>healthy.code!==undefined,'healthy normal close')
 await stop();await start()
 const restored=socket(ids[0])
 await wait(()=>restored.world?.players[ids[0]]?.online,'restart same profile')
 assert.ok(restored.world.sites[0].open)
 assert.deepEqual(restored.world.players[ids[0]].bag,bag)
 assert.deepEqual(pos(restored.world.players[ids[0]]),stopped)
 assert.equal(Object.keys(restored.world.players).length,2)
 restored.ws.close(1000,'Leaving')
 await wait(()=>restored.code!==undefined,'restored closed')
 assert.deepEqual(errors,[])
 console.log('Real ws: half-open terminated in '+Math.round(elapsed)+'ms, live peer stayed online, duplicate rejected, movement stopped, saved and reclaimed same profile, old/new frames and new input sequence, server restart')
}finally{
 for(const ws of peers)if(ws.readyState!==WebSocket.CLOSED)ws.terminate()
 await stop();rmSync(dir,{recursive:true,force:true})
}
