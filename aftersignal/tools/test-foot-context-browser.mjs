import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {footContextFixture} from '../tests/foot-context-fixture.ts'
import {distance} from '../worldgen/spatial.ts'
import {playtest} from './playtest.mjs'
const ids=[randomUUID(),randomUUID()],{world,fixture,expected}=footContextFixture(ids)
const key=fixture.direction.key,p95=a=>a.length?a.slice().sort((x,y)=>x-y)[Math.ceil(a.length*.95)-1]:0
await playtest({world,port:5485,production:true},async({open})=>{
 const wire=[],a=await open('loaded-injured-local',ids[0],{beforeGoto:async page=>{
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
 }})

 const page=a.page,kb=page.keyboard
 await a.wait((p,w)=>Number.isSafeInteger(w.inputAck)&&p.carry.massG>p.carry.comfortG&&p.bag.build_12===3&&p.body[6].loss===.5&&p.body[6].trauma>=45,'actual restored physical load and leg wound')
 assert.equal(a.world.region,world.region);assert.equal(a.world.geo?.source,world.geo?.source)
 await page.waitForFunction(()=>performance.getEntriesByName('rotline.localPose').length>0)
 await page.mouse.move(980,465);await page.mouse.down({button:'right'})
 await a.wait((p,w)=>p.aiming&&p.weaponDef==='ranged_01','real native aimed pistol')
 const aimTick=a.world.t;await a.wait((p,w)=>w.t>=aimTick+10,'actual native aim yaw settles')
 const start=await page.evaluate(()=>{performance.clearMarks('rotline.localPose');performance.clearMeasures('rotline.draw');return globalThis.motionStall()})
 await kb.down(key);await page.waitForTimeout(510)
 const marks=await page.evaluate(t=>performance.getEntriesByName('rotline.localPose').filter(e=>e.startTime>=t).map(e=>({time:e.startTime,...e.detail})),start)
 assert(marks.length>=8,'actual local rAF continues with incoming state stalled while aiming')
 assert.equal(new Set(marks.map(m=>m.tick)).size,1)
 const first=marks[0],last=marks.at(-1),travel=distance(first,last)
 assert(travel>.55&&travel<.95,'real displayed injured loaded gait uses reduced actual speed')
 assert(marks.filter(m=>Math.abs(m.motion.pace-expected)<.09).length>=4)
 assert(marks.every(m=>Math.abs(m.motion.yaw-first.motion.yaw)<1e-9),'confirmed weapon aim yaw is preserved while local gait advances')
 assert(new Set(marks.map(m=>Math.round(m.motion.step*100))).size>3)
 assert(a.world.t>last.tick)
 const drawCosts=await page.evaluate(t=>performance.getEntriesByName('rotline.draw').filter(e=>e.startTime>=t).map(e=>e.duration),start)
 await a.shot('actual-loaded-injured-aim-stall')
 await kb.up(key)
 const released=await page.evaluate(()=>performance.now());await page.waitForTimeout(100)
 const stop=await page.evaluate(t=>performance.getEntriesByName('rotline.localPose').filter(e=>e.startTime>=t).at(-1)?.detail,released)
 assert(stop&&stop.motion.pace===0)
 const replayed=await page.evaluate(()=>globalThis.motionResume());assert(replayed>=4)
 await a.wait((p,w)=>{const up=wire.find(p=>p.x===0&&p.y===0&&p.inputSeq>last.seq);return up&&w.inputAck>=up.inputSeq},'actual authoritative release while aimed')
 await page.waitForFunction(()=>{const e=performance.getEntriesByName('rotline.localPose').at(-1)?.detail;return e&&e.motion.pace===0&&Math.hypot(e.x-e.authoritativeX,e.y-e.authoritativeY)<.18},undefined,{timeout:3500})
 const reunited=await page.evaluate(()=>performance.getEntriesByName('rotline.localPose').at(-1).detail)
 await page.mouse.up({button:'right'})
 await a.wait(p=>!p.aiming,'actual aim release')
 await kb.down(key)
 try{
  await a.wait(p=>distance(p,fixture.wall)<.55,'real native wall with actual injured loaded actor',14000)
  const t=a.world.t;await a.wait((_,w)=>w.t>=t+14,'held at real wall')
  const p={...a.me},n=a.world.t;await a.wait((_,w)=>w.t>=n+8,'second wall stop window')
  assert(distance(a.me,p)<.08)
  await page.waitForFunction(()=>{const e=performance.getEntriesByName('rotline.localPose').at(-1)?.detail;return e&&e.motion.pace===0&&Math.hypot(e.x-e.authoritativeX,e.y-e.authoritativeY)<.16},undefined,{timeout:2500})
  assert(a.me.hp>1&&a.me.body[6].loss===.5&&a.me.bag.build_12===3)
  await a.shot('actual-loaded-injured-wall')
 }finally{await kb.up(key)}
 console.log('ROTLINE_ACTUAL_FOOT_CONTEXT '+JSON.stringify({region:a.world.region,plan:fixture.plan,expectedSpeed:expected,loadG:a.me.carry.massG,comfortG:a.me.carry.comfortG,leg:a.me.body[6].trauma,loss:a.me.body[6].loss,stallVisualTravel:travel,stallFrames:marks.length,stallDrawP95:p95(drawCosts),stallIntervalP95:p95(marks.slice(1).map((m,i)=>m.time-marks[i].time)),yaw:first.motion.yaw,paceMax:Math.max(...marks.map(m=>m.motion.pace)),releasePace:stop.motion.pace,reconciledError:Math.hypot(reunited.x-reunited.authoritativeX,reunited.y-reunited.authoritativeY),queuedActualPackets:replayed,actualWall:fixture.wall}))
})
