import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {graspMotionFixture} from '../tests/grasp-motion-fixture.ts'
import {distance} from '../worldgen/spatial.ts'
import {playtest} from './playtest.mjs'
// Two tightly scoped real native game journeys in isolated prepared
// training saves with actual existing infected and native beginGrasp:
// pending escape and actually locked manual resistance.
const firstIds=[randomUUID(),randomUUID()],first=graspMotionFixture(firstIds),uid=first.z.uid
const mob=(w,id)=>w.mobs.find(z=>z.uid===id)
await playtest({world:first.world,port:5498,production:true},async({open,read})=>{
 const wire=[],a=await open('grasp-pending-native',firstIds[0],{enter:false,beforeGoto:async page=>{
  page.on('websocket',socket=>{if(new URL(socket.url()).pathname!=='/play')return;socket.on('framesent',({payload})=>{const p=JSON.parse(payload.toString());if(Number.isSafeInteger(p.inputSeq))wire.push(p)})})
  await page.addInitScript(()=>{
   const Native=WebSocket,send=Native.prototype.send
   let hold=false,replaying=false,delayOn=false,pending=[],nextDue=0,serial=0,armed=true,stalledAt=NaN
   globalThis.graspDelay=on=>{delayOn=on}
   globalThis.graspStalledAt=()=>stalledAt
   // Arm before the actual game entry; a slow initial page wait must not
   // consume the real .8s native windup. Hold *only* after the first real
   // eligible Canvas observation, never synthesize an actor or a frame.
   new PerformanceObserver(list=>{
    if(!armed)return
    for(const entry of list.getEntries()){
     const m=entry.detail
     if(entry.name==='rotline.ownGraspPose'&&m?.mode==='pending'&&m.predicted&&m.until-m.tick>=8){
      armed=false;hold=true;delayOn=true;pending=[];stalledAt=performance.now();performance.clearMarks('rotline.ownGraspPose');break
     }
    }
   }).observe({type:'mark'})
   globalThis.graspResume=()=>{hold=false;replaying=true;const ws=globalThis.graspSocket,messages=pending;pending=[];for(const data of messages)ws.dispatchEvent(new MessageEvent('message',{data}));replaying=false;return messages.length}
   window.WebSocket=class extends Native{
    constructor(url,...args){super(url,...args);if(new URL(String(url),location.href).pathname!=='/play')return
     globalThis.graspSocket=this;nextDue=0;pending=[];hold=false;delayOn=false
     this.addEventListener('message',e=>{if(hold&&!replaying){pending.push(e.data);if(pending.length>32)throw Error('test stall exceeded packet bound');e.stopImmediatePropagation()}})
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
 }})
 const page=a.page,kb=page.keyboard
 await page.bringToFront()
 await Promise.all([a.enter(),page.waitForFunction(()=>Number.isFinite(globalThis.graspStalledAt()),undefined,{timeout:5000})])
 const start=await page.evaluate(()=>globalThis.graspStalledAt())
 await kb.down('d')
 const before={...a.me}
 await page.waitForTimeout(95)
 const marks=await page.evaluate(t=>performance.getEntriesByName('rotline.ownGraspPose').filter(e=>e.startTime>=t).map(e=>({time:e.startTime,...e.detail})),start)
 assert(marks.length>=2,'actual native local pending frames '+JSON.stringify(marks))
 const m0=marks[0],m1=marks.at(-1),travel=distance(m0,m1)
 assert.equal(new Set(marks.map(m=>m.tick)).size,1)
 assert(marks.every(m=>m.mode==='pending'&&m.predicted&&m.until-m.tick>=6&&Math.hypot(m.x-m.authoritativeX,m.y-m.authoritativeY)<=.4501))
 assert(travel>.035&&travel<=.45,'actual small local movement while real windup still mobile '+travel)
 await a.shot('actual-pending-grasp-short-local-motion')
 const queued=await page.evaluate(()=>globalThis.graspResume());assert(queued>=1,'real authoritative packet was held')
 try{
  await a.wait((p,w)=>!mob(w,uid)?.grab&&distance(p,mob(w,uid))>1.25&&distance(p,before)>.2,'actual physical server escape before lock',3500)
  assert(a.me.hp===100&&!a.me.vital.down,'no invented escape or injury')
  await a.wait((p,w)=>distance(p,mob(w,uid))>2.2,'actual continued walk away',3500)
 }finally{await kb.up('d')}
 await a.wait((_,w)=>{const release=wire.find(p=>p.x===0&&p.y===0&&p.inputSeq>m1.seq);return release&&w.inputAck>=release.inputSeq},'actual release acknowledgement')
 await page.evaluate(()=>globalThis.graspDelay(false))
 const stopped={...a.me},t0=a.world.t;await a.wait((p,w)=>w.t>=t0+5&&distance(p,stopped)<.12,'actual stop after true escape')
 assert.equal(read().players[a.id].vital.exposures.filter(x=>x.kind==='bite').length,0)
 const peer=await open('grasp-pending-peer',firstIds[1])
 await peer.wait((_,w)=>w.players[a.id].online&&!mob(w,uid)?.grab&&distance(w.players[a.id],a.me)<.15,'peer sees real confirmed escape, not speculative motion')
 await a.page.bringToFront();await a.shot('actual-pending-grasp-escaped')
 console.log('ROTLINE_ACTUAL_PENDING_GRASP '+JSON.stringify({uid,actualDeadline:m0.until,remaining:m0.until-m0.tick,frames:marks.length,travel,queued,actualEscape:true,peer:true,hp:a.me.hp}))
})
const lockedIds=[randomUUID(),randomUUID()],second=graspMotionFixture(lockedIds,true),lockedUid=second.z.uid
await playtest({world:second.world,port:5499,production:true},async({open,read})=>{
 const a=await open('grasp-locked-native',lockedIds[0],{enter:false}),page=a.page,kb=page.keyboard
 await page.bringToFront();await a.enter()
 await a.wait((_,w)=>mob(w,lockedUid)?.grab?.locked===true,'actual authoritative locked grasp')
 assert.equal(mob(a.world,lockedUid).grab.windupUntil,undefined)
 const fixed={...a.me},tick=a.world.t,start=await page.evaluate(()=>{performance.clearMarks('rotline.ownGraspPose');return performance.now()})
 await kb.down('d');await a.wait((_,w)=>w.t>=tick+3&&mob(w,lockedUid)?.grab?.locked===true,'actual locked held movement ticks');await kb.up('d')
 const marks=await page.evaluate(t=>performance.getEntriesByName('rotline.ownGraspPose').filter(e=>e.startTime>=t).map(e=>e.detail),start)
 assert(marks.length>=2&&marks.every(m=>m.mode==='blocked'&&!m.predicted&&Math.hypot(m.x-m.authoritativeX,m.y-m.authoritativeY)<1e-8),'no predicted movement or buffered escape after real lock')
 assert(distance(a.me,fixed)<1e-8,'authority immobilizes the same hero')
 await a.shot('actual-locked-grasp-no-fake-motion')
 // Real Space resistance spends real energy and only server can release.
 await kb.down('Space')
 try{
  await a.wait((_,w)=>!mob(w,lockedUid)?.grab,'actual manual resistance release',5500)
 }finally{await kb.up('Space')}
 const saved=read().players[a.id]
 assert(saved.energy<100&&saved.vital.exposures.filter(x=>x.kind==='bite').length===0,'real energy debit and actual release, no fabricated bite outcome')
 const peer=await open('grasp-locked-peer',lockedIds[1])
 await peer.wait((_,w)=>w.players[a.id].online&&!mob(w,lockedUid)?.grab,'peer sees actual server release')
 await a.page.bringToFront();await a.shot('actual-locked-grasp-released-by-space')
 const p={...a.me},frames=a.frames;await page.reload();await page.locator('#enter').waitFor();await a.enter();await a.wait(()=>a.frames>frames,'actual profile reconnect')
 await page.waitForTimeout(300);assert(distance(a.me,p)<.15,'no stale held escape movement after reconnect')
 console.log('ROTLINE_ACTUAL_LOCKED_GRASP '+JSON.stringify({uid:lockedUid,frames:marks.length,lockedTravel:distance(fixed,p),energy:saved.energy,actualSpaceRelease:true,peer:true,reconnect:true}))
})
