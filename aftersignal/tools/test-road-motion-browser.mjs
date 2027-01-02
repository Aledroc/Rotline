import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {roadMotionFixture} from '../tests/road-motion-fixture.ts'
import {distance} from '../worldgen/spatial.ts'
import {hullOverlap,roadBounds} from '../worldgen/road-vehicle-state.ts'
import {verify} from '../inventory/ledger.ts'
import {playtest} from './playtest.mjs'
// Actual native sedan on an explicit asphalt route and another real
// physically parked native road vehicle, both validated initial save only.
const ids=[randomUUID(),randomUUID()],{world,v,parked,key,road}=roadMotionFixture(ids)
const car=w=>w.roadVehicles.find(o=>o.id===v.id),obstacle=w=>w.roadVehicles.find(o=>o.id===parked.id)
const p95=a=>a.length?a.slice().sort((x,y)=>x-y)[Math.ceil(a.length*.95)-1]:0
await playtest({world,port:5497,production:true},async({open,read})=>{
 const wire=[],a=await open('road-local-driver',ids[0],{beforeGoto:async page=>{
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
 }}),peer=await open('road-local-peer',ids[1])
 const page=a.page,kb=page.keyboard
 const mark=async t=>page.evaluate(t=>({
  marks:performance.getEntriesByName('rotline.localRoadPose').filter(e=>e.startTime>=t).map(e=>({time:e.startTime,...e.detail})),
  costs:performance.getEntriesByName('rotline.draw').filter(e=>e.startTime>=t).map(e=>e.duration)
 }),t)
 const hold=async()=>page.evaluate(()=>{globalThis.roadDelay(true);performance.clearMarks('rotline.localRoadPose');performance.clearMeasures('rotline.draw');return globalThis.roadStall()})
 const cameraExact=rows=>rows.every(m=>m.vehicle===v.id&&Math.hypot(m.x-m.cameraX,m.y-m.cameraY)<1e-8&&Math.hypot(m.x-m.authoritativeX,m.y-m.authoritativeY)<=2.7001)
 await page.bringToFront();await a.wait((_,w)=>Number.isSafeInteger(w.inputAck)&&w.players[ids[1]].online,'actual initial input ACK and peer')
 assert.equal(a.world.region,world.region);assert.equal(a.world.roadMotion,undefined)
 for(let i=0;i<5;i++){await page.mouse.wheel(0,-100);await page.waitForTimeout(35)}
 await page.locator('#use').filter({hasText:'Сесть за руль'}).waitFor();await a.shot('actual-road-motion-parked')
 await kb.press('e');await a.wait((_,w)=>car(w).driver===ids[0]&&w.roadMotion?.vehicle===v.id,'actual driver with private current native coefficients')
 await peer.wait((_,w)=>car(w).driver===ids[0],'peer actual same driver')
 assert.equal(peer.world.roadMotion,undefined,'private driver basis not sent to other player')
 await page.waitForFunction(id=>{const e=performance.getEntriesByName('rotline.localRoadPose').at(-1)?.detail;return e?.vehicle===id&&Math.abs(e.speed)<.001},v.id,{timeout:5000})
 const anchor={...car(a.world)},start=await hold()
 for(const k of key.keys)await kb.down(k);await page.waitForTimeout(185)
 const firstRun=await mark(start)
 for(const k of key.keys.slice().reverse())await kb.up(k)
 assert(firstRun.marks.length>=4,'real first visual driver frames despite held inbound states')
 const first=firstRun.marks[0],last=firstRun.marks.at(-1),travel=distance(first,last)
 assert.equal(new Set(firstRun.marks.map(m=>m.tick)).size,1)
 assert(travel>.025&&last.speed>.25&&cameraExact(firstRun.marks),'actual car and camera accelerate together before new authority '+JSON.stringify({travel,lastSpeed:last.speed}))
 const queued=await page.evaluate(()=>globalThis.roadResume());assert(queued>=2)
 await a.wait((_,w)=>{const release=wire.find(p=>p.x===0&&p.y===0&&p.inputSeq>last.seq);return release&&w.inputAck>=release.inputSeq},'actual delayed release acknowledgement')
 await a.wait((_,w)=>Math.abs(car(w).speed)<.05,'actual sedan coast stops')
 await page.evaluate(()=>globalThis.roadDelay(false))
 await a.shot('actual-road-motion-first-reconciled')
 // Actual movement on the same road. Brake uses native service brake and
 // coasts/moves while slowing, never a fake instant stop or pose teleport.
 for(const k of key.keys)await kb.down(k)
 await a.wait((_,w)=>car(w).speed>=2.8&&distance(car(w),anchor)>.35,'actual same native sedan in motion')
 await page.waitForFunction(id=>{const e=performance.getEntriesByName('rotline.localRoadPose').at(-1)?.detail;return e?.vehicle===id&&e.speed>2},v.id,{timeout:3500})
 await a.shot('actual-road-motion-driving')
 const brakeStart=await hold()
 for(const k of key.keys.slice().reverse())await kb.up(k)
 await kb.down('Space');await page.waitForTimeout(185)
 const brakeRun=await mark(brakeStart)
 assert(brakeRun.marks.length>=4,'real local braking frames independent of snapshots '+JSON.stringify({frames:brakeRun.marks.length,marks:brakeRun.marks.map(m=>({speed:m.speed,tick:m.tick,x:m.x,y:m.y}))}))
 const b0=brakeRun.marks[0],b1=brakeRun.marks.at(-1)
 assert.equal(new Set(brakeRun.marks.map(m=>m.tick)).size,1)
 assert(b0.speed>1&&b1.speed>=0&&b1.speed<b0.speed-.2&&distance(b0,b1)>.08&&cameraExact(brakeRun.marks),'actual coast/brake moves and slows before authority '+JSON.stringify({b0:b0.speed,b1:b1.speed,travel:distance(b0,b1)}))
 const queuedBrake=await page.evaluate(()=>globalThis.roadResume());assert(queuedBrake>=2)
 await a.wait((_,w)=>Math.abs(car(w).speed)<.05,'actual authoritative service-brake stop')
 await kb.up('Space');await page.waitForTimeout(300);await page.evaluate(()=>globalThis.roadDelay(false))
 await page.waitForFunction(()=>{const e=performance.getEntriesByName('rotline.localRoadPose').at(-1)?.detail;return e&&Math.abs(e.speed)<.05&&Math.hypot(e.x-e.authoritativeX,e.y-e.authoritativeY)<.18},undefined,{timeout:4000})
 const reconciled=await page.evaluate(()=>performance.getEntriesByName('rotline.localRoadPose').at(-1).detail)
 await a.shot('actual-road-motion-service-brake')
 assert.equal(car(a.world).condition,anchor.condition,'no artificial vehicle damage from client preview/brake')
 // Drive into the existing physical parked body. Real collision damage and
 // stop are authority only, and the two oriented hulls never overlap.
 const before=car(a.world).condition
 for(const k of key.keys)await kb.down(k)
 try{
  await a.wait((_,w)=>car(w).condition<before&&Math.abs(car(w).speed)<.05,'actual native collision with existing parked body',18000)
 }finally{for(const k of key.keys.slice().reverse())await kb.up(k)}
 await peer.wait((_,w)=>car(w).condition<before&&Math.abs(car(w).speed)<.05,'peer sees real same physical collision')
 const hit={...car(a.world)},other=obstacle(a.world)
 assert(!hullOverlap(hit,roadBounds(hit),other,roadBounds(other)),'actual two physical hulls remain disjoint')
 assert(distance(hit,other)<roadBounds(hit).halfLength+roadBounds(other).halfLength+.5)
 await a.shot('actual-road-motion-native-collision')
 // Genuine disconnect while seated releases the physical car. No predicted
 // position, old driver grant, fuel or movement can be written by client.
 const frames=a.frames;await page.reload();await page.locator('#enter').waitFor();await a.enter();await a.wait((_,w)=>a.frames>frames&&!car(w).driver&&!w.roadMotion,'actual same-profile reconnect without old driver basis')
 await peer.wait((_,w)=>!car(w).driver&&!w.roadMotion,'peer sees parked released car')
 await page.waitForTimeout(350);assert(distance(car(a.world),hit)<.15&&!car(a.world).speed,'actual persisted parked collision pose without replay')
 assert.equal(await page.evaluate(()=>performance.getEntriesByName('rotline.localRoadPose').length),0)
 const saved=read();assert(verify(saved.store));assert(!('roadMotion' in saved)&&saved.roadVehicles.find(q=>q.id===v.id).fuelMl<anchor.fuelMl)
 await a.shot('actual-road-motion-reconnected')
 console.log('ROTLINE_ACTUAL_ROAD_MOTION '+JSON.stringify({region:world.region,road,vehicle:v.id,obstacle:parked.id,firstFrames:firstRun.marks.length,firstTravel:travel,firstSpeed:last.speed,firstIntervalP95:p95(firstRun.marks.slice(1).map((m,i)=>m.time-firstRun.marks[i].time)),drawP95:p95(firstRun.costs),queued,brakeFrames:brakeRun.marks.length,brakeInitial:b0.speed,brakeFinal:b1.speed,brakeTravel:distance(b0,b1),queuedBrake,reconcileError:Math.hypot(reconciled.x-reconciled.authoritativeX,reconciled.y-reconciled.authoritativeY),sameCamera:true,private:true,actualCollisionCondition:hit.condition,actualCollisionGap:distance(hit,other),actualFuelMl:saved.roadVehicles.find(q=>q.id===v.id).fuelMl,reconnect:true}))
})
