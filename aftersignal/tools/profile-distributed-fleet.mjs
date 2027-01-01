import assert from 'node:assert/strict'
import {mkdtempSync,writeFileSync,readFileSync,existsSync,rmSync,mkdirSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {spawn,fork} from 'node:child_process'
import {once} from 'node:events'
import {setTimeout as delay} from 'node:timers/promises'
import {availableParallelism} from 'node:os'
import {naturalFleet} from '../tests/road-density-fixture.ts'
import {makeFleetStress,fleetRegion} from '../tests/fleet-stress-fixture.ts'

// Same existing seeded real 12-car/120-infected/storm/2-fire fixture.
// Same exact native WS decoder and real 100ms input heartbeat per peer.
// Diagnostic-only: one generator process vs bounded independent child
// processes. All processes still share this actual runner's hardware.
const counts=(process.env.ROTLINE_PROFILE_COUNTS??'16,32,64').split(',').map(Number)
const size=Number(process.env.ROTLINE_PROFILE_PEER_GROUP??16),root=mkdtempSync(join(tmpdir(),'rotline-distributed-profile-')),base=join(root,'world.json'),port=5208
assert.ok(Number.isInteger(size)&&size>=0&&size<=16,'0=one generator or actual groups of at most 16')
const captureDir=process.env.ROTLINE_CAPTURE_DIR,nearFarCapture=process.env.ROTLINE_PROFILE_NEAR_FAR_CAPTURE==='1';if(captureDir)mkdirSync(captureDir,{recursive:true})
const pairedPose=process.env.ROTLINE_PROFILE_POSE_PAIRS==='1',pairedVision=process.env.ROTLINE_PROFILE_VISION_PAIRS==='1',pairedColumns=process.env.ROTLINE_PROFILE_COLUMN_PAIRS==='1',pairedPrivate=process.env.ROTLINE_PROFILE_PRIVATE_PAIRS==='1',pairedTight=process.env.ROTLINE_PROFILE_TIGHT_RAY_PAIRS==='1',pairedUtf8=process.env.ROTLINE_PROFILE_UTF8_PAIRS==='1',pairedCalibration=process.env.ROTLINE_PROFILE_MODERN_CALIBRATION==='1',pairedNearFar=process.env.ROTLINE_PROFILE_NEAR_FAR_PAIRS==='1',openInventory=process.env.ROTLINE_PROFILE_OPEN_INVENTORY==='1',paired=pairedPose||pairedVision||pairedColumns||pairedPrivate||pairedTight||pairedUtf8||pairedCalibration||pairedNearFar
assert.ok(Number(pairedPose)+Number(pairedVision)+Number(pairedColumns)+Number(pairedPrivate)+Number(pairedTight)+Number(pairedUtf8)+Number(pairedCalibration)+Number(pairedNearFar)<=1,'one isolated paired cause at a time')
const baselineSource=pairedColumns?process.env.ROTLINE_PROFILE_COLUMN_BASELINE:pairedVision?process.env.ROTLINE_PROFILE_VISION_BASELINE:process.env.ROTLINE_PROFILE_POSE_BASELINE
if(paired&&!pairedPrivate&&!pairedTight&&!pairedUtf8&&!pairedCalibration&&!pairedNearFar)assert.ok(baselineSource&&existsSync(join(baselineSource,'server.ts')),'exact archived accepted baseline required')
if(pairedPrivate)assert.ok(openInventory,'explicit extra open-screen workload (not the closed-screen baseline)')
if(pairedCalibration||pairedNearFar)assert.ok(!openInventory,'current modern closed-screen calibration, no extra inventory workload')
if(nearFarCapture)assert.ok(!paired&&!openInventory&&counts.length===1&&counts[0]===32&&size===16&&captureDir,'one actual32 capture, current exact column mode, no paired rerun or inventory workload')
const source=naturalFleet(),saveFile=base+'.'+fleetRegion+'.world.json',workerFile=fileURLToPath(new URL('./profile-fleet-worker.mjs',import.meta.url))
const durableFuel=()=>{const file=JSON.parse(readFileSync(saveFile,'utf8')),wal=existsSync(saveFile+'.wal')?JSON.parse(readFileSync(saveFile+'.wal','utf8')):undefined,state=wal&&wal.t>=file.t?wal:file;return {tick:state.t,byId:new Map([['van',state.store.van.fuel],...(state.roadVehicles??[]).map(v=>[v.id,v.fuelMl])])}}
const pct=(values,p)=>{const a=values.filter(Number.isFinite).sort((a,b)=>a-b);return a.length?Math.round(a[Math.max(0,Math.ceil(a.length*p)-1)]*100)/100:null}
const gauge=values=>({samples:values.length,p50:pct(values,.5),p95:pct(values,.95),p99:pct(values,.99),max:pct(values,1)})
async function waitFor(get,label,timeout){
 const end=performance.now()+timeout
 while(performance.now()<end){const result=get();if(result)return result;await delay(35)}
 throw Error(label+' timed out')
}
async function run(count,pose=false,pair='single',candidate=pose){
 assert.ok(Number.isInteger(count)&&count>=4&&count<=64)
 const ids=Array.from({length:count},(_,i)=>'00000000-0000-4000-8000-'+String(i+1).padStart(12,'0'))
 const fixture=makeFleetStress(source,ids,true),{world:w,slots,driverCount}=fixture,assigned=new Map(slots.filter(v=>v.id).map(v=>[v.id,v]))
 // Actual 12 independent physical drivers span all road positions; capture
 // every driver plus three real foot witnesses, including both generators.
 const captureIndices=nearFarCapture?[...Array.from({length:driverCount},(_,i)=>i),driverCount,16,24]:[]
 writeFileSync(saveFile,JSON.stringify(w))
 const groups=[],groupSize=size||count,boarded=new Set(),inventoryOpened=new Set(),profiles=[]
 let server,cleanup=false,serverError
 const started=performance.now()
 console.log('ROTLINE_FLEET_PAIR_START '+JSON.stringify({count,pose,columns:nearFarCapture||pairedNearFar||(pairedColumns||pairedCalibration)&&candidate,tightRay:pairedTight&&candidate,pair,candidate,utf8:(pairedUtf8||pairedCalibration)&&candidate,boardingPrelude:pairedUtf8||pairedCalibration||nearFarCapture||pairedNearFar,modernCalibration:pairedCalibration,nearFarCapture,nearFar:pairedNearFar&&candidate,captureIndices,mode:nearFarCapture?'near-far-capture':pairedNearFar?'near-far-runtime':pairedCalibration?'modern-combined':pairedUtf8?'utf8-text':pairedTight?'tight-ray':pairedPrivate?'private-inventory':pairedColumns?'columns':pairedVision?'vision':pairedPose?'pose':'single',openInventory}))
 try{
  for(let first=0;first<count;first+=groupSize){
   const end=Math.min(count,first+groupSize),i=groups.length,child=fork(workerFile,[],{stdio:['ignore','inherit','inherit','ipc']})
   const group={i,first,end,child,messages:[],fatal:undefined,closed:[],peerErrors:[]};groups.push(group)
   child.on('message',m=>{
    if(m.type==='fatal')group.fatal=m.error
    else if(m.type==='peerError')group.peerErrors.push(m)
    else if(m.type==='peerClose')group.closed.push(m)
    else if(m.type==='boarded')boarded.add(m.id)
    else if(m.type==='inventoryOpened')inventoryOpened.add(m.id)
    else group.messages.push(m)
   })
   child.once('error',e=>group.fatal=e.message)
   child.once('exit',(code,signal)=>{if(!cleanup&&!group.finished)group.fatal='generator exited '+code+'/'+signal})
   child.send({type:'init',config:{group:i,region:fleetRegion,port,count,firstIndex:first,pose,openInventory,columns:nearFarCapture||pairedNearFar||(pairedColumns||pairedCalibration)&&candidate,modern:pairedCalibration||nearFarCapture||pairedNearFar,nearFar:pairedNearFar&&candidate,nearFarCapture,captureIndices:captureIndices.filter(n=>n>=first&&n<end),...(captureDir?{capturePath:join(captureDir,'fleet-'+count+'-worker'+i+'.jsonl')}:{})}})
  }
  const check=()=>{if(serverError)throw Error(serverError);for(const g of groups)if(g.fatal)throw Error('generator '+g.i+': '+g.fatal)}
  const take=(g,type,index)=>{check();const i=g.messages.findIndex(m=>m.type===type&&(index===undefined||m.index===index));return i>=0?g.messages.splice(i,1)[0]:undefined}
  await Promise.all(groups.map(g=>waitFor(()=>take(g,'ready'),'worker ready '+g.i,90000)))
  // Warm actual independent read-only scene consumers before starting the
  // real server, identically in both arms. Never disable server gameplay.
  server=spawn(process.execPath,['server.ts'],{...(paired&&!pairedPrivate&&!pairedTight&&!pairedUtf8&&!pairedCalibration&&!pairedNearFar&&!candidate?{cwd:baselineSource}:{}),env:{...process.env,...(nearFarCapture||pairedNearFar?{ROTLINE_UTF8_FRAME:'0'}:pairedUtf8||pairedCalibration?{ROTLINE_UTF8_FRAME:candidate?'1':'0'}:{}),...(pairedTight?{ROTLINE_VISION_TIGHT_RAY:candidate?'1':'0'}:{}),ROTLINE_PRIVATE_INVENTORY_EXACT:pairedPrivate&&candidate?'1':'0',ROTLINE_COLUMN_NEAR_FAR:pairedNearFar&&candidate?'1':'0',ROTLINE_POSE_VECTOR:pose?'1':'0',ROTLINE_COLUMN_VECTOR:nearFarCapture||pairedNearFar||(pairedColumns||pairedCalibration)&&candidate?'1':'0',SIM_ONLY:'1',FAST_TEST:'',ROTLINE_PROFILE:'1',ROTLINE_PROFILE_SIM:'1',ROTLINE_PROFILE_CAUSES:'1',ROTLINE_ROOM_LIMIT:'0',PORT:String(port),SAVE:base},stdio:['ignore','pipe','inherit']})
  let ready=false,buffer=''
  server.stdout.on('data',chunk=>{
   buffer+=chunk.toString()
   for(let at;(at=buffer.indexOf('\n'))!==-1;){const line=buffer.slice(0,at).trim();buffer=buffer.slice(at+1);if(line.includes('http://127.0.0.1:'))ready=true;if(line.startsWith('ROTLINE_PROFILE '))profiles.push(JSON.parse(line.slice(16)))}
  })
  server.once('exit',code=>{if(!cleanup)serverError='real server exited '+code})
  await waitFor(()=>{check();return ready},'native server startup',15000)
  // Deterministic connection order in both arms; each process immediately
  // runs the original per-client heartbeat and actual E context authority.
  for(const [index,id] of ids.entries()){
   const g=groups.find(g=>index>=g.first&&index<g.end)
   g.child.send({type:'connect',index,id,slot:assigned.get(id)})
   const opened=await waitFor(()=>take(g,'connected',index)??take(g,'connectFailed',index),'actual peer open '+index,20000)
   if(opened.type==='connectFailed'){console.log('ROTLINE_DISTRIBUTED_CONNECT_INCOMPLETE '+JSON.stringify({count,pose,pair,candidate,size:groupSize,index,error:opened.error}));return}
   // Symmetric test-only prelude for this paired case: the actual 12 peers
   // physically board via their existing E context before all foot peers
   // connect. No direct owner, teleport, invulnerability or load reduction.
   // This is a steady-state fleet test, not simultaneous mass-entry capacity.
   if((pairedUtf8||pairedCalibration||nearFarCapture||pairedNearFar)&&index===driverCount-1){
    const until=performance.now()+25000
    while(boarded.size<driverCount&&performance.now()<until){check();await delay(50)}
    if(boarded.size!==driverCount){console.log('ROTLINE_DISTRIBUTED_SETUP_INCOMPLETE '+JSON.stringify({count,pair,candidate,boardingPrelude:true,boarded:boarded.size,driverCount}));return}
   }
  }
  const boardDeadline=performance.now()+25000
  while(boarded.size<driverCount&&performance.now()<boardDeadline){check();await delay(50)}
  if(boarded.size!==driverCount){console.log('ROTLINE_DISTRIBUTED_SETUP_INCOMPLETE '+JSON.stringify({count,pose,pair,candidate,size:groupSize,groups:groups.length,boarded:boarded.size,driverCount}));return}
  if(openInventory){
   const target=count-driverCount,limit=performance.now()+20000
   while(inventoryOpened.size<target&&performance.now()<limit){check();await delay(50)}
   if(inventoryOpened.size!==target){console.log('ROTLINE_DISTRIBUTED_INVENTORY_INCOMPLETE '+JSON.stringify({count,pair,candidate,opened:inventoryOpened.size,target}));return}
  }
  const moveEpoch=Date.now()+100
  for(const g of groups)g.child.send({type:'move',epoch:moveEpoch})
  const moveMessages=await Promise.all(groups.map(g=>waitFor(()=>take(g,'moving'),'actual movement scheduled '+g.i,15000)))
  const warmupStarted=performance.now(),warmupDeadline=warmupStarted+80000;let profileStart=profiles.length
  while(!profiles.slice(profileStart).some(p=>p.activeClients===count)&&performance.now()<warmupDeadline){check();await delay(100)}
  const warmupComplete=profiles.slice(profileStart).some(p=>p.activeClients===count),warmupWallMs=performance.now()-warmupStarted
  const boundaryTick=profiles.at(-1)?.roomTicks?.last
  if(!warmupComplete)console.log('ROTLINE_DISTRIBUTED_WARMUP_INCOMPLETE '+JSON.stringify({count,pose,pair,candidate,size:groupSize,warmupWallMs,boundaryTick,activeProfiles:profiles.slice(profileStart).map(p=>p.activeClients)}))
  profileStart=profiles.length;const durableStart=durableFuel(),sampleEpoch=Date.now()
  for(const g of groups)g.child.send({type:'sample',epoch:sampleEpoch,boundaryTick})
  const deadline=performance.now()+60000
  while(!profiles.slice(profileStart).some(p=>p.activeClients===count)&&performance.now()<deadline){check();await delay(100)}
  const records=profiles.slice(profileStart).filter(p=>p.activeClients===count),serverLast=records.at(-1)?.roomTicks?.last,finishEpoch=Date.now()
  const durable=durableFuel()
  for(const g of groups)g.child.send({type:'finish',epoch:finishEpoch})
  const results=await Promise.all(groups.map(async g=>{const m=await waitFor(()=>take(g,'result'),'actual worker result '+g.i,30000);g.finished=true;return m.result}))
  const sampleMessages=groups.map(g=>take(g,'sampleStarted')).filter(Boolean)
  const rows=results.flatMap(r=>r.rows.map(p=>({...p,worker:r.group,sampleWallMs:r.sampleWallMs}))).sort((a,b)=>a.index-b.index)
  const stale=rows.reduce((n,r)=>n+r.traffic.preBoundaryFrames,0)
  const lag=serverLast===undefined?[]:rows.filter(r=>r.traffic.lastTick!==null).map(r=>Math.max(0,serverLast-r.traffic.lastTick))
  const wireWall=rows.map(r=>Math.round((r.traffic.wireEnd-r.traffic.wireStart)/(r.sampleWallMs/1000)))
  const wireDecoded=rows.filter(r=>r.traffic.frames>5&&r.traffic.last>r.traffic.first).map(r=>Math.round((r.traffic.wireLast-r.traffic.wireFirst)/((r.traffic.last-r.traffic.first)/1000)))
  const ack=rows.flatMap(r=>r.motion.ackSamples),pulse=rows.flatMap(r=>r.motion.pulseGaps)
  // One actually observed, newest whole-world witness, not a combination of
  // disparate actor paths. Only genuine post-boundary witness packets count.
  const best=results.slice().sort((a,b)=>(b.witness.lastTick??-1)-(a.witness.lastTick??-1)||b.witness.maxVehicles.present-a.witness.maxVehicles.present)[0]
  const witness=best.witness
  const vehicles=witness.vehicles.map(v=>({id:v.id,kind:v.kind,owners:v.owners,travelMetres:Math.round(v.travel*100)/100,maxSpeed:Math.round(v.maxSpeed*100)/100,frames:v.frames,fuelStartMl:v.fuelStart,fuelEndMl:v.fuelEnd,fuelDurableStartMl:durableStart.byId.get(v.id),fuelSavedMl:durable.byId.get(v.id)}))
  const maxVisibleFires=Math.max(...results.map(r=>r.witness.maxVisibleFires))
  const fleet={witnessWorker:best.group,lastWitnessTick:witness.lastTick,present:witness.maxVehicles.present,kinds:[...new Set(vehicles.map(v=>v.kind))],rain:witness.liveWeather,liveMobs:witness.liveMobs,minAlive:witness.minAlive,maxAlive:witness.maxAlive,maxVisibleFires,driverTarget:driverCount,actuallyBoarded:boarded.size,maxDrivers:witness.maxVehicles.drivers,maxMovingSameFrame:witness.maxVehicles.moving,moved:vehicles.filter(v=>v.travelMetres>.2).length,fuelConsumers:vehicles.filter(v=>v.owners.length===1&&v.fuelSavedMl<v.fuelDurableStartMl).length,parkedExpected:12-driverCount,parkedObserved:vehicles.filter(v=>v.owners.length===0&&v.travelMetres===0).length,parkedUntouched:vehicles.filter(v=>v.owners.length===0).every(v=>v.fuelEndMl===v.fuelStartMl&&v.fuelSavedMl===v.fuelDurableStartMl&&v.travelMetres===0),durableTicks:[durableStart.tick,durable.tick],vehicles}
  fleet.coverageComplete=warmupComplete&&fleet.present===12&&fleet.kinds.length===12&&fleet.rain.min>=.65&&fleet.maxVisibleFires===2&&fleet.liveMobs.max>=120&&fleet.maxDrivers===driverCount&&fleet.moved===driverCount&&fleet.fuelConsumers===driverCount&&fleet.parkedObserved===12-driverCount&&fleet.parkedUntouched
  const pathSamples={pre:{compact:0,full:0,stats:{}},fresh:{compact:0,full:0,stats:{}}}
  for(const r of results)for(const kind of ['pre','fresh']){
   const source=r.pathSamples[kind],to=pathSamples[kind];to.compact+=source.compact;to.full+=source.full
   for(const [key,value] of Object.entries(source.stats)){const row=to.stats[key]??={bytes:0,ops:0};row.bytes+=value.bytes;row.ops+=value.ops}
  }
  const all=r=>results.flatMap(r)
  const postFrames=rows.map(r=>r.traffic.frames-r.traffic.preBoundaryFrames)
  const inventoryRows=rows.filter(r=>inventoryOpened.has(r.id)),inventory={openInventory,expected:openInventory?count-driverCount:0,opened:inventoryOpened.size,received:inventoryRows.filter(r=>r.traffic.inventoryFrames>0).length,packets:inventoryRows.reduce((n,r)=>n+r.traffic.inventoryFrames,0),rawBytes:inventoryRows.reduce((n,r)=>n+r.traffic.inventoryRawBytes,0),packetsEach:gauge(inventoryRows.map(r=>r.traffic.inventoryFrames)),wallTCPKBps:gauge(inventoryRows.map(r=>(r.traffic.wireEnd-r.traffic.wireStart)/(r.sampleWallMs/1000)/1000))}
  const report={count,pose,utf8:(pairedUtf8||pairedCalibration)&&candidate,boardingPrelude:pairedUtf8||pairedCalibration||nearFarCapture||pairedNearFar,modernCalibration:pairedCalibration,nearFarCapture,nearFar:pairedNearFar&&candidate,captureIndices,legacyGrantRequested:!pairedCalibration&&!nearFarCapture&&!pairedNearFar,defaultCorpseProjection:pairedCalibration||nearFarCapture||pairedNearFar,privateInventory:pairedPrivate&&candidate,inventory,columns:nearFarCapture||pairedNearFar||(pairedColumns||pairedCalibration)&&candidate,tightRay:pairedTight&&candidate,pair,candidate,groupSize,workers:groups.length,mode:groups.length===1?'single-generator':'bounded-process-generators',sameRunnerCpus:availableParallelism(),elapsedMs:performance.now()-started,warmupComplete,warmupWallMs,boundaryTick,serverLastTick:serverLast,sampleWallMs:finishEpoch-sampleEpoch,movementScheduleDelayMs:moveMessages.map(m=>m.delayMs),sampleStartIpcDelayMs:sampleMessages.map(m=>m.delayMs),profiles:records,fleet,complete:warmupComplete&&records.length>=1&&rows.length===count&&rows.every(r=>r.traffic.frames-r.traffic.preBoundaryFrames>5),closedPeers:groups.flatMap(g=>g.closed),peerErrors:groups.flatMap(g=>g.peerErrors),
   clients:{nearFarAckFrames:rows.reduce((n,r)=>n+(r.traffic.nearFarAckFrames??0),0),nearFarGroupEntries:rows.reduce((n,r)=>n+(r.traffic.nearFarGroupEntries??0),0),driverWallTCPKBps:gauge(wireWall.slice(0,driverCount).map(n=>n/1000)),footWallTCPKBps:gauge(wireWall.slice(driverCount).map(n=>n/1000)),perDriverWallTCPKBps:wireWall.slice(0,driverCount).map(n=>n/1000),count:rows.length,minFrames:Math.min(...rows.map(r=>r.traffic.frames)),minPostBoundaryFrames:Math.min(...postFrames),clientsPostBoundary:postFrames.filter(n=>n>0).length,staleFrames:stale,lastTickLag:gauge(lag),messageWindowTCPKBps:gauge(wireDecoded.map(n=>n/1000)),actualWallReadWireKBps:gauge(wireWall.map(n=>n/1000)),resyncs:rows.reduce((n,r)=>n+r.traffic.resyncs,0),poseFrames:rows.reduce((n,r)=>n+r.traffic.poseFrames,0),poseDeltas:rows.reduce((n,r)=>n+r.traffic.poseDeltaFrames,0),columnFrames:rows.reduce((n,r)=>n+r.traffic.columnFrames,0),columnDeltas:rows.reduce((n,r)=>n+r.traffic.columnDeltas,0),columnFull:rows.reduce((n,r)=>n+r.traffic.columnFull,0),ordinaryNegotiated:rows.reduce((n,r)=>n+r.traffic.negotiatedFrames-r.traffic.poseFrames-r.traffic.columnFrames,0),motionGrants:rows.reduce((n,r)=>n+r.motion.grants,0),corpsePackets:rows.reduce((n,r)=>n+r.traffic.corpsePackets,0),commanded:rows.filter(r=>r.motion.motionSent>0).length,actuallyReceivedFreshMovement:rows.filter(r=>r.motion.postTravel>.2).length,ackClients:rows.filter(r=>r.motion.ackSamples.length>0).length,ackMs:gauge(ack),preWindowAcks:rows.reduce((n,r)=>n+r.motion.preWindowAcks,0),unknownAck:rows.reduce((n,r)=>n+r.motion.ackUnknown,0),heartbeatGapMs:gauge(pulse),heartbeatOver250:pulse.filter(n=>n>250).length,clientsHeartbeatOver250:rows.filter(r=>r.motion.pulseGaps.some(n=>n>250)).length,sendMinusAck:gauge(rows.map(r=>Math.max(0,r.motion.lastSent-r.motion.lastAck))),maxClientSendQueue:Math.max(...rows.map(r=>r.motion.maxSendQueue)),frameGapMs:gauge(rows.flatMap(r=>r.motion.gaps)),tickGap:gauge(rows.flatMap(r=>r.motion.tickGaps))},
   generator:{loopEach:results.map(r=>({group:r.group,peers:r.rows.length,loop:r.generatorLoop,cpuMs:r.cpuMs,rssMiB:r.rssMiB,heapMiB:r.heapMiB,sampleWallMs:r.sampleWallMs,finishDelayMs:r.finishDelayMs})),decodeMs:gauge(all(r=>r.decodeMs)),pathAttributionMs:gauge(all(r=>r.pathAttributionMs)),receiverWritableBytes:gauge(all(r=>r.receiverWritable)),receiverBufferedBytes:gauge(all(r=>r.receiverBuffered)),socketReadableBytes:gauge(all(r=>r.socketReadable)),pathSamples,armedCoverage:Math.max(...results.map(r=>r.armedCoverage))}}
  console.log('ROTLINE_DISTRIBUTED_FLEET '+JSON.stringify(report))
 }finally{
  cleanup=true
  for(const g of groups)if(g.child.connected)g.child.send({type:'close'})
  await delay(250)
  for(const g of groups)if(g.child.exitCode===null&&!g.child.signalCode)g.child.kill()
  if(server&&server.exitCode===null&&!server.signalCode){server.kill();await once(server,'exit')}
  for(const g of groups)if(g.child.exitCode===null&&!g.child.signalCode)await once(g.child,'exit')
  rmSync(saveFile,{force:true});rmSync(saveFile+'.wal',{force:true})
 }
}
try{for(const count of counts){if(paired){for(const [candidate,pair] of [[false,'AB-A'],[true,'AB-B'],[true,'BA-B'],[false,'BA-A']])await run(count,pairedPose&&candidate,pair,candidate)}else await run(count)}}finally{rmSync(root,{recursive:true,force:true})}
