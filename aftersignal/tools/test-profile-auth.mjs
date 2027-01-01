import {readCheckpoint} from '../persistence/checkpoint-record.ts'
import assert from 'node:assert/strict'
import {randomUUID,randomBytes} from 'node:crypto'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {WebSocket} from 'ws'
import {snapshotReader} from '../network/snapshots.ts'
import {proofDigest} from '../network/profile-auth.ts'

const dir=mkdtempSync(join(tmpdir(),'rotline-profile-proof-')),base=join(dir,'world.json'),file=base+'.training.world.json',port=5281
const [a,b,legacy,invalid]=Array.from({length:4},()=>randomUUID())
const [ta,tb,tl]=Array.from({length:3},()=>randomBytes(32).toString('hex'))
const secrets=[ta,tb,tl],digests=secrets.map(proofDigest)
let server,stderr='',peers=[]
const safe=(message)=>{assert.ok(!secrets.some(s=>message.includes(s))&&!digests.some(s=>message.includes(s)),'credential material leaked into public/log text')}
const wait=async(fn,label,ms=12000)=>{
 const deadline=performance.now()+ms
 while(!fn()){if(performance.now()>deadline)throw Error('Waiting '+label);await new Promise(r=>setTimeout(r,25))}
}
async function start(claim){
 server=spawn(process.execPath,['server.ts'],{env:{...process.env,SIM_ONLY:'1',PORT:String(port),SAVE:base,ROTLINE_ALLOW_LEGACY_PROFILE_CLAIM:claim?'1':'0'},stdio:['ignore','pipe','pipe']})
 server.stderr.on('data',d=>{stderr+=d.toString()})
 await Promise.race([once(server.stdout,'data'),once(server,'exit').then(()=>{throw Error('server exit')})])
}
async function stop(){
 if(server&&server.exitCode===null){server.kill();await once(server,'exit')}
}
function peer(id,token,compact=false){
 const url='ws://127.0.0.1:'+port+'/play?region=training&id='+id+(token!==undefined?'&auth=1':'')+(compact?'&snapshot=1':'')
 const socket=new WebSocket(url),v={socket,world:null,access:null,frames:0,closeCode:undefined,error:false}
 peers.push(v)
 const snapshots=snapshotReader()
 socket.on('open',()=>{if(token!==undefined)socket.send(JSON.stringify({type:'ProfileProof',token}))})
 socket.on('message',raw=>{
  const text=raw.toString();safe(text);let packet=JSON.parse(text)
  if(packet.profileAccess)v.access=packet.profileAccess
  if(packet.tiles)socket.send(JSON.stringify({type:'MapReady',serial:packet.tiles.serial}))
  if(packet.snapshotV1===1)packet=snapshots.read(packet)
  if(packet?.players){v.frames++;v.world=packet;assert.ok(!Object.hasOwn(packet,'profileProofs'))}
 })
 socket.on('close',code=>v.closeCode=code)
 socket.on('error',()=>{v.error=true})
 return v
}
const read=()=>readCheckpoint(file).state
async function joined(v){await wait(()=>v.frames>0,'joined public frame');return v}
async function denied(v){await wait(()=>v.closeCode!==undefined,'proof rejection');assert.equal(v.closeCode,4007);assert.equal(v.frames,0)}
async function close(v){if(v.socket.readyState===WebSocket.OPEN)v.socket.close();await wait(()=>v.closeCode!==undefined,'socket close')}
try{
 await start(false)
 const owner=await joined(peer(a,ta,true)),second=await joined(peer(b,tb))
 assert.equal(owner.access?.state,'protected');assert.equal(second.access?.state,'protected')
 assert.ok(read().profileProofs[a]===digests[0]&&read().profileProofs[b]===digests[1],'digests durably stored before first public frame')
 assert.ok(!secrets.some(s=>JSON.stringify(read()).includes(s)),'raw device keys never saved')
 await wait(()=>!!owner.world?.players[b],'other UUID public')
 await denied(peer(b,ta)) // another protected profile's valid capability is not his
 await denied(peer(a,undefined))
 await denied(peer(invalid,'bad token'))
 assert.equal(read().players[invalid],undefined)
 const old=await joined(peer(legacy,undefined));assert.equal(old.access,null)
 await close(old)
 const oldModern=await joined(peer(legacy,tl))
 assert.equal(oldModern.access?.state,'legacy');assert.equal(oldModern.access?.mayClaim,false)
 oldModern.socket.send(JSON.stringify({type:'ProfileClaim',confirm:true}))
 const n=oldModern.frames;await wait(()=>oldModern.frames>n+3,'disabled claim')
 assert.equal(read().profileProofs[legacy],undefined,'no auto or disabled migration')
 await close(oldModern)
 const oldAgain=await joined(peer(legacy,undefined));assert.ok(oldAgain.world.players[legacy])
 await close(oldAgain)
 const oldBag=JSON.stringify(owner.world.players[a].bag),ownerId=owner.world.players[a].vital.life
 await close(owner)
 await denied(peer(a,undefined))
 await denied(peer(a,tb))
 // Stop while the second device is still live; no graceful close/save needed
 // for its already-confirmed durable capability.
 await stop()
 await start(true)
 await denied(peer(b,undefined))
 await denied(peer(b,ta))
 const restored=await joined(peer(a,ta,true)),restored2=await joined(peer(b,tb))
 assert.equal(restored.world.players[a].vital.life,ownerId)
 assert.equal(JSON.stringify(restored.world.players[a].bag),oldBag)
 assert.equal(restored.access?.state,'protected');assert.equal(restored2.access?.state,'protected')
 const allowedLegacy=await joined(peer(legacy,tl))
 assert.equal(allowedLegacy.access?.state,'legacy');assert.equal(allowedLegacy.access?.mayClaim,true)
 assert.equal(read().profileProofs[legacy],undefined,'host opt-in does not auto-claim')
 allowedLegacy.socket.send(JSON.stringify({type:'ProfileClaim',confirm:true}))
 await wait(()=>allowedLegacy.access?.state==='protected','explicit migration after durable save')
 assert.ok(read().profileProofs[legacy]===digests[2])
 await close(allowedLegacy)
 await denied(peer(legacy,undefined))
 const migrated=await joined(peer(legacy,tl));assert.equal(migrated.access?.state,'protected')
 for(const v of [restored,restored2,migrated])await close(v)
 safe(stderr);assert.equal(stderr.length,0,'server stderr empty')
 console.log('Actual WS: new protected admission, wrong/missing/other proof denied before frames, digest durability, crash/restart, legacy fallback/disabled claim, explicit host-enabled claim and no credential leakage')
}finally{
 for(const v of peers)if(v.socket.readyState<2)v.socket.terminate()
 await stop();rmSync(dir,{recursive:true,force:true})
}

