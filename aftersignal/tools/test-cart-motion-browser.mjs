import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {cartMotionFixture} from '../tests/cart-motion-fixture.ts'
import {cartSpeedFactor} from '../inventory/cart-service.ts'
import {verify,rootOf} from '../inventory/ledger.ts'
import {distance} from '../worldgen/spatial.ts'
import {playtest} from './playtest.mjs'
const ids=[randomUUID(),randomUUID()],{world,fixture,cart,cargo,condition}=cartMotionFixture(ids),key=fixture.direction.key
const p95=a=>a.length?a.slice().sort((x,y)=>x-y)[Math.ceil(a.length*.95)-1]:0
await playtest({world,port:5485,production:true},async({open,read})=>{
 const wire=[],a=await open('cart-local-motion',ids[0],{beforeGoto:async page=>{
  page.on('websocket',socket=>{if(new URL(socket.url()).pathname!=='/play')return;socket.on('framesent',({payload})=>{const p=JSON.parse(payload.toString());if(Number.isSafeInteger(p.inputSeq))wire.push(p)})})
  await page.addInitScript(()=>{
   const Native=WebSocket,send=Native.prototype.send
   let hold=false,replaying=false,pending=[],nextDue=0,serial=0
   globalThis.cartStall=()=>{hold=true;pending=[];return performance.now()}
   globalThis.cartResume=()=>{hold=false;replaying=true;const ws=globalThis.cartSocket,messages=pending;pending=[];for(const data of messages)ws.dispatchEvent(new MessageEvent('message',{data}));replaying=false;return messages.length}
   window.WebSocket=class extends Native{
    constructor(url,...args){super(url,...args);if(new URL(String(url),location.href).pathname!=='/play')return
     globalThis.cartSocket=this;nextDue=0;pending=[];hold=false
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
 }}),peer=await open('cart-motion-peer',ids[1],{query:'&prediction=grant'})
 const page=a.page,kb=page.keyboard,kit=page.locator('#kit')
 await page.bringToFront();await a.wait((_,w)=>Number.isSafeInteger(w.inputAck)&&w.players[ids[1]].online,'actual initial ACK and peer')
 assert.equal(a.world.region,world.region)
 await kb.press('i');await kit.waitFor();await kit.locator('[data-rail="1"]').click()
 await kit.locator('#kitNearbyTabs .groundTab').click()
 const item=kit.locator('#kitNearbyList [data-id="'+cart.id+'"]')
 await item.waitFor();await item.click();await kit.locator('#kitUse:enabled').waitFor()
 const n=a.receipts.length;await kit.locator('#kitUse').click()
 await a.wait(p=>a.receipts.length>n&&p.carry?.cart&&p.carry.cartCondition===condition,'actual physical loaded worn cart pickup')
 assert.equal(a.receipts.at(-1).code,'OK')
 let s=read().store;assert.equal(rootOf(s,s.items[cart.id]).owner,ids[0]);assert.equal(s.items[cargo.id].parent,cart.id);assert.equal(s.items[cart.id].durability,condition);assert(verify(s))
 await peer.wait((_,w)=>w.players[ids[0]].carry?.cart&&w.players[ids[0]].carry.cartCondition===condition,'peer sees real same worn cart')
 await kb.press('Escape');await kit.waitFor({state:'hidden'});await page.mouse.move(640,560)
 for(let i=0;i<3;i++){await page.mouse.wheel(0,-100);await page.waitForTimeout(20)}
 await page.evaluate(()=>performance.clearMarks('rotline.localPose'))
 await page.waitForFunction(()=>performance.getEntriesByName('rotline.localPose').length>0,undefined,{timeout:3500})
 const expected=2.45*cartSpeedFactor(condition)*(a.me.carry.massG>a.me.carry.comfortG ? .85 : 1)
 const start=await page.evaluate(()=>{performance.clearMarks('rotline.localPose');performance.clearMeasures('rotline.draw');return globalThis.cartStall()})
 await kb.down(key);await page.waitForTimeout(510)
 const marks=await page.evaluate(t=>performance.getEntriesByName('rotline.localPose').filter(e=>e.startTime>=t).map(e=>({time:e.startTime,...e.detail})),start)
 const costs=await page.evaluate(t=>performance.getEntriesByName('rotline.draw').filter(e=>e.startTime>=t).map(e=>e.duration),start)
 assert(marks.length>=5,'real cart display keeps moving before fresh server snapshot')
 const first=marks[0],last=marks.at(-1),travel=distance(first,last)
 assert.equal(new Set(marks.map(m=>m.tick)).size,1);assert(travel>.4&&travel<=expected*.65,'actual bounded local cart movement at worn speed')
 assert(marks.some(m=>Math.abs(m.motion.pace-expected)<.15),'real cart condition alters immediate gait')
 assert(marks.every(m=>Math.hypot(m.x-m.authoritativeX,m.y-m.authoritativeY)<=2.7001))
 assert(a.world.t>last.tick,'real server continues while application receive stalls')
 const releasedAt=await page.evaluate(()=>performance.now());await kb.up(key)
 await page.waitForFunction(t=>performance.getEntriesByName('rotline.localPose').some(e=>e.startTime>=t&&e.detail.motion.pace===0),releasedAt,{timeout:350})
 const stop=await page.evaluate(t=>performance.getEntriesByName('rotline.localPose').filter(e=>e.startTime>=t).map(e=>e.detail).at(-1),releasedAt)
 assert(stop&&stop.motion.pace===0&&stop.tick===first.tick,'real local release before resumed authority')
 const replayed=await page.evaluate(()=>globalThis.cartResume());assert(replayed>=3)
 await a.wait((_,w)=>{const release=wire.find(p=>p.x===0&&p.y===0&&p.inputSeq>last.seq);return release&&w.inputAck>=release.inputSeq},'authoritative actual cart release')
 const parked={...a.me},parkTick=a.world.t;await a.wait((p,w)=>w.t>=parkTick+8&&distance(p,parked)<.12,'actual cart stops after release')
 await page.waitForFunction(()=>{const e=performance.getEntriesByName('rotline.localPose').at(-1)?.detail;return e&&e.motion.pace===0&&Math.hypot(e.x-e.authoritativeX,e.y-e.authoritativeY)<.18},undefined,{timeout:3500})
 const reconciled=await page.evaluate(()=>performance.getEntriesByName('rotline.localPose').at(-1).detail)
 console.log('ROTLINE_CART_STALL_PROOF '+JSON.stringify({condition,expected,frames:marks.length,travel,release:stop.motion.pace,reconciledError:Math.hypot(reconciled.x-reconciled.authoritativeX,reconciled.y-reconciled.authoritativeY),cartOnly:fixture.cartOnly}))
 await kb.down(key)
 try{
  await page.waitForTimeout(180);await a.shot('actual-cart-native-motion')
  await a.wait(p=>distance(p,fixture.wall)<.55,'real cart follows actual wider route into wall/opening',12000)
  const t=a.world.t;await a.wait((_,w)=>w.t>=t+14,'real continued held cart at obstruction')
  const blocked={...a.me},t2=a.world.t;await a.wait((_,w)=>w.t>=t2+8,'second true cart blocked window')
  assert(distance(a.me,blocked)<.05,'server actual cart capsule cannot cross')
  await page.waitForFunction(()=>{const e=performance.getEntriesByName('rotline.localPose').at(-1)?.detail;return e&&e.motion.pace===0&&Math.hypot(e.x-e.authoritativeX,e.y-e.authoritativeY)<.13},undefined,{timeout:3500})
  await a.shot('actual-cart-blocked-wider-route')
 }finally{await kb.up(key)}
 // Drop the exact loaded cart through native equipment drag, not a crafted
 // packet. The local prediction basis must change to normal foot only on
 // server confirmation; the physical cargo IDs/durability stay on ground.
 await kb.press('i');await kit.waitFor();await kit.locator('[data-rail="1"]').click()
 const gear=kit.locator('#kitEquipped [data-gear="'+cart.id+'"]');await gear.waitFor()
 await gear.dragTo(kit.locator('#kitNearbyTabs .groundTab'))
 await a.wait(p=>!p.carry.cart,'real cart detach from equipped trailer')
 await peer.wait((_,w)=>!w.players[ids[0]].carry.cart,'peer sees actual detach')
 s=read().store;assert.equal(rootOf(s,s.items[cart.id]).kind,'ground');assert.equal(s.items[cargo.id].parent,cart.id);assert.equal(s.items[cart.id].durability,condition);assert(verify(s))
 await kb.press('Escape');await kit.waitFor({state:'hidden'});await page.mouse.move(640,560);await page.waitForTimeout(260)
 let afterFoot=0
 if(fixture.cartOnly){const from={...a.me};await kb.down(key);try{await a.wait(p=>distance(p,from)>.4,'normal foot crosses the actual wider-cart obstruction',6000);afterFoot=distance(a.me,from)}finally{await kb.up(key)}}
 await page.waitForTimeout(350)
 const before={...a.me},frames=a.frames;await page.reload();await page.locator('#enter').waitFor();await a.enter();await a.wait(()=>a.frames>frames,'actual profile reconnect')
 await page.waitForTimeout(350);assert(distance(a.me,before)<.15&&!a.me.carry.cart,'no old cart/held input replay on new connection')
 console.log('ROTLINE_ACTUAL_CART_CONTINUOUS '+JSON.stringify({region:world.region,plan:fixture.plan,cartId:cart.id,cargoId:cargo.id,condition,expected,cartOnly:fixture.cartOnly,preflightCartTravel:fixture.travel,preflightFootGain:fixture.footGain,actualFootAfterDrop:afterFoot,stallFrames:marks.length,stallTravel:travel,stallIntervalP95:p95(marks.slice(1).map((m,i)=>m.time-marks[i].time)),stallDrawP95:p95(costs),stalledTick:first.tick,releasePace:stop.motion.pace,reconciledError:Math.hypot(reconciled.x-reconciled.authoritativeX,reconciled.y-reconciled.authoritativeY),queued:replayed,actualSameCargo:true}))
})
