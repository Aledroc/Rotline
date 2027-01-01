import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {once} from 'node:events'
import {WebSocket} from 'ws'
import {buildScene} from '../worldgen/loader.ts'
import {district,spawnHero,clear,visible} from '../sim.ts'
import {readyActor} from '../inventory/state.ts'
import {populate} from '../infected/origin.ts'
import {snapshotReader} from '../network/snapshots.ts'
import {playtest} from './playtest.mjs'
// Actual native browser controls with real modern/legacy socket peers. Healthy
// local write completion should keep 20Hz, not force a 10Hz cohort or require
// application ACK. Representative moving fleet is the paired socket profile.
process.env.ROTLINE_WORLD_SEND_COALESCE='1'
const scene=buildScene('training'),world=district('training',scene),ids=Array.from({length:17},()=>randomUUID()),points=[{x:1025,y:962,level:0},{x:1027,y:962,level:0}]
assert.ok(points.every(p=>clear(world,p))&&visible(world,points[0],points[1],false))
for(let y=940;y<=952&&points.length<17;y+=1.3)for(let x=1000;x<=1030&&points.length<17;x+=1.3){const p={x,y,level:0};if(clear(world,p)&&points.every(q=>Math.hypot(p.x-q.x,p.y-q.y)>1.1))points.push(p)}
assert.equal(points.length,17)
for(const [i,id] of ids.entries()){const p=world.players[id]=spawnHero(world,'mechanic',i);Object.assign(p,points[i]);readyActor(world,id)}
world.mobs=[]
for(let y=968;y<=991&&world.mobs.length<64;y+=1.6)for(let x=998;x<=1028&&world.mobs.length<64;x+=1.6){
 const q={x,y,level:0};if(!clear(world,q)||points.some(p=>Math.hypot(p.x-x,p.y-y)<5))continue
 const z={...q,hp:100,cool:0,form:'ordinary',stagger:1000};populate(world,z,'resident');world.mobs.push(z)
}
assert.equal(world.mobs.length,64)
const tracks=[{frames:[],sent:[],resync:0},{frames:[],sent:[],resync:0}]
const record=(track,packet,reader)=>{
 const full=packet.snapshotV1===1&&!Array.isArray(packet.snapshotPatch),delta=packet.snapshotV1===1&&Array.isArray(packet.snapshotPatch)
 if(packet.snapshotV1===1)packet=reader.read(packet)
 if(!packet?.players)return
 const prev=track.frames.at(-1);if(prev&&packet.t<=prev.tick)return
 track.frames.push({tick:packet.t,ack:packet.inputAck,events:packet.events??[],full,delta,time:performance.now()})
}
const median=list=>{const a=list.slice().sort((x,y)=>x-y);return a[Math.floor(a.length/2)]}
const gaps=frames=>frames.slice(1).map((x,i)=>x.tick-frames[i].tick)
const position=p=>({x:p.x,y:p.y}),distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
function nativeTrack(n){return async page=>{
 page.on('websocket',ws=>{
  if(new URL(ws.url()).pathname!=='/play')return
  const track=tracks[n],reader=snapshotReader(()=>track.resync++)
  ws.on('framereceived',({payload})=>record(track,JSON.parse(payload.toString()),reader))
  ws.on('framesent',({payload})=>{const p=JSON.parse(payload.toString());if(Number.isSafeInteger(p.inputSeq))track.sent.push({seq:p.inputSeq,x:p.x,y:p.y,time:performance.now()})})
 })
}}
const peers=[]
async function peer(id,modern){
 const track={frames:[],resync:0},socket=new WebSocket('ws://127.0.0.1:5484/play?region=training&id='+id+'&control=2'+(modern?'&snapshot=1':'')),reader=snapshotReader(()=>{track.resync++;socket.send(JSON.stringify({type:'SnapshotRefresh'}))})
 socket.on('message',raw=>{const packet=JSON.parse(raw.toString());if(packet.tiles){socket.send(JSON.stringify({type:'MapReady',serial:packet.tiles.serial}));return}record(track,packet,reader)})
 await once(socket,'open')
 let seq=0;const pulse=()=>{if(socket.readyState===WebSocket.OPEN)socket.send(JSON.stringify({x:0,y:0,run:false,slow:false,inputSeq:++seq,viewRadius:256}))}
 pulse();const timer=setInterval(pulse,100),row={socket,timer,track,modern};peers.push(row);return row
}
await playtest({world,production:true,port:5484},async({open,read})=>{
 const a=await open('coalesce-a',ids[0],{beforeGoto:nativeTrack(0)}),b=await open('coalesce-b',ids[1],{beforeGoto:nativeTrack(1)})
 try{
  for(const id of ids.slice(2,16))await peer(id,true)
  const legacy=await peer(ids[16],false)
  await a.wait((m,w)=>Object.values(w.players).filter(p=>p.online).length===17,'16 current compact + one legacy actual socket',20000)
  await a.page.bringToFront();await a.page.waitForTimeout(1500)
  const ai=tracks[0].frames.length,bi=tracks[1].frames.length,li=legacy.track.frames.length
  await a.page.waitForTimeout(1200)
  const af=tracks[0].frames.slice(ai),bf=tracks[1].frames.slice(bi),lf=legacy.track.frames.slice(li),ag=gaps(af),bg=gaps(bf),lg=gaps(lf)
  assert.ok(af.length>=7&&bf.length>=7&&lf.length>=14,'real snapshots continue to arrive')
  assert.equal(median(ag),1,'healthy modern actual world remains 20Hz');assert.equal(median(bg),1);assert.equal(median(lg),1,'legacy receives original 20Hz ticks')
  assert.ok(af.length>=lf.length*.8&&bf.length>=lf.length*.8,'no fixed modern frame-rate cut or legacy interference')
  const start=position(a.me),cursor=tracks[0].sent.length,ackBefore=a.world.inputAck??0
  await a.page.keyboard.down('d')
  await a.wait((m,w)=>distance(m,start)>.18&&w.inputAck>ackBefore,'real held movement and authoritative acknowledgement',5000)
  const down=tracks[0].sent.slice(cursor).find(p=>Math.abs(p.x)+Math.abs(p.y)>.001);assert.ok(down)
  const firstAck=tracks[0].frames.find(f=>f.time>=down.time&&f.ack>=down.seq);assert.ok(firstAck)
  await a.page.keyboard.up('d');const releasePacket=()=>tracks[0].sent.slice(cursor).find(p=>p.seq>down.seq&&Math.abs(p.x)+Math.abs(p.y)<.001);await a.wait(()=>!!releasePacket(),'actual release control packet',5000);const released=releasePacket();assert.ok(released)
  await a.wait((m,w)=>w.inputAck>=released.seq,'release authoritative ACK',5000);const releaseAck=tracks[0].frames.find(f=>f.time>=released.time&&f.ack>=released.seq);assert.ok(releaseAck)
  await a.page.waitForTimeout(300);const stopped=position(a.me);await a.page.waitForTimeout(350);assert.ok(distance(a.me,stopped)<.06,'no stuck key or command replay')
  await a.page.mouse.move(640,360);const since=a.world.t,fromA=tracks[0].frames.length,fromB=tracks[1].frames.length
  await a.page.keyboard.press('g')
  const actualNoise=()=>tracks[0].frames.slice(fromA).flatMap(f=>f.events.filter(e=>e.type==='noise'&&e.t>=since).map(e=>({frame:f.tick,cue:e})))[0]
  await a.wait(()=>!!actualNoise(),'actual discrete native noise cue',5000);const noise=actualNoise();assert.ok(noise.frame-noise.cue.t<=1,'accepted discrete action urgent same next step')
  await b.wait(()=>tracks[1].frames.slice(fromB).some(f=>f.events.some(e=>e.seq===noise.cue.seq)),'same actual authoritative event at peer',5000)
  const peerFrame=tracks[1].frames.slice(fromB).find(f=>f.events.some(e=>e.seq===noise.cue.seq));assert.ok(peerFrame.tick-noise.cue.t<=2,'peer receives the same actual event without replay')
  const eventIds=new Set(tracks[0].frames.slice(fromA).flatMap(f=>f.events.filter(e=>e.type==='noise'&&e.t>=since).map(e=>e.seq)));assert.deepEqual([...eventIds],[noise.cue.seq],'one discrete physical event, no replay')
  assert.ok(read().noise.end>noise.cue.t)
  // Ordinary existing compact resync, real transport not forced client state.
  const current=peers[0],last=current.track.frames.at(-1).tick;current.socket.send(JSON.stringify({type:'SnapshotRefresh'}))
  const deadline=performance.now()+5000;while(!current.track.frames.some(f=>f.tick>last&&f.full)){assert.ok(performance.now()<deadline,'exact resync full frame');await a.page.waitForTimeout(25)}
  assert.equal(tracks[0].resync+tracks[1].resync+peers.reduce((n,p)=>n+p.track.resync,0),0)
  await a.shot('actual-coalesce-native-control')
  console.log('ROTLINE_ACTUAL_WORLD_SEND_GATE '+JSON.stringify({actualPeers:17,modern:16,legacy:1,modernFrames:[af.length,bf.length],legacyFrames:lf.length,modernTickGap:[median(ag),median(bg)],legacyTickGap:median(lg),movement:distance(start,a.me),pressAckMs:firstAck.time-down.time,releaseAckMs:releaseAck.time-released.time,noiseSeq:noise.cue.seq,ownFeedbackTicks:noise.frame-noise.cue.t,peerFeedbackTicks:peerFrame.tick-noise.cue.t,oneEvent:true,resync:true,stopped:true}))
 }finally{
  await Promise.all(peers.map(async p=>{clearInterval(p.timer);if(p.socket.readyState===WebSocket.CLOSED)return;const closed=once(p.socket,'close');p.socket.close();await Promise.race([closed,new Promise(resolve=>setTimeout(resolve,1000))])}))
 }
})
