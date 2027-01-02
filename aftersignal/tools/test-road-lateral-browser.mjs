import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {roadSteeringFixture} from '../tests/road-steering-fixture.ts'
import {normalizeYaw,gddSideLimit} from '../worldgen/van-dynamics.ts'
import {distance} from '../worldgen/spatial.ts'
import {verify} from '../inventory/ledger.ts'
import {playtest} from './playtest.mjs'
const ids=[randomUUID(),randomUUID()],{world,v,key,turn,road,wheelbase}=roadSteeringFixture(ids),degree=180/Math.PI
const car=w=>w.roadVehicles.find(o=>o.id===v.id)
await playtest({world,port:5501,production:true},async({open,read})=>{
 const wire=[],a=await open('road-lateral-driver',ids[0],{beforeGoto:async page=>{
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
 }}),peer=await open('road-lateral-peer',ids[1]),page=a.page,kb=page.keyboard
 const switchKeys=async(from,to)=>{for(const k of from.filter(k=>!to.includes(k)))await kb.up(k);for(const k of to.filter(k=>!from.includes(k)))await kb.down(k)}
 await page.bringToFront();await a.wait((_,w)=>Number.isSafeInteger(w.inputAck)&&w.players[ids[1]].online,'actual initial peer/ACK')
 for(let i=0;i<5;i++){await page.mouse.wheel(0,-100);await page.waitForTimeout(35)}
 await page.locator('#use').filter({hasText:'Сесть за руль'}).waitFor();await a.shot('actual-road-lateral-before')
 await kb.press('e');await a.wait((_,w)=>car(w).driver===ids[0]&&w.roadMotion?.v===3&&w.roadMotion.pose.sideSpeed===0,'real exact current v3 side and steering')
 assert.equal(peer.world.roadMotion,undefined,'private driver basis not sent to observer')
 await switchKeys([],key.keys)
 await a.wait((_,w)=>car(w).speed>=3.5&&car(w).sideSpeed===0,'actual straight rolling with exact zero lateral')
 const anchor={...car(a.world)}
 await switchKeys(key.keys,turn.keys)
 await a.wait((_,w)=>Math.abs(car(w).sideSpeed)>.10&&Math.abs(car(w).wheelAngle)>.10&&Math.abs(normalizeYaw(car(w).yaw-anchor.yaw))>.035,'actual real turn with signed lateral inertia')
 const turning={...car(a.world)};await a.shot('actual-road-lateral-turn')
 await page.waitForFunction(()=>{const e=performance.getEntriesByName('rotline.localRoadPose').at(-1)?.detail;return e?.speed>2.8&&Math.abs(e.sideSpeed)>.03&&Math.abs(e.wheelAngle)>.035},undefined,{timeout:3500})
 const seq=wire.at(-1)?.inputSeq??0,t=await page.evaluate(()=>{globalThis.roadDelay(true);performance.clearMarks('rotline.localRoadPose');return globalThis.roadStall()})
 // Space AND the actual trusted turn keys remain down. The longitudinal
 // service brake still acts while the existing rear grip is reduced.
 await kb.down('Space');await page.waitForTimeout(165)
 const rows=await page.evaluate(t=>performance.getEntriesByName('rotline.localRoadPose').filter(e=>e.startTime>=t).map(e=>({time:e.startTime,...e.detail})),t)
 assert(rows.length>=4&&new Set(rows.map(m=>m.tick)).size===1,'same received actual tick during deliberate FIFO brake hold')
 const first=rows[0],last=rows.at(-1)
 assert(last.speed<first.speed-.15&&last.speed>=0&&Math.abs(last.sideSpeed)>.02&&Math.abs(last.sideSpeed)<=gddSideLimit(last.speed)+1e-8&&distance(first,last)>.08&&rows.every(m=>Math.hypot(m.x-m.cameraX,m.y-m.cameraY)<1e-8),'actual painted braking turn, bounded lateral before new authority '+JSON.stringify({speed:[first.speed,last.speed],side:[first.sideSpeed,last.sideSpeed],travel:distance(first,last),frames:rows.length}))
 const queued=await page.evaluate(()=>globalThis.roadResume());assert(queued>=2);await page.evaluate(()=>globalThis.roadDelay(false))
 await a.wait((_,w)=>{const cmd=wire.find(p=>p.inputSeq>seq&&p.resist&&!p.key);return cmd&&w.inputAck>=cmd.inputSeq&&car(w).speed>0&&Math.abs(car(w).sideSpeed)>.02},'actual authority receives held Space + direction and real moving lateral state')
 const braking={...car(a.world)},brakeTick=a.world.t
 assert(Math.abs(braking.sideSpeed)<=gddSideLimit(braking.speed)+1e-8)
 await peer.wait((_,w)=>Math.abs(car(w).sideSpeed)>.02&&car(w).speed>0,'actual peer sees same lateral moving body')
 await a.shot('actual-road-lateral-space')
 await a.wait((_,w)=>car(w).speed===0&&car(w).sideSpeed===0,'actual controlled stop no lateral velocity')
 await switchKeys(turn.keys,[]);await kb.up('Space')
 await a.wait((_,w)=>car(w).wheelAngle===0&&car(w).sideSpeed===0,'actual centred stopped wheels')
 const stop={...car(a.world)},stopTick=a.world.t
 await a.wait((_,w)=>w.t>=stopTick+8&&car(w).speed===0,'actual eight stopped ticks')
 assert(distance(stop,car(a.world))<1e-9&&Math.abs(normalizeYaw(stop.yaw-car(a.world).yaw))<1e-9&&car(a.world).condition===100)
 await peer.wait((_,w)=>car(w).speed===0&&car(w).sideSpeed===0&&distance(car(w),stop)<1e-8,'same actual parked peer')
 await a.shot('actual-road-lateral-stop');await peer.shot('actual-road-lateral-peer')
 const previousFrames=a.frames;await page.reload();await page.locator('#enter').waitFor();await a.enter();await a.wait((_,w)=>a.frames>previousFrames&&!car(w).driver&&!w.roadMotion&&car(w).wheelAngle===undefined&&car(w).sideSpeed===undefined,'actual same-life reconnect clears all old momentum')
 assert(distance(car(a.world),stop)<.001);const saved=read();assert(verify(saved.store)&&!saved.roadMotion)
 console.log('ROTLINE_ACTUAL_LATERAL_BROWSER '+JSON.stringify({road,vehicle:v.id,wheelbase,actualTurn:{angle:turning.wheelAngle*degree,side:turning.sideSpeed,speed:turning.speed},firstFrames:rows.length,sameReceivedTick:first.tick,localBrake:{speed:[first.speed,last.speed],side:[first.sideSpeed,last.sideSpeed],angle:last.wheelAngle*degree,travel:distance(first,last)},queued,actualSpace:{tick:brakeTick,speed:braking.speed,side:braking.sideSpeed,angle:braking.wheelAngle*degree},travel:distance(stop,anchor),stopSide:stop.sideSpeed,stationaryTicks:8,peer:true,private:true,reconnect:true,sameCamera:true,condition:car(a.world).condition}))
})
