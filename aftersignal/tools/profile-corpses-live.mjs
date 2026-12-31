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
const aoiMode=false
const corpseMode=process.env.ROTLINE_PROFILE_CORPSES==='1'
const spread=false
const aoiFixture=true
if(aoiMode&&!deltaMode)throw Error('AOI diagnostic requires ROTLINE_PROFILE_DELTA=1')
const centres=Array.from({length:16},(_,i)=>({x:160+(i%4)*512,y:160+Math.floor(i/4)*512,level:0}))
import {buildScene} from '../worldgen/loader.ts'
import {clear,district,spawnHero} from '../sim.ts'
import {followStock,populate,releaseStock} from '../infected/origin.ts'
import {chooseForm} from '../infected/forms.ts'
import {readyActor} from '../inventory/state.ts'

/** Actual 20 Hz server, four WebSocket clients, ordinary durable checkpoints.
 * The current game only implements one vehicle; this is NOT GDD-21 acceptance. */
const root=mkdtempSync(join(tmpdir(),'rotline-profile-'))
const base=join(root,'world.json'),port=5204,key='training'
const scene=buildScene(key),centre={x:160,y:160,level:0}
async function run(stress,count=4){
 const ids=Array.from({length:count},(_,i)=>'00000000-0000-4000-8000-'+String(i+1).padStart(12,'0'))
 const w=district(key,scene)
 w.store.seed='rotline-quality-profile-v1'
 for(const [i,id] of ids.entries()){
  const p=w.players[id]=spawnHero(w,i%2?'medic':'mechanic',i)
  // Same four-player fixture for comparable baseline. Spread large groups in reachable terrain.
  let position={x:centre.x+i*.15,y:centre.y,level:0}
  if(spread){
   const c=centres[i%16],n=Math.floor(i/16)
   position={x:c.x+n*1.1,y:c.y+(n%2)*1.1,level:0}
   assert.ok(clear(w,position),'scattered player location must be walkable')
  }else if(count>4){
   const candidates=[]
   for(let y=centre.y-7;y<=centre.y+7;y+=.8)for(let x=centre.x-7;x<=centre.x+7;x+=.8){const q={x,y,level:0};if(clear(w,q))candidates.push(q)}
   assert.ok(candidates.length>=count);position=candidates[i]
  }
  Object.assign(p,position)
  readyActor(w,id)
 }
 if(stress){
  const positions=[]
  if(spread){
   for(let i=0;i<120;i++){
    const c=centres[i%16],n=Math.floor(i/16)
    const angle=n*Math.PI/4,radius=32+(n%3)*2
    const point={x:c.x+Math.cos(angle)*radius,y:c.y+Math.sin(angle)*radius,level:0}
    assert.ok(clear(w,point),'scattered mob location must be walkable')
    positions.push(point)
   }
  }else for(let y=centre.y-15;y<=centre.y+12;y+=.8)for(let x=centre.x-15;x<=centre.x+15;x+=.8){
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
   body.form=chooseForm(w.store.seed,body.uid)
   // Identical A/B fixture: dispersed groups have nearby visible players;
   // initial facing is towards the local group to exercise moving mob deltas.
   if(spread){const c=centres[i%16];body.sight={yaw:Math.atan2(c.y-body.y,c.x-body.x),progress:{}};body.heard={...c,until:1000,seq:0}}
   bodies[i]=body
  }
  w.mobs=bodies
  // Both arms contain identical ordinary, already released infected loot roots.
  // Optional visual projection is the only changed transport behavior.
  for(let i=0;i<120;i++){
   const dead={...positions[i],hp:100,cool:0}
   populate(w,dead,'resident');dead.hp=0;releaseStock(w,dead)
  }
  w.settlement.day={rain:1,tempC:16}
  w.store.spots=spread?[{x:centres[0].x+3,y:centres[0].y+4,level:0,kind:'fire',until:1000},
   {x:centres[8].x+3,y:centres[8].y+4,level:0,kind:'fire',until:1000}]:
   [{x:centre.x+2,y:centre.y+4,level:0,kind:'fire',until:1000},{x:centre.x-5,y:centre.y-4,level:0,kind:'fire',until:1000}]
 }
 writeFileSync(base+'.training.world.json',JSON.stringify(w))
 const server=spawn(process.execPath,['server.ts'],{env:{...process.env,SIM_ONLY:'1',FAST_TEST:'',ROTLINE_PROFILE:'1',ROTLINE_ROOM_LIMIT:'0',PORT:String(port),SAVE:base},stdio:['ignore','pipe','inherit']})
 const sockets=[],heartbeats=[],profiles=[],traffic=ids.map(()=>({frames:0,bytes:0,first:0,last:0,wireFirst:0,wireLast:0,maxMobs:0,compression:'',deltaFrames:0,negotiatedFrames:0,resyncs:0,aoiFrames:0,aoiPatches:0,corpseFrames:0,maxCorpses:0,corpseBytes:0}))
 // One default-protocol recipient witnesses the authoritative common mobs
 // while other connections opt in. Sample same ticks only; no extra server
 // actions, test globals or state queries.
 const witness=new Map()
 let coverageChecks=0,coverageErrors=0
 function verifyCoverage(i,packet,projected){
  if(!aoiMode||packet.t%10!==0)return
  let row=witness.get(packet.t)
  if(!row){row={locals:[]};witness.set(packet.t,row)}
  if(i===0)row.global=packet.mobs
  else if(projected)row.locals.push({id:ids[i],actor:packet.players[ids[i]],mobs:packet.mobs})
  if(row.global){
   for(const v of row.locals){
    const received=new Set(v.mobs.map(m=>m.uid))
    for(const m of row.global)if(Math.hypot(m.x-v.actor.x,m.y-v.actor.y)<=256||m.grab?.target===v.id)
     if(!received.has(m.uid))coverageErrors++
    if(v.mobs.some(m=>['lootRoot','sight','heard','populationGroup','grasp'].some(k=>Object.hasOwn(m,k))))coverageErrors++
    coverageChecks++
   }
   row.locals=[]
  }
  while(witness.size>24)witness.delete(witness.keys().next().value)
 }
 let movementStart=Infinity
 let buffer=''
 const ready=new Promise((resolve,reject)=>{
  server.stdout.on('data',chunk=>{
   buffer+=chunk.toString()
   for(let at;(at=buffer.indexOf('\n'))!==-1;){
    const line=buffer.slice(0,at).trim();buffer=buffer.slice(at+1)
    if(line.includes('http://127.0.0.1:'))resolve()
    if(line.startsWith('ROTLINE_PROFILE '))profiles.push(JSON.parse(line.slice(16)))
    if(line.startsWith('ROTLINE_INTEREST_DIAG '))console.log(line)
   }
  })
  server.once('exit',code=>reject(Error('server exit '+code)))
 })
 try{
  await Promise.race([ready,delay(15000,undefined,{ref:false}).then(()=>{throw Error('server startup timeout')})])
  for(const [i,id] of ids.entries()){
   const ws=new WebSocket('ws://127.0.0.1:'+port+'/play?region=training&id='+id+(deltaMode?'&snapshot=1':'')+(aoiMode&&i!==0?'&aoi=1':'')+(aoiFixture?'&control=2':'')+(corpseMode?'&corpses=1':''),{perMessageDeflate:true})
   sockets.push(ws)
   const reader=snapshotReader(()=>{traffic[i].resyncs++;ws.send(JSON.stringify({type:'SnapshotRefresh'}))})
   ws.addEventListener('message',ev=>{
    let packet=JSON.parse(ev.data)
    if(packet.tiles){ws.send(JSON.stringify({type:'MapReady',serial:packet.tiles.serial}));return}
    const t=traffic[i]
    if(Array.isArray(packet.corpseVisuals)){t.corpseFrames++;t.corpseBytes+=Buffer.byteLength(ev.data);t.maxCorpses=Math.max(t.maxCorpses,packet.corpseVisuals.length);return}
    const projected=packet.interestV1===1,groupPatch=Array.isArray(packet.interestPatch)
    if(packet.snapshotV1===1){t.negotiatedFrames++;if(Array.isArray(packet.snapshotPatch))t.deltaFrames++;packet=reader.read(packet)}
    if(!packet?.players)return
    if(Object.values(packet.players).filter(p=>p.online).length!==count)return
    if(projected){t.aoiFrames++;if(groupPatch)t.aoiPatches++}
    verifyCoverage(i,packet,projected)
    t.frames++;t.bytes+=Buffer.byteLength(ev.data)
    if(!t.first){t.first=performance.now();t.wireFirst=ws._socket?.bytesRead??0;t.compression=ws.extensions}
    t.last=performance.now();t.wireLast=ws._socket?.bytesRead??0
    t.maxMobs=Math.max(t.maxMobs,packet.mobs?.length??0)
   })
   await Promise.race([once(ws,'open'),delay(10000,undefined,{ref:false}).then(()=>{throw Error('websocket connect timeout')})])
   // Both arms of the AOI A/B use the same reported viewport radius.
   // Preserve the original baseline behavior unless explicitly profiling AOI.
   if(aoiFixture){
    let seq=0
    const pulse=()=>{if(ws.readyState!==WebSocket.OPEN)return
     const phase=Number.isFinite(movementStart)?Math.floor((performance.now()-movementStart)/3000):0
     const x=Number.isFinite(movementStart)?(phase%2?1:-1):0
     ws.send(JSON.stringify({x,y:0,run:false,slow:false,viewRadius:96,inputSeq:++seq}))
    }
    pulse();heartbeats.push(setInterval(pulse,100))
   }
  }
  movementStart=performance.now()
  const wireWindowStart=performance.now()
  for(let i=0;i<sockets.length;i++)traffic[i].windowStart=sockets[i]._socket?.bytesRead??0
  const deadline=Date.now()+90000,windows=count===4?2:1
  while(profiles.filter(p=>p.activeClients===count).length<windows&&Date.now()<deadline)await delay(100)
  const records=profiles.filter(p=>p.activeClients===count)
  const wireWindowSeconds=Math.max(.001,(performance.now()-wireWindowStart)/1000)
  for(let i=0;i<sockets.length;i++)traffic[i].windowEnd=sockets[i]._socket?.bytesRead??traffic[i].windowStart
  const received=traffic.filter(t=>t.frames>5&&t.last>t.first),complete=records.length>=windows&&received.length===count
  // TCP counts include frame headers and any streamed tiles between the game snapshots; report separately from raw JSON.
  const stats=received.map(t=>({frames:t.frames,maxMobs:t.maxMobs,compression:t.compression,deltaFrames:t.deltaFrames,negotiatedFrames:t.negotiatedFrames,resyncs:t.resyncs,aoiFrames:t.aoiFrames,aoiPatches:t.aoiPatches,corpseFrames:t.corpseFrames,maxCorpses:t.maxCorpses,corpseBytes:t.corpseBytes,rawBytesPerSecond:Math.round(t.bytes/((t.last-t.first)/1000)),wireBytesPerSecond:Math.round(Math.max(0,t.windowEnd-t.windowStart)/wireWindowSeconds)}))
  const median=key=>{const values=stats.map(t=>t[key]).sort((a,b)=>a-b);return values[Math.floor(values.length/2)]??0}
  console.log('ROTLINE_LIVE_BASELINE '+JSON.stringify({stress,count,deltaMode,corpseMode,layout:'clustered-open-field',complete,profiles:records,clientStats:{wireWindowSeconds,received:received.length,medianRawBytesPerSecond:median('rawBytesPerSecond'),medianWireBytesPerSecond:median('wireBytesPerSecond'),compression:[...new Set(stats.map(t=>t.compression))],minFrames:stats.length?Math.min(...stats.map(t=>t.frames)):0,maxMobs:stats.length?Math.max(...stats.map(t=>t.maxMobs)):0,deltaFrames:stats.reduce((n,t)=>n+t.deltaFrames,0),negotiatedFrames:stats.reduce((n,t)=>n+t.negotiatedFrames,0),resyncs:stats.reduce((n,t)=>n+t.resyncs,0),aoiFrames:stats.reduce((n,t)=>n+t.aoiFrames,0),aoiPatches:stats.reduce((n,t)=>n+t.aoiPatches,0),coverageChecks,coverageErrors,corpseFrames:stats.reduce((n,t)=>n+t.corpseFrames,0),corpseBytes:stats.reduce((n,t)=>n+t.corpseBytes,0),maxCorpses:stats.length?Math.max(...stats.map(t=>t.maxCorpses)):0},gameplay:stress?'120 live infected and 120 confirmed existing remains, open field, moving profiles':'idle profiles'}))
  if(deltaMode&&complete)assert.ok(stats.some(t=>t.deltaFrames>0),'expected compact frames')
  if(corpseMode){assert.ok(traffic.some(t=>t.maxCorpses>=100),'corpse projection workload must reach real clients')}
  if(aoiMode){
   assert.equal(coverageErrors,0,'local mob coverage or privacy regression')
   assert.equal(traffic[0].aoiFrames,0,'witness must remain global')
   if(!spread)assert.equal(traffic.reduce((n,t)=>n+t.aoiFrames,0),0,'dense fallback must remain global')
   else assert.ok(traffic.reduce((n,t)=>n+t.aoiFrames,0)>0,'dispersed moving fixture must exercise projection')
  }
  if(count===4){assert.ok(complete,'four-player baseline incomplete');if(stress&&!spread)assert.ok(stats.every(t=>t.maxMobs>=100),'crowd reached every client')}
  // Larger scenes are diagnoses, not a false pass/fail capacity claim: incomplete is recorded, not silently discarded.
 }finally{
  for(const timer of heartbeats)clearInterval(timer)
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

