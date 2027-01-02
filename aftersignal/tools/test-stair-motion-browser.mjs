import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {stairMotionFixture} from '../tests/stair-motion-fixture.ts'
import {distance} from '../worldgen/spatial.ts'
import {playtest} from './playtest.mjs'
// Actual current linked stair in the bundled map, actual native 1.2s actions;
// inject the SAME ordered 150ms outbound delay on every live /play payload.
// This is not a reordered or independently delayed discrete action fixture.
const ids=[randomUUID(),randomUUID()],{world,route}=stairMotionFixture(ids)
const netDelay=150
await playtest({world,port:5500,production:true,viewport:{width:1280,height:720}},async({open})=>{
 const raw=[],a=await open('stair-motion-native',ids[0],{query:'&floorMotion=1',beforeGoto:async page=>{
  page.on('websocket',socket=>{if(new URL(socket.url()).pathname!=='/play')return;socket.on('framesent',({payload})=>{const p=JSON.parse(payload.toString());if(Number.isSafeInteger(p.inputSeq)||p.key==='RoomUse')raw.push(p)})})
  await page.addInitScript(delay=>{
   const Native=WebSocket,send=Native.prototype.send
   let enabled=false,seq=0,waiting=[],timer,proof=[]
   globalThis.stairDelay=()=>{enabled=true;proof=[]}
   globalThis.stairWire=()=>proof.map(p=>({...p}))
   const flush=()=>{
    timer=undefined
    while(waiting.length&&waiting[0].due<=performance.now()+.1){
     const row=waiting.shift();if(row.ws.readyState===1){send.call(row.ws,row.data);if(row.proof)row.proof.sent=performance.now()}
    }
    if(waiting.length)timer=setTimeout(flush,Math.max(0,waiting[0].due-performance.now()))
   }
   Native.prototype.send=function(data){
    if(!enabled||new URL(this.url).pathname!=='/play')return send.call(this,data)
    let p;try{p=typeof data==='string'?JSON.parse(data):null}catch{}
    const at=performance.now(),row={ws:this,data,due:at+delay}
    if(p&&(Number.isSafeInteger(p.inputSeq)||p.key==='RoomUse')){
     row.proof={order:++seq,at,inputSeq:p.inputSeq,x:p.x,y:p.y,key:p.key,op:p.intent?.op,subject:p.intent?.subject};proof.push(row.proof)
     if(proof.length>256)throw Error('bounded stair test wire unexpectedly filled')
    }
    waiting.push(row);if(waiting.length>64)throw Error('bounded stair test FIFO unexpectedly filled')
    if(timer===undefined)timer=setTimeout(flush,delay)
   }
  },netDelay)
 }}),peer=await open('stair-motion-peer',ids[1])
 const page=a.page,kb=page.keyboard
 await page.bringToFront();await a.wait((p,w)=>p.level===0&&w.players[ids[1]].online&&Number.isSafeInteger(w.inputAck),'actual ground stair and peer')
 await page.waitForFunction(()=>performance.getEntriesByName('rotline.floorMotion').at(-1)?.detail?.paintedFloor===0)
 for(let n=0;n<3;n++)await page.mouse.wheel(0,-100)
 await page.waitForTimeout(300);await a.shot('actual-stair-ground-before-held')
 const choose=async(subject,op)=>{
  const buttons=page.locator('#actions button[data-choice]'),index=await buttons.evaluateAll((items,v)=>items.findIndex(b=>{const [subject,op]=JSON.parse(b.dataset.choice);return subject===v.subject&&op===v.op&&b.getAttribute('aria-disabled')==='false'}),{subject,op})
  assert(index>=0,'exact current native available '+op+' '+subject);await buttons.nth(index).click()
 }
 const proof=async()=>page.evaluate(()=>globalThis.stairWire())
 const begin=async()=>page.evaluate(()=>{globalThis.stairDelay();performance.clearMarks('rotline.floorMotion');return performance.now()})
 async function paintedFloor(level,point,since){
  await page.waitForFunction(({level,point,since})=>performance.getEntriesByName('rotline.floorMotion').some(e=>e.startTime>=since&&e.detail.level===level&&e.detail.paintedFloor===level&&Math.hypot(e.detail.x-point.x,e.detail.y-point.y)<.015),{level,point,since},{timeout:5000})
  const p={...a.me},t0=a.world.t
  await a.wait((q,w)=>w.t>=t0+8&&q.level===level&&distance(q,p)<.12,'authoritative stop after actual stair action')
  await page.waitForFunction(({level,since,tick})=>performance.getEntriesByName('rotline.floorMotion').some(e=>e.startTime>=since&&e.detail.level===level&&e.detail.tick>=tick),{level,since,tick:t0+6},{timeout:5000})
  const frames=await page.evaluate(t=>performance.getEntriesByName('rotline.floorMotion').filter(e=>e.startTime>=t).map(e=>({at:e.startTime,...e.detail})),since),first=frames.findIndex(x=>x.level===level)
  assert(first>=0);const tail=frames.slice(first)
  assert(tail.length>=5&&tail.every(x=>x.level===level&&x.paintedFloor===level&&x.plan===(level?route.upper.owner:route.ground.owner)&&Math.hypot(x.x-x.authoritativeX,x.y-x.authoritativeY)<.12),'actual destination camera/floor immediate, no old floor or held replay '+JSON.stringify(tail.slice(0,3)))
  assert(distance(p,point)<.015,'exact physical reciprocal stair destination')
  return {firstTick:tail[0].tick,frames:tail.length,maxCameraError:Math.max(...tail.map(x=>Math.hypot(x.x-x.authoritativeX,x.y-x.authoritativeY)))}
 }
 const start={x:a.me.x,y:a.me.y,level:a.me.level},since=await begin(),wireStart=raw.length
 // Hold real crouched motion BEFORE E; the actual 310ms context menu clears
 // the pressed key. Physical keyup follows the observed menu neutral packet.
 await kb.down('c');await kb.down(route.dir.key);await page.waitForTimeout(40);await kb.down('e')
 await page.locator('#actions header').waitFor()
 const queued=await proof(),moving=queued.find(p=>p.inputSeq&&(p.x||p.y)),neutral=queued.find(p=>p.inputSeq&&moving&&p.order>moving.order&&p.x===0&&p.y===0)
 assert(moving&&neutral,'actual menu clears held control before physical release '+JSON.stringify(queued))
 await kb.up('e');await kb.up(route.dir.key);await kb.up('c')
 await a.wait((p,w)=>w.inputAck>=neutral.inputSeq&&distance(p,start)>.12&&distance(p,route.ground.stand)<.95,'real held approach stopped within stair reach')
 const approach=distance(a.me,start);await a.shot('actual-stair-neutral-context-open')
 await choose(route.ground.id,'up')
 await a.wait((p,w)=>p.job?.op==='up'&&p.level===0&&w.inputAck>=neutral.inputSeq,'actual ground waits for authoritative 24 tick ascent')
 assert.equal(a.me.job.until-a.me.job.start,24);const upJob={...a.me.job},upBefore={x:a.me.x,y:a.me.y}
 await a.shot('actual-stair-up-job')
 await a.wait(p=>p.level===1&&!p.job,'actual completed upper floor',5000)
 const up=await paintedFloor(1,route.upper.stand,since);assert(up.firstTick>=upJob.until)
 await peer.wait((_,w)=>w.players[ids[0]].level===1&&distance(w.players[ids[0]],route.upper.stand)<.015,'peer sees actual upper floor/position')
 assert.equal(a.conflicts.length,0)
 const sent=await proof(),firstAction=sent.find(p=>p.key==='RoomUse'&&p.op==='up'),beforeAction=sent.filter(p=>p.order<firstAction?.order).at(-1)
 assert(firstAction&&beforeAction&&beforeAction.x===0&&beforeAction.y===0&&beforeAction.sent<=firstAction.sent,'actual same FIFO neutral before discrete action')
 const actual=raw.slice(wireStart),actionIndex=actual.findIndex(p=>p.key==='RoomUse'&&p.intent?.op==='up');assert(actionIndex>0&&actual[actionIndex-1].x===0&&actual[actionIndex-1].y===0&&actual.filter(p=>p.key==='RoomUse').length===1)
 assert(sent.filter(p=>Number.isFinite(p.sent)).every((p,i,v)=>p.sent-p.at>=netDelay-2&&(i===0||p.sent>=v[i-1].sent)))
 await a.shot('actual-stair-upper-confirmed')
 const upSpot={x:a.me.x,y:a.me.y},frames=a.frames
 await page.reload();await page.locator('#enter').waitFor();await a.enter();await a.wait((p,w)=>a.frames>frames&&p.level===1&&Number.isSafeInteger(w.inputAck),'actual reconnect at same upper floor')
 await page.waitForFunction(()=>performance.getEntriesByName('rotline.floorMotion').at(-1)?.detail?.paintedFloor===1);await page.waitForTimeout(350)
 assert(distance(a.me,upSpot)<.12,'no stale held control on actual reconnection')
 await a.shot('actual-stair-upper-reconnect')
 const downSince=await begin();await a.hold();await choose(route.upper.id,'down')
 await a.wait(p=>p.job?.op==='down'&&p.level===1,'actual upper waits for authoritative descent')
 const downJob={...a.me.job};assert.equal(downJob.until-downJob.start,24)
 await a.wait(p=>p.level===0&&!p.job,'actual completed ground floor',5000)
 const down=await paintedFloor(0,route.ground.stand,downSince);assert(down.firstTick>=downJob.until)
 await peer.wait((_,w)=>w.players[ids[0]].online&&w.players[ids[0]].level===0&&distance(w.players[ids[0]],route.ground.stand)<.015,'peer sees actual return to ground')
 assert.equal(a.conflicts.length,0);await a.shot('actual-stair-ground-return')
 const full=sent.filter(p=>Number.isFinite(p.sent)),minDelay=Math.min(...full.map(p=>p.sent-p.at)),maxDelay=Math.max(...full.map(p=>p.sent-p.at))
 console.log('ROTLINE_ACTUAL_STAIR_MOTION '+JSON.stringify({region:world.region,ground:route.ground.id,upper:route.upper.id,approach,upBefore,upTicks:upJob.until-upJob.start,up,downTicks:downJob.until-downJob.start,down,minimumFifoDelayMs:minDelay,maximumFifoDelayMs:maxDelay,neutralBeforePhysicalRelease:true,neutralBeforeRoomUse:true,peer:true,reconnect:true,noConflicts:true}))
})
