import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {continuousMotionFixture} from '../tests/continuous-motion-fixture.ts'
import {distance} from '../worldgen/spatial.ts'
import {traversable} from '../worldgen/scene.ts'
import {playtest} from './playtest.mjs'
const ids=[randomUUID(),randomUUID()],{world,scene,fixture}=continuousMotionFixture(ids)
const key=fixture.direction.key,back=fixture.direction.back
const p95=a=>a.length?a.slice().sort((x,y)=>x-y)[Math.ceil(a.length*.95)-1]:0
await playtest({world,port:5483,production:true},async({open})=>{
 const wire=[],a=await open('continuous-local',ids[0],{beforeGoto:async page=>{
  page.on('websocket',socket=>{if(new URL(socket.url()).pathname!=='/play')return;socket.on('framesent',({payload})=>{const p=JSON.parse(payload.toString());if(Number.isSafeInteger(p.inputSeq))wire.push(p)})})
  await page.addInitScript(()=>{
   const Native=WebSocket,send=Native.prototype.send
   let hold=false,replaying=false,pending=[],nextDue=0,serial=0
   globalThis.motionStall=()=>{hold=true;pending=[];return performance.now()}
   globalThis.motionResume=()=>{hold=false;replaying=true;const ws=globalThis.motionSocket;const messages=pending;pending=[];for(const data of messages)ws.dispatchEvent(new MessageEvent('message',{data}));replaying=false;return messages.length}
   window.WebSocket=class extends Native{
    constructor(url,...args){super(url,...args);if(new URL(String(url),location.href).pathname!=='/play')return
     globalThis.motionSocket=this;nextDue=0;pending=[];hold=false
     this.addEventListener('message',e=>{if(hold&&!replaying){pending.push(e.data);if(pending.length>64)throw Error('test stall exceeded packet bound');e.stopImmediatePropagation()}})
    }
   }
   Native.prototype.send=function(data){
    let frame;try{frame=typeof data==='string'?JSON.parse(data):null}catch{}
    if(frame&&Number.isSafeInteger(frame.inputSeq)&&!frame.key){
     const ws=this,delay=[150,120,190,145][serial++%4],now=performance.now(),due=Math.max(now+delay,nextDue+1);nextDue=due
     setTimeout(()=>{if(ws.readyState===1)send.call(ws,data)},Math.max(0,due-now));return
    }
    return send.call(this,data)
   }
  })
 }}),peer=await open('old-grant-peer',ids[1],{query:'&prediction=grant'})
 const page=a.page,kb=page.keyboard
 await page.bringToFront()
 await a.wait((p,w)=>Number.isSafeInteger(w.inputAck)&&w.players[ids[1]].online,'actual initial input ACK and peer')
 assert.equal(a.world.region,world.region,'actual native mapped test region')
 assert.equal(peer.world.region,world.region,'peer remains in actual mapped region')
 assert.equal(a.world.geo?.source,world.geo?.source,'actual mapped source identity')
 await page.waitForFunction(()=>performance.getEntriesByName('rotline.localPose').length>0)
 assert.equal(a.world.motionGrant,undefined,'new client does not ask for per-tick server grant')
 assert.equal(peer.world.motionGrant,undefined,'old narrow grant was unavailable in this actual mapped interior')
 await page.keyboard.press('i');await page.locator('#kit .holdings').waitFor();await page.mouse.move(640,560)
 const before={...a.me},start=await page.evaluate(()=>{performance.clearMarks('rotline.localPose');performance.clearMarks('rotline.predicted');performance.clearMeasures('rotline.draw');return globalThis.motionStall()})
 await kb.down(key);await page.waitForTimeout(510)
 const marks=await page.evaluate(start=>performance.getEntriesByName('rotline.localPose').filter(e=>e.startTime>=start).map(e=>({time:e.startTime,...e.detail})),start)
 assert(marks.length>=5,'local actual Canvas continues to paint while packets are withheld')
 const stallDrawCosts=await page.evaluate(start=>performance.getEntriesByName('rotline.draw').filter(e=>e.startTime>=start).map(e=>e.duration),start)
 const first=marks[0],last=marks.at(-1),travel=Math.hypot(last.x-first.x,last.y-first.y)
 assert.equal(new Set(marks.map(m=>m.tick)).size,1,'application received no new state during the local stall')
 assert(travel>1.0&&travel<=2.7,'actual displayed character/camera moves without incoming state')
 assert(marks.filter(m=>m.motion.pace>.3).length>=4&&new Set(marks.map(m=>Math.round(m.motion.step*100))).size>3,'local native gait advances with actual legal displacement')
 assert(marks.every(m=>Math.hypot(m.x-m.authoritativeX,m.y-m.authoritativeY)<=2.7001),'bounded visual lead')
 assert(a.world.t>last.tick,'real server continued independently during marked test-only receive stall')
 await a.shot('actual-client-local-stall-inventory')
 await kb.up(key)
 const releasedAt=await page.evaluate(()=>performance.now());await page.waitForTimeout(105)
 const stopMarks=await page.evaluate(start=>performance.getEntriesByName('rotline.localPose').filter(e=>e.startTime>=start).map(e=>e.detail),releasedAt)
 assert(stopMarks.length&&stopMarks.at(-1).motion.pace===0,'release stops local gait immediately without a server response')
 const visualStopped=stopMarks.at(-1),replayed=await page.evaluate(()=>globalThis.motionResume());assert(replayed>=3,'actual ordered wire states were delayed, not fabricated')
 await a.wait((_,w)=>{const minimal=wire.find(p=>p.x===0&&p.y===0&&p.inputSeq>last.seq);return minimal&&w.inputAck>=minimal.inputSeq},'server consumes actual release after jitter')
 const authStop={x:a.me.x,y:a.me.y,t:a.world.t}
 await a.wait((p,w)=>w.t>=authStop.t+6&&distance(p,authStop)<.15,'authoritative actual stop after release')
 await page.waitForFunction(()=>{const e=performance.getEntriesByName('rotline.localPose').at(-1)?.detail;return !!e&&e.motion.pace===0&&Math.hypot(e.x-e.authoritativeX,e.y-e.authoritativeY)<.18},undefined,{timeout:3500})
 const reunited=await page.evaluate(()=>performance.getEntriesByName('rotline.localPose').at(-1).detail)
 await a.shot('actual-client-reconciled')
 // Follow same original real floor into its actual physical obstruction.
 await kb.down(key)
 try{
  await a.wait(p=>distance(p,fixture.wall)<.55,'real native route reaches blocking wall',12000)
  const n=a.world.t;await a.wait((_,w)=>w.t>=n+12,'actual continued held movement at wall')
  const p={...a.me},t=a.world.t;await a.wait((_,w)=>w.t>=t+8,'second native stop window')
  assert(distance(a.me,p)<.05,'server physical wall cannot be bypassed')
  await page.waitForFunction(()=>performance.getEntriesByName('rotline.localPose').at(-1)?.detail.motion.pace===0,undefined,{timeout:2500})
  const blocked=await page.evaluate(()=>performance.getEntriesByName('rotline.localPose').at(-1).detail)
  assert(distance(blocked,{x:blocked.authoritativeX,y:blocked.authoritativeY})<.12,'local gait and position stop against the same actual wall')
  await a.shot('actual-client-real-wall')
 }finally{await kb.up(key)}
 // Actual already-supported crouch and healthy sprint, same real same-floor path back.
 await page.mouse.move(640,560)
 const modeStart=await page.evaluate(()=>performance.now())
 await kb.down('c');await kb.down(back);await page.waitForTimeout(300);await kb.up(back);await kb.up('c')
 const crouch=await page.evaluate(t=>performance.getEntriesByName('rotline.localPose').filter(e=>e.startTime>=t).map(e=>e.detail.motion),modeStart)
 assert(crouch.some(m=>m.crouch>.1&&m.pace>.3&&m.pace<2.2),'actual local crouch gait uses slower real movement')
 const runStart=await page.evaluate(()=>performance.now())
 await kb.down('Shift');await kb.down(back);await page.waitForTimeout(230);await kb.up(back);await kb.up('Shift')
 const sprint=await page.evaluate(t=>performance.getEntriesByName('rotline.localPose').filter(e=>e.startTime>=t).map(e=>e.detail.motion),runStart)
 assert(sprint.some(m=>m.pace>3.7),'actual healthy local sprint gait')
 await page.waitForTimeout(350)
 // Focus loss and a real native reconnect must not replay old held input.
 await kb.down(back);await page.waitForTimeout(110);await page.evaluate(()=>window.dispatchEvent(new Event('blur')));await kb.up(back)
 await page.waitForTimeout(350);const focusedStop={x:a.me.x,y:a.me.y,t:a.world.t}
 await a.wait((_,w)=>w.t>=focusedStop.t+8,'actual focus release reaches server')
 assert(distance(a.me,focusedStop)<.12)
 const old={x:a.me.x,y:a.me.y},frames=a.frames;await page.reload();await page.locator('#enter').waitFor();await a.enter();await a.wait(()=>a.frames>frames,'actual same-profile reconnect')
 await page.waitForTimeout(350);assert(distance(a.me,old)<.15,'no held replay on new session')
 const intervals=marks.slice(1).map((m,i)=>m.time-marks[i].time)
 const drawCosts=await page.evaluate(()=>performance.getEntriesByName('rotline.draw').map(m=>m.duration))
 // Last page reload resets marks; held-stall intervals are measured from the
 // captured actual pre-reload poses; post-reconnect draw cost reported separately.
 console.log('ROTLINE_ACTUAL_CONTINUOUS_MOTION '+JSON.stringify({region:world.region,plan:fixture.plan,stallVisualTravel:travel,stallFrames:marks.length,stallFrameIntervalP95:p95(intervals),stallDrawP95:p95(stallDrawCosts),stalledAuthorityTick:first.tick,actualServerTick:a.world.t,releasePace:visualStopped.motion.pace,reconciledError:Math.hypot(reunited.x-reunited.authoritativeX,reunited.y-reunited.authoritativeY),queuedActualPackets:replayed,crouchMax:Math.max(...crouch.map(m=>m.crouch)),sprintMax:Math.max(...sprint.map(m=>m.pace)),nativeDrawP95AfterReconnect:p95(drawCosts),realWall:fixture.wall,oldGrantUnavailable:true}))
})
