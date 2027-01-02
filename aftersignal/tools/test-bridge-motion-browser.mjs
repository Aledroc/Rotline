import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {bridgeFixture} from '../tests/infected-bridge-fixture.ts'
import {axis,lerp,fraction,distance2} from '../worldgen/shape.ts'
import {distance} from '../worldgen/spatial.ts'
import {playtest} from './playtest.mjs'
// Existing physically traversable published pedestrian bridge, no new
// geometry, synthetic track grant or runtime world mutation. Real input
// starts on the dry ground, enters the actual deck and exits naturally.
const ids=[randomUUID(),randomUUID()],{world,bridge}=bridgeFixture(ids,0),lane=bridge.lane
const dirs=[{keys:['a'],x:-1,y:-1},{keys:['d'],x:1,y:1},{keys:['w'],x:-1,y:1},{keys:['s'],x:1,y:-1},{keys:['a','s'],x:1,y:-3},{keys:['d','w'],x:-1,y:3},{keys:['d','s'],x:3,y:-1},{keys:['a','w'],x:-3,y:1}]
const direction=(dx,dy)=>dirs.reduce((a,b)=>(a.x*dx+a.y*dy)/Math.hypot(a.x,a.y)>(b.x*dx+b.y*dy)/Math.hypot(b.x,b.y)?a:b)
const p95=a=>a.length?a.slice().sort((x,y)=>x-y)[Math.ceil(a.length*.95)-1]:0
async function steer(x,target,near=.16){
 await x.page.bringToFront();const kb=x.page.keyboard;await kb.down('c')
 try{
  for(let i=0;i<125;i++){const dx=target.x-x.me.x,dy=target.y-x.me.y,d=Math.hypot(dx,dy);if(d<near)return
   const n=direction(dx,dy);for(const k of n.keys)await kb.down(k);await x.page.waitForTimeout(d>.6?120:60);for(const k of n.keys.slice().reverse())await kb.up(k);await x.page.waitForTimeout(45)
  }
  assert.fail('native real bridge approach unreachable '+JSON.stringify({target,p:[x.me.x,x.me.y],track:x.me.track,lane:lane.id}))
 }finally{await kb.up('c')}
}
await playtest({world,port:5496,production:true},async({open})=>{
 const wire=[],a=await open('bridge-local-motion',ids[0],{beforeGoto:async page=>{
  page.on('websocket',socket=>{if(new URL(socket.url()).pathname!=='/play')return;socket.on('framesent',({payload})=>{const p=JSON.parse(payload.toString());if(Number.isSafeInteger(p.inputSeq))wire.push(p)})})
  await page.addInitScript(()=>{
   const Native=WebSocket,send=Native.prototype.send
   let hold=false,replaying=false,delayOn=false,pending=[],nextDue=0,serial=0
   globalThis.bridgeDelay=on=>{delayOn=on}
   globalThis.bridgeStall=()=>{hold=true;pending=[];return performance.now()}
   globalThis.bridgeResume=()=>{hold=false;replaying=true;const ws=globalThis.bridgeSocket,messages=pending;pending=[];for(const data of messages)ws.dispatchEvent(new MessageEvent('message',{data}));replaying=false;return messages.length}
   window.WebSocket=class extends Native{
    constructor(url,...args){super(url,...args);if(new URL(String(url),location.href).pathname!=='/play')return
     globalThis.bridgeSocket=this;nextDue=0;pending=[];hold=false;delayOn=false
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
 }}),peer=await open('bridge-motion-peer',ids[1],{query:'&prediction=grant'})
 const page=a.page,kb=page.keyboard
 await page.bringToFront();await a.wait((_,w)=>Number.isSafeInteger(w.inputAck)&&w.players[ids[1]].online,'actual initial input ACK and peer')
 assert.equal(a.world.region,world.region);assert.equal(a.me.track,undefined)
 for(let i=0;i<4;i++){await page.mouse.wheel(0,-100);await page.waitForTimeout(45)}
 await page.waitForTimeout(250);await a.shot('actual-bridge-dry-bank-start')
 await steer(a,bridge.exit,.13);await steer(a,lerp(lane.a,lane.b,.72),.16)
 await a.wait(p=>p.track?.lane===lane.id,'actual native ground entry gives exact bridge receipt')
 await peer.wait((_,w)=>w.players[ids[0]].track?.lane===lane.id,'second real profile observes same exact physical lane')
 await page.waitForTimeout(280)
 const deck=a.me.track.deck,base={...a.me},heading=axis(lane.b,lane.a),dir=direction(heading.x,heading.y)
 await page.waitForFunction(({lane,deck})=>{const e=performance.getEntriesByName('rotline.localPose').at(-1)?.detail;return e?.track?.lane===lane&&e.track.deck===deck&&e.motion.pace===0},{lane:lane.id,deck},{timeout:4000})
 await a.shot('actual-bridge-confirmed-same-deck')
 const start=await page.evaluate(()=>{globalThis.bridgeDelay(true);performance.clearMarks('rotline.localPose');performance.clearMeasures('rotline.draw');return globalThis.bridgeStall()})
 for(const k of dir.keys)await kb.down(k)
 await page.waitForTimeout(510)
 const {marks,costs}=await page.evaluate(t=>({
  marks:performance.getEntriesByName('rotline.localPose').filter(e=>e.startTime>=t).map(e=>({time:e.startTime,...e.detail})),
  costs:performance.getEntriesByName('rotline.draw').filter(e=>e.startTime>=t).map(e=>e.duration)
 }),start)
 const releasedAt=await page.evaluate(()=>performance.now());for(const k of dir.keys.slice().reverse())await kb.up(k)
 assert(marks.length>=5,'real client motion continues while inbound states are held')
 const first=marks[0],last=marks.at(-1),travel=distance(first,last)
 assert.equal(new Set(marks.map(m=>m.tick)).size,1,'no new application state during visual stall')
 assert(travel>.55&&travel<=2.7,'actual safe bridge visual travel '+travel)
 assert(marks.every(m=>m.track?.lane===lane.id&&m.track.deck===deck&&distance2(m,lane.a,lane.b)<=(lane.width/2-.32)**2+1e-8&&fraction(m,lane.a,lane.b)>0&&fraction(m,lane.a,lane.b)<1&&Math.hypot(m.x-m.authoritativeX,m.y-m.authoritativeY)<=2.7001),'same confirmed bridge, no visual rail/deck crossing')
 assert(marks.filter(m=>m.motion.pace>.3).length>=4&&new Set(marks.map(m=>Math.round(m.motion.step*100))).size>3,'actual local gait advances')
 assert(a.world.t>last.tick,'real server keeps stepping independently')
 await page.waitForFunction(t=>performance.getEntriesByName('rotline.localPose').some(e=>e.startTime>=t&&e.detail.motion.pace===0),releasedAt,{timeout:350})
 const stop=await page.evaluate(t=>performance.getEntriesByName('rotline.localPose').filter(e=>e.startTime>=t).map(e=>e.detail).at(-1),releasedAt)
 assert(stop&&stop.motion.pace===0&&stop.tick===first.tick,'release stops own visual gait before server response')
 const queued=await page.evaluate(()=>globalThis.bridgeResume());assert(queued>=3,'real ordered packets were held, not fabricated')
 await a.wait((_,w)=>{const release=wire.find(p=>p.x===0&&p.y===0&&p.inputSeq>last.seq);return release&&w.inputAck>=release.inputSeq},'real server authoritative release after delayed control')
 const parked={...a.me},tick=a.world.t
 await a.wait((p,w)=>w.t>=tick+8&&distance(p,parked)<.12&&p.track?.lane===lane.id,'real server stops on actual confirmed bridge')
 await page.waitForFunction(()=>{const e=performance.getEntriesByName('rotline.localPose').at(-1)?.detail;return e&&e.motion.pace===0&&Math.hypot(e.x-e.authoritativeX,e.y-e.authoritativeY)<.18},undefined,{timeout:3500})
 const reunited=await page.evaluate(()=>performance.getEntriesByName('rotline.localPose').at(-1).detail)
 await page.evaluate(()=>globalThis.bridgeDelay(false))
 await a.shot('actual-bridge-reconciled')
 await peer.wait((_,w)=>w.players[ids[0]].track?.lane===lane.id&&distance(w.players[ids[0]],parked)<.12,'peer receives same confirmed pose, not local speculative position')
 // Actual geometric rail and endpoint guards are proved in focused native
 // geometry; here we follow the connected exit with ordinary trusted input.
 await steer(a,bridge.exit,.13);await steer(a,bridge.end,.18)
 await a.wait(p=>!p.track,'native player actually exits across connected ground end')
 await peer.wait((_,w)=>!w.players[ids[0]].track,'second player sees actual deck release')
 await a.shot('actual-bridge-natural-exit')
 await page.waitForTimeout(300)
 const before={...a.me},frames=a.frames;await page.reload();await page.locator('#enter').waitFor();await a.enter();await a.wait(()=>a.frames>frames,'actual profile reconnect')
 await page.waitForTimeout(350);assert(!a.me.track&&distance(a.me,before)<.15,'no stale deck or held movement after reconnect')
 console.log('ROTLINE_ACTUAL_BRIDGE_CONTINUOUS '+JSON.stringify({region:world.region,lane:lane.id,length:lane.meters,width:lane.width,deck,actualGroundEntry:true,actualGroundExit:true,start:base,stallFrames:marks.length,stallTravel:travel,stallIntervalP95:p95(marks.slice(1).map((m,i)=>m.time-marks[i].time)),stallDrawP95:p95(costs),stalledTick:first.tick,actualServerTick:a.world.t,releasePace:stop.motion.pace,reconciledError:Math.hypot(reunited.x-reunited.authoritativeX,reunited.y-reunited.authoritativeY),queued,peerConfirmed:true,reconnect:true}))
})
