import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {dragMotionFixture} from '../tests/drag-motion-fixture.ts'
import {verify} from '../inventory/ledger.ts'
import {distance} from '../worldgen/spatial.ts'
import {playtest} from './playtest.mjs'
const ids=[randomUUID(),randomUUID(),randomUUID()],{world,fixture,body,root,contents}=dragMotionFixture(ids),key=fixture.direction.key,back=fixture.direction.back
const p95=a=>a.length?a.slice().sort((x,y)=>x-y)[Math.ceil(a.length*.95)-1]:0
const remains=w=>w.dead.find(b=>b.root===root.id)
const linked=(w)=>{const b=remains(w),p=w.players[ids[0]];return b?.carrier===ids[0]&&p.vital.drag===root.id&&distance(b,p)<1e-8}
await playtest({world,port:5488,production:true},async({open,read})=>{
 const wire=[],a=await open('drag-local-motion',ids[0],{beforeGoto:async page=>{
  page.on('websocket',socket=>{if(new URL(socket.url()).pathname!=='/play')return;socket.on('framesent',({payload})=>{const p=JSON.parse(payload.toString());if(Number.isSafeInteger(p.inputSeq))wire.push(p)})})
  await page.addInitScript(()=>{
   const Native=WebSocket,send=Native.prototype.send
   let hold=false,replaying=false,pending=[],nextDue=0,serial=0
   globalThis.dragStall=()=>{hold=true;pending=[];return performance.now()}
   globalThis.dragResume=()=>{hold=false;replaying=true;const ws=globalThis.dragSocket,messages=pending;pending=[];for(const data of messages)ws.dispatchEvent(new MessageEvent('message',{data}));replaying=false;return messages.length}
   window.WebSocket=class extends Native{
    constructor(url,...args){super(url,...args);if(new URL(String(url),location.href).pathname!=='/play')return
     globalThis.dragSocket=this;nextDue=0;pending=[];hold=false
     this.addEventListener('message',e=>{if(hold&&!replaying){pending.push(e.data);if(pending.length>64)throw Error('test stall exceeded packet bound');e.stopImmediatePropagation()}})
    }
   }
   Native.prototype.send=function(data){
    let frame;try{frame=typeof data==='string'?JSON.parse(data):null}catch{}
    if(frame&&Number.isSafeInteger(frame.inputSeq)&&!frame.key){
     const ws=this,delay=[150,120,190,145][serial++%4],now=performance.now(),due=Math.max(now+delay,nextDue+1);nextDue=due
     setTimeout(()=>{if(ws.readyState===1)send.call(ws,data)},Math.max(0,due-now));return
    }return send.call(this,data)
   }
  })
 }}),peer=await open('drag-motion-peer',ids[1],{query:'&prediction=grant'})
 const page=a.page,kb=page.keyboard,health=page.locator('#health')
 const checkRoot=(carried)=>{
  const saved=read(),b=remains(saved),r=saved.store.roots[root.id]
  assert(b&&b.record===body.record&&!!b.carrier===carried&&r.unavailable===carried)
  assert.deepEqual(r.contents,contents);assert(verify(saved.store))
 }
 async function pickUp(){
  await kb.press('h');await page.locator('#health[open] #bodyZone').waitFor()
  const button=page.locator('#health[open] [data-op="drag"]');await button.waitFor();assert(await button.isEnabled(),'actual physical drag action available')
  await button.click()
  await a.wait((p,w)=>!p.vital.job&&linked(w),'actual timed native dead-body action completed and attached')
  await peer.wait((_,w)=>linked(w),'peer sees same physical body attached to actual carrier')
  checkRoot(true)
  await kb.press('Escape');await health.waitFor({state:'hidden'})
  await page.mouse.move(640,560)
 }
 await page.bringToFront();await a.wait((_,w)=>Number.isSafeInteger(w.inputAck)&&w.players[ids[1]].online,'actual initial ACK and peer')
 assert.equal(a.world.region,world.region);assert(remains(a.world)?.record===body.record&&!a.me.vital.drag)
 await pickUp()
 for(let i=0;i<4;i++){await page.mouse.wheel(0,-100);await page.waitForTimeout(20)}
 await page.waitForTimeout(200)
 await page.evaluate(()=>{performance.clearMarks('rotline.localPose');performance.clearMarks('rotline.localDragPose')})
 await page.waitForFunction(()=>performance.getEntriesByName('rotline.localDragPose').length>0,undefined,{timeout:3500})
 await a.shot('actual-drag-attached')
 const expected=.7*(a.me.carry.massG>a.me.carry.comfortG?.85:1)
 const start=await page.evaluate(()=>{performance.clearMarks('rotline.localPose');performance.clearMarks('rotline.localDragPose');performance.clearMeasures('rotline.draw');return globalThis.dragStall()})
 await kb.down(key);await page.waitForTimeout(510)
 const {marks,bodyMarks,costs}=await page.evaluate(t=>({
  marks:performance.getEntriesByName('rotline.localPose').filter(e=>e.startTime>=t).map(e=>({time:e.startTime,...e.detail})),
  bodyMarks:performance.getEntriesByName('rotline.localDragPose').filter(e=>e.startTime>=t).map(e=>({time:e.startTime,...e.detail})),
  costs:performance.getEntriesByName('rotline.draw').filter(e=>e.startTime>=t).map(e=>e.duration)
 }),start)
 assert(marks.length>=5&&bodyMarks.length>=5,'actual carrier and linked prop both keep painting without incoming state')
 const first=marks[0],last=marks.at(-1),travel=distance(first,last)
 assert.equal(new Set(marks.map(m=>m.tick)).size,1)
 assert(travel>expected*.25&&travel<=expected*.65,'actual bounded local drag movement at native .7m/s base '+travel)
 assert(marks.some(m=>Math.abs(m.motion.pace-expected)<.09),'real local gait at drag speed')
 assert(bodyMarks.every(b=>b.root===root.id&&marks.some(m=>m.tick===b.tick&&distance(m,b)<1e-8)),'same physical body rendered at actual legal own visual carrier only')
 assert(bodyMarks.some(b=>!b.hidden&&distance(b,{x:b.authoritativeX,y:b.authoritativeY})>.1),'actual drawn own body advances before server state is received')
 assert(a.world.t>last.tick&&linked(a.world),'real server independently moves its linked body')
 const releasedAt=await page.evaluate(()=>performance.now());await kb.up(key)
 await page.waitForFunction(t=>performance.getEntriesByName('rotline.localPose').some(e=>e.startTime>=t&&e.detail.motion.pace===0),releasedAt,{timeout:350})
 const stop=await page.evaluate(t=>performance.getEntriesByName('rotline.localPose').filter(e=>e.startTime>=t).map(e=>e.detail).at(-1),releasedAt)
 assert(stop&&stop.motion.pace===0&&stop.tick===first.tick,'real immediate local release before resumed authority')
 const replayed=await page.evaluate(()=>globalThis.dragResume());assert(replayed>=3)
 await a.wait((_,w)=>{const release=wire.find(p=>p.x===0&&p.y===0&&p.inputSeq>last.seq);return release&&w.inputAck>=release.inputSeq},'actual authoritative release after jitter')
 const parked={...a.me},parkTick=a.world.t;await a.wait((p,w)=>w.t>=parkTick+8&&distance(p,parked)<.12&&linked(w),'actual drag stops with same linked position')
 await page.waitForFunction(()=>{const e=performance.getEntriesByName('rotline.localPose').at(-1)?.detail;return e&&e.motion.pace===0&&Math.hypot(e.x-e.authoritativeX,e.y-e.authoritativeY)<.18},undefined,{timeout:3500})
 const reunited=await page.evaluate(()=>performance.getEntriesByName('rotline.localPose').at(-1).detail)
 await kb.down(key)
 try{
  await page.waitForTimeout(250);await a.shot('actual-drag-native-motion')
  await a.wait(p=>distance(p,fixture.wall)<.10,'real drag route reaches exact drag-speed terminal solid wall',18000)
  const t=a.world.t;await a.wait((_,w)=>w.t>=t+14,'real held drag at obstruction')
  const blocked={...a.me},n=a.world.t;await a.wait((p,w)=>w.t>=n+12&&linked(w),'real second blocked motion window')
  assert(distance(a.me,blocked)<.035,'native wall cannot be bypassed with body '+JSON.stringify({blocked:{x:blocked.x,y:blocked.y},actual:{x:a.me.x,y:a.me.y},terminal:fixture.wall}))
  await page.waitForFunction(()=>{const e=performance.getEntriesByName('rotline.localPose').at(-1)?.detail;return e&&e.motion.pace===0&&Math.hypot(e.x-e.authoritativeX,e.y-e.authoritativeY)<.13},undefined,{timeout:3500})
 }finally{await kb.up(key)}
 await a.wait((_,w)=>linked(w),'same body at physical stop')
 await a.shot('actual-drag-real-wall')
 // Actual E leaves the body; not a crafted packet or local action. Both
 // peers must see the same physical remains and its unchanged inventory.
 await kb.press('e')
 await a.wait((p,w)=>!p.vital.drag&&!remains(w)?.carrier,'actual E releases body')
 await peer.wait((_,w)=>!w.players[ids[0]].vital.drag&&!remains(w)?.carrier,'peer sees real release')
 checkRoot(false);const dropped={...remains(a.world)}
 await page.evaluate(()=>performance.clearMarks('rotline.localDragPose'))
 const from={...a.me}
 await kb.down(back);try{await a.wait(p=>distance(p,from)>.4,'normal physical foot after release',4000)}finally{await kb.up(back)}
 await page.waitForTimeout(450)
 assert(distance(remains(a.world),dropped)<1e-8,'old remains stay on actual released ground')
 assert.equal(await page.evaluate(()=>performance.getEntriesByName('rotline.localDragPose').length),0,'never draw detached body at own predicted pose')
 await a.shot('actual-drag-released')
 // Native reattach, then reload while holding input. The existing server
 // disconnect releases the physical body; no stale carry or input may replay.
 assert(distance(a.me,dropped)<1.4,'actual reattach still in reach')
 await pickUp()
 await kb.down(back);await page.waitForTimeout(90)
 const frames=a.frames;await page.reload();await kb.up(back);await page.locator('#enter').waitFor();await a.enter();await a.wait((p,w)=>a.frames>frames&&!p.vital.drag&&!remains(w)?.carrier,'real same-profile reconnect releases body')
 await peer.wait((_,w)=>!w.players[ids[0]].vital.drag&&!remains(w)?.carrier,'peer sees actual disconnect release')
 const reconnect={...a.me};await page.waitForTimeout(350);assert(distance(a.me,reconnect)<.12,'no old held input replays')
 assert.equal(await page.evaluate(()=>performance.getEntriesByName('rotline.localDragPose').length),0)
 checkRoot(false)
 console.log('ROTLINE_ACTUAL_DRAG_CONTINUOUS '+JSON.stringify({region:world.region,plan:fixture.plan,rootId:root.id,record:body.record,contents:contents.length,expected,stallFrames:marks.length,bodyFrames:bodyMarks.length,stallTravel:travel,stallIntervalP95:p95(marks.slice(1).map((m,i)=>m.time-marks[i].time)),stallDrawP95:p95(costs),stalledTick:first.tick,releasePace:stop.motion.pace,reconciledError:Math.hypot(reunited.x-reunited.authoritativeX,reunited.y-reunited.authoritativeY),queued:replayed,actualSameRoot:true,actualWall:true,reconnectReleased:true}))
})
