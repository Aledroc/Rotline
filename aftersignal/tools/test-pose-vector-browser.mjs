import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {streamState} from '../worldgen/sync.ts'
import {cells,around} from '../worldgen/spatial.ts'
import {readyActor} from '../inventory/state.ts'
import {localMotionGrant} from '../network/local-motion-grant.ts'
import {playtest} from './playtest.mjs'
import {snapshotReader} from '../network/snapshots.ts'
import {poseSnapshotReader} from '../network/pose-snapshots.ts'
import {splitFrame} from '../tests/pose-vector-micro.mjs'
const inputDelay=Number(process.env.ROTLINE_PLAYTEST_LATENCY??120)
assert.ok(Number.isInteger(inputDelay)&&inputDelay>=0&&inputDelay<=500,'test-only input delay')
const scene=buildScene('training'),world=district('training',scene)
const id=randomUUID(),other=randomUUID(),oldId=randomUUID(),p=world.players[id]=spawnHero(world,'medic',0)
readyActor(world,id)
Object.assign(p,{online:true,hp:100,water:100,food:100,energy:100,level:0})
p.motion.crouch=0
const tiles=streamState(),input={x:0,y:0,run:false,slow:false,tiles}
let found=false
search:for(let y=962;y<=982;y++)for(let x=998;x<=1028;x++){
 Object.assign(p,{x,y})
 tiles.ready=new Set(cells(around(p,4)));tiles.warm=new Set(tiles.ready);tiles.serial=1
 if(localMotionGrant(world,id,input,1,new Set())){found=true;break search}
}
assert.ok(found,'fixture requires genuinely eligible outdoor ground')
const b=world.players[other]=spawnHero(world,'medic',0)
Object.assign(b,{x:p.x+2,y:p.y+2,level:0})
readyActor(world,other)
const old=world.players[oldId]=spawnHero(world,'medic',0);Object.assign(old,{x:p.x-2,y:p.y+2,level:0});readyActor(world,oldId)
world.mobs=[]
await playtest({world,port:5268},async({open})=>{
 const sent=[],observed={}
 const watch=(page,kind)=>{
  const data=observed[kind]={ticks:new Map(),full:0,compact:0,vector:0,refresh:0,afterRefreshFull:0,sockets:0,unexpected:0}
  page.on('websocket',socket=>{
   const url=new URL(socket.url());if(url.pathname!=='/play')return
   data.sockets++
   const read=kind==='pose'?poseSnapshotReader():snapshotReader()
   socket.on('framesent',({payload})=>{const frame=JSON.parse(payload.toString());if(frame.type==='SnapshotRefresh')data.refresh++;if(kind==='pose'&&Number.isSafeInteger(frame.inputSeq)&&!frame.key)sent.push(frame)})
   socket.on('framereceived',({payload})=>{
    const packet=JSON.parse(payload.toString())
    if(packet.snapshotV1===1){
     if(kind==='full'||(kind==='pose')!==(packet.poseV1===1))data.unexpected++
     if(Array.isArray(packet.snapshotPatch))data.compact++;else{data.full++;if(data.refresh)data.afterRefreshFull++}
     if(packet.poseV1===1)data.vector++
    }else if(packet.players){data.full++;if(kind!=='full')data.unexpected++}
    else return
    const frame=read.read(packet)
    if(!frame?.players)return
    data.ticks.set(frame.t,splitFrame(frame).common)
    while(data.ticks.size>96)data.ticks.delete(data.ticks.keys().next().value)
   })
  })
 }
 const a=await open('pose-prediction',id,{query:'&pose=1&prediction=grant',beforeGoto:async page=>{
  watch(page,'pose')
  await page.addInitScript(delay=>{
   const Native=WebSocket,send=Native.prototype.send
   // Test-only, on the real browser transport: omit precisely one native
   // vector delta after user requests the scenario. The following delta
   // must make the real client request SnapshotRefresh. The server and
   // Playwright wire observer still see every actually transmitted frame.
   window.dropNextPose=false;window.droppedPoseTick=0
   window.WebSocket=class extends Native{
    constructor(url,...args){
     super(url,...args)
     this.addEventListener('message',event=>{
      if(!window.dropNextPose||typeof event.data!=='string')return
      try{
       const p=JSON.parse(event.data)
       if(p.poseV1===1&&Array.isArray(p.snapshotPatch)){window.dropNextPose=false;window.droppedPoseTick=p.snapshotTick;event.stopImmediatePropagation()}
      }catch{}
     })
    }
   }
   Native.prototype.send=function(data){
    let frame
    try{frame=typeof data==='string'?JSON.parse(data):null}catch{}
    if(frame&&Number.isSafeInteger(frame.inputSeq)&&!frame.key){
     const ws=this
     setTimeout(()=>{if(ws.readyState===1)send.call(ws,data)},delay)
     return
    }
    return send.call(this,data)
   }
  },inputDelay)
 }})
 const legacy=await open('ordinary-compact',other,{query:'&prediction=0',beforeGoto:page=>watch(page,'ordinary')})
 const full=await open('legacy-full',oldId,{query:'&prediction=0',beforeGoto:async page=>{
  watch(page,'full')
  await page.addInitScript(()=>{
   const Native=WebSocket
   window.WebSocket=class extends Native{
    constructor(url,...args){const target=new URL(String(url),location.href);if(target.pathname==='/play'){target.searchParams.delete('snapshot');target.searchParams.delete('pose')}super(target.toString(),...args)}
   }
  })
 }})
 await a.wait((me,w)=>Object.values(w.players).filter(p=>p.online).length===3,'mixed actual native roster')
 await full.wait((me,w)=>Object.values(w.players).filter(p=>p.online).length===3,'legacy actual native roster')
 const page=a.page
 await page.bringToFront()
 // establish a neutral acknowledged command and a fresh private grant
 await page.keyboard.press('d')
 await a.wait((me,w)=>w.motionGrant&&w.motionGrant.control.x===0&&w.motionGrant.control.y===0,'neutral outdoor motion grant')
 await page.waitForTimeout(100)
 await page.keyboard.press('i');await page.locator('#kit .holdings').waitFor();await page.mouse.move(640,560)
 await a.wait((me,w)=>w.motionGrant&&w.motionGrant.control.x===0&&w.motionGrant.control.y===0,'grant with pinned windows')
 const initial={x:a.me.x,y:a.me.y,ack:a.world.inputAck}
 assert.equal(legacy.world.motionGrant,undefined)
 await page.evaluate(()=>performance.clearMarks('rotline.predicted'))
 await page.keyboard.down('d')
 // Evidence comes from the real rendered camera pose, not a server-side simulation.
 await page.waitForFunction(({x,y,ack})=>performance.getEntriesByName('rotline.predicted').some(({detail:d})=>d.authoritativeX===x&&d.authoritativeY===y&&d.seq>d.ack&&Math.hypot(d.x-x,d.y-y)>.001),initial,{timeout:3500})
 const evidence=await page.evaluate(({x,y,ack})=>performance.getEntriesByName('rotline.predicted').map(e=>e.detail).find(d=>d.authoritativeX===x&&d.authoritativeY===y&&d.seq>d.ack&&Math.hypot(d.x-x,d.y-y)>.001),initial)
 await a.wait(me=>Math.hypot(me.x-initial.x,me.y-initial.y)>.03,'authoritative movement follows delayed control')
 const marker=sent.at(-1)?.inputSeq??0
 await page.keyboard.up('d')
 await a.wait((me,w)=>{
  const released=sent.find(v=>v.inputSeq>marker&&v.x===0&&v.y===0)
  return released&&w.inputAck>=released.inputSeq&&w.motionGrant&&w.motionGrant.control.x===0&&w.motionGrant.control.y===0
 },'authoritative ACK of actual delayed release packet')
 const frozen={x:a.me.x,y:a.me.y}
 await page.waitForTimeout(450)
 assert.equal(a.me.x,frozen.x);assert.equal(a.me.y,frozen.y)
 await page.evaluate(()=>window.dispatchEvent(new Event('blur')))
 assert.ok(await page.locator('#kit .holdings').isVisible());await a.shot('prediction-outdoor-pinned-inventory')
 const compare=()=>{
  const keys=[...observed.pose.ticks.keys()].filter(t=>observed.ordinary.ticks.has(t)&&observed.full.ticks.has(t))
  assert.ok(keys.length>=4,'actual shared tick witnesses from all three transports')
  for(const t of keys){assert.deepEqual(observed.pose.ticks.get(t),observed.ordinary.ticks.get(t),'exact real same tick normal compact');assert.deepEqual(observed.pose.ticks.get(t),observed.full.ticks.get(t),'exact real same tick legacy full')}
  return keys.length
 }
 const pairs=compare(),refresh=observed.pose.refresh,fullAfter=observed.pose.afterRefreshFull
 const ordinaryBefore=observed.ordinary.compact,legacyBefore=observed.full.full
 await page.evaluate(()=>{window.dropNextPose=true})
 await page.waitForFunction(()=>window.droppedPoseTick>0)
 const dropped=await page.evaluate(()=>window.droppedPoseTick)
 await a.wait(()=>observed.pose.refresh>refresh&&observed.pose.afterRefreshFull>fullAfter,'actual browser missing delta refresh and native full')
 assert.ok(observed.ordinary.compact>ordinaryBefore&&observed.full.full>legacyBefore,'ordinary/legacy traffic continues')
 // Real native input after the actual automatic resync, without old replay.
 const before={x:a.me.x,y:a.me.y};await page.keyboard.down('d')
 await a.wait(me=>Math.hypot(me.x-before.x,me.y-before.y)>.10,'native movement after automatic refresh')
 await page.keyboard.up('d')
 await a.wait((me,w)=>w.motionGrant?.control.x===0&&w.motionGrant?.control.y===0,'native post-refresh release')
 await a.shot('pose-vector-resync-complete')
 // Same genuine profile reconnects through the normal menu, new fresh
 // negotiated full baseline (not a saved compact history or teleport).
 const sockets=observed.pose.sockets,fullBefore=observed.pose.full
 await page.reload();await page.locator('#enter').waitFor();await a.enter()
 await a.wait(()=>observed.pose.sockets>sockets&&observed.pose.full>fullBefore,'new native pose full on reconnect')
 const afterPairs=compare()
 assert.ok(observed.pose.vector>10&&observed.pose.compact>5&&observed.ordinary.compact>5&&observed.full.full>10)
 assert.equal(observed.pose.unexpected+observed.ordinary.unexpected+observed.full.unexpected,0)
 console.log('ROTLINE_ACTUAL_POSE_VECTOR_BROWSER '+JSON.stringify({inputDelay,evidence,pairs,afterPairs,dropped,pose:{full:observed.pose.full,compact:observed.pose.compact,refresh:observed.pose.refresh,connections:observed.pose.sockets},ordinary:{full:observed.ordinary.full,compact:observed.ordinary.compact},legacyFull:observed.full.full}))

})
