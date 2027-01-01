import assert from 'node:assert/strict'
import {mkdtempSync,writeFileSync,readFileSync,existsSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {setTimeout as delay} from 'node:timers/promises'
import {randomUUID} from 'node:crypto'
import {monitorEventLoopDelay} from 'node:perf_hooks'
import {WebSocket} from 'ws'
import {snapshotReader} from '../network/snapshots.ts'
import {interestGroups} from '../network/interest.ts'
import {commonFrame} from '../inventory/public.ts'
const deltaMode=process.env.ROTLINE_PROFILE_DELTA==='1'
const aoiMode=process.env.ROTLINE_PROFILE_AOI==='1'
const spread=process.env.ROTLINE_PROFILE_LAYOUT==='scattered'
const aoiFixture=process.env.ROTLINE_PROFILE_AOI_TEST==='1'||aoiMode||spread
if(aoiMode&&!deltaMode)throw Error('AOI diagnostic requires ROTLINE_PROFILE_DELTA=1')
const centres=Array.from({length:16},(_,i)=>({x:160+(i%4)*512,y:160+Math.floor(i/4)*512,level:0}))
import {buildScene} from '../worldgen/loader.ts'
import {clear,district,spawnHero,interaction} from '../sim.ts'
import {followStock,populate} from '../infected/origin.ts'
import {chooseForm} from '../infected/forms.ts'
import {readyActor} from '../inventory/state.ts'
import {grant} from '../inventory/actors.ts'
import {naturalFleet} from '../tests/road-density-fixture.ts'
import {makeFleetStress,fleetRegion} from '../tests/fleet-stress-fixture.ts'
import {weatherAt} from '../survival/weather.ts'
import {bindScene} from '../worldgen/scene.ts'
import {roadKinds} from '../worldgen/road-vehicle-state.ts'
import {roadMuffler,vanMuffler} from '../worldgen/vehicle-exhaust.ts'
const arm=process.env.ROTLINE_PROFILE_ARMED==='1'
const flowMode=process.env.ROTLINE_PROFILE_FLOW==='1'
const motionMode=process.env.ROTLINE_PROFILE_MOTION==='1'
const loadDiag=process.env.ROTLINE_PROFILE_LOAD_DIAG==='1'
const worldSendCoalesce=process.env.ROTLINE_WORLD_SEND_COALESCE==='1'
const fleetMode=process.env.ROTLINE_PROFILE_VEHICLES==='12',fleetAoiDiag=fleetMode&&process.env.ROTLINE_PROFILE_FLEET_AOI_DIAG==='1'
if(fleetMode&&(spread||flowMode||aoiMode&&!fleetAoiDiag))throw Error('Representative 12-car benchmark uses default delivery unless explicitly running the existing AOI diagnostic')

/** Actual 20 Hz server and real WebSocket clients, ordinary durable checkpoints.
 * Explicit legacy one-van fixture remains comparable with earlier diagnostics.
 * ROTLINE_PROFILE_VEHICLES=12 uses eleven genuine seeded road cars + van;
 * at least two clients stay on foot near the crowd. No presentation or AI
 * feature is disabled, and four clients cannot be twelve simultaneous drivers. */
const root=mkdtempSync(join(tmpdir(),'rotline-profile-'))
const base=join(root,'world.json'),port=5204,key=fleetMode?fleetRegion:'training'
const source=fleetMode?naturalFleet():undefined,scene=source?.scene??buildScene(key),centre={x:1013.7,y:971,level:0}
const saveFile=base+'.'+key+'.world.json'
const durableFuel=()=>{const file=JSON.parse(readFileSync(saveFile,'utf8')),wal=existsSync(saveFile+'.wal')?JSON.parse(readFileSync(saveFile+'.wal','utf8')):undefined,state=wal&&wal.t>=file.t?wal:file;return {tick:state.t,byId:new Map([['van',state.store.van.fuel],...(state.roadVehicles??[]).map(v=>[v.id,v.fuelMl])])}}
async function run(stress,count=4){
 const ids=Array.from({length:count},(_,i)=>'00000000-0000-4000-8000-'+String(i+1).padStart(12,'0'))
 const fixture=fleetMode?makeFleetStress(source,ids,arm):undefined,w=fixture?.world??district(key,scene)
 // Deliberate worst-case diagnostic: all actual fitted silencers destroyed,
 // no AI/physics/network shortcut. Earlier baseline ignores this opt-in.
 if(fleetMode&&process.env.ROTLINE_PROFILE_MUFFLERS_WORST==='1'){for(const v of w.roadVehicles??[])roadMuffler(w.store,v).durability=0;vanMuffler(w.store).durability=0}
 const driverCount=fixture?.driverCount??0,fleetSlots=fixture?.slots??[],assigned=new Map(fleetSlots.filter(v=>v.id).map(v=>[v.id,v]))
 const projectedCandidates=fleetAoiDiag?new Set(interestGroups(JSON.parse(commonFrame(w)+'}').mobs,ids.slice(1).map(id=>({id,x:w.players[id].x,y:w.players[id].y,radius:256}))).flatMap(g=>g.ids)):new Set()
 if(fleetAoiDiag)assert.ok([...projectedCandidates].filter(id=>assigned.has(id)).length>=4,'preflight found no meaningful driver projection')
 if(!fleetMode){
  w.store.seed='rotline-quality-profile-v1'
  // Retain original one-van fixture for the historical A/B protocol diagnostics.
  delete w.roadVehicles
  for(const [i,id] of ids.entries()){
   const p=w.players[id]=spawnHero(w,i%2?'medic':'mechanic',i)
   let position={x:centre.x+i*.15,y:centre.y,level:0}
   if(spread){const c=centres[i%16],n=Math.floor(i/16);position={x:c.x+n*1.1,y:c.y+(n%2)*1.1,level:0};assert.ok(clear(w,position),'scattered location walkable')}
   else if(count>4){const candidates=[];for(let y=centre.y-7;y<=centre.y+7;y+=.8)for(let x=centre.x-7;x<=centre.x+7;x+=.8){const q={x,y,level:0};if(clear(w,q))candidates.push(q)}assert.ok(candidates.length>=count);position=candidates[i]}
   Object.assign(p,position);readyActor(w,id);if(arm){grant(w,id,'ranged_01');grant(w,id,'ammo_08')}
  }
 }
 if(stress&&!fleetMode){
  const positions=[]
  if(spread){
   for(let i=0;i<120;i++){
    const c=centres[i%16],n=Math.floor(i/16)
    const angle=n*Math.PI/4,radius=32+(n%3)*2
    const point={x:c.x+Math.cos(angle)*radius,y:c.y+Math.sin(angle)*radius,level:0}
    assert.ok(clear(w,point),'scattered mob location must be walkable')
    positions.push(point)
   }
  }else for(let y=956;y<=982;y+=.8)for(let x=998;x<=1028;x+=.8){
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
  w.settlement.day={rain:1,tempC:16}
  w.store.spots=spread?[{x:centres[0].x+3,y:centres[0].y+4,level:0,kind:'fire',until:1000},
   {x:centres[8].x+3,y:centres[8].y+4,level:0,kind:'fire',until:1000}]:
   [{x:1015,y:970,level:0,kind:'fire',until:1000},{x:1009,y:966,level:0,kind:'fire',until:1000}]
 }
 writeFileSync(saveFile,JSON.stringify(w))
 if(fixture)console.log('ROTLINE_FLEET_SETUP '+JSON.stringify({count,region:key,types:['van',...w.roadVehicles.map(v=>v.kind)],driverCount,foot:fixture.footIds.length,actualRain:fixture.storm.rain,weatherTick:w.t,fireStates:w.store.spots,initialMobs:w.mobs.length,centre:fixture.layout.centre}))
 const server=spawn(process.execPath,['server.ts'],{env:{...process.env,SIM_ONLY:'1',FAST_TEST:'',ROTLINE_PROFILE:'1',ROTLINE_ROOM_LIMIT:'0',PORT:String(port),SAVE:base},stdio:['ignore','pipe','inherit']})
 const generator=loadDiag?monitorEventLoopDelay({resolution:10}):undefined;generator?.enable()
 const decodeMs=[],receiverWritable=[],receiverBuffered=[],socketReadable=[];let boundaryTick,preBoundaryFrames=0
 let warmupComplete=true,warmupWallMs=0
 const sockets=[],heartbeats=[],profiles=[],traffic=ids.map(()=>({frames:0,bytes:0,first:0,last:0,wireFirst:0,wireLast:0,maxMobs:0,compression:'',deltaFrames:0,negotiatedFrames:0,resyncs:0,aoiFrames:0,aoiPatches:0}))
 // One default-protocol recipient witnesses the authoritative common mobs
 // while other connections opt in. Sample same ticks only; no extra server
 // actions, test globals or state queries.
 const witness=new Map()
 const motionEvidence=motionMode?ids.map(()=>({sent:new Map(),lastAck:-1,ackSent:0,ackSamples:[],ackUnknown:0,motionSent:0,grants:0,frames:0,travel:0,lastPoint:null,lastTick:null,lastReceive:null,gaps:[],tickGaps:[],pulseGaps:[],lastPulse:null,lastSent:0,sentAtBoundary:0,preWindowAcks:0,maxSendQueue:0,firstReceiveTick:null,postBoundaryFrames:0})):undefined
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
 let movementStart=Infinity,sampleStart=Infinity,armedCoverage=0,motionFrames=0,durableStart
 function receiverSample(ws){
  if(!loadDiag||!Number.isFinite(sampleStart))return
  // Diagnostic-only pinned ws8.23.4 receiver/underlying socket. These are
  // separate gauges, not summed (the internal queues can overlap).
  const a=ws._receiver?.writableLength,b=ws._receiver?._bufferedBytes,c=ws._socket?.readableLength
  if(Number.isFinite(a))receiverWritable.push(a)
  if(Number.isFinite(b))receiverBuffered.push(b)
  if(Number.isFinite(c))socketReadable.push(c)
 }
 const boarded=new Set(),boardingRequests=new Map(),vehicles=new Map(),maxVehicles={present:0,drivers:0,moving:0},initialVanFuel=w.store.van.fuel,initialRoadFuel=Object.fromEntries((w.roadVehicles??[]).map(v=>[v.id,v.fuelMl]));let vehicleWitnessTick=-1,liveWeather={min:1,max:0},maxVisibleFires=0,liveMobs={min:Infinity,max:0},minAlive=Infinity,maxAlive=0
 function fleetEvidence(packet){
  if(!fleetMode||!Number.isFinite(sampleStart)||packet.t<=vehicleWitnessTick)return
  vehicleWitnessTick=packet.t
  const rain=weatherAt(packet.t,key,w.geo.seed,w.geo.climateProfile,w.geo.calendarStart).rain;liveWeather.min=Math.min(liveWeather.min,rain);liveWeather.max=Math.max(liveWeather.max,rain)
  liveMobs.min=Math.min(liveMobs.min,packet.mobs?.length??0);liveMobs.max=Math.max(liveMobs.max,packet.mobs?.length??0)
  const alive=Object.values(packet.players).filter(p=>p.online&&p.hp>0&&!p.vital.deceased).length;minAlive=Math.min(minAlive,alive);maxAlive=Math.max(maxAlive,alive)
  const all=[{...packet.sites[1],id:'van',driver:packet.driver,fuelMl:packet.vehicleStatus?.fuelMl},...(packet.roadVehicles??[])]
  maxVehicles.present=Math.max(maxVehicles.present,all.length);maxVehicles.drivers=Math.max(maxVehicles.drivers,all.filter(v=>!!v.driver).length);maxVehicles.moving=Math.max(maxVehicles.moving,all.filter(v=>Math.abs(v.speed??0)>.40).length)
  for(const v of all){
   let record=vehicles.get(v.id);if(!record){record={id:v.id,kind:v.kind??'van',travel:0,maxSpeed:0,owners:new Set(),frames:0,fuelStart:v.fuelMl,fuelEnd:v.fuelMl};vehicles.set(v.id,record)}
   if(record.last)record.travel+=Math.hypot(v.x-record.last.x,v.y-record.last.y)
   record.last={x:v.x,y:v.y};record.fuelEnd=v.fuelMl;record.maxSpeed=Math.max(record.maxSpeed,Math.abs(v.speed??0));record.frames++;if(v.driver)record.owners.add(v.driver)
  }
 }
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
   const ws=new WebSocket('ws://127.0.0.1:'+port+'/play?region='+encodeURIComponent(key)+'&id='+id+(deltaMode?'&snapshot=1':'')+(aoiMode&&i!==0?'&aoi=1':'')+(aoiFixture||motionMode||fleetMode?'&control=2':'')+(motionMode?'&motion=1':'')+(flowMode?'&flow=1':''),{perMessageDeflate:true})
   sockets.push(ws)
   const reader=snapshotReader(()=>{traffic[i].resyncs++;ws.send(JSON.stringify({type:'SnapshotRefresh'}))})
   ws.addEventListener('message',ev=>{
    const decodeStart=loadDiag&&Number.isFinite(sampleStart)?performance.now():0
    let packet=JSON.parse(ev.data)
    if(packet.tiles){ws.send(JSON.stringify({type:'MapReady',serial:packet.tiles.serial}));return}
    const t=traffic[i]
    const projected=packet.interestV1===1,groupPatch=Array.isArray(packet.interestPatch)
    if(packet.snapshotV1===1){t.negotiatedFrames++;if(Array.isArray(packet.snapshotPatch))t.deltaFrames++;packet=reader.read(packet)}
    if(!packet?.players)return
    if(decodeStart){decodeMs.push(performance.now()-decodeStart);receiverSample(ws)}
    traffic[i].lastTick=packet.t
    // Real native E authority, not assigning a server driver ID. Use the
    // same authorized current public context and bound geometry as the client.
    const seat=assigned.get(id)
    if(seat&&!boarded.has(id)){
     const owner=seat.vehicle==='van'?packet.driver:packet.roadVehicles?.find(v=>v.id===seat.vehicle)?.driver
     if(owner===id)boarded.add(id)
     else if(!Number.isFinite(movementStart)&&performance.now()-(boardingRequests.get(id)??-Infinity)>350&&packet.players[id]?.online){
      bindScene(packet,scene);const option=interaction(packet,id)
      if(option&&!option.reason&&option.label.includes('Сесть за руль')){boardingRequests.set(id,performance.now());ws.send(JSON.stringify({x:0,y:0,key:'KeyE',context:option.context}))}
     }
    }
    if(Object.values(packet.players).filter(p=>p.online).length!==count)return
    if(fleetMode&&Number.isFinite(sampleStart)){
     // A local AOI suffix is not the complete world mob population. Use
     // actual unprojected receipts exclusively for the fleet/world witness.
     if(!projected)fleetEvidence(packet)
     maxVisibleFires=Math.max(maxVisibleFires,packet.fires?.length??0)
    }
    if(projected){t.aoiFrames++;if(groupPatch)t.aoiPatches++}
    verifyCoverage(i,packet,projected)
    if(packet.motionGrant)motionFrames++
    // Diagnostic-only evidence from authoritative received frames and exact
    // locally sent control sequence times; no placeholder or synthetic movement.
    const motion=motionEvidence?.[i]
    if(motion&&Number.isFinite(sampleStart)){
     const now=performance.now(),actor=packet.players[id],ack=packet.inputAck
     motion.frames++
     if(loadDiag){
      motion.firstReceiveTick??=packet.t
      if(boundaryTick!==undefined&&packet.t<=boundaryTick)preBoundaryFrames++
      else motion.postBoundaryFrames++
     }
     if(packet.motionGrant)motion.grants++
     if(motion.lastReceive!==null){motion.gaps.push(now-motion.lastReceive);motion.tickGaps.push(packet.t-motion.lastTick)}
     motion.lastReceive=now;motion.lastTick=packet.t
     if(actor){
      const point={x:actor.x,y:actor.y,level:actor.level??0}
      if(motion.lastPoint&&motion.lastPoint.level===point.level)motion.travel+=Math.hypot(point.x-motion.lastPoint.x,point.y-motion.lastPoint.y)
      motion.lastPoint=point
     }
     if(Number.isSafeInteger(ack)&&ack>motion.lastAck){
      const timestamp=motion.sent.get(ack)
      if(timestamp===undefined)motion.ackUnknown++
      else if(timestamp>=sampleStart)motion.ackSamples.push(now-timestamp)
      else if(loadDiag)motion.preWindowAcks++
      motion.lastAck=ack
      for(const seq of motion.sent.keys()){if(seq>ack)break;motion.sent.delete(seq)}
     }
    }
    if(arm)armedCoverage=Math.max(armedCoverage,Object.values(packet.players).filter(p=>typeof p.weaponReserve==='number').length)
    if(fleetMode&&!Number.isFinite(sampleStart))return
    t.frames++;t.bytes+=Buffer.byteLength(ev.data)
    if(!t.first){t.first=performance.now();t.wireFirst=ws._socket?.bytesRead??0;t.compression=ws.extensions}
    t.last=performance.now();t.wireLast=ws._socket?.bytesRead??0
    t.maxMobs=Math.max(t.maxMobs,packet.mobs?.length??0)
   })
   await Promise.race([once(ws,'open'),delay(10000,undefined,{ref:false}).then(()=>{throw Error('websocket connect timeout')})])
   // Both arms of the AOI A/B use the same reported viewport radius.
   // Preserve the original baseline behavior unless explicitly profiling AOI.
   if(aoiFixture||motionMode||fleetMode){
    let seq=0
    const pulse=()=>{if(ws.readyState!==WebSocket.OPEN)return
     const phase=Number.isFinite(movementStart)?Math.floor((performance.now()-movementStart)/3000):0
     let x=spread&&Number.isFinite(movementStart)?(phase%2?1:-1):0,y=0
     if(fleetMode&&Number.isFinite(movementStart)){
      const slot=assigned.get(id)
      if(slot&&boarded.has(id)){
       // Actual drive, stop, reverse and stop on a verified route. Small
       // sweeps and the ordinary collision kernel own every pose.
       const at=(performance.now()-movementStart)%2600,dir=at<850?1:at<1150?0:at<2000?-1:0
       x=slot.input.x*dir;y=slot.input.y*dir
      }else if(!slot)x=(i%2?1:-1)*(phase%2?-.7:.7)
     }
     seq++
     const motion=motionEvidence?.[i]
     if(motion){
      const sentAt=performance.now()
      motion.sent.set(seq,sentAt)
      if(loadDiag){
       if(Number.isFinite(sampleStart)&&motion.lastPulse!==null)motion.pulseGaps.push(sentAt-motion.lastPulse)
       motion.lastPulse=sentAt;motion.lastSent=seq
       if(Number.isFinite(sampleStart)){motion.maxSendQueue=Math.max(motion.maxSendQueue,ws.bufferedAmount);receiverSample(ws)}
      }
      if(motion.sent.size>256)motion.sent.delete(motion.sent.keys().next().value)
      if(Number.isFinite(sampleStart)){motion.ackSent++;if(x||y)motion.motionSent++}
     }
     ws.send(JSON.stringify({x,y,run:false,slow:false,viewRadius:256,inputSeq:seq,...(flowMode&&traffic[i].lastTick!==undefined?{frameAck:traffic[i].lastTick}:{})}))
    }
    pulse();heartbeats.push(setInterval(pulse,100))
   }
  }
  if(fleetMode){
   const limit=Date.now()+25000
   while(boarded.size<driverCount&&Date.now()<limit)await delay(50)
   if(boarded.size!==driverCount){console.log('ROTLINE_FLEET_SETUP_INCOMPLETE '+JSON.stringify({count,boarded:boarded.size,driverCount,ids:[...boarded]}));if(count===4)throw Error('Four-client actual boarding incomplete');return}
  }
  let profileStart=fleetMode?profiles.length:0
  movementStart=performance.now();if(!fleetMode)sampleStart=movementStart
  let deadline=Date.now()+120000;const windows=count===4?2:1
  if(fleetMode){
   // Drop one possibly partial post-boarding window. Align client traffic
   // and ACK sampling with receipt of the actual server warmup boundary.
   const warmupStarted=performance.now(),warmupDeadline=Date.now()+80000
   while(!profiles.slice(profileStart).some(p=>p.activeClients===count)&&Date.now()<warmupDeadline)await delay(100)
   warmupComplete=profiles.slice(profileStart).some(p=>p.activeClients===count);warmupWallMs=performance.now()-warmupStarted
   if(!warmupComplete)console.log('ROTLINE_FLEET_WARMUP_INCOMPLETE '+JSON.stringify({count,warmupWallMs,activeProfiles:profiles.slice(profileStart).map(p=>p.activeClients)}))
   // A proper full post-warmup measurement gets its OWN bounded time budget.
   // Preserve stale received frames, and explicitly mark incomplete warmup.
   profileStart=profiles.length;durableStart=durableFuel();sampleStart=performance.now();deadline=Date.now()+60000;armedCoverage=motionFrames=0
   if(loadDiag){boundaryTick=profiles.at(-1)?.roomTicks?.last;generator?.reset();decodeMs.length=receiverWritable.length=receiverBuffered.length=socketReadable.length=0;preBoundaryFrames=0}
   for(const t of traffic)Object.assign(t,{frames:0,bytes:0,first:0,last:0,wireFirst:0,wireLast:0,maxMobs:0,compression:'',deltaFrames:0,negotiatedFrames:0,resyncs:0,aoiFrames:0,aoiPatches:0})
   for(const m of motionEvidence??[]){m.ackSent=0;m.ackSamples=[];m.ackUnknown=0;m.motionSent=0;m.grants=0;m.frames=0;m.travel=0;m.lastPoint=null;m.lastTick=null;m.lastReceive=null;m.gaps=[];m.tickGaps=[];m.pulseGaps=[];m.sentAtBoundary=m.lastSent;m.preWindowAcks=0;m.maxSendQueue=0;m.firstReceiveTick=null;m.postBoundaryFrames=0}
   vehicles.clear();maxVehicles.present=maxVehicles.drivers=maxVehicles.moving=0;vehicleWitnessTick=-1
  }
  while(profiles.slice(profileStart).filter(p=>p.activeClients===count).length<windows&&Date.now()<deadline)await delay(100)
  const records=profiles.slice(profileStart).filter(p=>p.activeClients===count)
  const received=traffic.filter(t=>t.frames>5&&t.last>t.first),complete=warmupComplete&&records.length>=windows&&received.length===count
  // TCP counts include frame headers and any streamed tiles between the game snapshots; report separately from raw JSON.
  const stats=received.map(t=>({frames:t.frames,maxMobs:t.maxMobs,compression:t.compression,deltaFrames:t.deltaFrames,negotiatedFrames:t.negotiatedFrames,resyncs:t.resyncs,aoiFrames:t.aoiFrames,aoiPatches:t.aoiPatches,rawBytesPerSecond:Math.round(t.bytes/((t.last-t.first)/1000)),wireBytesPerSecond:Math.round((t.wireLast-t.wireFirst)/((t.last-t.first)/1000))}))
  const median=key=>{const values=stats.map(t=>t[key]).sort((a,b)=>a-b);return values[Math.floor(values.length/2)]??0}
  const percentile=(list,p)=>{
   const sorted=[...list].sort((a,b)=>a-b)
   return sorted.length?Math.round(sorted[Math.max(0,Math.ceil(sorted.length*p)-1)]*100)/100:null
  }
  const motionSummary=motionEvidence?{
   clients:count,
   commandedClients:motionEvidence.filter(t=>t.motionSent>0).length,
   movingClients:motionEvidence.filter(t=>t.travel>=.2).length,
   grantedClients:motionEvidence.filter(t=>t.grants>0).length,
   minTravelMetres:percentile(motionEvidence.map(t=>t.travel),0),
   medianTravelMetres:percentile(motionEvidence.map(t=>t.travel),.5),
   ackClients:motionEvidence.filter(t=>t.ackSamples.length>0).length,
   controlsSent:motionEvidence.reduce((n,t)=>n+t.ackSent,0),
   exactAckSamples:motionEvidence.reduce((n,t)=>n+t.ackSamples.length,0),
   unmatchedAckAdvances:motionEvidence.reduce((n,t)=>n+t.ackUnknown,0),
   inputAckMs:{p50:percentile(motionEvidence.flatMap(t=>t.ackSamples),.5),p95:percentile(motionEvidence.flatMap(t=>t.ackSamples),.95),p99:percentile(motionEvidence.flatMap(t=>t.ackSamples),.99),
    worstClientP95:percentile(motionEvidence.map(t=>percentile(t.ackSamples,.95)).filter(v=>v!==null),1)},
   frameGapMs:{p95:percentile(motionEvidence.flatMap(t=>t.gaps),.95),p99:percentile(motionEvidence.flatMap(t=>t.gaps),.99),max:percentile(motionEvidence.flatMap(t=>t.gaps),1)},
   tickGap:{p95:percentile(motionEvidence.flatMap(t=>t.tickGaps),.95),max:percentile(motionEvidence.flatMap(t=>t.tickGaps),1)}
  }:undefined
  // These are load-generator (not hosted-server or browser) metrics. The
  // old traffic/ACK counters remain untouched even if stale frames arrive.
  const generatorDiagnostic=loadDiag&&motionEvidence&&generator?(()=>{
   const pulse=motionEvidence.flatMap(m=>m.pulseGaps),serverLast=records.at(-1)?.roomTicks?.last
   const late=serverLast===undefined?[]:motionEvidence.filter(m=>m.lastTick!==null).map(m=>Math.max(0,serverLast-m.lastTick))
   const gauge=values=>({samples:values.length,p95:percentile(values,.95),max:percentile(values,1)})
   return {boundaryTick,serverLastTick:serverLast,preBoundaryFrames,warmupComplete,warmupWallMs,sampleWallMs:performance.now()-sampleStart,receiverWritableBytes:gauge(receiverWritable),receiverBufferedBytes:gauge(receiverBuffered),socketReadableBytes:gauge(socketReadable),clientLoopMs:{p95:Math.round(generator.percentile(95)/1e4)/100,p99:Math.round(generator.percentile(99)/1e4)/100,max:Math.round(generator.max/1e4)/100},
    heartbeatGapMs:{samples:pulse.length,p95:percentile(pulse,.95),p99:percentile(pulse,.99),max:percentile(pulse,1),over250:pulse.filter(n=>n>250).length,clientsOver250:motionEvidence.filter(m=>m.pulseGaps.some(n=>n>250)).length},
    decodeMs:{samples:decodeMs.length,p95:percentile(decodeMs,.95),p99:percentile(decodeMs,.99),max:percentile(decodeMs,1)},
    lastTickLag:{p50:percentile(late,.5),p95:percentile(late,.95),max:percentile(late,1)},clientsPostBoundary:motionEvidence.filter(m=>m.postBoundaryFrames>0).length,
    preWindowAcks:motionEvidence.reduce((n,m)=>n+m.preWindowAcks,0),maxClientSocketSendQueue:Math.max(...motionEvidence.map(m=>m.maxSendQueue)),sendMinusAck:{p95:percentile(motionEvidence.map(m=>Math.max(0,m.lastSent-m.lastAck)),.95),max:percentile(motionEvidence.map(m=>Math.max(0,m.lastSent-m.lastAck)),1)},
    clients:motionEvidence.map((m,i)=>({i,firstTick:m.firstReceiveTick,lastTick:m.lastTick,postBoundaryFrames:m.postBoundaryFrames,sentAtBoundary:m.sentAtBoundary,lastSent:m.lastSent,lastAck:m.lastAck,ackSamples:m.ackSamples.length,preWindowAcks:m.preWindowAcks,unmatched:m.ackUnknown,heartbeatMax:percentile(m.pulseGaps,1)}))}
  })():undefined
  const fleetAoiCohorts=fleetAoiDiag?Object.fromEntries([
   ['eligibleDrivers',ids.map((id,i)=>i).filter(i=>assigned.has(ids[i])&&projectedCandidates.has(ids[i]))],
   ['otherDrivers',ids.map((id,i)=>i).filter(i=>assigned.has(ids[i])&&!projectedCandidates.has(ids[i]))],
   ['foot',ids.map((id,i)=>i).filter(i=>!assigned.has(ids[i]))]
  ].map(([label,indices])=>{
   const peers=indices.map(i=>({traffic:traffic[i],motion:motionEvidence?.[i]})),ok=peers.filter(v=>v.traffic.frames>5&&v.traffic.last>v.traffic.first)
   const wire=ok.map(({traffic:t})=>Math.round((t.wireLast-t.wireFirst)/((t.last-t.first)/1000)))
   return [label,{clients:peers.length,received:ok.length,projectedClients:peers.filter(v=>v.traffic.aoiFrames>0).length,projectedFrames:peers.reduce((n,v)=>n+v.traffic.aoiFrames,0),minFrames:ok.length?Math.min(...ok.map(v=>v.traffic.frames)):0,wire:{median:percentile(wire,.5),p95:percentile(wire,.95),max:percentile(wire,1)},exactAckSamples:peers.reduce((n,v)=>n+(v.motion?.ackSamples.length??0),0),ackMsP95:percentile(peers.flatMap(v=>v.motion?.ackSamples??[]),.95),frameGapMsP95:percentile(peers.flatMap(v=>v.motion?.gaps??[]),.95)}]
  })):undefined
  let fleetSummary
  if(fleetMode){
   const durable=durableFuel()
   fleetSummary={present:maxVehicles.present,kinds:[...new Set([...vehicles.values()].map(v=>v.kind))],rain:liveWeather,maxVisibleFires,liveMobs,minAlive,maxAlive,driverTarget:driverCount,actuallyBoarded:boarded.size,maxDrivers:maxVehicles.drivers,maxMovingSameFrame:maxVehicles.moving,moved:[...vehicles.values()].filter(v=>v.travel>.2).length,parkedExpected:12-driverCount,parkedObserved:[...vehicles.values()].filter(v=>v.owners.size===0&&v.travel===0).length,witnessed:[...vehicles.values()].map(v=>({id:v.id,kind:v.kind,owners:[...v.owners],travelMetres:Math.round(v.travel*100)/100,maxSpeed:Math.round(v.maxSpeed*100)/100,frames:v.frames,fuelStartMl:v.fuelStart??(v.id==='van'?initialVanFuel:initialRoadFuel[v.id]),fuelEndMl:v.fuelEnd,fuelDurableStartMl:durableStart?.byId.get(v.id),fuelSavedMl:durable.byId.get(v.id)}))}
   fleetSummary.durableTicks=[durableStart?.tick,durable.tick];fleetSummary.fuelConsumers=fleetSummary.witnessed.filter(v=>v.owners.length===1&&v.fuelSavedMl<v.fuelDurableStartMl).length
   fleetSummary.parkedUntouched=fleetSummary.witnessed.filter(v=>v.owners.length===0).every(v=>v.fuelEndMl===v.fuelStartMl&&v.fuelSavedMl===v.fuelDurableStartMl&&v.travelMetres===0)
   fleetSummary.coverageComplete=warmupComplete&&fleetSummary.present===12&&fleetSummary.kinds.length===12&&fleetSummary.rain.min>=.65&&fleetSummary.maxVisibleFires===2&&fleetSummary.liveMobs.max>=120&&fleetSummary.maxDrivers===driverCount&&fleetSummary.moved===driverCount&&fleetSummary.fuelConsumers===driverCount&&fleetSummary.parkedObserved===12-driverCount&&fleetSummary.parkedUntouched
   // Delivery/actual motion under extreme load is a diagnosis, not a
   // fabricated capacity PASS. Always report every scale; fail only the
   // initial four-client correctness baseline after logging its evidence.
  }
  const budget=fleetMode?{serverP95MaxMs:records.length?Math.max(...records.map(r=>r.stages.tick.p95)):null,serverBudgetMs:35,totalMeasuredTicks:records.reduce((n,r)=>n+r.ticks,0),minFrameCoverage:records.length&&stats.length?Math.min(...stats.map(t=>t.frames))/records.reduce((n,r)=>n+r.ticks,0):0,maxWireBytesPerSecond:percentile(stats.map(t=>t.wireBytesPerSecond),1),wireBudgetBytesPerSecond:100000}:undefined
  console.log('ROTLINE_LIVE_BASELINE '+JSON.stringify({stress,count,deltaMode,aoiMode,motionMode,flowMode,fleetMode,worldSendCoalesce,...(fleetSummary?{fleet:fleetSummary,budget}:{}),...(fleetAoiCohorts?{fleetAoiCohorts}:{}),layout:spread?'scattered':'clustered',complete,warmupComplete,warmupWallMs,armedCoverage,motionFrames,...(motionSummary?{motionEvidence:motionSummary}:{}),...(generatorDiagnostic?{generatorDiagnostic}:{}),profiles:records,clientStats:{received:received.length,medianRawBytesPerSecond:median('rawBytesPerSecond'),medianWireBytesPerSecond:median('wireBytesPerSecond'),p95WireBytesPerSecond:percentile(stats.map(t=>t.wireBytesPerSecond),.95),maxWireBytesPerSecond:percentile(stats.map(t=>t.wireBytesPerSecond),1),compression:[...new Set(stats.map(t=>t.compression))],minFrames:stats.length?Math.min(...stats.map(t=>t.frames)):0,maxMobs:stats.length?Math.max(...stats.map(t=>t.maxMobs)):0,deltaFrames:stats.reduce((n,t)=>n+t.deltaFrames,0),negotiatedFrames:stats.reduce((n,t)=>n+t.negotiatedFrames,0),resyncs:stats.reduce((n,t)=>n+t.resyncs,0),aoiFrames:stats.reduce((n,t)=>n+t.aoiFrames,0),aoiPatches:stats.reduce((n,t)=>n+t.aoiPatches,0),coverageChecks,coverageErrors},gameplay:stress?(fleetMode?'120 initial zombies, rain, two fire spots, twelve actual road/van vehicles, '+driverCount+' driver sockets':'120 initial zombies, rain, two fire spots, isolated legacy one-van fixture'):'idle profiles'}))
  if(motionMode&&spread)assert.ok(motionFrames>0,'motion grant profile must exercise actual grants')
  if(arm&&(!fleetMode||count===4))assert.ok(armedCoverage>=Math.floor(count*.8),'armed fixture did not exercise reserve projection')
  if(deltaMode&&complete)assert.ok(stats.some(t=>t.deltaFrames>0),'expected compact frames')
  if(aoiMode){
   assert.equal(coverageErrors,0,'local mob coverage or privacy regression')
   assert.equal(traffic[0].aoiFrames,0,'witness must remain global')
   if(!fleetAoiDiag){if(!spread)assert.equal(traffic.reduce((n,t)=>n+t.aoiFrames,0),0,'dense fallback must remain global')
   else assert.ok(traffic.reduce((n,t)=>n+t.aoiFrames,0)>0,'dispersed moving fixture must exercise projection')}
   // Fleet eligibility is geometric only; if runtime refuses projection,
   // report zero actual frames/coverage and do not claim a viable candidate.
  }
  if(count===4){assert.ok(complete,'four-player baseline incomplete');if(fleetMode)assert.ok(fleetSummary.coverageComplete,'four-player 12-car representative setup incomplete');if(stress&&!spread)assert.ok(stats.every(t=>t.maxMobs>=100),'crowd reached every client')}
  // Larger scenes are diagnoses, not a false pass/fail capacity claim: incomplete is recorded, not silently discarded.
 }finally{
  generator?.disable()
  for(const timer of heartbeats)clearInterval(timer)
  for(const ws of sockets)ws.close()
  await delay(250)
  server.kill()
  if(server.exitCode===null)await once(server,'exit')
  rmSync(saveFile,{force:true});rmSync(saveFile+'.wal',{force:true})
 }
}
try{
 const selected=process.env.ROTLINE_PROFILE_COUNTS
 if(selected){for(const count of selected.split(',').map(Number)){assert.ok(Number.isInteger(count)&&count>0);await run(true,count)}}
 else {await run(false,4);await run(true,4);if(process.env.ROTLINE_PROFILE_SCALE==='1')for(const count of [16,32,64])await run(true,count)}
}finally{rmSync(root,{recursive:true,force:true})}

