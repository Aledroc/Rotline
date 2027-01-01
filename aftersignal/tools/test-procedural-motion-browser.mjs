import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {proceduralMotionFixture} from '../tests/procedural-motion-fixture.ts'
import {distance} from '../worldgen/spatial.ts'
import {playtest} from './playtest.mjs'
const id=randomUUID(),{world,selected,fixture}=proceduralMotionFixture(id)
const p95=a=>a.length?a.slice().sort((x,y)=>x-y)[Math.ceil(a.length*.95)-1]:0
await playtest({world,port:5484,production:true},async({open})=>{
 const wire=[]
 const a=await open('procedural-local',id,{region:selected,beforeGoto:async page=>{
  page.on('websocket',socket=>{if(new URL(socket.url()).pathname!=='/play')return;socket.on('framesent',({payload})=>{const p=JSON.parse(payload.toString());if(Number.isSafeInteger(p.inputSeq))wire.push(p)})})
  await page.addInitScript(()=>{
   const Native=WebSocket,send=Native.prototype.send
   let hold=false,replaying=false,pending=[],nextDue=0
   globalThis.motionStall=()=>{hold=true;pending=[];return performance.now()}
   globalThis.motionResume=()=>{hold=false;replaying=true;const ws=globalThis.motionSocket,messages=pending;pending=[];for(const data of messages)ws.dispatchEvent(new MessageEvent('message',{data}));replaying=false;return messages.length}
   window.WebSocket=class extends Native{
    constructor(url,...args){super(url,...args);if(new URL(String(url),location.href).pathname!=='/play')return
     globalThis.motionSocket=this;nextDue=0;pending=[];hold=false
     this.addEventListener('message',e=>{if(hold&&!replaying){pending.push(e.data);if(pending.length>64)throw Error('test stall exceeded packet bound');e.stopImmediatePropagation()}})
    }
   }
   Native.prototype.send=function(data){
    let frame;try{frame=typeof data==='string'?JSON.parse(data):null}catch{}
    if(frame&&Number.isSafeInteger(frame.inputSeq)&&!frame.key){
     const ws=this,now=performance.now(),due=Math.max(now+150,nextDue+1);nextDue=due
     setTimeout(()=>{if(ws.readyState===1)send.call(ws,data)},Math.max(0,due-now));return
    }
    return send.call(this,data)
   }
  })
 }})
 const page=a.page,kb=page.keyboard
 // This is the actual owner's new entry behavior with configured provider OFF,
 // not an actual downloaded geographic map. Existing server and HUD untouched.
 await a.wait((p,w)=>w.region===world.region&&!w.geo&&Number.isSafeInteger(w.inputAck),'actual no-geo fallback and initial ACK')
 await page.locator('#worldNotice').waitFor({state:'visible'})
 assert.match(await page.locator('#worldNotice').textContent(),/OSM недоступен/)
 assert.equal(a.world.motionGrant,undefined)
 await page.waitForFunction(()=>performance.getEntriesByName('rotline.localPose').length>0)
 const start=await page.evaluate(()=>{performance.clearMarks('rotline.localPose');performance.clearMeasures('rotline.draw');return globalThis.motionStall()})
 await kb.down('Shift');await kb.down('d')
 await page.waitForTimeout(665)
 const marks=await page.evaluate(t=>performance.getEntriesByName('rotline.localPose').filter(e=>e.startTime>=t).map(e=>({time:e.startTime,...e.detail})),start)
 assert(marks.length>=10,'actual local rAF continues with inbound state stalled')
 assert.equal(new Set(marks.map(m=>m.tick)).size,1)
 const first=marks[0],last=marks.at(-1),travel=distance(first,last)
 assert(travel>2.25&&travel<=2.7,'actual sprint reaches bounded lead without snapping back')
 assert(marks.some(m=>m.motion.pace>5.5),'native healthy client sprint')
 assert.equal(last.motion.pace,0,'at real lead cap gait stops rather than pretending to move indefinitely')
 assert(marks.every(m=>Math.hypot(m.x-m.authoritativeX,m.y-m.authoritativeY)<=2.7001))
 assert(Math.max(...marks.map(m=>distance(first,m)))-travel<.08,'no backwards teleport on cap')
 assert(a.world.t>last.tick,'real server continued independently during marked receive stall')
 const drawCosts=await page.evaluate(t=>performance.getEntriesByName('rotline.draw').filter(e=>e.startTime>=t).map(e=>e.duration),start)
 await kb.up('d');await kb.up('Shift')
 const release=await page.evaluate(()=>performance.now());await page.waitForTimeout(100)
 const stop=await page.evaluate(t=>performance.getEntriesByName('rotline.localPose').filter(e=>e.startTime>=t).at(-1)?.detail,release)
 assert(stop&&stop.motion.pace===0)
 const replayed=await page.evaluate(()=>globalThis.motionResume());assert(replayed>=4)
 await a.wait((p,w)=>{const up=wire.find(p=>p.x===0&&p.y===0&&p.inputSeq>last.seq);return up&&w.inputAck>=up.inputSeq},'real server input release')
 await page.waitForFunction(()=>{const e=performance.getEntriesByName('rotline.localPose').at(-1)?.detail;return e&&e.motion.pace===0&&Math.hypot(e.x-e.authoritativeX,e.y-e.authoritativeY)<.18},undefined,{timeout:3500})
 const reunited=await page.evaluate(()=>performance.getEntriesByName('rotline.localPose').at(-1).detail)
 await a.shot('actual-procedural-reconciled')
 await kb.down('d')
 try{
  await a.wait(p=>distance(p,fixture.wall)<.55,'real native closed wall corner',12000)
  const t=a.world.t;await a.wait((_,w)=>w.t>=t+12,'held at real wall')
  const p={...a.me},n=a.world.t;await a.wait((_,w)=>w.t>=n+8,'second wall stop window')
  assert(distance(a.me,p)<.06)
  await page.waitForFunction(()=>{const e=performance.getEntriesByName('rotline.localPose').at(-1)?.detail;return e&&e.motion.pace===0&&Math.hypot(e.x-e.authoritativeX,e.y-e.authoritativeY)<.16},undefined,{timeout:2500})
  await a.shot('actual-procedural-wall')
 }finally{await kb.up('d')}
 console.log('ROTLINE_ACTUAL_PROCEDURAL_MOTION '+JSON.stringify({selected,actualRegion:a.world.region,source:'owner no-geo procedural fallback, provider OFF',site:fixture.site,stallVisualTravel:travel,stallFrames:marks.length,stallDrawP95:p95(drawCosts),stallIntervalP95:p95(marks.slice(1).map((m,i)=>m.time-marks[i].time)),capPace:last.motion.pace,reconciledError:Math.hypot(reunited.x-reunited.authoritativeX,reunited.y-reunited.authoritativeY),queuedActualPackets:replayed,actualWall:fixture.wall,server:{x:a.me.x,y:a.me.y,t:a.world.t}}))
})
