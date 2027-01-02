import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {cpus,availableParallelism} from 'node:os'
import {renderBudgetFixture} from '../tests/render-budget-fixture.ts'
import {distance} from '../worldgen/spatial.ts'
import {weatherAt} from '../survival/weather.ts'
import {playtest} from './playtest.mjs'
// One native current default foot client, current cone/LOS/renderer intact.
// This is an actual baseline, not an AB claim with earlier 4-browser runs.
const ids=[randomUUID(),randomUUID(),randomUUID()],{world,id,fan,origin}=renderBudgetFixture(ids)
const pctl=(a,p)=>{const s=a.slice().filter(Number.isFinite).sort((a,b)=>a-b);return s.length?Math.round(s[Math.min(s.length-1,Math.ceil(s.length*p)-1)]*100)/100:null}
const summarize=a=>({count:a.length,p50:pctl(a,.5),p95:pctl(a,.95),p99:pctl(a,.99),max:pctl(a,1)})
const names=['rotline.draw','rotline.snapshot','rotline.visual','rotline.districtPaint','rotline.dynamicPaint','rotline.environmentPaint','rotline.hudPrepare','rotline.hudPaint']
await playtest({world,port:5501,production:true,viewport:{width:1280,height:720}},async({open})=>{
 const a=await open('current-render-budget',id,{query:'&renderBudget=1'}),page=a.page,kb=page.keyboard
 await page.bringToFront();await a.wait((p,w)=>w.mobs.length===120&&w.roadVehicles.length===11&&w.fires?.length===2&&p.hp>0,'actual current dense world and sole foot profile')
 await page.waitForFunction(()=>performance.getEntriesByName('rotline.infectedViewport').length>0&&performance.getEntriesByName('rotline.localPose').length>0)
 assert.equal(Object.values(a.world.players).filter(p=>p.online).length,1,'one actual online Chromium, no artificial peer load')
 const rain=weatherAt(a.world.t,a.world.region,a.world.geo.seed,a.world.geo.climateProfile,a.world.geo.calendarStart).rain;assert(rain>=.65)
 const nativeIds=new Map(a.world.mobs.map(m=>[m.uid,{x:m.x,y:m.y}])),start={x:a.me.x,y:a.me.y},begun=a.world.t
 assert(distance(start,origin)<.15)
 const initial=await page.evaluate(()=>({tile:performance.getEntriesByName('rotline.infectedTiles').at(-1)?.detail,viewport:performance.getEntriesByName('rotline.infectedViewport').at(-1)?.detail,hw:navigator.hardwareConcurrency}))
 await a.shot('actual-current-render-dense-before')
 // A real held movement window and release. Keep the hero facing the dense
 // forward crowd, rather than turning away and diluting the heavy metrics.
 await page.evaluate(names=>{for(const n of names)performance.clearMeasures(n);for(const n of ['rotline.infectedTiles','rotline.infectedViewport','rotline.localPose','rotline.infectedCone'])performance.clearMarks(n)},names)
 const denseStart=await page.evaluate(()=>performance.now()),forward=[]
 for(let n=0;n<2;n++){
  const before={x:a.me.x,y:a.me.y},tick=a.world.t,from=await page.evaluate(()=>performance.now());await kb.down(fan.dir.key)
  try{await a.wait((p,w)=>w.t>=tick+8&&distance(p,before)>.40,'actual held movement toward live crowd',5000)}finally{await kb.up(fan.dir.key)}
  const until=await page.evaluate(()=>performance.now());forward.push({from,until,start:before,end:{x:a.me.x,y:a.me.y}})
  const stopped={x:a.me.x,y:a.me.y},t0=a.world.t;await a.wait((p,w)=>w.t>=t0+9&&distance(p,stopped)<.28,'actual release under dense animated field',5000)
 }
 const denseEnd=await page.evaluate(()=>performance.now());await a.shot('actual-current-render-dense-motion')
 // Real reverse/turn and release after the dense measurement. Existing cone
 // should hide what is genuinely behind; do not lower dense p95 with this.
 const reverse={a:'d',d:'a',w:'s',s:'w'}[fan.dir.key],r0={x:a.me.x,y:a.me.y},rt=a.world.t
 await kb.down(reverse);try{await a.wait((p,w)=>w.t>=rt+6&&distance(p,r0)>.28,'actual reverse turn',5000)}finally{await kb.up(reverse)}
 const r1={x:a.me.x,y:a.me.y},rTick=a.world.t;await a.wait((p,w)=>w.t>=rTick+6&&distance(p,r1)<.28,'real turn release after measurement',5000)
 await a.shot('actual-current-render-real-turn')
 const sample=await page.evaluate(({names,denseStart,denseEnd,forward})=>{
  const measures=Object.fromEntries(names.map(n=>[n,performance.getEntriesByName(n).map(e=>({at:e.startTime,ms:e.duration}))]))
  const marks=n=>performance.getEntriesByName(n).map(e=>({at:e.startTime,...e.detail})),tiles=marks('rotline.infectedTiles'),viewport=marks('rotline.infectedViewport'),pose=marks('rotline.localPose'),cones=marks('rotline.infectedCone'),draw=measures['rotline.draw']
  // Correlate actual contiguous paint intervals with the real held key
  // windows and actual render marks. Counts and durations are not guessed.
  const frames=draw.map((f,i)=>{const end=draw[i+1]?.at??Infinity;return {...f,tiles:tiles.find(e=>e.at>=f.at&&e.at<end),viewport:viewport.find(e=>e.at>=f.at&&e.at<end),pose:pose.find(e=>e.at>=f.at&&e.at<end),cone:cones.find(e=>e.at>=f.at&&e.at<end),interval:i?f.at-draw[i-1].at:0,held:forward.findIndex(q=>f.at>=q.from&&f.at<q.until)}})
  const dense=frames.filter(f=>f.at>=denseStart&&f.at<denseEnd),moving=dense.filter(f=>f.held>=0&&f.pose?.motion?.pace>.3),movingIntervals=moving.filter((f,i)=>i>0&&f.held===moving[i-1].held&&Math.abs(f.at-moving[i-1].at-f.interval)<.1).map(f=>f.interval)
  const selected=Object.fromEntries(Object.entries(measures).map(([k,a])=>[k,a.filter(e=>e.at>=denseStart&&e.at<denseEnd).map(e=>e.ms)]))
  return {dense,moving,movingIntervals,selected,allFrames:frames.length,heapMiB:performance.memory?Math.round(performance.memory.usedJSHeapSize/1048576):null}
 },{names,denseStart,denseEnd,forward})
 const state=a.world,moved=state.mobs.filter(m=>nativeIds.has(m.uid)&&distance(m,nativeIds.get(m.uid))>.12).length,travel=forward.reduce((n,f)=>n+distance(f.start,f.end),0),drawn=sample.dense.map(f=>f.tiles?.drawn??0),eligible=sample.dense.map(f=>f.viewport?.eligible??0),denseDraw=sample.dense.map(f=>f.ms),movingDraw=sample.moving.map(f=>f.ms)
 assert(sample.dense.length>=30&&sample.moving.length>=12&&sample.movingIntervals.length>=8,'actual dense animation and genuine held frame sample '+JSON.stringify({dense:sample.dense.length,moving:sample.moving.length,gaps:sample.movingIntervals.length}))
 assert(travel>1.3&&moved>=100&&state.mobs.filter(m=>m.hp>0).length>=100,'real player and live hostile movement, no invulnerability')
 assert(Math.max(...eligible)>=105&&Math.max(...drawn)>=85,'actual dense current FOV and viewport, do not confuse simulated with drawn '+JSON.stringify({eligible:Math.max(...eligible),drawn:Math.max(...drawn)}))
 assert.equal(Object.values(state.players).filter(p=>p.online).length,1)
 const report={actualRegion:state.region,hardware:{cpu:cpus()[0]?.model,parallelism:availableParallelism(),browserCores:initial.hw,viewport:[1280,720]},preparedVisible:120,nativeLiveStart:nativeIds.size,nativeLiveEnd:state.mobs.filter(m=>m.hp>0).length,moved,actualRain:rain,fires:state.fires?.length,vehicles:state.roadVehicles.length+1,playerHp:a.me.hp,actualTravel:travel,ticks:state.t-begun,frames:sample.dense.length,movingFrames:sample.moving.length,actualEligible:summarize(eligible),actualDrawn:summarize(drawn),maxDenseDrawn:Math.max(...drawn),draw:summarize(denseDraw),heldDraw:summarize(movingDraw),frameInterval:summarize(sample.dense.slice(1).map(f=>f.interval)),heldInterval:summarize(sample.movingIntervals),drawAtLeast85:summarize(sample.dense.filter(f=>(f.tiles?.drawn??0)>=85).map(f=>f.ms)),stages:Object.fromEntries(Object.entries(sample.selected).map(([k,a])=>[k,summarize(a)])),initialTile:initial.tile,heapMiB:sample.heapMiB,actualTurn:true,actualRelease:true}
 console.log('ROTLINE_CURRENT_RENDER_BUDGET '+JSON.stringify(report))
 // Do not turn a measured budget miss into an uninformative CI failure; the
 // exact numeric acceptance is a project decision and is reported as such.
})
