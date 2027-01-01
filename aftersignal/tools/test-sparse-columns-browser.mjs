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
import {columnSnapshotReader} from '../network/column-snapshots.ts'
import {splitFrame} from '../tests/pose-vector-micro.mjs'
const inputDelay=Number(process.env.ROTLINE_PLAYTEST_LATENCY??120)
assert.ok(Number.isInteger(inputDelay)&&inputDelay>=0&&inputDelay<=500,'test-only input delay')
const scene=buildScene('training'),world=district('training',scene)
const id=randomUUID(),other=randomUUID(),oldId=randomUUID(),poseId=randomUUID(),p=world.players[id]=spawnHero(world,'medic',0)
readyActor(world,id)
Object.assign(p,{online:true,hp:100,water:100,food:100,energy:100,level:0})
p.motion.crouch=0
const tiles=streamState(),input={x:0,y:0,run:false,slow:false,tiles}
let found=false
search:for(let y=962;y<=982;y++)for(let x=998;x<=1028;x++){
 Object.assign(p,{x,y})
 tiles.ready=new Set(cells(around(p,4)));tiles.warm=new Set(tiles.ready);tiles.serial=1
 if(localMotionGrant(world,id,input,1,new Set())){
  // The actual nearby peer is used for the old grant compatibility witness.
  // Check its exact exterior clearance too, without changing production.
  Object.assign(p,{x:x+.85,y:y+.25})
  tiles.ready=new Set(cells(around(p,4)));tiles.warm=new Set(tiles.ready)
  const peerEligible=!!localMotionGrant(world,id,input,1,new Set())
  Object.assign(p,{x,y});tiles.ready=new Set(cells(around(p,4)));tiles.warm=new Set(tiles.ready)
  if(peerEligible){found=true;break search}
 }
}
assert.ok(found,'fixture requires genuinely eligible outdoor ground')
const b=world.players[other]=spawnHero(world,'medic',0)
Object.assign(b,{x:p.x+.85,y:p.y+.25,level:0});b.water=73;b.food=64;b.energy=81;b.alertness=57
if(process.env.ROTLINE_UTF8_FRAME==='1')b.profile={...b.profile,name:'Ёлка',call:'Север'}
readyActor(world,other)
const old=world.players[oldId]=spawnHero(world,'medic',0);Object.assign(old,{x:p.x-2,y:p.y+2,level:0});readyActor(world,oldId)
const pose=world.players[poseId]=spawnHero(world,'medic',0);Object.assign(pose,{x:p.x+2,y:p.y+2,level:0});readyActor(world,poseId)
world.mobs=[]
await playtest({world,port:5268},async({open})=>{
 const sent=[],observed={}
 const watch=(page,kind)=>{
  const data=observed[kind]={ticks:new Map(),full:0,compact:0,vector:0,refresh:0,afterRefreshFull:0,sockets:0,unexpected:0}
  page.on('websocket',socket=>{
   const url=new URL(socket.url());if(url.pathname!=='/play')return
   data.sockets++
   const read=kind==='columns'?columnSnapshotReader():kind==='pose'?poseSnapshotReader():snapshotReader()
   socket.on('framesent',({payload})=>{const frame=JSON.parse(payload.toString());if(frame.type==='SnapshotRefresh')data.refresh++;if(kind==='columns'&&Number.isSafeInteger(frame.inputSeq)&&!frame.key)sent.push(frame)})
   socket.on('framereceived',({payload})=>{
    const packet=JSON.parse(payload.toString())
    if(packet.snapshotV1===1){
     if(kind==='full'||(kind==='pose')!==(packet.poseV1===1)||(kind==='columns')!==(packet.columnsV1===1))data.unexpected++
     if(Array.isArray(packet.snapshotPatch))data.compact++;else{data.full++;if(data.refresh)data.afterRefreshFull++}
     if(packet.poseV1===1||packet.columnsV1===1)data.vector++;if(packet.columnsV1===1&&Array.isArray(packet.columnDelta))data.sparse=(data.sparse??0)+1
    }else if(packet.players){data.full++;if(kind!=='full')data.unexpected++}
    else return
    if(process.env.ROTLINE_UTF8_FRAME==='1')assert.equal(typeof payload,'string','actual native text frame, never binary')
    const frame=read.read(packet)
    if(!frame?.players)return
    data.ticks.set(frame.t,splitFrame(frame).common)
    while(data.ticks.size>96)data.ticks.delete(data.ticks.keys().next().value)
   })
  })
 }
 const a=await open('column-prediction',id,{query:'&columns=1',beforeGoto:async page=>{
  watch(page,'columns')
  await page.addInitScript(delay=>{
   const Native=WebSocket,send=Native.prototype.send
   // Test-only, on the real browser transport: omit precisely one native
   // column delta after user requests the scenario. The following delta
   // must make the real client request SnapshotRefresh. The server and
   // Playwright wire observer still see every actually transmitted frame.
   window.dropNextColumn=false;window.droppedColumnTick=0
   window.WebSocket=class extends Native{
    constructor(url,...args){
     super(url,...args)
     this.addEventListener('message',event=>{
      if(!window.dropNextColumn||typeof event.data!=='string')return
      try{
       const p=JSON.parse(event.data)
       if(p.columnsV1===1&&Array.isArray(p.snapshotPatch)){window.dropNextColumn=false;window.droppedColumnTick=p.snapshotTick;event.stopImmediatePropagation()}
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
 const legacy=await open('ordinary-compact',other,{query:'&prediction=grant',beforeGoto:page=>watch(page,'ordinary')})
 const full=await open('legacy-full',oldId,{query:'&prediction=0',beforeGoto:async page=>{
  watch(page,'full')
  await page.addInitScript(()=>{
   const Native=WebSocket
   window.WebSocket=class extends Native{
    constructor(url,...args){const target=new URL(String(url),location.href);if(target.pathname==='/play'){target.searchParams.delete('snapshot');target.searchParams.delete('pose');target.searchParams.delete('columns')}super(target.toString(),...args)}
   }
  })
 }})
 const acceptedPose=await open('accepted-pose',poseId,{query:'&pose=1&prediction=0',beforeGoto:page=>watch(page,'pose')})
 await a.wait((me,w)=>Object.values(w.players).filter(p=>p.online).length===4,'mixed actual native roster')
 await full.wait((me,w)=>Object.values(w.players).filter(p=>p.online).length===4,'legacy actual native roster')
 const page=a.page
 // Positive native old-grant witness stays separate from the current
 // ordinary client-side movement. All four transports retain TEXT and
 // peer-specific suffixes; neither non-grant peer receives the grant.
 await legacy.page.bringToFront()
 await legacy.page.keyboard.press('d')
 await legacy.wait((_,w)=>w.motionGrant&&w.motionGrant.control.x===0&&w.motionGrant.control.y===0,'actual old compatibility peer has private grant')
 assert.equal(a.world.motionGrant,undefined);assert.equal(full.world.motionGrant,undefined);assert.equal(acceptedPose.world.motionGrant,undefined)
 const privateGrant=legacy.world.motionGrant
 await page.bringToFront()
 await a.wait((_,w)=>Number.isSafeInteger(w.inputAck),'current native initial ACK')
 await page.waitForFunction(()=>performance.getEntriesByName('rotline.localPose').length>0)
 await page.keyboard.press('i');await page.locator('#kit .holdings').waitFor();await page.mouse.move(640,560)
 const initial={x:a.me.x,y:a.me.y,ack:a.world.inputAck}
 assert.equal(a.world.motionGrant,undefined,'current client does not request the old server grant')
 if(process.env.ROTLINE_UTF8_FRAME==='1'){
  assert.equal(a.world.players[other].profile.name,'Ёлка','real Unicode peer name survives UTF-8 materialization')
  assert.equal(full.world.players[other].profile.call,'Север')
 }
 await page.evaluate(()=>{performance.clearMarks('rotline.predicted');performance.clearMarks('rotline.localPose')})
 await page.keyboard.down('d')
 // Current independent prediction, actual rendered pose/gait and seq above
 // the authoritative ACK. No exact old-server grant anchor requirement.
 await page.waitForFunction(()=>performance.getEntriesByName('rotline.localPose').some(({detail:d})=>d.seq>d.ack&&d.motion.pace>.3&&Math.hypot(d.x-d.authoritativeX,d.y-d.authoritativeY)>.01),undefined,{timeout:3500})
 const evidence=await page.evaluate(()=>performance.getEntriesByName('rotline.localPose').map(e=>e.detail).find(d=>d.seq>d.ack&&d.motion.pace>.3&&Math.hypot(d.x-d.authoritativeX,d.y-d.authoritativeY)>.01))
 await a.wait(me=>Math.hypot(me.x-initial.x,me.y-initial.y)>.03,'authoritative movement follows delayed control')
 const marker=sent.at(-1)?.inputSeq??0
 await page.keyboard.up('d')
 await a.wait((me,w)=>{
  const released=sent.find(v=>v.inputSeq>marker&&v.x===0&&v.y===0)
  return released&&w.inputAck>=released.inputSeq
 },'authoritative ACK of actual delayed release packet')
 await page.waitForFunction(()=>{const e=performance.getEntriesByName('rotline.localPose').at(-1)?.detail;return e&&e.motion.pace===0&&Math.hypot(e.x-e.authoritativeX,e.y-e.authoritativeY)<.18},undefined,{timeout:3500})
 const frozen={x:a.me.x,y:a.me.y}
 await page.waitForTimeout(450)
 assert.equal(a.me.x,frozen.x);assert.equal(a.me.y,frozen.y)
 await page.evaluate(()=>window.dispatchEvent(new Event('blur')))
 assert.ok(await page.locator('#kit .holdings').isVisible());await a.shot('prediction-outdoor-pinned-inventory')
 const compare=()=>{
  const keys=[...observed.columns.ticks.keys()].filter(t=>observed.ordinary.ticks.has(t)&&observed.full.ticks.has(t)&&observed.pose.ticks.has(t))
  assert.ok(keys.length>=4,'actual shared tick witnesses from all four transports')
  for(const t of keys){assert.deepEqual(observed.columns.ticks.get(t),observed.ordinary.ticks.get(t),'exact real same tick normal compact');assert.deepEqual(observed.columns.ticks.get(t),observed.full.ticks.get(t),'exact real same tick legacy full');assert.deepEqual(observed.columns.ticks.get(t),observed.pose.ticks.get(t),'exact same tick accepted x/y pose')}
  return keys.length
 }
 const pairs=compare(),refresh=observed.columns.refresh,fullAfter=observed.columns.afterRefreshFull
 const ordinaryBefore=observed.ordinary.compact,legacyBefore=observed.full.full
 await page.evaluate(()=>{window.dropNextColumn=true})
 await page.waitForFunction(()=>window.droppedColumnTick>0)
 const dropped=await page.evaluate(()=>window.droppedColumnTick)
 await a.wait(()=>observed.columns.refresh>refresh&&observed.columns.afterRefreshFull>fullAfter,'actual browser missing delta refresh and native full')
 assert.ok(observed.ordinary.compact>ordinaryBefore&&observed.full.full>legacyBefore,'ordinary/legacy traffic continues')
 // Real native input after the actual automatic resync, without old replay.
 const before={x:a.me.x,y:a.me.y};await page.keyboard.down('d')
 await a.wait(me=>Math.hypot(me.x-before.x,me.y-before.y)>.10,'native movement after automatic refresh')
 const postMarker=sent.at(-1)?.inputSeq??0
 await page.keyboard.up('d')
 await a.wait((_,w)=>{const released=sent.find(v=>v.inputSeq>postMarker&&v.x===0&&v.y===0);return released&&w.inputAck>=released.inputSeq},'native post-refresh release')
 await page.waitForFunction(()=>performance.getEntriesByName('rotline.localPose').at(-1)?.detail.motion.pace===0,undefined,{timeout:2500})
 await a.shot('sparse-columns-resync-complete')
 // Same genuine profile reconnects through the normal menu, new fresh
 // negotiated full baseline (not a saved compact history or teleport).
 const sockets=observed.columns.sockets,fullBefore=observed.columns.full
 await page.reload();await page.locator('#enter').waitFor();await a.enter()
 await a.wait(()=>observed.columns.sockets>sockets&&observed.columns.full>fullBefore,'new native column full on reconnect')
 const afterPairs=compare()
 assert.ok(observed.columns.vector>10&&observed.columns.compact>5&&observed.columns.sparse>5&&observed.pose.vector>10&&observed.ordinary.compact>5&&observed.full.full>10)
 assert.equal(observed.columns.unexpected+observed.pose.unexpected+observed.ordinary.unexpected+observed.full.unexpected,0)
 // The actual selected peer's nontrivial survival readings remain available
 // through the existing health screen, not an invented presentation default.
 const near=()=>Math.hypot(a.me.x-legacy.me.x,a.me.y-legacy.me.y)
 if(near()>1.25){
  await page.keyboard.down('a');try{await a.wait(()=>near()<=1.2,'return toward actual nearby peer')}finally{await page.keyboard.up('a')}
  await a.wait(()=>near()<=1.4,'actual reachable selected patient')
 }
 await page.bringToFront()
 await page.locator('[data-field-panel="health"]').click()
 await page.locator('#health[open]').waitFor()
 await page.locator('[data-patient="'+other+'"]').click()
 await page.locator('[data-patient="'+other+'"][aria-pressed="true"]').waitFor()
 await page.locator('#healthStats').click()
 const reading=page.locator('[data-reading="Вода"] [role="meter"]')
 await reading.waitFor()
 const actualWater=Math.ceil(a.world.players[other].water),displayed=Number(await reading.getAttribute('aria-valuenow'))
 assert.equal(displayed,actualWater);assert(displayed<90&&displayed>50)
 await a.shot('sparse-columns-actual-remote-health')
 console.log('ROTLINE_ACTUAL_SPARSE_COLUMNS_BROWSER '+JSON.stringify({inputDelay,evidence,privateGrant,modernIndependent:true,pairs,afterPairs,dropped,selectedRemoteWater:displayed,columns:{full:observed.columns.full,compact:observed.columns.compact,sparse:observed.columns.sparse,refresh:observed.columns.refresh,connections:observed.columns.sockets},pose:{full:observed.pose.full,compact:observed.pose.compact},ordinary:{full:observed.ordinary.full,compact:observed.ordinary.compact},legacyFull:observed.full.full}))
})
