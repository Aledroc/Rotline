import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {continuousMotionFixture} from '../tests/continuous-motion-fixture.ts'
import {distance} from '../worldgen/spatial.ts'
import {playtest} from './playtest.mjs'
const ids=[randomUUID(),randomUUID()],{world,fixture}=continuousMotionFixture(ids),key=fixture.direction.key
const close=(a,b,tol=1e-6)=>Math.abs(a-b)<tol
const expectedRadius=z=>Math.SQRT2*Math.hypot(1280/2,720)/z+5
const aimVector=(z,x=900-640,y=400-360)=>({x:x/(2*z)+y/z,y:x/(2*z)-y/z})
const p95=a=>a.length?a.slice().sort((x,y)=>x-y)[Math.ceil(a.length*.95)-1]:0
await playtest({world,port:5487,production:true},async({open})=>{
 const wire=[],a=await open('camera-native',ids[0],{beforeGoto:page=>page.on('websocket',socket=>{
  if(new URL(socket.url()).pathname!=='/play')return
  socket.on('framesent',({payload})=>{const p=JSON.parse(payload.toString());if(Number.isSafeInteger(p.inputSeq))wire.push(p)})
 })}),peer=await open('camera-peer',ids[1])
 const page=a.page,kb=page.keyboard,mouse=page.mouse
 const starts=()=>page.evaluate(()=>performance.getEntriesByName('rotline.cameraZoomStart').map(e=>({at:e.startTime,...e.detail})))
 const marks=()=>page.evaluate(()=>performance.getEntriesByName('rotline.cameraZoom').map(e=>({at:e.startTime,...e.detail})))
 const waitSettled=async n=>page.waitForFunction(count=>{
  const starts=performance.getEntriesByName('rotline.cameraZoomStart'),start=starts.at(count-1)
  return starts.length>=count&&!!start&&performance.getEntriesByName('rotline.cameraZoom').some(e=>e.startTime>=start.startTime&&e.detail.settled&&e.detail.zoom===start.detail.target)
 },n,{timeout:3500})
 await page.bringToFront();await a.wait((_,w)=>Number.isSafeInteger(w.inputAck)&&w.players[ids[1]].online,'actual initial input ACK and peer')
 await page.waitForFunction(()=>performance.getEntriesByName('rotline.localPose').length>0)
 await mouse.move(900,400)
 const initial={...a.me},seq0=wire.at(-1)?.inputSeq??0,startWall=Date.now()
 await a.shot('actual-camera-before')
 await kb.down(key)
 try{
  // First input is a trusted Chromium wheel. Schedule the timing-critical
  // opposite DOM WheelEvent in the same live page, immediately after the
  // first actual intermediate canvas paint, without remote harness RTT.
  // This is explicitly a synthetic DOM reverse, not a direct state edit;
  // every other wheel below uses trusted Chromium input.
  await page.evaluate(()=>{
   const observer=new PerformanceObserver(list=>{
    if(!list.getEntries().some(e=>e.name==='rotline.cameraZoom'&&e.detail.zoom<21&&e.detail.zoom>19))return
    observer.disconnect()
    document.querySelector('canvas').dispatchEvent(new WheelEvent('wheel',{deltaY:-100,clientX:900,clientY:400,bubbles:true,cancelable:true}))
   })
   observer.observe({type:'mark'})
  })
  await mouse.wheel(0,100)
  await page.waitForFunction(()=>performance.getEntriesByName('rotline.cameraZoomStart').length>=2)
  await waitSettled(2)
  const [out,back]=await starts(),trace=await marks()
  assert(out&&out.from===21&&out.target===19&&close(out.viewRadius,expectedRadius(19)))

  assert(back.from<21&&back.from>19&&close(back.target,back.from+2),'actual reverse from rendered intermediate '+JSON.stringify(back))
  const firstPaints=trace.filter(e=>e.at>=out.at&&e.at<back.at),secondPaints=trace.filter(e=>e.at>=back.at)
  assert(firstPaints.length>=1&&secondPaints.length>=3&&secondPaints.at(-1).settled)
  assert(firstPaints.every((e,i)=>e.zoom>=19&&e.zoom<=21&&(!i||e.zoom<=firstPaints[i-1].zoom)))
  assert(secondPaints.every((e,i)=>e.zoom>=back.from-1e-8&&e.zoom<=back.target+1e-8&&(!i||e.zoom>=secondPaints[i-1].zoom)))
  const inputs=wire.filter(p=>p.inputSeq>seq0),elapsed=Date.now()-startWall
  assert(inputs.some(p=>close(p.viewRadius,expectedRadius(19))),'actual larger target interest sent before completion')
  assert(inputs.length<=Math.ceil(elapsed/100)+7,'no every-paint control packets '+inputs.length+' / '+elapsed)
  await a.wait(p=>distance(p,initial)>.15,'actual held movement continues during camera zoom')
 }finally{await kb.up(key)}
 await a.wait((_,w)=>{const release=wire.filter(x=>x.inputSeq>seq0&&x.x===0&&x.y===0).at(-1);return release&&w.inputAck>=release.inputSeq},'authoritative actual held key release')
 await a.shot('actual-camera-reversed')
 // Actual cursor inverse: aim command still uses the rendered scale,
 // while the same first wheel packet already advertises larger target
 // interest. The single settled update uses the new displayed scale.
 await mouse.move(900,400);await mouse.down({button:'right'})
 const beforeAim=wire.at(-1)?.inputSeq??0,aimN=(await starts()).length+1
 await mouse.wheel(0,100);await waitSettled(aimN)
 const aimStart=(await starts()).at(-1),firstAim=aimVector(aimStart.from),lastAim=aimVector(aimStart.target),radius=expectedRadius(aimStart.target)
 const aimPackets=()=>wire.filter(p=>p.inputSeq>beforeAim&&p.aiming&&close(p.viewRadius,radius))
 await a.wait(()=>aimPackets().some(p=>close(p.aimX,firstAim.x)&&close(p.aimY,firstAim.y))&&aimPackets().some(p=>close(p.aimX,lastAim.x)&&close(p.aimY,lastAim.y)),'actual immediate/settled aim inverse uses rendered scales, larger interest first')
 await mouse.up({button:'right'})
 await a.shot('actual-camera-zoomed')
 // A field animation interrupted by map entry is not reused as a map
 // animation. Real map wheel must not produce a field wheel-start marker.
 await mouse.wheel(0,-100)
 const mapStart=(await starts()).length
 await kb.press('m');await page.locator('#hud.mapOpen').waitFor({state:'attached'});await page.locator('#mapPanel').waitFor({state:'visible'});await page.locator('canvas.mapPointer').waitFor({state:'attached'})
 const mapField=(await marks()).at(-1)?.zoom
 await mouse.move(640,350);await mouse.wheel(0,-100);await page.waitForTimeout(100)
 assert.equal((await starts()).length,mapStart,'map wheel stays separate')
 await kb.press('m');await page.locator('#hud:not(.mapOpen)').waitFor({state:'attached'});await page.locator('#mapPanel').waitFor({state:'hidden'});await page.locator('canvas:not(.mapPointer)').waitFor({state:'attached'})
 await mouse.wheel(0,100);const afterMapN=(await starts()).length;await waitSettled(afterMapN)
 const afterMap=(await starts()).at(-1)
 assert(close(afterMap.from,mapField),'field zoom resumes from last actual field canvas when map closes')
 // World movement and physical obstruction remain authoritative after
 // rapid zoom/reverse and map toggles, not affected by projection scale.
 await kb.down(key)
 try{
  await a.wait(p=>distance(p,fixture.wall)<.55,'real native path reaches actual wall',12000)
  const t=a.world.t;await a.wait((_,w)=>w.t>=t+14,'real wall under held key')
  const blocked={...a.me},n=a.world.t;await a.wait((_,w)=>w.t>=n+8,'second native wall window')
  assert(distance(a.me,blocked)<.06)
 }finally{await kb.up(key)}
 // Interrupt camera and held input together by focus loss; neither is
 // replayed after the actual native reconnect.
 await mouse.wheel(0,-100)
 await kb.down(fixture.direction.back);await page.waitForTimeout(40)
 await page.evaluate(()=>window.dispatchEvent(new Event('blur')));await kb.up(fixture.direction.back)
 await page.waitForTimeout(350)
 const stopped={x:a.me.x,y:a.me.y,t:a.world.t},frames=a.frames
 await a.wait((p,w)=>w.t>=stopped.t+6&&distance(p,stopped)<.12,'actual blur release')
 const trace=await marks(),runs=await starts()
 await page.reload();await page.locator('#enter').waitFor();await a.enter();await a.wait(()=>a.frames>frames,'actual profile reconnect')
 await page.waitForTimeout(300);assert(distance(a.me,stopped)<.15)
 await mouse.wheel(0,100);await page.waitForFunction(()=>performance.getEntriesByName('rotline.cameraZoomStart').length===1)
 assert.equal((await starts())[0].from,21,'clean camera state after native reconnect')
 await waitSettled(1)
 console.log('ROTLINE_ACTUAL_CAMERA_ZOOM '+JSON.stringify({region:world.region,first:runs[0],reverse:runs[1],aim:aimStart,afterMap,paintFrames:trace.length,reverseInput:'DOM WheelEvent immediately after actual paint; other wheels Chromium trusted',actualAngles:trace.map(v=>v.zoom),inputPackets:wire.length,actualWall:true,blurStopped:true,reconnect:true,p95PaintInterval:p95(trace.slice(1).map((m,i)=>m.at-trace[i].at).filter(n=>n<200))}))
})
