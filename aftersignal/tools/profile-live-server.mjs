import assert from 'node:assert/strict'
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {setTimeout as delay} from 'node:timers/promises'
import {randomUUID} from 'node:crypto'
import {WebSocket} from 'ws'
import {snapshotReader} from '../network/snapshots.ts'
const deltaMode=process.env.ROTLINE_PROFILE_DELTA==='1'
import {buildScene} from '../worldgen/loader.ts'
import {clear,district,spawnHero} from '../sim.ts'
import {followStock,populate} from '../infected/origin.ts'
import {chooseForm} from '../infected/forms.ts'
import {readyActor} from '../inventory/state.ts'

/** Actual 20 Hz server, four WebSocket clients, ordinary durable checkpoints.
 * The current game only implements one vehicle; this is NOT GDD-21 acceptance. */
const root=mkdtempSync(join(tmpdir(),'rotline-profile-'))
const base=join(root,'world.json'),port=5204,key='training'
const scene=buildScene(key),centre={x:1013.7,y:971,level:0}
async function run(stress,count=4){
 const ids=Array.from({length:count},()=>randomUUID())
 const w=district(key,scene)
 w.store.seed='rotline-quality-profile-v1'
 for(const [i,id] of ids.entries()){
  const p=w.players[id]=spawnHero(w,i%2?'medic':'mechanic',i)
  // Same four-player fixture for comparable baseline. Spread large groups in reachable terrain.
  let position={x:centre.x+i*.15,y:centre.y,level:0}
  if(count>4){
   const candidates=[]
   for(let y=centre.y-7;y<=centre.y+7;y+=.8)for(let x=centre.x-7;x<=centre.x+7;x+=.8){const q={x,y,level:0};if(clear(w,q))candidates.push(q)}
   assert.ok(candidates.length>=count);position=candidates[i]
  }
  Object.assign(p,position)
  readyActor(w,id)
 }
 if(stress){
  const positions=[]
  for(let y=956;y<=982;y+=.8)for(let x=998;x<=1028;x+=.8){
   const point={x,y,level:0}
   if(Math.hypot(x-centre.x,y-centre.y)>3&&clear(w,point))positions.push(point)
  }
  assert.ok(positions.length>=120)
  const bodies=w.mobs.slice(0,7)
  for(let i=0;i<120;i++){
   const body=bodies[i]??{...positions[i],hp:100,cool:0}
   Object.assign(body,positions[i])
   if(body.lootRoot)followStock(w,body)
   else populate(w,body,'resident')
   body.form=chooseForm(w.store.seed,body.uid);bodies[i]=body
  }
  w.mobs=bodies
  w.settlement.day={rain:1,tempC:16}
  w.store.spots=[{x:1015,y:970,level:0,kind:'fire',until:1000},
   {x:1009,y:966,level:0,kind:'fire',until:1000}]
 }
 writeFileSync(base+'.training.world.json',JSON.stringify(w))
 const server=spawn(process.execPath,['server.ts'],{env:{...process.env,SIM_ONLY:'1',FAST_TEST:'',ROTLINE_PROFILE:'1',ROTLINE_ROOM_LIMIT:'0',PORT:String(port),SAVE:base},stdio:['ignore','pipe','inherit']})
 const sockets=[],profiles=[],traffic=ids.map(()=>({frames:0,bytes:0,first:0,last:0,wireFirst:0,wireLast:0,maxMobs:0,compression:'',deltaFrames:0,negotiatedFrames:0,resyncs:0}))
 let buffer=''
 const ready=new Promise((resolve,reject)=>{
  server.stdout.on('data',chunk=>{
   buffer+=chunk.toString()
   for(let at;(at=buffer.indexOf('\n'))!==-1;){
    const line=buffer.slice(0,at).trim();buffer=buffer.slice(at+1)
    if(line.includes('http://127.0.0.1:'))resolve()
    if(line.startsWith('ROTLINE_PROFILE '))profiles.push(JSON.parse(line.slice(16)))
   }
  })
  server.once('exit',code=>reject(Error('server exit '+code)))
 })
 try{
  await Promise.race([ready,delay(15000,undefined,{ref:false}).then(()=>{throw Error('server startup timeout')})])
  for(const [i,id] of ids.entries()){
   const ws=new WebSocket('ws://127.0.0.1:'+port+'/play?region=training&id='+id+(deltaMode?'&snapshot=1':''),{perMessageDeflate:true})
   sockets.push(ws)
   const reader=snapshotReader(()=>{traffic[i].resyncs++;ws.send(JSON.stringify({type:'SnapshotRefresh'}))})
   ws.addEventListener('message',ev=>{
    let packet=JSON.parse(ev.data)
    if(packet.tiles){ws.send(JSON.stringify({type:'MapReady',serial:packet.tiles.serial}));return}
    const t=traffic[i]
    if(packet.snapshotV1===1){t.negotiatedFrames++;if(Array.isArray(packet.snapshotPatch))t.deltaFrames++;packet=reader.read(packet)}
    if(!packet?.players)return
    if(Object.values(packet.players).filter(p=>p.online).length!==count)return
    t.frames++;t.bytes+=Buffer.byteLength(ev.data)
    if(!t.first){t.first=performance.now();t.wireFirst=ws._socket?.bytesRead??0;t.compression=ws.extensions}
    t.last=performance.now();t.wireLast=ws._socket?.bytesRead??0
    t.maxMobs=Math.max(t.maxMobs,packet.mobs?.length??0)
   })
   await Promise.race([once(ws,'open'),delay(10000,undefined,{ref:false}).then(()=>{throw Error('websocket connect timeout')})])
  }
  const deadline=Date.now()+90000,windows=count===4?2:1
  while(profiles.filter(p=>p.activeClients===count).length<windows&&Date.now()<deadline)await delay(100)
  const records=profiles.filter(p=>p.activeClients===count)
  const received=traffic.filter(t=>t.frames>5&&t.last>t.first),complete=records.length>=windows&&received.length===count
  // TCP counts include frame headers and any streamed tiles between the game snapshots; report separately from raw JSON.
  const stats=received.map(t=>({frames:t.frames,maxMobs:t.maxMobs,compression:t.compression,deltaFrames:t.deltaFrames,negotiatedFrames:t.negotiatedFrames,resyncs:t.resyncs,rawBytesPerSecond:Math.round(t.bytes/((t.last-t.first)/1000)),wireBytesPerSecond:Math.round((t.wireLast-t.wireFirst)/((t.last-t.first)/1000))}))
  const median=key=>{const values=stats.map(t=>t[key]).sort((a,b)=>a-b);return values[Math.floor(values.length/2)]??0}
  console.log('ROTLINE_LIVE_BASELINE '+JSON.stringify({stress,count,deltaMode,complete,profiles:records,clientStats:{received:received.length,medianRawBytesPerSecond:median('rawBytesPerSecond'),medianWireBytesPerSecond:median('wireBytesPerSecond'),compression:[...new Set(stats.map(t=>t.compression))],minFrames:stats.length?Math.min(...stats.map(t=>t.frames)):0,maxMobs:stats.length?Math.max(...stats.map(t=>t.maxMobs)):0,deltaFrames:stats.reduce((n,t)=>n+t.deltaFrames,0),negotiatedFrames:stats.reduce((n,t)=>n+t.negotiatedFrames,0),resyncs:stats.reduce((n,t)=>n+t.resyncs,0)},gameplay:stress?'120 initial zombies, rain, two fire spots, one vehicle':'idle profiles'}))
  if(deltaMode&&complete)assert.ok(stats.some(t=>t.deltaFrames>0),'expected compact frames')
  if(count===4){assert.ok(complete,'four-player baseline incomplete');if(stress)assert.ok(stats.every(t=>t.maxMobs>=100),'crowd reached every client')}
  // Larger scenes are diagnoses, not a false pass/fail capacity claim: incomplete is recorded, not silently discarded.
 }finally{
  for(const ws of sockets)ws.close()
  await delay(250)
  server.kill()
  if(server.exitCode===null)await once(server,'exit')
  rmSync(base+'.training.world.json',{force:true});rmSync(base+'.training.world.json.wal',{force:true})
 }
}
try{
 const selected=process.env.ROTLINE_PROFILE_COUNTS
 if(selected){for(const count of selected.split(',').map(Number)){assert.ok(Number.isInteger(count)&&count>0);await run(true,count)}}
 else {await run(false,4);await run(true,4);if(process.env.ROTLINE_PROFILE_SCALE==='1')for(const count of [16,32,64])await run(true,count)}
}finally{rmSync(root,{recursive:true,force:true})}
