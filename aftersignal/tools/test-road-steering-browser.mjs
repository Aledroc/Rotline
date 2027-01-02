import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {roadSteeringFixture} from '../tests/road-steering-fixture.ts'
import {normalizeYaw,gddWheelLimit} from '../worldgen/van-dynamics.ts'
import {distance} from '../worldgen/spatial.ts'
import {verify} from '../inventory/ledger.ts'
import {playtest} from './playtest.mjs'
const ids=[randomUUID(),randomUUID()],{world,v,key,turn,road,wheelbase}=roadSteeringFixture(ids),degree=180/Math.PI
const car=w=>w.roadVehicles.find(o=>o.id===v.id)
await playtest({world,port:5499,production:true},async({open,read})=>{
 const wire=[],a=await open('road-wheel-driver',ids[0],{beforeGoto:async page=>{
  page.on('websocket',socket=>{if(new URL(socket.url()).pathname!=='/play')return;socket.on('framesent',({payload})=>{const p=JSON.parse(payload.toString());if(Number.isSafeInteger(p.inputSeq))wire.push(p)})})
  await page.addInitScript(()=>{
   const Native=WebSocket,send=Native.prototype.send
   let hold=false,replaying=false,delayOn=false,pending=[],nextDue=0,serial=0
   globalThis.roadDelay=on=>{delayOn=on}
   globalThis.roadStall=()=>{hold=true;pending=[];return performance.now()}
   globalThis.roadResume=()=>{hold=false;replaying=true;const ws=globalThis.roadSocket,messages=pending;pending=[];for(const data of messages)ws.dispatchEvent(new MessageEvent('message',{data}));replaying=false;return messages.length}
   window.WebSocket=class extends Native{
    constructor(url,...args){super(url,...args);if(new URL(String(url),location.href).pathname!=='/play')return
     globalThis.roadSocket=this;nextDue=0;pending=[];hold=false;delayOn=false
     this.addEventListener('message',e=>{if(hold&&!replaying){pending.push(e.data);if(pending.length>64)throw Error('test stall exceeded packet bound');e.stopImmediatePropagation()}})
    }
   }
   Native.prototype.send=function(data){
    let frame;try{frame=typeof data==='string'?JSON.parse(data):null}catch{}
    if(delayOn&&frame&&Number.isSafeInteger(frame.inputSeq)&&!frame.key){
     const ws=this,delay=[150,120,190,145][serial++%4],now=performance.now(),due=Math.max(now+delay,nextDue+1);nextDue=due
     setTimeout(()=>{if(ws.readyState===1)send.call(ws,data)},Math.max(0,due-now));return
    }return send.call(this,data)
   }
  })
 }}),peer=await open('road-wheel-peer',ids[1]),page=a.page,kb=page.keyboard
 const switchKeys=async(from,to)=>{for(const k of from.filter(k=>!to.includes(k)))await kb.up(k);for(const k of to.filter(k=>!from.includes(k)))await kb.down(k)}
 const latest=()=>page.evaluate(()=>performance.getEntriesByName('rotline.localRoadPose').at(-1)?.detail)
 await page.bringToFront();await a.wait((_,w)=>Number.isSafeInteger(w.inputAck)&&w.players[ids[1]].online,'actual initial peer/ACK')
 for(let i=0;i<5;i++){await page.mouse.wheel(0,-100);await page.waitForTimeout(35)}
 await page.locator('#use').filter({hasText:'Сесть за руль'}).waitFor();await a.shot('actual-road-wheel-before')
 await kb.press('e');await a.wait((_,w)=>car(w).driver===ids[0]&&w.roadMotion?.v===3&&w.roadMotion.pose.wheelAngle===0,'real current driver v3 exact neutral')
 await peer.wait((_,w)=>car(w).driver===ids[0]&&car(w).wheelAngle===0,'peer actual neutral front wheels')
 assert.equal(peer.world.roadMotion,undefined,'private driver basis not sent to observer')
 await switchKeys([],key.keys)
 await a.wait((_,w)=>car(w).speed>=2.8&&Math.abs(car(w).wheelAngle)<.001,'actual straight rolling')
 await page.waitForFunction(()=>{const e=performance.getEntriesByName('rotline.localRoadPose').at(-1)?.detail;return e?.speed>2&&e.wheelAngle===0},undefined,{timeout:4000})
 const anchor={...car(a.world)}
 const t=await page.evaluate(()=>{globalThis.roadDelay(true);performance.clearMarks('rotline.localRoadPose');return globalThis.roadStall()})
 await switchKeys(key.keys,turn.keys);await page.waitForTimeout(170)
 const rows=await page.evaluate(t=>performance.getEntriesByName('rotline.localRoadPose').filter(e=>e.startTime>=t).map(e=>({time:e.startTime,...e.detail})),t)
 assert(rows.length>=4&&new Set(rows.map(r=>r.tick)).size===1,'same received actual tick during deliberate FIFO hold')
 const first=rows[0],last=rows.at(-1),delta=normalizeYaw(last.yaw-first.yaw)
 assert(Math.abs(last.wheelAngle)>.065&&Math.abs(delta)>.015&&distance(last,first)>.10&&last.authoritativeWheelAngle===0&&rows.every(m=>Math.hypot(m.x-m.cameraX,m.y-m.cameraY)<1e-8),'actual painted turn and own camera before new received authority '+JSON.stringify({frames:rows.length,delta,angle:last.wheelAngle,travel:distance(last,first)}))
 const queued=await page.evaluate(()=>globalThis.roadResume());assert(queued>=2)
 await page.evaluate(()=>globalThis.roadDelay(false))
 await a.wait((_,w)=>Math.abs(car(w).wheelAngle)>.10&&Math.abs(normalizeYaw(car(w).yaw-anchor.yaw))>.035,'actual physical turn')
 const turned={...car(a.world)},turnTick=a.world.t
 // Real screenshot while desired front wheels still visibly turned.
 await a.shot('actual-road-wheel-turn')
 // Release from the current actual held direction, not a new game action.
 const releaseBefore=wire.at(-1)?.inputSeq??0
 await switchKeys(turn.keys,[])
 await a.wait((_,w)=>{const release=wire.find(p=>p.inputSeq>releaseBefore&&p.x===0&&p.y===0&&!p.resist&&!p.key);return release&&w.inputAck>=release.inputSeq},'real neutral control ACK')
 const released={...car(a.world)},releaseTick=a.world.t
 await a.wait((_,w)=>car(w).wheelAngle===0,'real return to centre')
 const centered={...car(a.world)},centerTick=a.world.t
 assert(centerTick-releaseTick<=7,'centering within 7 actual ticks after acknowledged release: '+JSON.stringify({releaseTick,centerTick,released:released.wheelAngle}))
 assert(centered.speed>=0&&Math.abs(turned.wheelAngle)<=gddWheelLimit(turned.speed)+1e-6&&distance(centered,anchor)>.5)
 await peer.wait((_,w)=>car(w).wheelAngle===0&&Math.abs(normalizeYaw(car(w).yaw-centered.yaw))<.08,'observer sees same real centered turn')
 const peerPaint=await peer.page.evaluate(id=>performance.getEntriesByName('rotline.roadSteering').filter(e=>e.detail.vehicle===id).map(e=>e.detail),v.id)
 assert(peerPaint.some(m=>Math.abs(m.wheelAngle)>.035&&m.steer===Math.sign(m.wheelAngle))&&peerPaint.some(m=>m.tick>=turnTick&&m.wheelAngle===0&&m.steer===0),'peer actual native front wheel paint during turn and centre')
 await a.shot('actual-road-wheel-centred');await peer.shot('actual-road-wheel-peer')
 // Same existing service brake, actual release/stop and no stationary spin.
 await kb.down('Space');await a.wait((_,w)=>car(w).speed===0,'actual service brake stop');await kb.up('Space')
 const stop={...car(a.world)},stopTick=a.world.t
 await a.wait((_,w)=>w.t>=stopTick+8&&car(w).speed===0,'actual eight stationary ticks')
 assert(distance(stop,car(a.world))<1e-9&&Math.abs(normalizeYaw(stop.yaw-car(a.world).yaw))<1e-9)
 await a.shot('actual-road-wheel-stop')
 // A genuine reload releases the same actual driver, removes wheel state
 // and owner current basis; no pending drive/steer can replay.
 const previousFrames=a.frames;await page.reload();await page.locator('#enter').waitFor();await a.enter();await a.wait((_,w)=>a.frames>previousFrames&&!car(w).driver&&!w.roadMotion&&car(w).wheelAngle===undefined,'actual same-life reconnect parked')
 assert(distance(car(a.world),stop)<.001)
 const saved=read();assert(verify(saved.store)&&!saved.roadMotion)
 console.log('ROTLINE_ACTUAL_WHEEL_BROWSER '+JSON.stringify({road,vehicle:v.id,wheelbase,firstFrames:rows.length,sameReceivedTick:first.tick,localAngle:last.wheelAngle*degree,localYaw:delta*degree,localTravel:distance(first,last),queued,actualYaw:normalizeYaw(turned.yaw-anchor.yaw)*degree,actualAngle:turned.wheelAngle*degree,travel:distance(centered,anchor),releaseTick,centerTick,returnTicks:centerTick-releaseTick,releasedAngle:released.wheelAngle*degree,centeredSpeed:centered.speed,peerPaints:peerPaint.filter(m=>Math.abs(m.wheelAngle)>.035).length,actualStationaryTicks:8,reconnect:true,sameCamera:true,private:true,condition:car(a.world).condition,localAtStop:await latest()}))
})
