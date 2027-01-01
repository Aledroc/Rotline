import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {grant} from '../inventory/actors.ts'
import {loadWeapon} from '../inventory/loadout.ts'
import {initialize} from '../inventory/state.ts'
import {district,spawnHero,clear} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {playtest} from './playtest.mjs'
import {snapshotReader} from '../network/snapshots.ts'
import {eventLaneReader} from '../network/event-lane.ts'
import {splitFrame} from '../tests/pose-vector-micro.mjs'
const world=district('training',buildScene('training')),id=randomUUID(),other=randomUUID(),p=world.players[id]=spawnHero(world,'mechanic'),peer=world.players[other]=spawnHero(world,'medic',1)
Object.assign(p,{x:930,y:910,level:0});Object.assign(peer,{x:926,y:910,level:0});assert(clear(world,p)&&clear(world,peer))
world.mobs=[{x:934,y:910,level:0,hp:100,cool:0,stagger:world.t+200}]
initialize(world,'browser-projectile')
const gun=grant(world,id,'ranged_09');p.gunId=gun.id;grant(world,id,'ammo_06',1);assert.equal(loadWeapon(world,id),'')
const stats={lane:{ticks:new Map(),contacts:[],full:0,compact:0,refresh:0,connections:0,projectiles:0,invalid:0,afterRefreshFull:0,acks:[]},ordinary:{ticks:new Map(),full:0,compact:0,events:[]}}
function observe(page,kind){
 const s=stats[kind]
 page.on('websocket',socket=>{
  if(new URL(socket.url()).pathname!=='/play')return
  const reader=snapshotReader(),discrete=eventLaneReader();let started=false
  if(kind==='lane')s.connections++
  socket.on('framesent',({payload})=>{const packet=JSON.parse(payload.toString());if(kind==='lane'){if(packet.type==='SnapshotRefresh')s.refresh++;if(Number.isSafeInteger(packet.inputSeq))s.acks.push(packet)}})
  socket.on('framereceived',({payload})=>{
   const packet=JSON.parse(payload.toString())
   if(Object.hasOwn(packet,'eventBatches')){
    if(kind!=='lane')return assert.fail('ordinary client received lane packet')
    const batches=discrete.read(packet);if(!batches){s.invalid++;return}
    for(const batch of batches)for(const contact of batch.contacts)s.contacts.push({...contact,tick:batch.tick,batch:batch.seq,connection:s.connections})
    return
   }
   if(packet.snapshotV1!==1)return
   if((packet.eventLaneV1===1)!==(kind==='lane'))return assert.fail('incorrect negotiation')
   if(Array.isArray(packet.snapshotPatch))s.compact++;else{s.full++;if(kind==='lane'&&s.refresh)s.afterRefreshFull++}
   const state=reader.read(packet)
   if(!state?.players)return
   if(kind==='lane'){
    if(!started){started=true;discrete.start(state.t,state.events)}
    else if(state.events.length)s.invalid++
    if(state.projectiles?.some(q=>q.kind==='arrow'))s.projectiles++
   }else s.events.push(...state.events)
   s.ticks.set(state.t,splitFrame(state).common)
   while(s.ticks.size>300)s.ticks.delete(s.ticks.keys().next().value)
  })
 })
}
await playtest({world,port:5482,production:true},async({open})=>{
 const [a,b]=await Promise.all([open('event-lane',id,{enter:false,query:'&eventLane=1',beforeGoto:async page=>{
  observe(page,'lane')
  await page.addInitScript(()=>{
   const Native=WebSocket
   globalThis.dropNextState=false;globalThis.droppedTick=0;globalThis.audioProof=[]
   window.WebSocket=class extends Native{
    constructor(url,...args){
     super(url,...args)
     if(new URL(String(url),location.href).pathname!=='/play')return
     globalThis.eventSocket=this
     this.addEventListener('message',event=>{
      if(!globalThis.dropNextState||typeof event.data!=='string')return
      try{const p=JSON.parse(event.data);if(p.eventLaneV1===1&&Array.isArray(p.snapshotPatch)){globalThis.dropNextState=false;globalThis.droppedTick=p.snapshotTick;event.stopImmediatePropagation()}}catch{}
     })
    }
   }
   const start=AudioBufferSourceNode.prototype.start
   AudioBufferSourceNode.prototype.start=function(...args){
    const duration=this.buffer?.duration??0
    if(Math.abs(duration-.412)<.002||Math.abs(duration-.302)<.002){
     const analyser=this.context.createAnalyser(),record={duration,rms:0};analyser.fftSize=256;this.connect(analyser);globalThis.audioProof.push(record)
     const data=new Float32Array(analyser.fftSize),timer=setInterval(()=>{analyser.getFloatTimeDomainData(data);record.rms=Math.max(record.rms,Math.sqrt(data.reduce((s,n)=>s+n*n,0)/data.length))},7)
     this.addEventListener('ended',()=>{clearInterval(timer);analyser.disconnect()},{once:true})
    }
    return start.apply(this,args)
   }
  })
 }}),open('event-ordinary',other,{enter:false,beforeGoto:page=>observe(page,'ordinary')})])
 await Promise.all([a.enter(),b.enter()])
 await a.page.bringToFront();await a.wait((_,w)=>w.players[other]?.online,'actual ordinary peer online')
 const target=a.world.mobs[0],player=a.me,k=21,dx=target.x-player.x,dy=target.y-player.y
 await a.page.mouse.click(640+k*(dx+dy),360+k*(dx-dy)/2-k*1.15)
 await a.wait((p,w)=>w.mobs[0]?.hp===64&&p.ammo===0,'actual arrow hit and ammunition spent')
 await a.wait(()=>stats.lane.contacts.some(c=>c.cue.type==='shot'),'actual separate first shot cue')
 const shot=stats.lane.contacts.find(c=>c.cue.type==='shot');assert.equal(shot.prepared.kind,'shot');assert(!Object.hasOwn(shot.cue,'emitter'))
 assert(stats.lane.projectiles>0,'every visible arrow still uses normal authoritative snapshot')
 await b.wait(()=>stats.ordinary.events.some(e=>e.seq===shot.cue.seq),'ordinary peer hears same authoritative shot')
 await a.page.waitForFunction(()=>globalThis.audioProof.some(q=>Math.abs(q.duration-.412)<.002&&q.rms>0),undefined,{timeout:3500})
 await a.shot('actual-event-lane-projectile-shot')
 await a.page.evaluate(()=>{globalThis.dropNextState=true})
 await a.page.waitForFunction(()=>globalThis.droppedTick>0)
 await a.wait(()=>stats.lane.refresh>0&&stats.lane.afterRefreshFull>0,'actual automatic state refresh leaves cue lane intact')
 const old={x:a.me.x,y:a.me.y},beforeSeq=stats.lane.acks.at(-1)?.inputSeq??0
 await a.page.keyboard.down('a');await a.wait(p=>Math.hypot(p.x-old.x,p.y-old.y)>.15,'actual movement after state refresh');await a.page.keyboard.up('a')
 await a.wait((_,w)=>stats.lane.acks.some(q=>q.inputSeq>beforeSeq&&q.x===0&&q.y===0&&w.inputAck>=q.inputSeq),'new actual release ACK')
 await a.page.waitForTimeout(300)
 const parked={x:a.me.x,y:a.me.y};await a.page.waitForTimeout(200);assert.equal(a.me.x,parked.x);assert.equal(a.me.y,parked.y)
 await a.page.keyboard.press('i');await a.page.locator('#kit .holdings').waitFor();await a.page.mouse.move(640,560);assert(await a.page.locator('#kit').isVisible())
 const hp=a.me.hp;await a.wait(()=>stats.lane.contacts.some(c=>c.attacked&&c.cue.type==='hurt')&&a.me.hp<hp,'actual infected strike and reliable own hurt',20000)
 await a.page.locator('#kit').waitFor({state:'hidden'})
 const hurt=stats.lane.contacts.find(c=>c.attacked&&c.cue.type==='hurt');assert(!Object.hasOwn(hurt.cue,'emitter'))
 await a.shot('actual-event-lane-hurt-closes-inventory')
 const pairs=[...stats.lane.ticks.keys()].filter(t=>stats.ordinary.ticks.has(t));assert(pairs.length>=5)
 for(const t of pairs)assert.deepEqual(stats.lane.ticks.get(t),stats.ordinary.ticks.get(t),'exact real same-tick public roster')
 const before=stats.lane.connections,oldFull=stats.lane.full
 await a.page.evaluate(()=>globalThis.eventSocket.close(4000,'QA transport interruption'))
 await a.wait(()=>stats.lane.connections>before&&stats.lane.full>oldFull,'automatic same-profile native reconnect',15000)
 const seqs=stats.lane.contacts.map(c=>c.cue.seq);assert.equal(new Set(seqs).size,seqs.length,'no separate cue replay')
 assert.equal(stats.lane.invalid,0)
 console.log('ROTLINE_ACTUAL_EVENT_LANE '+JSON.stringify({pairs:pairs.length,shot:shot.cue.seq,projectiles:stats.lane.projectiles,hurt:hurt.cue.seq,hpBefore:hp,hpAfter:a.me.hp,actualAudio:await a.page.evaluate(()=>globalThis.audioProof),refresh:stats.lane.refresh,refreshFull:stats.lane.afterRefreshFull,connections:stats.lane.connections,contacts:seqs.length,ordinaryEvents:stats.ordinary.events.length,invalid:stats.lane.invalid}))
})
