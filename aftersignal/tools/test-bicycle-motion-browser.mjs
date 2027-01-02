import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {bicycleMotionFixture} from '../tests/bicycle-motion-fixture.ts'
import {distance} from '../worldgen/spatial.ts'
import {bicyclePhysics,bicycleContains} from '../worldgen/bicycle-state.ts'
import {hullOverlap,roadBounds} from '../worldgen/road-vehicle-state.ts'
import {verify} from '../inventory/ledger.ts'
import {playtest} from './playtest.mjs'
// Same real current Vaduz road and physically existing parked motor hull.
// FIFO delayed actual control packets plus a short inbound presentation stall;
// only trusted browser keyboard input drives authority. No game mutation.
const ids=[randomUUID(),randomUUID()],{w:world,owner,peer,parked,key,road}=bicycleMotionFixture(ids),other=w=>w.roadVehicles.find(v=>v.id===parked.id),bike=w=>w.bicycle
await playtest({world,production:true,port:5509},async({open,read})=>{
 const wire=[],a=await open('bike-local-owner',owner,{beforeGoto:async page=>{
  page.on('websocket',socket=>{if(new URL(socket.url()).pathname!=='/play')return;socket.on('framesent',({payload})=>{const p=JSON.parse(payload.toString());if(Number.isSafeInteger(p.inputSeq))wire.push(p)})})
  await page.addInitScript(()=>{
   const Native=WebSocket,send=Native.prototype.send;let hold=false,replaying=false,delayOn=false,pending=[],nextDue=0,serial=0
   globalThis.bikeDelay=on=>{delayOn=on}
   globalThis.bikeStall=()=>{hold=true;pending=[];return performance.now()}
   globalThis.bikeResume=()=>{hold=false;replaying=true;const ws=globalThis.bikeSocket,messages=pending;pending=[];for(const data of messages)ws.dispatchEvent(new MessageEvent('message',{data}));replaying=false;return messages.length}
   window.WebSocket=class extends Native{constructor(url,...args){super(url,...args);if(new URL(String(url),location.href).pathname!=='/play')return;globalThis.bikeSocket=this;nextDue=0;pending=[];hold=false;delayOn=false;this.addEventListener('message',e=>{if(hold&&!replaying){pending.push(e.data);if(pending.length>64)throw Error('test stall packet bound');e.stopImmediatePropagation()}})}}
   Native.prototype.send=function(data){let frame;try{frame=typeof data==='string'?JSON.parse(data):null}catch{}if(delayOn&&frame&&Number.isSafeInteger(frame.inputSeq)&&!frame.key){const ws=this,delay=[150,120,190,145][serial++%4],now=performance.now(),due=Math.max(now+delay,nextDue+1);nextDue=due;setTimeout(()=>{if(ws.readyState===1)send.call(ws,data)},Math.max(0,due-now));return}return send.call(this,data)}
  })
 }}),b=await open('bike-local-peer',peer),page=a.page,kb=page.keyboard
 const marks=t=>page.evaluate(t=>({poses:performance.getEntriesByName('rotline.localRoadPose').filter(e=>e.startTime>=t&&e.detail.vehicle==='bike/1').map(e=>({time:e.startTime,...e.detail})),phase:performance.getEntriesByName('rotline.bicycle').filter(e=>e.startTime>=t).map(e=>({time:e.startTime,...e.detail}))}),t)
 const hold=()=>page.evaluate(()=>{globalThis.bikeDelay(true);performance.clearMarks('rotline.localRoadPose');performance.clearMarks('rotline.bicycle');return globalThis.bikeStall()})
 const exact=rows=>rows.every(m=>Math.hypot(m.x-m.cameraX,m.y-m.cameraY)<1e-8&&Math.hypot(m.x-m.authoritativeX,m.y-m.authoritativeY)<=1.3501)
 await page.bringToFront();await a.wait((_,w)=>Number.isSafeInteger(w.inputAck)&&w.players[peer]?.online,'actual initial input ACK and peer');assert.equal(a.world.roadMotion,undefined)
 for(let i=0;i<7;i++)await page.mouse.wheel(0,-100);await page.waitForFunction(()=>performance.getEntriesByName('rotline.cameraZoom').some(e=>e.detail.zoom===35&&e.detail.settled))
 await page.locator('#use').filter({hasText:'Сесть на велосипед'}).waitFor();await kb.press('e');await a.wait((p,w)=>bike(w).rider===owner&&distance(p,bike(w))===0,'real mounted rider');await b.wait((_,w)=>bike(w).rider===owner,'actual peer rider');assert.equal(b.world.roadMotion,undefined);assert.equal(a.world.roadMotion,undefined)
 await page.waitForFunction(()=>{const e=performance.getEntriesByName('rotline.localRoadPose').at(-1)?.detail;return e?.vehicle==='bike/1'&&e.speed<.001},undefined,{timeout:6500})
 const anchor={...a.world.bicycle},start=await hold();for(const k of key.keys)await kb.down(k);await page.waitForTimeout(185)
 const first=await marks(start);assert.ok(first.poses.length>=3,'native local visual frames while inbound held '+JSON.stringify(first.poses));const begin=first.poses[0],last=first.poses.at(-1),travel=distance(begin,last)
 assert.equal(new Set(first.poses.map(m=>m.tick)).size,1);assert.ok(travel>.018&&last.speed>.25&&exact(first.poses),'actual local bike before new authority '+JSON.stringify({travel,last}));assert.ok(new Set(first.phase.map(m=>m.phase)).size>2,'actual native local pedal phase follows same preview')
 await page.waitForTimeout(330);const stalled=await marks(start);assert.ok(stalled.poses.length>=first.poses.length&&exact(stalled.poses));const tail=stalled.poses.filter(m=>m.time>start+245);if(tail.length>1)assert.ok(tail.every(m=>distance(m,tail[0])<1e-8),'no new speculative travel beyond bounded horizon');for(const k of key.keys.slice().reverse())await kb.up(k);await page.waitForTimeout(60);const released=await marks(start);assert.ok(exact(released.poses));const frozen=stalled.poses.at(-1);assert.ok(distance(released.poses.at(-1),frozen)<.001);const queued=await page.evaluate(()=>globalThis.bikeResume());assert.ok(queued>=2)
 await a.wait((_,w)=>{const release=wire.find(p=>p.x===0&&p.y===0&&p.inputSeq>last.seq);return release&&w.inputAck>=release.inputSeq},'actual delayed release acknowledgement');await a.wait((_,w)=>bike(w).speed===0,'actual first authority coast stops');await page.evaluate(()=>globalThis.bikeDelay(false));await a.shot('actual-bicycle-preview-reconciled')
 for(const k of key.keys)await kb.down(k);await a.wait((_,w)=>bike(w).speed>=2.6&&distance(bike(w),anchor)>.35,'actual same bicycle accelerates');await page.waitForFunction(()=>performance.getEntriesByName('rotline.localRoadPose').at(-1)?.detail?.speed>2);await a.shot('actual-bicycle-preview-moving')
 const brakeStart=await hold();for(const k of key.keys.slice().reverse())await kb.up(k);await kb.down('Space');await page.waitForTimeout(185);const braking=await marks(brakeStart),b0=braking.poses[0],b1=braking.poses.at(-1);assert.ok(braking.poses.length>=3&&new Set(braking.poses.map(m=>m.tick)).size===1&&exact(braking.poses));assert.ok(b0.speed>1&&b1.speed>=0&&b1.speed<b0.speed-.16&&distance(b0,b1)>.07,'actual local Space slows physically before authority '+JSON.stringify({b0,b1}));const queuedBrake=await page.evaluate(()=>globalThis.bikeResume());assert.ok(queuedBrake>=2);await a.wait((_,w)=>bike(w).speed===0,'actual physical Space stop');await kb.up('Space');await page.waitForTimeout(250);await page.evaluate(()=>globalThis.bikeDelay(false));await a.shot('actual-bicycle-preview-braked')
 // Real same bicycle reaches pre-start existing native motor hull. No
 // collision harm simulation, no visual or authoritative hull overlap.
 for(const k of key.keys)await kb.down(k);try{await a.wait((_,w)=>bike(w).speed===0&&distance(bike(w),other(w))<roadBounds(other(w)).halfLength+bicyclePhysics.halfLength+.55,'actual native bicycle reaches parked vehicle',18000)}finally{for(const k of key.keys.slice().reverse())await kb.up(k)}
 const hit={...bike(a.world)},obstacle=other(a.world);assert.ok(!hullOverlap(hit,bicyclePhysics,obstacle,roadBounds(obstacle)));await b.wait((_,w)=>bike(w).speed===0&&distance(bike(w),hit)<.001,'actual peer same parked obstruction stop');await page.waitForTimeout(180);assert.ok(distance(bike(a.world),hit)<.001);await kb.press('q');await page.waitForTimeout(250);await a.shot('actual-bicycle-preview-hull-stop')
 const frames=a.frames;await page.reload();await page.locator('#enter').waitFor();await a.enter();await a.wait((p,w)=>a.frames>frames&&!bike(w).rider&&bike(w).speed===0&&!bicycleContains(w,p,.32),'actual reconnect released bike');await b.wait((_,w)=>!bike(w).rider&&distance(bike(w),hit)<.001,'actual peer released bicycle');assert.ok(distance(bike(a.world),hit)<.001);assert.equal(await page.evaluate(()=>performance.getEntriesByName('rotline.localRoadPose').length),0);assert.ok(verify(read().store));await a.shot('actual-bicycle-preview-reconnected')
 console.log('ROTLINE_ACTUAL_BIKE_PREVIEW '+JSON.stringify({road,obstacle:parked.id,firstFrames:first.poses.length,firstTravel:travel,firstSpeed:last.speed,firstSameTick:true,phaseCount:new Set(first.phase.map(m=>m.phase)).size,held510:true,lead:1.35,queued,brakeFrames:braking.poses.length,brakeStart:b0.speed,brakeEnd:b1.speed,brakeTravel:distance(b0,b1),queuedBrake,actualHull:true,actualHullGap:distance(hit,obstacle),peer:true,reconnect:true,noNewPacket:true,sameCamera:true}))
})
