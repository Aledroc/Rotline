import {roadDriver,roadSeat} from './worldgen/road-vehicle-state.ts'
import {parkRoad} from './worldgen/road-control.ts'
import {replaceSave} from './replace-save.ts'
import {Parties} from './network/party.ts'
import {partySpawn} from './network/party-spawn.ts'
import {landingAnchor,landingPreview} from './worldgen/landing.ts'
import {inAnyVehicle,inVan,passengerSeat} from './worldgen/van-seats.ts'
import {defaultRules,parseRules,type Rules} from './survival/model.ts'
import {healthView,startAid} from './survival/aid.ts'
import {disconnect,successor} from './survival/lifecycle.ts'
import {decodeProfile} from './characters/creation.ts'
import {pickBonus,staffInfo} from './characters/growth.ts'
import {limited,type Profile} from './characters/catalog.ts'
import {commonFrame,commonState,worldFrame} from './inventory/public.ts'
import {localMotionGrant} from './network/local-motion-grant.ts'
import {predictionBackoff,predictionDeadline} from './network/prediction-budget.ts'
import {parkVan} from './worldgen/van-control.ts'
import {vanVelocity} from './worldgen/van-dynamics.ts'
import {isHitZone} from './infected/body.ts'
import {corpseProjection} from './infected/corpses.ts'
import {beginInventory,byCommand,stopInventory,validRequest} from './inventory/commands.ts'
import {view as inventoryView} from './inventory/access.ts'
import {privateInventoryFrames} from './network/private-inventory-frame.ts'
import {frameTextCache} from './network/frame-text.ts'
import {reloadSources} from './inventory/reload-sources.ts'
import {initialize,readyActor} from './inventory/state.ts'
import {useRoom} from './interiors/actions.ts'
import {directions} from './worldgen/transport.ts'
import {directory} from './worldgen/directory.ts'
import {restore} from './persistence.ts'
import {loadScene,loadSceneStatus} from './worldgen/loader.ts'
import {previewJobs,previewTicketValid,previewFault} from './worldgen/preview-jobs.ts'
import {known,identify} from './worldgen/catalog.ts'
import {encodeTiles,nextTiles,tilesMessage,streamState,confirmTiles} from './worldgen/sync.ts'
import type {Scene} from './worldgen/scene.ts'
import {dropCargo} from './campaign.ts'
import {regions,revision} from './regions.ts'
import {createServer} from 'node:http'
import {existsSync,readFileSync,writeFileSync,unlinkSync} from 'node:fs'
import {WebSocketServer} from 'ws'
import {serve} from './http-static.ts'
import {locationKey,legacyLocationKey} from "./earth.ts"
import {cfg,give,answer,lootRequest,doorRequest,district,spawnHero,stepRoom,clear,action,visible,matchesPrimaryContext,type Input,type World} from './sim.ts'
import {traversable,passageRevision,sceneOf} from './worldgen/scene.ts'
import {advancePopulationClock} from './infected/population.ts'
import {createTickProfiler} from './profiling/tick.ts'
import {makeSimDetail,simStages} from './profiling/sim-detail.ts'
import {FrameFlow} from './network/frame-flow.ts'
import {roomSnapshots} from './network/snapshots.ts'
import {posePrefix,poseRequested} from './network/pose-snapshots.ts'
import {columnPrefix,columnSnapshots,columnsRequested} from './network/column-snapshots.ts'
import {nearFarColumns,nearFarRequested,type NearFarViewer} from './network/near-far-columns.ts'
import {readNearFarView,type NearFarView,type NearFarAck} from './network/near-far-viewport.ts'
import {interestGroups,roomInterests,selectInterest,type InterestViewer} from './network/interest.ts'
import {periodicCheckpoints} from './persistence/checkpoints.ts'
import {checkpointMask} from './profiling/checkpoint-causes.ts'
import {installSocketLeases,leaseOptions,defaultLease} from './network/socket-lease.ts'
import {profileDecision,receiveProfileProof,rejectProof} from './network/profile-auth.ts'
import type {ProfileAccess} from './network/profile-proof.ts'
const profiler=createTickProfiler()
const profileCauses=!!profiler&&process.env.ROTLINE_PROFILE_CAUSES==='1'
const profileSim=process.env.ROTLINE_PROFILE_SIM==='1'
// 0/omitted means no fixed admission cap. A host may impose a measured capacity.
const roomCapacity=Number(process.env.ROTLINE_ROOM_LIMIT??0)
// Legacy UUID knowledge is not ownership. Explicit claiming is OFF by default.
const allowLegacyProfileClaim=process.env.ROTLINE_ALLOW_LEGACY_PROFILE_CLAIM==='1'
if(!Number.isSafeInteger(roomCapacity)||roomCapacity<0)throw Error('ROTLINE_ROOM_LIMIT must be a non-negative integer')
const production=process.env.NODE_ENV==='production'
const app=production||process.env.SIM_ONLY?undefined:await (await import('vite')).createServer({server:{fs:{deny:['**/*.osm.pbf','**/*world.json*','**/.env*','**/.git/**']},middlewareMode:true,hmr:false,ws:{port:Number(process.env.PORT||5173)+10000,host:'127.0.0.1'}},appType:'spa'})
const points=directory(process.env.SAVE||'world.json')
const parties=new Parties()
const asyncPreviews=previewJobs(loadScene,loadSceneStatus,{project:landingPreview})
const server=createServer(async (req,res)=>{
 let url:URL
 try{url=new URL(req.url||'/','http://localhost')}catch{res.writeHead(400).end();return}
 if(url.pathname==='/world-point'){await points(req,res,url);return}
 if(url.pathname==='/party'){await parties.http(req,res,validPlace);return}
 if(url.pathname==='/world-rules'){
  const key=url.searchParams.get('region')||''
  if(!validPlace(key)){res.writeHead(400).end();return}
  try{
   const active=rooms.get(key)
   const {latest}=files(key)
   const exists=!!active||existsSync(latest)
   const rules=active?.rules??(exists?JSON.parse(readFileSync(latest,'utf8')).rules:undefined)??defaultRules(key)
   res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'})
   res.end(JSON.stringify({exists,rules:{mode:rules.mode,spread:rules.spread}}))
  }catch(error){console.error('Не загружены правила мира',error);res.writeHead(503).end()}
  return
 }
 if(url.pathname==='/region-preview'){
  const key=url.searchParams.get('region')||''
  const spot=identify(key)
  if(!spot||!validPlace(key)){res.writeHead(404).end();return}
  const ticket=url.searchParams.get('preview')
  if(ticket!==null){
   if(!spot.dynamic||!previewTicketValid(ticket)){res.writeHead(400).end();return}
   if(req.method==='DELETE'){asyncPreviews.release(key,ticket);res.writeHead(204,{'Cache-Control':'no-store'}).end();return}
   if(req.method!=='GET'){res.writeHead(405,{'Allow':'GET, DELETE'}).end();return}
   const answer=await asyncPreviews.poll(key,ticket),status=answer.kind==='pending'?202:answer.kind==='ready'?200:503
   res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'}).end(JSON.stringify(answer.body));return
  }
  if(req.method!=='GET'){res.writeHead(405,{'Allow':'GET'}).end();return}
  try{
   const scene=await loadScene(key)
   res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'private, max-age=3600'})
   res.end(JSON.stringify(landingPreview(scene)))
  }catch(error){
   const e=error as Error&{code?:string}
   if(!identify(key)?.dynamic)console.error('Не загружена обзорная карта',error)
   res.writeHead(503,{'Content-Type':'application/json','Cache-Control':'no-store'}).end(JSON.stringify(spot.dynamic?previewFault(e):{error:'Не удалось загрузить карту'}))
  }
  return
 }
 if(production){serve(req,res,url.pathname);return}
 if(app)app.middlewares(req,res)
 else res.writeHead(404).end()
})
const sockets=new WebSocketServer({server,path:'/play',maxPayload:1024,perMessageDeflate:{threshold:1024,serverNoContextTakeover:true}})
installSocketLeases(sockets,leaseOptions(Number(process.env.ROTLINE_WS_LEASE_PROBE_MS??defaultLease.probeMs),
 Number(process.env.ROTLINE_WS_LEASE_TIMEOUT_MS??defaultLease.timeoutMs)))
function validPlace(key:string){
 if(!key||Object.hasOwn(regions,key))return true
 if(!/^[a-z0-9.,~-]{1,60}$/.test(key))return false
 const spot=identify(key)
 if(spot)return spot.mapped||key===locationKey(spot.lat,spot.lon)+'~'+spot.terrain
 const [a,b]=key.split(',').map(Number)
 return key.length<=24&&(locationKey(a,b)===key||legacyLocationKey(a,b)===key)
}
function files(key:string){
const base=process.env.SAVE||'world.json'
const file=key?base+'.'+key+(regions[key]?'.'+revision:'')+'.world.json':base
const journal=file+'.wal'
const latest=existsSync(journal)&&(!existsSync(file)||JSON.parse(readFileSync(journal,'utf8')).t>=JSON.parse(readFileSync(file,'utf8')).t)?journal:file
return {file,journal,latest}
}
function room(key:string,scene?:Scene,rule?:Rules){
const {file,journal,latest}=files(key)
const exists=existsSync(latest)
const w:World=exists?restore(JSON.parse(readFileSync(latest,'utf8')),key,scene):district(key,scene,rule??defaultRules(key))
scene=sceneOf(w)
if(rule&&!exists)w.rules=rule
initialize(w)
function spawn(role:string,profile?:Profile,preferred?:import('./worldgen/scene.ts').Position){
 const index=inputs.size,p=spawnHero(w,role,index,profile)
 if(!scene){p.x+=([0,-1.15,1.15,0][index]||0);if(index===3)p.y+=.9}
 const base=preferred?{x:preferred.x,y:preferred.y,level:preferred.level??0}:{x:p.x,y:p.y,level:p.level}
 const occupied=Object.values(w.players).filter(actor=>actor.online&&!actor.vital.deceased)
 const free=(q:typeof base)=>clear(w,q)&&(!scene||traversable(scene,w,base,q,'walk'))&&
  occupied.every(actor=>actor.level!==q.level||Math.hypot(actor.x-q.x,actor.y-q.y)>=.7)&&
  w.mobs.every(mob=>(mob.level??0)!==q.level||Math.hypot(mob.x-q.x,mob.y-q.y)>=2)
 if(free(base))return Object.assign(p,base)
 // Preserve four existing canonical slots; for larger groups look for a nearby reachable free point.
 for(let radius=1.2;radius<=36;radius+=1.2){
  const count=Math.max(8,Math.ceil(2*Math.PI*radius/1.2))
  for(let n=0;n<count;n++){
   const angle=2*Math.PI*(n+(index%8)/8)/count
   const q={x:base.x+radius*Math.cos(angle),y:base.y+radius*Math.sin(angle),level:base.level}
   if(free(q))return Object.assign(p,q)
  }
 }
 return undefined
}
const inputs=new Map<string,Input>()
const checkpoints=periodicCheckpoints(file,{
 completed:ms=>profiler?.sample('checkpointAsync',ms),
 failed:error=>console.error('Не записана периодическая копия мира',error)
})
function commit(path:string){
 const started=profiler?performance.now():0
 const data=JSON.stringify(w)
 if(profiler)profiler.sample('serialize',performance.now()-started)
 const writing=profiler?performance.now():0
 writeFileSync(path+'.tmp',data,{flush:true})
 const written=profileCauses?performance.now():0
 replaceSave(path)
 if(profiler){const finished=performance.now();profiler.sample('write',finished-writing);if(profileCauses){profiler.sample('writeFlush',written-writing);profiler.sample('writeRename',finished-written)}}
}
function save(){
 checkpoints.invalidate()
 commit(file)
 if(existsSync(journal))unlinkSync(journal)
}
let dirty=false
let lastWall=performance.now()
const clients=new Map<import('ws').WebSocket,string>()
const profileAccess=new WeakMap<import('ws').WebSocket,ProfileAccess>()
const flowClients=new Map<import('ws').WebSocket,FrameFlow>()
const compactClients=new WeakSet<import('ws').WebSocket>()
const poseClients=new Set<import('ws').WebSocket>()
const columnClients=new Set<import('ws').WebSocket>()
const nearFarClients=new Set<import('ws').WebSocket>()
const nearFarViews=new WeakMap<import('ws').WebSocket,NearFarView>()
type NearFarSent=NearFarAck&{key?:string,version?:number}
const nearFarSent=new WeakMap<import('ws').WebSocket,NearFarSent>()
let farPlanner:ReturnType<typeof nearFarColumns>|undefined
const interestClients=new Set<import('ws').WebSocket>()
const interestSent=new WeakMap<import('ws').WebSocket,string>()
const interests=roomInterests()
const motionClients=new WeakSet<import('ws').WebSocket>()
const corpseClients=new WeakMap<import('ws').WebSocket,{projection:ReturnType<typeof corpseProjection>,radius:number}>()
const noGraspTargets=new Set<string>()
let motionClientCount=0,predictionBackoffUntil=0
const snapshotSent=new WeakMap<import('ws').WebSocket,number>()
const snapshots=roomSnapshots()
let poseSnapshots:ReturnType<typeof roomSnapshots>|undefined
let numericSnapshots:ReturnType<typeof columnSnapshots>|undefined
// Номера команд относятся только к текущему соединению и никогда не попадают в мир.
const applied=new WeakMap<import('ws').WebSocket,number>()
const ackAt=profiler?new WeakMap<import('ws').WebSocket,number>():undefined,ackSent=profiler?new WeakMap<import('ws').WebSocket,number>():undefined
const heartbeatAt=new WeakMap<import('ws').WebSocket,number>()
const exactPrivateInventory=process.env.ROTLINE_PRIVATE_INVENTORY_EXACT==='1'
const exactFrameText=process.env.ROTLINE_UTF8_FRAME==='1'
type ScreenState={open:boolean,rev:number,seq:number,waiting:Set<string>,journal:boolean,edition:number,health:boolean,who:string,zone:number,nextHealth:number,viewSeq:number,inventoryFrames?:ReturnType<typeof privateInventoryFrames>}
const screens=new WeakMap<import('ws').WebSocket,ScreenState>()
function join(ws:import('ws').WebSocket,req:import('node:http').IncomingMessage,proofHash?:string){
 const url=new URL(req.url!,'http://localhost'),id=url.searchParams.get('id')||''
 if(!/^[a-f0-9-]{36}$/.test(id)){ws.close(4001);return}
 const access=profileDecision(!!w.players[id],w.profileProofs?.[id],proofHash)
 if(access==='reject'){rejectProof(ws);return}
 const partyFlag=url.searchParams.get('party'),party=partyFlag==='1'?parties.admission(id,proofHash,key):undefined
 if(partyFlag!==null&&(partyFlag!=='1'||access==='legacy'||!party&&!w.players[id])){ws.close(4008,'Group verification failed');return}
 if(inputs.has(id)||(roomCapacity>0&&inputs.size>=roomCapacity)){ws.close(4001);return}
 if(url.searchParams.has('mode')&&(url.searchParams.get('mode')!==w.rules.mode||url.searchParams.get('spread')!==w.rules.spread)){
  ws.close(4005,'Rules changed');return
 }
 const code=url.searchParams.get('build')
 const build=!w.players[id]&&code?decodeProfile(code,limited(key)):undefined
 if(!w.players[id]&&code!==null&&!build){ws.close(4004,'Invalid build');return}
 let p=w.players[id]
 if(!p){
  const role=build?.role??(url.searchParams.get('role')==='medic'?'medic':'mechanic')
  const friends=party?parties.friends(party):[]
  if(party&&!friends.length&&!parties.isLeader(party)){ws.close(4008,'Wait for an online group friend');return}
  const near=friends.length?partySpawn(w,scene,friends):undefined
  if(friends.length&&!near){ws.close(4006,'No safe spawn near group');return}
  // A verified online friend is stronger than an optional globe choice.
  const landing=url.searchParams.get('landing'),preferred=!near&&landing&&scene?landingAnchor(scene,landing):undefined
  if(!near&&landing&&!preferred){ws.close(4006,'Selected landing unavailable');return}
  const created=near?Object.assign(spawnHero(w,role,inputs.size,build),near.position):spawn(role,build,preferred)
  if(!created){ws.close(4006,'No safe spawn');return}
  if(near?.fallback)created.notice={text:(near.threatened?'У друга заражённые в радиусе 20 м. ':'Рядом с другом нет свободного места. ')+'Безопасная резервная точка · '+Math.round(near.distance)+' м от друга.',until:w.t+240}
  p=w.players[id]=created
 }
 // New modern actors bind only once. The existing dirty=true critical save
 // precedes commonFrame in step(), so the new digest and actor are durably
 // committed together before any public roster or protected access receipt.
 if(access==='register')(w.profileProofs??={})[id]=proofHash!
 if(proofHash)profileAccess.set(ws,{state:access==='legacy'?'legacy':'protected',mayClaim:access==='legacy'&&allowLegacyProfileClaim})
 readyActor(w,id)
 clients.set(ws,id)
 if(url.searchParams.get('snapshot')==='1'&&process.env.ROTLINE_SNAPSHOT_DELTA!=='0'){
  compactClients.add(ws)
  if(poseRequested(url.searchParams,process.env.ROTLINE_POSE_VECTOR==='1'))poseClients.add(ws)
  if(columnsRequested(url.searchParams,process.env.ROTLINE_COLUMN_VECTOR==='1')){
   columnClients.add(ws)
   if(nearFarRequested(url.searchParams,process.env.ROTLINE_COLUMN_NEAR_FAR==='1')){nearFarClients.add(ws);nearFarViews.set(ws,{epoch:0,radius:2048,valid:false})}
  }
  if(url.searchParams.get('flow')==='1'&&url.searchParams.get('control')==='2'&&process.env.ROTLINE_FRAME_FLOW!=='0')flowClients.set(ws,new FrameFlow())
  if(scene&&w.geo&&url.searchParams.get('aoi')==='1'&&process.env.ROTLINE_INTEREST_AOI!=='0')interestClients.add(ws)
 }
 if(url.searchParams.get('corpses')==='1'&&process.env.ROTLINE_CORPSE_VISUALS!=='0')corpseClients.set(ws,{projection:corpseProjection(Number.parseInt(id.slice(-2),16)||0),radius:96})
 const screen:ScreenState={open:false,rev:-1,seq:0,waiting:new Set<string>(),journal:false,edition:-1,health:false,who:id,zone:-1,nextHealth:0,viewSeq:0}
 screens.set(ws,screen)
 p.online=true;p.aiming=false;dirty=true
 if(party)parties.activate(party,ws,p.profile)
 else if(partyFlag==='1')parties.missing(ws)
 const tiles=scene?streamState():undefined
 inputs.set(id,{x:0,y:0,run:false,slow:false,tiles})
 const heartbeat=url.searchParams.get('control')==='2'
 const predicts=heartbeat&&url.searchParams.get('motion')==='1'&&process.env.ROTLINE_LOCAL_PREDICTION!=='0'
 if(heartbeat)heartbeatAt.set(ws,performance.now())
 if(predicts){motionClients.add(ws);motionClientCount++}
 let last=-1,lastRoute=-5
 ws.on('message',raw=>{
 if(clients.get(ws)!==id)return
 try{
 const message=JSON.parse(raw.toString())
 if(!message||typeof message!=='object')return
 if(message.type==='ProfileClaim'){
  // Legacy claims are opt-in and not proof of previous ownership.
  if(proofHash&&allowLegacyProfileClaim&&message.confirm===true&&w.profileProofs?.[id]===undefined){
   (w.profileProofs??={})[id]=proofHash;dirty=true
   profileAccess.set(ws,{state:'protected',mayClaim:false})
  }
  return
 }
 if(message.type==='PartyRefresh'){
  if(profileDecision(true,w.profileProofs?.[id],proofHash)==='protected')parties.refresh(ws,id,proofHash,w.region,p.profile)
  else ws.send(JSON.stringify({party:null,partyNotice:'Требуется защищённый профиль'}));return
 }
 if(message.type==='PartyLeave'){parties.leaveSocket(ws);return}
 if(message.type==='FrameAck'){flowClients.get(ws)?.acknowledge(message.frameAck);return}
 if(message.type==='SnapshotRefresh'){if(compactClients.has(ws)){snapshotSent.delete(ws);interestSent.delete(ws);nearFarSent.delete(ws);flowClients.get(ws)?.refresh()}corpseClients.get(ws)?.projection.reset();return}
 const {x,y,run,slow,key,loot,head,item,serial,door}=message
 if(message.type==='Health'){
  screen.health=message.open===true;screen.nextHealth=0
  screen.viewSeq=Number.isSafeInteger(message.viewSeq)?message.viewSeq:0
  screen.who=typeof message.who==='string'&&Object.hasOwn(w.players,message.who)?message.who:id
  screen.zone=Number.isInteger(message.zone)&&message.zone>=0&&message.zone<12?message.zone:-1
  return
 }
 if(message.type==='Aid'){
  if(screen.health&&last!==w.t&&typeof message.who==='string'&&typeof message.key==='string'&&
    startAid(w,id,message.who,message.zone,message.key)){last=w.t;dirty=true}
  screen.nextHealth=0;return
 }
 if(message.type==='Successor'){
  const build=p.vital.deceased&&typeof message.build==='string'?decodeProfile(message.build,limited(key)):undefined
  if(build&&successor(w,id,message.record,build)){
   inputs.set(id,{x:0,y:0,run:false,slow:false,tiles})
   screen.journal=screen.open=screen.health=false;screen.inventoryFrames=undefined
   dirty=true;last=w.t
  }
  return
 }
 if(message.type==='Journal'){
  screen.journal=message.open===true;screen.edition=-1
  return
 }
 if(message.type==='Specialize'){
  if(screen.journal&&p.hp>0&&typeof message.skill==='string'&&(message.skill==='medicine'||message.skill==='mechanics')&&
     message.revision===p.book.revision&&pickBonus(p,message.skill,message.tier,message.option))dirty=true
  screen.edition=-1;return
 }
 if(message.type==='ReloadOptions'){
  ws.send(JSON.stringify({reloadSources:reloadSources(w,id)}));return
 }
 if(message.type==='Inventory'){
  screen.open=message.open===true
  screen.inventoryFrames=undefined;screen.rev=-1;return
 }
 if(message.v===1){
  if(!validRequest(message)){
   ws.send(JSON.stringify({receipt:{code:'BAD_COMMAND',commandId:'',message:'Ошибка команды'}}));if(exactPrivateInventory)screen.rev=-1;return
  }
  const done=byCommand(w.store!,id,message.commandId)
  if(done){
   if(screen.waiting.has(message.commandId))return
   ws.send(JSON.stringify({receipt:done}));if(exactPrivateInventory)screen.rev=-1;return
  }
  if(screen.waiting.has(message.commandId))return
  if(message.inputSeq<=screen.seq||screen.waiting.size>=6){
   ws.send(JSON.stringify({receipt:{code:'BAD_COMMAND',commandId:message.commandId,message:'Нарушена очередь ввода'}}));if(exactPrivateInventory)screen.rev=-1;return
  }
  screen.seq=message.inputSeq
  beginInventory(w,id,message)
  screen.waiting.add(message.commandId)
  screen.rev=-1;dirty=true
  return
 }
 if(scene&&message.type==='Route'){
  const {target,mode,avoid}=message
  if(w.t-lastRoute<3||!Number.isInteger(target)||target<0||target>=w.sites.length||
   !['car','foot'].includes(mode)||avoid!==undefined&&(typeof avoid!=='string'||avoid.length>100))return
  lastRoute=w.t
  const start=mode==='car'?w.sites[1]:p
  ws.send(JSON.stringify({directions:directions(scene,w,start,target,mode,avoid)}))
  return
 }
 if(tiles&&message.type==='MapReady'){confirmTiles(tiles,serial);return}
 if(tiles&&message.type==='MapRefresh'&&ws.bufferedAmount<65536){
  ws.send(JSON.stringify({tiles:encodeTiles(nextTiles(scene!,tiles,p,true)!)}));return
 }
 if(!Number.isFinite(x)||!Number.isFinite(y)||Math.abs(x)+Math.abs(y)>10000)return
 const seq=message.inputSeq
 if(heartbeat&&!key&&seq===undefined)return
 if(seq!==undefined&&(!Number.isSafeInteger(seq)||seq<1||seq<=(applied.get(ws)??0)))return
 const control=inputs.get(id)!
 if(!key||!heartbeat){
  control.resist=message.resist===true
  control.autoResist=message.autoResist===true
 }
 if(!key){
  if(heartbeat){heartbeatAt.set(ws,performance.now());flowClients.get(ws)?.acknowledge(message.frameAck)}
  p.aiming=passengerSeat(w,id)===undefined&&!roadSeat(w,id)&&message.aiming===true
  if(p.aiming&&Number.isFinite(message.aimX)&&Number.isFinite(message.aimY)&&Math.abs(message.aimX)+Math.abs(message.aimY)<=10000&&(message.aimX||message.aimY))p.aimYaw=Math.atan2(message.aimY,message.aimX)
 }
 if(!key&&nearFarClients.has(ws)){
  const old=nearFarViews.get(ws)!,next=readNearFarView(old,message.nearFarEpoch,message.nearFarRadius)
  if(next!==old){nearFarViews.set(ws,next);nearFarSent.delete(ws)}
 }
 if((!key||!heartbeat)&&typeof message.viewRadius==='number'&&Number.isFinite(message.viewRadius)){
  control.viewRadius=Math.max(256,Math.min(2048,message.viewRadius))
  const bodyView=corpseClients.get(ws);if(bodyView)bodyView.radius=message.viewRadius
 }
 if(key==='KeyP'){if(last!==w.t&&typeof item==='string'){give(w,id,item);last=w.t}return}
 if(key==='KeyY'||key==='KeyN'){
 if(!inputs.get(id)?.run&&answer(w,id,serial,key==='KeyY')){
 try{commit(journal)}catch(err){console.error(err);process.exit(1)}
 }
 return
 }
 if(key==='RoomUse'){
  const intent=message.intent
  if(!scene||!intent||typeof intent.subject!=='string'||typeof intent.op!=='string'||
   !Number.isSafeInteger(intent.rev)||intent.choice!==undefined&&(typeof intent.choice!=='string'||intent.choice.length>2048)||last===w.t||!useRoom(w,id,intent)){
   ws.send(JSON.stringify({conflict:'room'}));return
  }
  dirty=true;last=w.t;return
 }
 // New clients bind the primary interaction selected at keydown/click.
 // Legacy KeyE clients retain the existing door/loot guards. This is only
 // a compare-and-reject: actions and all reach/revision rules stay server-owned.
 if(key==='KeyE'&&message.context!==undefined&&!matchesPrimaryContext(w,id,message.context)){
  ws.send(JSON.stringify({conflict:'context'}));return
 }
 if(key==='KeyE'&&door){
 const expected=doorRequest(w,id)
 if(!expected||expected.id!==door.id||expected.rev!==door.rev||expected.open!==door.open){
 ws.send(JSON.stringify({conflict:'door'}));return
 }
 }
 if(key==='KeyE'&&loot){
 const expected=lootRequest(w,id)
 if(!expected||expected.site!==loot.site||expected.revision!==loot.revision){
 ws.send(JSON.stringify({conflict:true}));return
 }
 }
 if(key==='hit'&&message.hitZone!==undefined&&!isHitZone(message.hitZone))return
 if(key){
  if(last===w.t)return
  if(key==='hit')control.run=false
  const appliedAction=action(w,id,key,{x,y},head===true,isHitZone(message.hitZone)?message.hitZone:undefined,Math.random,key==='KeyR'?message.reloadSource:undefined,key==='KeyE'?message.context:undefined)
  if(appliedAction===false){ws.send(JSON.stringify({conflict:'context'}));return}
  dirty=true;last=w.t
 }else inputs.set(id,{x,y,run:!!run,slow:!!slow,quiet:message.quiet===true,resist:control.resist,autoResist:control.autoResist,viewRadius:control.viewRadius,tiles})
 if(seq!==undefined){applied.set(ws,seq);if(ackAt)ackAt.set(ws,performance.now())}
 }catch(error){
  if(!(error instanceof SyntaxError))console.error('Ошибка обработки команды',error)
  return
 }
 })
 ws.once('close',()=>{if(clients.get(ws)!==id)return;parties.disconnect(ws);flowClients.delete(ws);poseClients.delete(ws);columnClients.delete(ws);nearFarClients.delete(ws);nearFarSent.delete(ws);nearFarViews.delete(ws);if(!nearFarClients.size)farPlanner=undefined;interestClients.delete(ws);interestSent.delete(ws);if(interestClients.size<2)interests.reset();if(motionClients.delete(ws))motionClientCount--;stopInventory(w,id);disconnect(w,id);clients.delete(ws);inputs.delete(id);p.online=false;p.aiming=false;p.wake=0;delete p.job;delete p.push;w.offers=w.offers.filter(o=>o.from!==id&&o.to!==id);dropCargo(w,id);if(w.driver===id)w.driver='';save();if(!clients.size)rooms.delete(key)})
}
function step(){
 if(!inputs.size)return
 const dirtyBeforeStep=profileCauses&&dirty
 // A final parked vehicle pose/fuel is a durable gameplay boundary. Capture
 // before watchdog parking and flush only the transition, never driving ticks.
 const wasRolling=!!w.geo&&Math.abs(w.sites[1].speed??0)>0
 const rollingRoad=w.roadVehicles?.filter(v=>Math.abs(v.speed)>0)
 const now=performance.now()
 for(const [ws,id] of clients){
  const at=heartbeatAt.get(ws)
  if(at===undefined||now-at<250)continue
  const d=inputs.get(id)
  if(!d)continue
  d.x=d.y=0;d.run=d.slow=d.quiet=d.resist=false
  if(w.driver===id)parkVan(w)
  const road=roadDriver(w,id);if(road)parkRoad(road)
  w.players[id].aiming=false
 }
 advancePopulationClock(w,now-lastWall)
 lastWall=now
 const prev=w.t,hadProjectiles=w.projectiles.length>0
 const hasWork=Object.values(w.players).filter(p=>p.job||p.packing||p.vital.job)
 const version=w.store!.rev,life=w.settlement.changes
 const simulationStart=profiler?performance.now():0
 const detail=profiler&&profileSim?makeSimDetail():undefined
 stepRoom(w,inputs,detail)
 if(wasRolling&&!w.sites[1].speed||rollingRoad?.some(v=>!v.speed))dirty=true
 if(profiler){
  profiler.sample('simulation',performance.now()-simulationStart)
  if(detail)for(const name of simStages)profiler.sample(`sim.${name}`,detail[name])
 }
 if(hadProjectiles||life!==w.settlement.changes||hasWork.some(p=>!p.job&&!p.packing&&!p.vital.job)||version!==w.store!.rev)dirty=true
 if(dirty){
  const mask=profileCauses?checkpointMask({preexisting:dirtyBeforeStep,
   parked:!!(wasRolling&&!w.sites[1].speed||rollingRoad?.some(v=>!v.speed)),
   projectiles:hadProjectiles,life:life!==w.settlement.changes,
   completedWork:hasWork.some(p=>!p.job&&!p.packing&&!p.vital.job),ledgerRevision:version!==w.store!.rev}):0
  const saveStart=profiler?performance.now():0
  save();dirty=false
  if(profiler){const elapsed=performance.now()-saveStart;profiler.sample('checkpoint',elapsed);if(profileCauses)profiler.sample(`checkpointSync.${mask}`,elapsed)}
 }else if(Math.floor(prev/20)!==Math.floor(w.t/20)){
  // Ordinary progress snapshot may flush off the event loop; WAL and critical
  // changes still synchronously commit above. Never remove WAL asynchronously.
  const snapshotStart=profiler?performance.now():0
  const data=JSON.stringify(w)
  if(profiler)profiler.sample('serialize',performance.now()-snapshotStart)
  checkpoints.schedule(data)
  if(profiler)profiler.sample('checkpoint',performance.now()-snapshotStart)
 }
 if(profileCauses)profiler!.roomTick(w.t)
 const commonStart=profiler?performance.now():0
 // The existing public projection is computed exactly once. Ordinary
 // clients keep the identical stringify path. Pose-only rooms avoid both
 // the original extra stringify and duplicate geometry/ledger projection.
 const publicState=poseClients.size||columnClients.size?commonState(w):undefined
 const projectedPose=publicState&&poseClients.size?posePrefix(publicState):undefined
 const projectedColumns=publicState&&columnClients.size?columnPrefix(publicState):undefined
 let compactEnabled=false,ordinaryNeeded=false
 for(const ws of clients.keys())if(!poseClients.has(ws)&&!columnClients.has(ws)){
  ordinaryNeeded=true
  if(compactClients.has(ws)){compactEnabled=true;break}
 }
 const needFallback=!!(poseClients.size&&!projectedPose||columnClients.size&&!projectedColumns)
 const msg=publicState?ordinaryNeeded||needFallback?JSON.stringify(publicState).slice(0,-1):'':commonFrame(w)
 const snapshot=snapshots.capture(msg,w.t,compactEnabled,interestClients.size>1,flowClients.size>0)
 const poseSnapshot=projectedPose?(poseSnapshots??=roomSnapshots()).capture(projectedPose.common,w.t,true,false,false):undefined
 if(!poseSnapshot)poseSnapshots=undefined
 const columnSnapshot=projectedColumns?(numericSnapshots??=columnSnapshots()).capture(projectedColumns,w.t):undefined
 if(!columnSnapshot)numericSnapshots=undefined
 // Far presentation uses the already computed public columns/common baseline;
 // it never changes the recipient's authoritative input, inventory or visibility.
 let farFrame:ReturnType<ReturnType<typeof nearFarColumns>['capture']>|undefined
 if(nearFarClients.size&&columnSnapshot&&projectedColumns&&publicState&&scene&&w.geo){
  const viewers:NearFarViewer[]=[]
  for(const ws of nearFarClients){
   const id=clients.get(ws),p=id?w.players[id]:undefined,view=nearFarViews.get(ws),screen=screens.get(ws)
   if(id&&p&&view?.valid&&ws.readyState===1)viewers.push({id,x:p.x,y:p.y,radius:view.radius,selected:screen?.health?screen.who:undefined})
  }
  farFrame=(farPlanner??=nearFarColumns()).capture(publicState,projectedColumns,w.t,viewers,scene,passageRevision(w))
  if(profiler){profiler.sample('nearFarGroups',farFrame.stats.groups);profiler.sample('nearFarRows',farFrame.stats.farRows);profiler.sample('nearFarHistoryValues',farFrame.stats.historyValues)}
 }else if(farPlanner){farPlanner.reset();farPlanner=undefined}
 // A nonfinite/missing underlying coordinate cannot be represented. Send
 // an ordinary exact full frame, clear the per-connection base and resume
 // vector only from a new full frame. Never chain between two histories.
 const projectionFallback=needFallback?msg+',"snapshotV1":1,"snapshotTick":'+w.t:undefined
 // Only negotiated, ready clients participate. Use the already-authoritative
 // player position and existing conservative viewport radius; never trust a
 // requested list of IDs. A large/unknown viewport or group overflow stays global.
 let interestFrames:ReturnType<typeof interests.capture>|undefined
 if(snapshot&&interestClients.size>1){
  const viewers:InterestViewer[]=[]
  for(const ws of interestClients){
   const id=clients.get(ws),p=id?w.players[id]:undefined
   if(id&&p&&ws.readyState===1&&ws.bufferedAmount<65536)viewers.push({id,x:p.x,y:p.y,radius:inputs.get(id)?.viewRadius})
  }
  const chosen=interestGroups(snapshot.mobs,viewers)
  const budget=chosen.length?snapshot.interestBudget():undefined
  if(budget)interestFrames=interests.capture(chosen,w.t,budget)
  else interests.reset()
  if(process.env.ROTLINE_PROFILE_AOI_DIAG==='1'&&w.t%20===0)console.log('ROTLINE_INTEREST_DIAG '+JSON.stringify({tick:w.t,clients:interestClients.size,viewers:viewers.length,radii:viewers.filter(v=>v.radius!==undefined).length,groups:chosen.map(g=>g.mobs.length),budget,frames:interestFrames?.size??0}))
 }
 if(profiler)profiler.sample('frame',performance.now()-commonStart)
 const networkStart=profiler?performance.now():0
 const textCache=exactFrameText&&clients.size>=2?frameTextCache():undefined
 const deadline=motionClientCount?predictionDeadline(now,performance.now(),predictionBackoffUntil):undefined
 const graspTargets=deadline!==undefined?new Set<string>():noGraspTargets
 if(deadline!==undefined)for(const m of w.mobs)if(m.grasp)graspTargets.add(m.grasp.target)
 for(const [ws,id] of clients){
  if(profiler&&ws.readyState===1){
   const queued=ws.bufferedAmount;profiler.sample('socketQueuedBytes',queued)
   if(profileCauses){
    // Diagnostic ONLY: pinned ws8.23.4 bufferedAmount = native socket
    // writable length + sender pending bytes. No private field drives policy.
    const socket=(ws as unknown as {_socket?:{writableLength?:number}})._socket,writable=socket?.writableLength
    if(typeof writable==='number'){profiler.sample('socketWritableBytes',writable);profiler.sample('socketSenderBytes',Math.max(0,queued-writable))}
   }
  }
  if(ws.readyState!==1||ws.bufferedAmount>=65536)continue
  const access=profileAccess.get(ws)
  if(access){ws.send(JSON.stringify({profileAccess:access}));profileAccess.delete(ws)}
  const input=inputs.get(id)!
  if(scene&&input.tiles){
   const p=w.players[id],len=Math.hypot(input.x,input.y)||1,driving=inAnyVehicle(w,id)
   const velocity=driving?vanVelocity(roadSeat(w,id)?.vehicle??w.sites[1]):undefined,rolling=velocity&&Math.hypot(velocity.x,velocity.y)>.05
   const packet=tilesMessage(scene,input.tiles,{x:p.x,y:p.y,driving,vx:rolling?velocity!.x:12*input.x/len,vy:rolling?velocity!.y:12*input.y/len})
   if(packet)ws.send(packet)
   if(input.tiles.warning)ws.send(JSON.stringify({boundary:true}))
  }
  const screen=screens.get(ws)!
  if(screen.health&&screen.nextHealth<=w.t){
   const health=healthView(w,id,screen.who,screen.zone)
   ws.send(JSON.stringify({health,viewSeq:screen.viewSeq}))
   screen.nextHealth=w.t+4
  }
  if(screen.journal&&screen.edition!==w.players[id].book.revision){
   ws.send(JSON.stringify({sheet:staffInfo(w.players[id])}))
   screen.edition=w.players[id].book.revision
  }
  for(const key of screen.waiting){
   const receipt=byCommand(w.store!,id,key)
   if(receipt){ws.send(JSON.stringify({receipt}));screen.waiting.delete(key);screen.rev=-1}
  }
  if(screen.open&&(screen.rev!==w.store!.rev||w.t%4===0||exactPrivateInventory&&screen.inventoryFrames?.due(w.t))){
   const inventoryStart=profiler?performance.now():0,view=inventoryView(w,id)
   if(exactPrivateInventory){
    const memo=screen.inventoryFrames??=privateInventoryFrames(),next=memo.packet(view,w.t,screen.rev<0)
    if(next.wire!==undefined){ws.send(next.wire);profiler?.sample('inventoryWireBytes',next.bytes)}
    else profiler?.sample('inventoryDuplicateSuppressed',next.bytes)
   }else{
    const wire=JSON.stringify({inventory:view});ws.send(wire)
    if(profiler)profiler.sample('inventoryWireBytes',Buffer.byteLength(wire))
   }
   if(profiler)profiler.sample('inventoryRefresh',performance.now()-inventoryStart)
   screen.rev=w.store!.rev
  }
  const frameStart=profiler?performance.now():0
  const bodyView=corpseClients.get(ws)
  if(bodyView){
   const revision=w.geo?passageRevision(w):w.sites.map(s=>+s.open).join('')
   const packet=bodyView.projection.update(w.store,w.players[id],bodyView.radius,revision,scene,(a,b)=>visible(w,a,b),w.t)
   if(packet){ws.send(packet);profiler?.wire(Buffer.byteLength(packet))}
  }
  const flow=flowClients.get(ws)
  if(flow){profiler?.sample('flowPending',flow.pending());if(!flow.canSend()){profiler?.sample('flowSkipped',1);continue}}
  const vector=poseClients.has(ws),columns=columnClients.has(ws)
  const delta=compactClients.has(ws)&&!columns&&(vector?poseSnapshot:snapshot)
  let prefix=(vector&&!poseSnapshot||columns&&!columnSnapshot)&&projectionFallback?projectionFallback:msg
  if(vector&&!poseSnapshot||columns&&!columnSnapshot)snapshotSent.delete(ws)
  if(columns&&columnSnapshot)prefix=columnSnapshot.prefixFor(snapshotSent.get(ws))
  else if(delta){
   const tick=snapshotSent.get(ws)
   if(vector)prefix=(delta.compactFor(tick)??delta.full)+projectedPose!.suffix
   else if(interestClients.has(ws)){
    const selected=selectInterest(delta,tick===undefined?undefined:{tick,group:interestSent.get(ws)},interestFrames?.get(id))
    prefix=selected.prefix
    if(selected.group)interestSent.set(ws,selected.group)
    else interestSent.delete(ws)
   }else prefix=delta.compactFor(tick)??delta.full
  }
  // A changed/missing group or base switches through an actual global full.
  // Entry into a projected group occurs only on the current exact sample so
  // a receiver never jumps backwards from a newer ordinary pose.
  let farAck:NearFarAck|undefined
  if(nearFarClients.has(ws)){
   const view=nearFarViews.get(ws)!,prior=nearFarSent.get(ws),group=farFrame?.frames.get(id)
   const matching=prior?.epoch===view.epoch&&prior.radius===view.radius
   let next:NearFarSent
   if(columnSnapshot&&view.valid&&group&&matching&&prior?.mode==='group'&&prior.key===group.key&&prior.version===group.version){
    const groupPrefix=group.prefixFor(snapshotSent.get(ws),columnSnapshot.common)
    if(groupPrefix!==undefined){prefix=groupPrefix;next=prior}
    else{prefix=columnSnapshot.prefixFor(undefined);next={epoch:view.epoch,radius:view.radius,mode:'exact'};farAck=next}
   }else if(columnSnapshot&&view.valid&&group&&matching&&prior?.mode==='exact'&&farFrame?.sampleTick===w.t){
    prefix=group.full(columnSnapshot.common);next={epoch:view.epoch,radius:view.radius,mode:'group',key:group.key,version:group.version};farAck={epoch:view.epoch,radius:view.radius,mode:'group'}
   }else{
    next={epoch:view.epoch,radius:view.radius,mode:'exact'}
    if(!matching||prior?.mode!=='exact'||!columnSnapshot){
     if(columnSnapshot)prefix=columnSnapshot.prefixFor(undefined)
     farAck=next
    }
   }
   nearFarSent.set(ws,next)
   profiler?.sample(next.mode==='group'?'nearFarGroupFrames':'nearFarExactFrames',1)
   if(farAck)profiler?.sample('nearFarFullTransitions',1)
  }
  const ack=applied.get(ws),grantAt=deadline!==undefined&&motionClients.has(ws)?performance.now():Infinity
  const motion=deadline!==undefined&&grantAt<deadline&&grantAt-(heartbeatAt.get(ws)??-Infinity)<250?localMotionGrant(w,id,input,ack,graspTargets):undefined
  let frame:string|Buffer
  if(textCache||farAck){
   const local=worldFrame(w,id,'',ack,roomCapacity,motion)
   const suffix=farAck?local.slice(0,-1)+',"nearFarAck":'+JSON.stringify(farAck)+'}':local
   frame=textCache?textCache.join(prefix,suffix):prefix+suffix
  }else frame=worldFrame(w,id,prefix,ack,roomCapacity,motion)
  if(profiler){profiler.sample('frame',performance.now()-frameStart);profiler.wire(typeof frame==='string'?Buffer.byteLength(frame):frame.length)}
  if(profiler&&ack!==undefined&&ackSent?.get(ws)!==ack){const at=ackAt?.get(ws);if(at!==undefined)profiler.sample('inputToFrame',performance.now()-at);ackSent?.set(ws,ack)}
  if(profileCauses){
   const sendAt=performance.now()
   const done=(error?:Error)=>{profiler!.sample('worldSendCallbackMs',performance.now()-sendAt);if(error)profiler!.sample('worldSendCallbackError',1)}
   if(typeof frame==='string')ws.send(frame,done)
   else ws.send(frame,{binary:false},done)
  }else if(typeof frame==='string')ws.send(frame)
  else ws.send(frame,{binary:false})
  flow?.sent(w.t)
  if(delta||columns&&columnSnapshot)snapshotSent.set(ws,w.t)
 }
 if(profiler&&textCache){const stats=textCache.stats();profiler.sample('utf8SharedPrefixHits',stats.hits);profiler.sample('utf8BufferFrames',stats.frames);profiler.sample('utf8CacheBytes',stats.retained);profiler.sample('utf8FallbackFrames',stats.fallback)}
 if(profiler){profiler.sample('network',performance.now()-networkStart);if(snapshot||poseSnapshot||columnSnapshot){profiler.sample('snapshotComparisons',(snapshot?.stats.comparisons??0)+(poseSnapshot?.stats.comparisons??0)+(columnSnapshot?.stats.comparisons??0));profiler.sample('snapshotChains',(snapshot?.stats.chains??0)+(poseSnapshot?.stats.chains??0)+(columnSnapshot?.stats.chains??0))}}
 if(motionClientCount)predictionBackoffUntil=predictionBackoff(now,performance.now(),predictionBackoffUntil)

}
return {join,step,rules:w.rules,load:()=>({clients:clients.size,mobs:w.mobs.length})}
}

const rooms=new Map<string,ReturnType<typeof room>>()
sockets.on('connection',async(ws,req)=>{
 const url=new URL(req.url!,'http://localhost'),key=url.searchParams.get('region')||''
 if(!validPlace(key)){ws.close(4002);return}
 if(url.searchParams.has('party')&&(url.searchParams.get('party')!=='1'||url.searchParams.get('auth')!=='1')){ws.close(4008,'Group verification failed');return}
 const spot=identify(key)
 const rules=parseRules(url.searchParams.get('mode'),url.searchParams.get('spread'))
 if(!rules&&(url.searchParams.has('mode')||url.searchParams.has('spread'))){ws.close(4005);return}
 const code=url.searchParams.get('build')
 try{
 if(!rooms.has(key)&&!existsSync(files(key).latest)&&(!/^[a-f0-9-]{36}$/.test(url.searchParams.get('id')??'')||
    code!==null&&!decodeProfile(code,limited(key)))){ws.close(code!==null?4004:4001);return}
  const proof=await receiveProfileProof(ws,url.searchParams.get('auth'))
  if(proof===null||ws.readyState!==1)return
  let scene:Scene|undefined
  if(spot&&!rooms.has(key))try{
   if(spot.dynamic){
    let timer:NodeJS.Timeout|undefined
    try{scene=await Promise.race([loadScene(key),new Promise<Scene>((_,reject)=>{timer=setTimeout(()=>reject(Error('OSM район готовится в фоне')),750)})])}
    finally{if(timer)clearTimeout(timer)}
   }else scene=await loadScene(key)
  }catch(error){if(!spot.dynamic)throw error}
  if(ws.readyState!==1)return
  if(spot?.dynamic&&!scene){
   // A selected real coordinate remains playable when its OSM import is slow or
   // unavailable. Keep the synthetic field world explicitly labeled in-game.
   const terrain=Math.abs(spot.lat)>=66.5?'polar':'rural'
   const fallback=spot.lat+','+spot.lon+'~'+terrain
   if(!rooms.has(fallback))rooms.set(fallback,room(fallback,undefined,rules))
   const active=rooms.get(fallback)!
   active.join(ws,req,proof)
   if(!active.load().clients&&rooms.get(fallback)===active)rooms.delete(fallback)
   return
  }
  if(!rooms.has(key))rooms.set(key,room(key,scene,rules))
  const active=rooms.get(key)!;active.join(ws,req,proof)
  if(!active.load().clients&&rooms.get(key)===active)rooms.delete(key)
 }catch(error){
  console.error('Ошибка загрузки мира',error)
  ws.close(4003,'Region unavailable')
 }
})
setInterval(()=>{
 const started=profiler?performance.now():0
 let clients=0,mobs=0
 for(const r of rooms.values()){
  r.step()
  if(profiler){const load=r.load();clients+=load.clients;mobs+=load.mobs}
 }
 if(profiler&&rooms.size){profiler.population(rooms.size,clients,mobs);profiler.tick(performance.now()-started)}
},process.env.SIM_ONLY && process.env.FAST_TEST ? 6 : 1000/cfg.hz)
const port=Number(process.env.PORT||process.env.SERVER_PORT||(production?10178:5173))
const host=process.env.BIND_HOST||(production?'0.0.0.0':'127.0.0.1')
server.listen(port,host,()=>{
 console.log('Rotline • http://'+host+':'+port)
 // Wispbyte launcher opts into this requested real district. No world save,
 // player or simulation is created here. Existing pinned bytes always win.
 if(process.env.ROTLINE_OSM_PREWARM==='volgograd'){
  const key='osm-48.712,44.498~map'
  console.log('OSM • Волгоград · подготовка района на сервере')
  void loadScene(key).then(scene=>console.log('OSM • Волгоград · готово · '+scene.map.header.count+' контуров'+(scene.map.header.testFixture?' · ТЕСТОВЫЙ СНИМОК':'')),
   error=>console.warn('OSM • Волгоград · не загружен: '+(error instanceof Error?error.message:String(error))))
 }
})




