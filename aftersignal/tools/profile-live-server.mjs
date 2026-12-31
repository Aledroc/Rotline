import assert from 'node:assert/strict'
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {setTimeout as delay} from 'node:timers/promises'
import {randomUUID} from 'node:crypto'
import {buildScene} from '../worldgen/loader.ts'
import {clear,district,spawnHero} from '../sim.ts'
import {followStock,populate} from '../infected/origin.ts'
import {chooseForm} from '../infected/forms.ts'
import {readyActor} from '../inventory/state.ts'

/** Actual 20 Hz server, four WebSocket clients, ordinary durable checkpoints.
 * The current game only implements one vehicle; this is NOT GDD-21 acceptance. */
const root=mkdtempSync(join(tmpdir(),'rotline-profile-'))
const ids=Array.from({length:4},()=>randomUUID())
const base=join(root,'world.json'),port=5204,key='training'
const scene=buildScene(key),centre={x:1013.7,y:971,level:0}
async function run(stress){
 const w=district(key,scene)
 w.store.seed='rotline-quality-profile-v1'
 for(const [i,id] of ids.entries()){
  const p=w.players[id]=spawnHero(w,i%2?'medic':'mechanic',i)
  Object.assign(p,{x:centre.x+i*.15,y:centre.y,level:0})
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
 const server=spawn(process.execPath,['server.ts'],{env:{...process.env,SIM_ONLY:'1',FAST_TEST:'',ROTLINE_PROFILE:'1',PORT:String(port),SAVE:base},stdio:['ignore','pipe','inherit']})
 const sockets=[],profiles=[],traffic=ids.map(()=>({frames:0,bytes:0,first:0,last:0,maxMobs:0}))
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
  await Promise.race([ready,delay(15000).then(()=>{throw Error('server startup timeout')})])
  for(const [i,id] of ids.entries()){
   const ws=new WebSocket('ws://127.0.0.1:'+port+'/play?region=training&id='+id)
   sockets.push(ws)
   ws.addEventListener('message',ev=>{
    const packet=JSON.parse(ev.data)
    if(packet.tiles){ws.send(JSON.stringify({type:'MapReady',serial:packet.tiles.serial}));return}
    if(!packet.players)return
    const t=traffic[i]
    if(Object.values(packet.players).filter(p=>p.online).length!==4)return
    t.frames++;t.bytes+=Buffer.byteLength(ev.data)
    t.first||=performance.now();t.last=performance.now()
    t.maxMobs=Math.max(t.maxMobs,packet.mobs?.length??0)
   })
   await Promise.race([once(ws,'open'),delay(10000).then(()=>{throw Error('websocket connect timeout')})])
  }
  const deadline=Date.now()+60000
  while(profiles.filter(p=>p.activeClients===4).length<2&&Date.now()<deadline)await delay(100)
  const records=profiles.filter(p=>p.activeClients===4)
  assert.ok(records.length>=2,'two full four-player profile windows')
  assert.ok(traffic.every(t=>t.frames>50),'four received game frames')
  if(stress)assert.ok(traffic.every(t=>t.maxMobs>=100),'crowd reached every client')
  console.log('ROTLINE_LIVE_BASELINE '+JSON.stringify({stress,profiles:records,clients:traffic.map(t=>({...t,rawBytesPerSecond:Math.round(t.bytes/((t.last-t.first)/1000))})),gameplay:stress?'120 initial zombies, rain, two fire spots, one vehicle':'four idle profiles'}))
 }finally{
  for(const ws of sockets)ws.close()
  await delay(250)
  server.kill()
  if(server.exitCode===null)await once(server,'exit')
  rmSync(base+'.training.world.json',{force:true});rmSync(base+'.training.world.json.wal',{force:true})
 }
}
try{await run(false);await run(true)}finally{rmSync(root,{recursive:true,force:true})}
