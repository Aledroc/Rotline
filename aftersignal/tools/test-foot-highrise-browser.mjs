import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
import {landingKey} from '../worldgen/landing.ts'
import {playtest} from './playtest.mjs'
// One paired actual browser visual scenario, exact source before/after.
// Real saved selection from the previous auto-city playtest; server validates
// the same imported house approach. No synthetic OSM source, live host or
// automated public map tiles. Fresh protected profile, stationary actual hero.
const region='osm-45.04,38.98~map',landing='osm/relation/13262376@0/0/0',slot='foot-highrise',id='00000000-0000-4000-8000-000000000841',variant=process.env.ROTLINE_HIGHRISE_VARIANT??'after'
const results=[]
await playtest({port:5481,production:true,viewport:{width:1280,height:720}},async({open})=>{
 const a=await open(slot,undefined,{enter:false,beforeGoto:async page=>{
  await page.addInitScript(({slot,id,region,landing,key})=>{if(location.hostname==='127.0.0.1'){localStorage.setItem('after-'+slot,id);localStorage.setItem('district',region);localStorage.setItem(key,JSON.stringify({id:landing,label:'Жилой дом'}))}},{slot,id,region,landing,key:landingKey(region)})
  // Observe the actual native socket and page failure, not its payload or
  // profile token. Prior paired candidate reached the correct landing but
  // silently reconnected while waiting for draw measurements.
  await page.addInitScript(()=>{
   const trace={events:[],errors:[],messages:0};window.highriseTrace=trace
   const remember=(e)=>{trace.events.push(e);if(trace.events.length>16)trace.events.shift()}
   const seen=new WeakSet(),send=WebSocket.prototype.send,close=WebSocket.prototype.close
   WebSocket.prototype.send=function(data){if(!seen.has(this)&&new URL(this.url).pathname==='/play'){seen.add(this);remember({type:'observed',at:performance.now()});this.addEventListener('message',()=>trace.messages++);this.addEventListener('close',e=>remember({type:'close',code:e.code,reason:e.reason,clean:e.wasClean,at:performance.now()}));this.addEventListener('error',()=>remember({type:'socket-error',at:performance.now()}))}return send.call(this,data)}
   WebSocket.prototype.close=function(code,reason){if(seen.has(this))remember({type:'client-close',code,reason,at:performance.now()});return close.call(this,code,reason)}
   window.addEventListener('error',e=>{if(e.error)trace.errors.push(String(e.message))})
   window.addEventListener('unhandledrejection',e=>trace.errors.push(String(e.reason)))
  })
  page.on('pageerror',e=>console.error('HIGHRISE_PAGEERROR',variant,e.stack))
  page.on('console',m=>{if(m.type()==='error')console.error('HIGHRISE_CONSOLE',variant,m.text())})
  page.on('websocket',ws=>{if(new URL(ws.url()).pathname==='/play'){let received=0;ws.on('framereceived',()=>received++);ws.on('close',()=>console.log('HIGHRISE_SOCKET_CLOSED',variant,received));ws.on('socketerror',e=>console.log('HIGHRISE_SOCKET_ERROR',variant,e))}})
 }}),p=a.page
 const preview=await p.request.get(new URL('/region-preview?region='+encodeURIComponent(region),p.url()).href,{timeout:65000});assert.equal(preview.status(),200);const data=await preview.json(),chosen=data.landings.find(v=>v.id===landing);assert.ok(chosen&&data.header.id===region&&data.header.kind==='osm'&&!data.header.testFixture,'actual bundled OSM snapshot, not fixture');assert.equal(data.landings[0].id,landing,'same original first selected landing')
 await a.enter();await a.wait((me,w)=>w.region===region&&Math.hypot(me.x-chosen.near.x,me.y-chosen.near.y)<.01,'real selected house spawn',25000);assert.equal(a.me.level,0);assert.ok(a.tiles?.plans?.length)
 const start={x:a.me.x,y:a.me.y},tall=[...Map.groupBy(a.tiles.plans,q=>q.building)].filter(([,rows])=>new Set(rows.map(q=>q.level)).size===24).map(([id])=>id);assert.ok(tall.length,'real streamed native 24 floors');console.log('ACTUAL_HIGHRISE_LANDING',JSON.stringify({variant,region,landing,start,tall,count:data.header.count}))
 const metrics=async()=>{
  await p.evaluate(()=>{for(const n of ['rotline.draw','rotline.footHighriseCut','rotline.footHighriseReveal','rotline.occupiedVehicleGhost'])performance.clearMeasures(n)})
  const frames=a.frames
  const details=()=>p.evaluate(()=>({trace:window.highriseTrace,draws:performance.getEntriesByName('rotline.draw').length,cuts:performance.getEntriesByName('rotline.footHighriseCut').length,reveals:performance.getEntriesByName('rotline.footHighriseReveal').length,visible:document.visibilityState,info:document.getElementById('info')?.textContent}))
  try{await p.waitForFunction(()=>performance.getEntriesByName('rotline.draw').length>=40||window.highriseTrace.errors.length||window.highriseTrace.events.some(e=>e.type==='close'||e.type==='client-close'),undefined,{timeout:25000})}
  catch(error){console.error('HIGHRISE_DRAW_TIMEOUT',JSON.stringify({variant,wireFrames:a.frames-frames,...await details().catch(()=>({pageUnavailable:true}))}));throw error}
  const actual=await details()
  console.log('HIGHRISE_LIVENESS',JSON.stringify({variant,wireFrames:a.frames-frames,...actual}))
  assert.equal(actual.trace.errors.length,0,'no native rendering exception')
  assert.ok(!actual.trace.events.some(e=>e.type==='close'||e.type==='client-close'),'no actual disconnect during view')
  assert.ok(actual.draws>=40,'actual draws reach complete sample')
  return p.evaluate(()=>{const entries=performance.getEntriesByName('rotline.draw').map(m=>m.duration).sort((a,b)=>a-b),cuts=performance.getEntriesByName('rotline.footHighriseCut'),reveal=performance.getEntriesByName('rotline.footHighriseReveal'),unique=[...new Map(cuts.map(x=>[x.detail.family,x.detail])).values()];return {p95:entries[Math.ceil(entries.length*.95)-1],frames:entries.length,cuts:unique,localReveal:reveal.length,maxRevealPixels:Math.max(0,...reveal.map(x=>x.detail.width*x.detail.height)),vehicleReveal:performance.getEntriesByName('rotline.occupiedVehicleGhost').length}})
 }
 await p.bringToFront();let old=0
 for(const angle of [0,2]){
  for(let i=old;i<angle;i++)await p.keyboard.press('x');old=angle;await p.waitForTimeout(300)
  const result=await metrics();assert.equal(result.vehicleReveal,0,'on-foot never enters accepted own-cabin path');assert.ok(Math.hypot(a.me.x-start.x,a.me.y-start.y)<.01,'no teleport or fake movement');assert.equal(a.me.level,0)
  if(variant==='before')assert.equal(result.cuts.length,0)
  if(variant==='after'&&angle===0){assert.ok(result.cuts.some(x=>x.storeys===24&&x.omitted>0&&x.after<x.before),'real tower cut in original offending camera');assert.ok(result.cuts.every(x=>x.after<=x.before&&x.omitted===x.before-x.after&&x.caps<=x.after));if(result.localReveal)assert.ok(result.maxRevealPixels<1280*720*.4,'bounded local foot section, not whole screen')}
  await a.shot('actual-highrise-'+variant+'-angle'+angle);results.push({angle,...result});console.log('ROTLINE_ACTUAL_HIGHRISE '+JSON.stringify({variant,angle,...result,start,tall}))
 }
 if(variant==='after')assert.ok(results[0].cuts.some(x=>x.storeys===24&&!results[1].cuts.some(y=>y.family===x.family)),'same actual tower no longer cut in opposite camera')
 assert.ok(Math.hypot(a.me.x-start.x,a.me.y-start.y)<.01)
})
if(process.env.ROTLINE_HIGHRISE_REPORT)writeFileSync(process.env.ROTLINE_HIGHRISE_REPORT,JSON.stringify(results))
