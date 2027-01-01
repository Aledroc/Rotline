import {WebSocket} from 'ws'
import {once} from 'node:events'
import {monitorEventLoopDelay} from 'node:perf_hooks'
import {availableParallelism} from 'node:os'
import {writeFileSync} from 'node:fs'
import {snapshotReader} from '../network/snapshots.ts'
import {poseSnapshotReader} from '../network/pose-snapshots.ts'
import {columnSnapshotReader} from '../network/column-snapshots.ts'
import {buildScene} from '../worldgen/loader.ts'
import {bindScene} from '../worldgen/scene.ts'
import {interaction} from '../sim.ts'
import {weatherAt} from '../survival/weather.ts'
import {packetPaths} from './profile-packet-paths.mjs'
import {localFields} from '../tests/pose-vector-micro.mjs'

// One isolated headless load GENERATOR process. It uses exactly the ordinary
// native decoder and real sockets; no server hooks, omitted frames, injected
// actor state, changed input rate, simulated ACKs or renderer claims.
let cfg,scene,movementStart=Infinity,sampleStart=Infinity,sampleEpoch,boundaryTick,captured=[],captureCounts=new Map()
let peers=new Map(),vehicles=new Map(),vehicleWitnessTick=-Infinity,maxVehicles={present:0,drivers:0,moving:0}
let liveWeather={min:Infinity,max:0},liveMobs={min:Infinity,max:0},minAlive=Infinity,maxAlive=0,maxVisibleFires=0,armedCoverage=0
let pathSamples={pre:{compact:0,full:0,stats:{}},fresh:{compact:0,full:0,stats:{}}},pathAttributionMs=[],decodeMs=[],receiverWritable=[],receiverBuffered=[],socketReadable=[],generator=monitorEventLoopDelay({resolution:10}),cpuStart
const tell=(type,data={})=>process.send({type,...data})
const point=p=>({x:p.x,y:p.y,level:p.level??0})
const traffic=()=>({frames:0,bytes:0,first:0,last:0,wireFirst:0,wireLast:0,wireStart:0,wireEnd:0,compression:'',maxMobs:0,deltaFrames:0,negotiatedFrames:0,poseFrames:0,poseDeltaFrames:0,columnFrames:0,columnDeltas:0,columnFull:0,resyncs:0,firstTick:null,lastTick:null,preBoundaryFrames:0,inventoryFrames:0,inventoryRawBytes:0,corpsePackets:0,nearFarAckFrames:0,nearFarGroupEntries:0})
const motion=()=>({sent:new Map(),lastAck:-1,lastSent:0,lastPulse:null,ackSent:0,ackSamples:[],preWindowAcks:0,ackUnknown:0,motionSent:0,grants:0,frames:0,travel:0,postTravel:0,lastPostPoint:null,lastPoint:null,lastTick:null,lastReceive:null,gaps:[],tickGaps:[],pulseGaps:[],maxSendQueue:0,sentAtBoundary:0})
const elapsed=()=>Math.max(0,performance.now()-sampleStart)
function receiverSample(ws){
 const a=ws._receiver?.writableLength,b=ws._receiver?._bufferedBytes,c=ws._socket?.readableLength
 // Read-only, pinned ws diagnostic gauges; NOT summed (queues can overlap).
 if(Number.isFinite(a))receiverWritable.push(a)
 if(Number.isFinite(b))receiverBuffered.push(b)
 if(Number.isFinite(c))socketReadable.push(c)
}
function witness(packet){
 if(packet.t<=vehicleWitnessTick)return
 vehicleWitnessTick=packet.t
 const rain=weatherAt(packet.t,cfg.region,packet.geo.seed,packet.geo.climateProfile,packet.geo.calendarStart).rain
 liveWeather.min=Math.min(liveWeather.min,rain);liveWeather.max=Math.max(liveWeather.max,rain)
 liveMobs.min=Math.min(liveMobs.min,packet.mobs?.length??0);liveMobs.max=Math.max(liveMobs.max,packet.mobs?.length??0)
 const alive=Object.values(packet.players).filter(p=>p.online&&p.hp>0&&!p.vital.deceased).length;minAlive=Math.min(minAlive,alive);maxAlive=Math.max(maxAlive,alive)
 const all=[{...packet.sites[1],id:'van',driver:packet.driver,fuelMl:packet.vehicleStatus?.fuelMl},...(packet.roadVehicles??[])]
 maxVehicles.present=Math.max(maxVehicles.present,all.length);maxVehicles.drivers=Math.max(maxVehicles.drivers,all.filter(v=>!!v.driver).length);maxVehicles.moving=Math.max(maxVehicles.moving,all.filter(v=>Math.abs(v.speed??0)>.40).length)
 for(const v of all){
  let r=vehicles.get(v.id)
  if(!r){r={id:v.id,kind:v.kind??'van',travel:0,maxSpeed:0,owners:[],frames:0,fuelStart:v.fuelMl,fuelEnd:v.fuelMl};vehicles.set(v.id,r)}
  if(r.last)r.travel+=Math.hypot(v.x-r.last.x,v.y-r.last.y)
  r.last={x:v.x,y:v.y};r.fuelEnd=v.fuelMl;r.maxSpeed=Math.max(r.maxSpeed,Math.abs(v.speed??0));r.frames++
  if(v.driver&&!r.owners.includes(v.driver))r.owners.push(v.driver)
 }
}
async function connect(index,id,slot){
 const ws=new WebSocket('ws://127.0.0.1:'+cfg.port+'/play?region='+encodeURIComponent(cfg.region)+'&id='+id+'&snapshot=1&control=2'+(cfg.modern?'&corpses=1':'&motion=1')+(cfg.pose?'&pose=1':'')+(cfg.columns?'&columns=1':'')+(cfg.nearFar?'&nearfar=1':''),{perMessageDeflate:true})
 const p={index,id,slot,ws,t:traffic(),m:motion(),boarded:false,lastBoarding:-Infinity},reader=(cfg.columns?columnSnapshotReader:cfg.pose?poseSnapshotReader:snapshotReader)(()=>{p.t.resyncs++;if(ws.readyState===WebSocket.OPEN)ws.send(JSON.stringify({type:'SnapshotRefresh'}))})
 peers.set(id,p)
 ws.on('error',error=>tell('peerError',{index,message:error.message}))
 ws.on('close',(code,reason)=>tell('peerClose',{index,code,reason:reason.toString()}))
 ws.on('message',(raw,isBinary)=>{
  if(cfg.modern&&isBinary)throw Error('current native world transport must be WebSocket TEXT')
  const start=Number.isFinite(sampleStart)?performance.now():0
  const wireText=raw.toString();let packet=JSON.parse(wireText),t=p.t,m=p.m,pathElapsed=0
  if(packet.nearFarAck){t.nearFarAckFrames++;if(packet.nearFarAck.mode==='group')t.nearFarGroupEntries++}
  if(packet.tiles){ws.send(JSON.stringify({type:'MapReady',serial:packet.tiles.serial}));return}
  if(Array.isArray(packet.corpseVisuals)){if(start)t.corpsePackets++;return}
  if(packet.inventory){
   if(!p.inventoryOpened){p.inventoryOpened=true;tell('inventoryOpened',{id})}
   if(start){t.inventoryFrames++;t.inventoryRawBytes+=Buffer.byteLength(raw)}
   return
  }
  if(packet.snapshotV1===1){
   t.negotiatedFrames++;if(Array.isArray(packet.snapshotPatch))t.deltaFrames++
   if(packet.poseV1===1){t.poseFrames++;if(Array.isArray(packet.snapshotPatch))t.poseDeltaFrames++}
   if(packet.columnsV1===1){t.columnFrames++;if(Array.isArray(packet.columnDelta))t.columnDeltas++;if(Array.isArray(packet.columnFull))t.columnFull++}
   if(start&&index===cfg.firstIndex&&packet.snapshotTick%5===0){
    const attributionStart=performance.now(),sample=packetPaths(packet),bucket=pathSamples[boundaryTick!==undefined&&packet.snapshotTick<=boundaryTick?'pre':'fresh'];bucket[sample.compact?'compact':'full']++
    for(const [key,value] of Object.entries(sample.stats)){const row=bucket.stats[key]??={bytes:0,ops:0};row.bytes+=value.bytes;row.ops+=value.ops}
    pathElapsed=performance.now()-attributionStart;pathAttributionMs.push(pathElapsed)
   }
   packet=reader.read(packet)
  }
  if(!packet?.players)return
  if(cfg.openInventory&&!p.slot&&!p.inventoryRequested&&packet.players[id]?.online){
   p.inventoryRequested=true;ws.send(JSON.stringify({type:'Inventory',open:true}))
  }
  if(start){decodeMs.push(Math.max(0,performance.now()-start-pathElapsed));receiverSample(ws)}
  if(p.slot&&!p.boarded){
   const owner=p.slot.vehicle==='van'?packet.driver:packet.roadVehicles?.find(v=>v.id===p.slot.vehicle)?.driver
   if(owner===id){p.boarded=true;tell('boarded',{id,vehicle:p.slot.vehicle})}
   else if(!Number.isFinite(movementStart)&&performance.now()-p.lastBoarding>350&&packet.players[id]?.online){
    bindScene(packet,scene);const option=interaction(packet,id)
    if(option&&!option.reason&&option.label.includes('Сесть за руль')){p.lastBoarding=performance.now();ws.send(JSON.stringify({x:0,y:0,key:'KeyE',context:option.context}))}
   }
  }
  if(Object.values(packet.players).filter(a=>a.online).length!==cfg.count||!Number.isFinite(sampleStart))return
  const fresh=boundaryTick===undefined||packet.t>boundaryTick
  // Test-only bounded actual decoded packets and original wire text. Keep
  // detached native decoder outputs, serialize after the measured window.
  if(fresh&&cfg.capturePath){
   if(cfg.nearFarCapture&&cfg.captureIndices.includes(index)){
    const n=captureCounts.get(index)??0,canonical=index===cfg.firstIndex
    // One full decoded common witness per real process; all selected real
    // drivers and foot peers retain exact original received packet and their
    // ACTUAL isolated suffix. No reconstructed per-peer data. Bound memory
    // and serialize only after the actual sampled window.
    if(n<(canonical?64:48)){captured.push({id,index,tick:packet.t,raw:wireText,local:localFields(packet),...(canonical?{frame:packet}:{})});captureCounts.set(index,n+1)}
   }else if(!cfg.nearFarCapture&&index===cfg.firstIndex&&captured.length<32)captured.push({raw:wireText,frame:packet})
  }
  if(fresh){witness(packet);maxVisibleFires=Math.max(maxVisibleFires,packet.fires?.length??0)
   armedCoverage=Math.max(armedCoverage,Object.values(packet.players).filter(a=>typeof a.weaponReserve==='number').length)}
  const now=performance.now(),actor=packet.players[id],ack=packet.inputAck
  t.frames++;t.bytes+=Buffer.byteLength(raw);t.firstTick??=packet.t;t.lastTick=packet.t
  if(boundaryTick!==undefined&&packet.t<=boundaryTick)t.preBoundaryFrames++
  if(!t.first){t.first=now;t.wireFirst=ws._socket?.bytesRead??0;t.compression=ws.extensions}
  t.last=now;t.wireLast=ws._socket?.bytesRead??0;t.maxMobs=Math.max(t.maxMobs,packet.mobs?.length??0)
  m.frames++;if(packet.motionGrant)m.grants++
  if(m.lastReceive!==null){m.gaps.push(now-m.lastReceive);m.tickGaps.push(packet.t-m.lastTick)}
  m.lastReceive=now;m.lastTick=packet.t
  if(actor){const q=point(actor);if(m.lastPoint&&m.lastPoint.level===q.level)m.travel+=Math.hypot(q.x-m.lastPoint.x,q.y-m.lastPoint.y);m.lastPoint=q;if(fresh){if(m.lastPostPoint&&m.lastPostPoint.level===q.level)m.postTravel+=Math.hypot(q.x-m.lastPostPoint.x,q.y-m.lastPostPoint.y);m.lastPostPoint=q}}
  if(Number.isSafeInteger(ack)&&ack>m.lastAck){
   const sent=m.sent.get(ack)
   if(sent===undefined)m.ackUnknown++;else if(sent>=sampleStart)m.ackSamples.push(now-sent);else m.preWindowAcks++
   m.lastAck=ack
   for(const seq of m.sent.keys()){if(seq>ack)break;m.sent.delete(seq)}
  }
 })
 await Promise.race([once(ws,'open'),new Promise((_,reject)=>setTimeout(()=>reject(Error('actual websocket open timeout')),15000).unref())])
 let seq=0
 const pulse=()=>{
  if(ws.readyState!==WebSocket.OPEN)return
  const now=performance.now(),moving=now>=movementStart,phase=moving?Math.floor((now-movementStart)/3000):0
  let x=0,y=0
  if(moving){
   if(p.slot&&p.boarded){
    const at=(now-movementStart)%2600,dir=at<850?1:at<1150?0:at<2000?-1:0
    x=p.slot.input.x*dir;y=p.slot.input.y*dir
   }else if(!p.slot)x=(index%2?1:-1)*(phase%2?-.7:.7)
  }
  const m=p.m;seq++;m.lastSent=seq;m.sent.set(seq,now)
  if(m.sent.size>256)m.sent.delete(m.sent.keys().next().value)
  if(Number.isFinite(sampleStart)){
   m.ackSent++;if(x||y)m.motionSent++
   if(m.lastPulse!==null)m.pulseGaps.push(now-m.lastPulse)
   m.maxSendQueue=Math.max(m.maxSendQueue,ws.bufferedAmount);receiverSample(ws)
  }
  m.lastPulse=now
  ws.send(JSON.stringify({x,y,run:false,slow:false,viewRadius:256,...(cfg.nearFar?{nearFarEpoch:1,nearFarRadius:256}:{}),inputSeq:seq}))
 }
 pulse();p.timer=setInterval(pulse,100)
 tell('connected',{index,id})
}
function startSample(epoch,tick){
 sampleEpoch=Date.now();sampleStart=performance.now();boundaryTick=tick;cpuStart=process.cpuUsage();generator.reset();captured=[];captureCounts.clear()
 pathSamples={pre:{compact:0,full:0,stats:{}},fresh:{compact:0,full:0,stats:{}}};pathAttributionMs=[];decodeMs=[];receiverWritable=[];receiverBuffered=[];socketReadable=[];vehicles.clear();vehicleWitnessTick=-Infinity;maxVehicles={present:0,drivers:0,moving:0}
 liveWeather={min:Infinity,max:0};liveMobs={min:Infinity,max:0};minAlive=Infinity;maxAlive=0;maxVisibleFires=armedCoverage=0
 for(const p of peers.values()){
  p.t=traffic();p.t.wireStart=p.ws._socket?.bytesRead??0
  const old=p.m;p.m=motion();Object.assign(p.m,{sent:old.sent,lastAck:old.lastAck,lastSent:old.lastSent,lastPulse:old.lastPulse,sentAtBoundary:old.lastSent})
 }
 tell('sampleStarted',{epoch:sampleEpoch,delayMs:sampleEpoch-epoch})
}
function finish(epoch){
 const duration=elapsed(),actualEpoch=Date.now(),cpu=process.cpuUsage(cpuStart)
 const rows=[...peers.values()].map(({index,id,t,m,ws,boarded})=>{
  t.wireEnd=ws._socket?.bytesRead??0
  const {sent,lastPoint,lastPostPoint,...metrics}=m
  return {index,id,boarded,traffic:t,motion:metrics}
 })
 const result={group:cfg.group,actualEpoch,finishDelayMs:actualEpoch-epoch,sampleEpoch,sampleWallMs:duration,
  generatorLoop:{p95:generator.percentile(95)/1e6,p99:generator.percentile(99)/1e6,max:generator.max/1e6},
  availableCpus:availableParallelism(),heapMiB:process.memoryUsage().heapUsed/2**20,rssMiB:process.memoryUsage().rss/2**20,cpuMs:(cpu.user+cpu.system)/1000,
  decodeMs,pathAttributionMs,receiverWritable,receiverBuffered,socketReadable,pathSamples,rows,witness:{lastTick:vehicleWitnessTick,maxVehicles,vehicles:[...vehicles.values()],liveWeather,liveMobs,minAlive,maxAlive,maxVisibleFires},armedCoverage}
 generator.disable();if(cfg.capturePath){writeFileSync(cfg.capturePath,captured.map(v=>JSON.stringify(v)).join('\n')+'\n');if(cfg.nearFarCapture)console.log('ROTLINE_NEAR_FAR_ACTUAL_CAPTURE '+JSON.stringify({group:cfg.group,counts:[...captureCounts.entries()],records:captured.length,canonical:cfg.firstIndex}))}tell('result',{result})
}
process.on('message',async msg=>{
 try{
  if(msg.type==='init'){
   cfg=msg.config;scene=buildScene(cfg.region);generator.enable();tell('ready',{group:cfg.group,availableCpus:availableParallelism()})
  }else if(msg.type==='connect'){try{await connect(msg.index,msg.id,msg.slot)}catch(error){tell('connectFailed',{index:msg.index,id:msg.id,error:String(error.message??error)})}}
  else if(msg.type==='move'){movementStart=performance.now()+msg.epoch-Date.now();tell('moving',{epoch:msg.epoch,delayMs:Date.now()-msg.epoch})}
  else if(msg.type==='sample')startSample(msg.epoch,msg.boundaryTick)
  else if(msg.type==='finish')finish(msg.epoch)
  else if(msg.type==='close'){
   generator.disable();for(const p of peers.values()){clearInterval(p.timer);p.ws.close()}
   setTimeout(()=>process.exit(0),100).unref()
  }
 }catch(error){tell('fatal',{error:error.stack??String(error)});process.exitCode=1}
})
