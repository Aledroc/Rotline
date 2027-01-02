import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
import {buildLiveScene} from '../worldgen/loader.ts'
import {landingAnchor} from '../worldgen/landing.ts'
import {planAt,traversable} from '../worldgen/scene.ts'
import {district,spawnHero,clear} from '../sim.ts'
import {readyActor} from '../inventory/state.ts'
import {playtest} from './playtest.mjs'
// Existing genuine bundled Krasnodar geometry from the earlier actual
// selection screenshot. Only a peaceful saved visual fixture (no infected),
// not a fake source or a cold-join capacity test. The actor starts at the
// validated real building approach. Same state in the parent and candidate.
const region='osm-45.04,38.98~map',landing='osm/relation/13262376@0/0/0',family='osm/relation/13262376',id='00000000-0000-4000-8000-000000000841',variant=process.env.ROTLINE_HIGHRISE_VARIANT??'after'
const scene=await buildLiveScene(region,true),start=landingAnchor(scene,landing)
assert.ok(start&&scene.map.header.id===region&&scene.map.header.kind==='osm'&&!scene.map.header.testFixture&&!planAt(scene,start),'genuine bundled approach')
const tower=scene.map.plans.filter(v=>v.building===family);assert.equal(new Set(tower.map(v=>v.level)).size,24)
const world=district(region,scene);world.mobs=[]
world.players[id]=Object.assign(spawnHero(world,'mechanic'),start);readyActor(world,id)
assert.ok(clear(world,start)&&!planAt(scene,start),'physically valid saved outdoor actor')
const directions=[['w',1,-1],['s',-1,1],['a',1,1],['d',-1,-1]]
// The opposite camera is angle2; choose a legal short actual keyboard route
// from the real approach using the same clearance as the native server.
const move=directions.find(([,x,y])=>{const q={x:start.x+x/Math.SQRT2,y:start.y+y/Math.SQRT2,level:0};return clear(world,q)&&!planAt(scene,q)&&traversable(scene,world,start,q,'walk')})
assert.ok(move,'actual outdoor keyboard route')
const results=[]
await playtest({world,production:true,port:5481,viewport:{width:1280,height:720}},async({open})=>{
 const a=await open('foot-highrise',id,{enter:false,region}),p=a.page
 const closes=[],errors=[];let lastSeq=0,releaseAfter,releaseSeq
 p.on('websocket',ws=>{if(new URL(ws.url()).pathname==='/play'){ws.on('close',()=>closes.push('closed'));ws.on('socketerror',e=>errors.push(String(e)));ws.on('framesent',({payload})=>{const frame=JSON.parse(payload.toString());if(!Number.isSafeInteger(frame.inputSeq))return;lastSeq=Math.max(lastSeq,frame.inputSeq);if(releaseAfter!==undefined&&releaseSeq===undefined&&frame.inputSeq>releaseAfter&&frame.x===0&&frame.y===0)releaseSeq=frame.inputSeq})}})
 // Prewarm the genuine existing scene in the native server before entering a
 // saved profile; no external provider, no modified geometry/loader.
 const preview=await p.request.get(new URL('/region-preview?region='+encodeURIComponent(region),p.url()).href,{timeout:65000})
 assert.equal(preview.status(),200);const data=await preview.json(),chosen=data.landings.find(v=>v.id===landing)
 assert.ok(chosen&&data.header.id===region&&data.header.kind==='osm'&&!data.header.testFixture);assert.ok(Math.hypot(chosen.near.x-start.x,chosen.near.y-start.y)<.01)
 assert.equal(data.header.source,scene.map.header.source)
 await a.enter()
 await a.wait((me,w)=>w.region===region&&w.geo?.id===region&&Math.hypot(me.x-start.x,me.y-start.y)<.015&&new Set(a.tiles?.plans?.filter(q=>q.building===family).map(q=>q.level)).size===24,'genuine saved actor and actual streamed24-storey family',25000)
 assert.equal(a.me.level,0)
 console.log('ACTUAL_HIGHRISE_SAVED_LANDING',JSON.stringify({variant,region,landing,start,family,source:scene.map.header.source,count:data.header.count,fixture:'peaceful protected saved visual actor'}))
 const metrics=async(angle)=>{
  await p.evaluate(()=>{for(const n of ['rotline.draw','rotline.footHighriseCut','rotline.footHighriseReveal','rotline.occupiedVehicleGhost'])performance.clearMeasures(n)})
  const n=a.frames,t=a.world.t
  // Real fresh socket progress as well as native Canvas paints. The old
  // fresh-preview test stalled on no wire frames; no 40-stationary-draw loop.
  await a.wait(()=>a.frames-n>=12&&a.world.t>t,'fresh native server frames after angle '+angle,12000)
  await p.waitForFunction(()=>performance.getEntriesByName('rotline.draw').length>=8,undefined,{timeout:12000})
  const m=await p.evaluate(()=>{const entries=performance.getEntriesByName('rotline.draw').map(m=>m.duration).sort((a,b)=>a-b),cuts=performance.getEntriesByName('rotline.footHighriseCut'),reveal=performance.getEntriesByName('rotline.footHighriseReveal'),unique=[...new Map(cuts.map(x=>[x.detail.family,x.detail])).values()];return {p95:entries[Math.ceil(entries.length*.95)-1],frames:entries.length,cuts:unique,localReveal:reveal.length,maxRevealPixels:Math.max(0,...reveal.map(x=>x.detail.width*x.detail.height)),vehicleReveal:performance.getEntriesByName('rotline.occupiedVehicleGhost').length}})
  assert.equal(closes.length,0,'native socket stayed connected');assert.equal(errors.length,0);assert.equal(m.vehicleReveal,0,'on-foot does not enter own vehicle reveal')
  return {...m,wireFrames:a.frames-n,worldTicks:a.world.t-t}
 }
 await p.bringToFront()
 for(const angle of [0,2]){
  if(angle===2){await p.keyboard.press('x');await p.keyboard.press('x')}
  const m=await metrics(angle)
  assert.ok(Math.hypot(a.me.x-start.x,a.me.y-start.y)<.015,'same actual outdoor viewpoint; no teleport')
  assert.equal(a.me.level,0)
  if(variant==='before')assert.equal(m.cuts.length,0)
  else if(angle===0){
   const cut=m.cuts.find(x=>x.family===family);assert.ok(cut&&cut.storeys===24&&cut.omitted>0&&cut.after>0&&cut.local&&cut.cutAt===0,'actual old ghost replaced on obstruction')
   assert.equal(cut.before-cut.after,cut.omitted);assert.ok(cut.caps>0&&cut.caps<=cut.after)
   assert.ok(m.localReveal>0&&m.maxRevealPixels>0&&m.maxRevealPixels<1280*720*.4,'local cut only; not full viewport')
  }else assert.ok(!m.cuts.some(x=>x.family===family),'same genuine family not cut in alternate camera')
  await a.shot('actual-highrise-'+variant+'-angle'+angle);results.push({angle,...m});console.log('ROTLINE_ACTUAL_HIGHRISE '+JSON.stringify({variant,angle,...m,start,family}))
 }
 const n=a.frames
 await p.keyboard.down(move[0]);try{await a.wait(me=>Math.hypot(me.x-start.x,me.y-start.y)>.28,'real native walk',6000)}finally{releaseAfter=lastSeq;await p.keyboard.up(move[0])}
 // A drawn or previously received actor is not the authoritative release
 // boundary. Match the first actual zero-control keyup packet sequence.
 await a.wait(()=>releaseSeq!==undefined&&a.world.inputAck>=releaseSeq,'actual zero keyup packet ACK',8000)
 const released={x:a.me.x,y:a.me.y},releaseTick=a.world.t,acked=a.world.inputAck
 await a.wait(()=>a.world.t>=releaseTick+8&&a.frames>n,'authoritative release/fresh ticks',8000)
 const afterRelease=Math.hypot(a.me.x-released.x,a.me.y-released.y),walkDistance=Math.hypot(a.me.x-start.x,a.me.y-start.y)
 console.log('ROTLINE_ACTUAL_HIGHRISE_WALK '+JSON.stringify({variant,key:move[0],distance:walkDistance,releaseSeq,acked,releaseTick,finalTick:a.world.t,afterRelease,fresh:a.frames-n,closed:closes.length}))
 assert.ok(walkDistance>.28&&afterRelease<=.10,'real walk and matched authoritative release stop');assert.equal(a.me.level,0);assert.ok(!planAt(scene,a.me)&&clear(world,a.me),'actual collision/level unchanged')
 assert.equal(closes.length,0);assert.equal(errors.length,0)
 await a.shot('actual-highrise-'+variant+'-walk')
})
if(process.env.ROTLINE_HIGHRISE_REPORT)writeFileSync(process.env.ROTLINE_HIGHRISE_REPORT,JSON.stringify(results))
