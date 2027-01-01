import assert from 'node:assert/strict'
import {randomBytes,randomUUID} from 'node:crypto'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {mkdtempSync,writeFileSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import WebSocket from 'ws'
import {district,spawnHero,clear} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {initialize} from '../inventory/state.ts'
import {proofDigest} from '../network/profile-auth.ts'
const PORT=5296,url='http://127.0.0.1:'+PORT,region='training',dir=mkdtempSync(join(tmpdir(),'rotline-party-live-')),SAVE=join(dir,'world.json'),file=SAVE+'.training.world.json'
const ids=Array.from({length:4},()=>randomUUID()),[host,guest,old,unreserved]=ids,proofs=ids.map(()=>randomBytes(32).toString('hex'))
const world=district(region,buildScene(region));world.mobs=[]
for(const [i,id] of [host,old].entries())world.players[id]=spawnHero(world,'mechanic',i)
Object.assign(world.players[host],{x:900,y:908,level:0,online:false});let original
for(let x=915;x<945&&!original;x++)for(let y=930;y<955&&!original;y++){const q={x,y,level:0};if(clear(world,q))original=q}
assert.ok(original);Object.assign(world.players[old],{...original,online:false});world.profileProofs={[host]:proofDigest(proofs[0]),[old]:proofDigest(proofs[2])};initialize(world,'party-live');writeFileSync(file,JSON.stringify(world))
let server;const connections=[],errors=[]
async function start(){server=spawn(process.execPath,['server.ts'],{env:{...process.env,NODE_ENV:'production',PORT:String(PORT),SAVE},stdio:['ignore','pipe','pipe']});server.stderr.on('data',d=>errors.push(d.toString()));await Promise.race([once(server.stdout,'data'),once(server,'exit').then(()=>assert.fail('server exited'))])}
async function stop(){if(server?.exitCode===null&&!server.signalCode){server.kill();await once(server,'exit')}}
const sleep=ms=>new Promise(r=>setTimeout(r,ms)),wait=async(pred,label,ms=10000)=>{const end=performance.now()+ms;while(!pred()){if(performance.now()>end)throw Error('Timeout: '+label+' '+JSON.stringify(connections.map(v=>({closed:v.closed,reason:v.reason,frames:v.frames,party:v.party,notices:v.notices})))+' '+errors.join('\n'));await sleep(25)}}
async function post(body){const r=await fetch(url+'/party',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});return {status:r.status,body:await r.json()}}
function connect(id,proof,party=false){
 const socket=new WebSocket('ws://127.0.0.1:'+PORT+'/play?region='+region+'&id='+id+'&auth=1&control=2'+(party?'&party=1&landing=bogus':'')),view={socket,frames:0,closed:0,party:undefined,world:undefined,notices:[]};connections.push(view)
 socket.on('open',()=>socket.send(JSON.stringify({type:'ProfileProof',token:proof})))
 socket.on('message',raw=>{const q=JSON.parse(raw.toString());assert.equal(q.profileProofs,undefined);if(Object.hasOwn(q,'party')){view.party=q.party;if(q.partyNotice)view.notices.push(q.partyNotice);assert.ok(!JSON.stringify(q).includes(proofDigest(proof)))}if(q.players){view.world=q;view.frames++}})
 socket.on('close',(code,reason)=>{view.closed=code;view.reason=String(reason)});socket.on('error',e=>{errors.push(e.message)})
 return view
}
const close=async view=>{if(view.socket.readyState<2){view.socket.close();await wait(()=>view.closed,'socket closed')}}
try{
 await start();const a=connect(host,proofs[0]);await wait(()=>a.world?.players?.[host]?.online,'existing host normal enter');const actual=a.world.players[host]
 const created=await post({action:'create',region,id:host,proof:proofs[0]});assert.equal(created.status,200);const code=created.body.code;assert.match(code,/^[2-9A-HJ-NP-Z]{5}-[2-9A-HJ-NP-Z]{5}$/)
 a.socket.send(JSON.stringify({type:'PartyRefresh'}));await wait(()=>a.party?.code===code&&a.party.members.some(m=>m.id===host&&m.online),'already playing host creates and activates group')
 const wrong=await post({action:'resolve',code:'AAAAA-AAAAA',id:guest,proof:proofs[1]});assert.equal(wrong.status,404)
 const resolved=await post({action:'resolve',code,id:guest,proof:proofs[1]});assert.equal(resolved.status,200);assert.equal(resolved.body.region,region);assert.equal(resolved.body.preview,true)
 const forged=connect(guest,randomBytes(32).toString('hex'),true);await wait(()=>forged.closed,'wrong pending proof denied');assert.equal(forged.closed,4008)
 const stray=connect(unreserved,proofs[3],true);await wait(()=>stray.closed,'no invite denied');assert.equal(stray.closed,4008)
 assert.equal((await post({action:'accept',ticket:resolved.body.ticket,id:guest,proof:proofs[1]})).status,200);const b=connect(guest,proofs[1],true);await wait(()=>b.world?.players[guest]&&b.party?.members.some(m=>m.id===guest&&m.online),'new guest joins actual group')
 const fresh=b.world.players[guest],delta=Math.hypot(fresh.x-actual.x,fresh.y-actual.y);assert.ok(delta>=.7&&delta<=5);assert.equal(fresh.level,actual.level);assert.ok(clear(world,fresh));await wait(()=>a.party?.members.some(m=>m.id===guest&&m.online),'same actual roster')
 assert.equal((await post({action:'resolve',code,id:old,proof:proofs[2]})).status,404);const renewed=await post({action:'invite',id:host,proof:proofs[0]}),oldPreview=await post({action:'resolve',code:renewed.body.code,id:old,proof:proofs[2]});assert.equal(oldPreview.status,200);assert.equal((await post({action:'accept',ticket:oldPreview.body.ticket,id:old,proof:proofs[2]})).status,200)
 const c=connect(old,proofs[2],true);await wait(()=>c.world?.players[old]?.online&&c.party?.code==='','old saved hero joins group without teleport');assert.equal(c.world.players[old].x,original.x);assert.equal(c.world.players[old].y,original.y)
 b.socket.send(JSON.stringify({type:'PartyLeave'}));await wait(()=>b.party===null&&a.party?.members.every(m=>m.id!==guest),'explicit party leave with live world');assert.equal(b.socket.readyState,1);assert.ok(b.world.players[guest].online)
 await close(c);await wait(()=>a.party?.members.some(m=>m.id===old&&!m.online),'offline roster');await close(a);await close(b);const disk=JSON.parse(readFileSync(file,'utf8'));assert.equal(disk.players[guest].x,fresh.x);assert.equal(disk.players[guest].y,fresh.y);assert.ok(disk.profileProofs[guest]);assert.equal(disk.players[unreserved],undefined)
 await stop();await start();const recovered=connect(guest,proofs[1],true);await wait(()=>recovered.world?.players[guest]?.online&&recovered.party===null&&recovered.notices.length,'server restart: expired ephemeral group, protected hero reconnects');assert.equal(recovered.world.players[guest].x,fresh.x);assert.equal(recovered.world.players[guest].y,fresh.y);await close(recovered)
 assert.deepEqual(errors,[]);console.log(`Actual HTTP /party + real game WebSocket: in-world protected host creates group; malformed code/incorrect proof/no reservation rejected; new guest spawned ${delta.toFixed(2)}m from friend; saved hero unchanged, roster/leave/offline, server restart resumes protected hero without transient group; no private proofs leaked.`)
}finally{for(const v of connections)if(v.socket.readyState<2)v.socket.terminate();await stop();rmSync(dir,{recursive:true,force:true})}
