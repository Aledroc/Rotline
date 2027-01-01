import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {naturalFleet,distance} from '../tests/road-density-fixture.ts'
import {makeFleetStress} from '../tests/fleet-stress-fixture.ts'
import {weatherAt} from '../survival/weather.ts'
import {playtest} from './playtest.mjs'
// Actual same moving Vaduz crowd and preserved accepted phase cache.
const ids=Array.from({length:3},()=>randomUUID()),{world,footIds}=makeFleetStress(naturalFleet(),ids,true,false),id=footIds[0]
const pct=(v,p)=>{const a=[...v].sort((a,b)=>a-b);return a.length?Math.round(a[Math.max(0,Math.ceil(a.length*p)-1)]*100)/100:null}
for(const [label,legacy] of [['legacy-ab',true],['culled-ab',false],['culled-ba',false],['legacy-ba',true]]){
 await playtest({world,port:5490,production:true},async({open})=>{
  const view=await open('viewport-'+label,id,{query:'&viewportCull='+(legacy?'legacy':'exact')}),page=view.page
  await page.bringToFront();await view.wait((me,w)=>w.mobs.length===120&&w.roadVehicles.length===11&&w.fires?.length===2,'true native storm crowd')
  await page.waitForFunction(()=>performance.getEntriesByName('rotline.localPose').length>0)
  assert.equal(view.world.geo.source,world.geo.source)
  const first=new Map(view.world.mobs.map(m=>[m.uid,{x:m.x,y:m.y}])),origin={x:view.me.x,y:view.me.y},begun=view.world.t
  await page.mouse.move(1190,625)
  const initial=await page.evaluate(()=>{
   const stat=performance.getEntriesByName('rotline.infectedTiles').at(-1).detail
   for(const name of ['rotline.draw','rotline.snapshot','rotline.visual','rotline.districtPaint','rotline.dynamicPaint','rotline.environmentPaint'])performance.clearMeasures(name)
   performance.clearMarks('rotline.localPose');performance.clearMarks('rotline.infectedTiles');performance.clearMarks('rotline.infectedViewport');return stat
  })
  const path=[]
  for(const [key,mouse] of [['d',[1190,625]],['a',[995,385]],['d',[420,245]],['a',[900,590]]]){
   await page.mouse.move(...mouse)
   const start=view.world.t;await page.keyboard.down(key)
   try{await view.wait((_,w)=>w.t>=start+16,'actual moving player window',12000);path.push({x:view.me.x,y:view.me.y,t:view.world.t})}
   finally{await page.keyboard.up(key)}
  }
  const sample=await page.evaluate(()=>{
   const time=performance.getEntriesByName('rotline.draw').map(m=>({at:m.startTime,ms:m.duration}))
   return {draw:time.map(m=>m.ms),gaps:time.slice(1).map((m,i)=>m.at-time[i].at),district:performance.getEntriesByName('rotline.districtPaint').map(m=>m.duration),dynamic:performance.getEntriesByName('rotline.dynamicPaint').map(m=>m.duration),environment:performance.getEntriesByName('rotline.environmentPaint').map(m=>m.duration),tiles:performance.getEntriesByName('rotline.infectedTiles').map(m=>m.detail),poses:performance.getEntriesByName('rotline.localPose').map(m=>m.detail),viewport:performance.getEntriesByName('rotline.infectedViewport').map(m=>m.detail)}
  })
  const state=view.world,moved=state.mobs.filter(m=>first.has(m.uid)&&distance(m,first.get(m.uid))>.12).length,travel=path.reduce((n,q,i)=>n+distance(q,i?path[i-1]:origin),0),end=sample.tiles.at(-1),visible=sample.tiles.map(t=>t.drawn)
  assert.equal(state.mobs.length,120);assert.equal(moved,120);assert(sample.draw.length>35);assert(Math.max(...sample.viewport.map(v=>v.eligible))>=110);assert(travel>1.5&&sample.poses.some(p=>p.motion.pace>.3));assert(view.me.hp>0)
  const rain=weatherAt(state.t,state.region,state.geo.seed,state.geo.climateProfile,state.geo.calendarStart).rain;assert(rain>=.65)
  assert(end.cached<=256&&end.created<=256)
  const misses=end.misses-initial.misses,aliasHits=end.phaseAliasHits-initial.phaseAliasHits
  assert(aliasHits>0)
  const stats=sample.viewport.reduce((n,v)=>({eligible:n.eligible+v.eligible,offscreen:n.offscreen+v.offscreen}),{eligible:0,offscreen:0})
  assert(stats.offscreen>0,'actual fully offscreen actors exist; no partial culling')
  const paintCalls=visible.reduce((a,b)=>a+b,0)
  assert.equal(paintCalls,legacy?stats.eligible:stats.eligible-stats.offscreen,'only wholly outside native draws omitted')
  const summary={label,legacy,actualRegion:state.region,live:state.mobs.length,moved,rain,fires:state.fires?.length,playerTravel:travel,playerHp:view.me.hp,ticks:state.t-begun,frames:sample.draw.length,localPoseFrames:sample.poses.length,maxDrawn:Math.max(...visible),medianDrawn:pct(visible,.5),drawP50:pct(sample.draw,.5),drawP95:pct(sample.draw,.95),drawP99:pct(sample.draw,.99),intervalP95:pct(sample.gaps,.95),dynamicP95:pct(sample.dynamic,.95),districtP95:pct(sample.district,.95),environmentP95:pct(sample.environment,.95),misses,missesPerFrame:misses/sample.draw.length,aliases:aliasHits,eligibleCalls:stats.eligible,fullyOffscreenCalls:stats.offscreen,onScreenPotential:stats.eligible-stats.offscreen,paintCalls,offscreenRate:stats.offscreen/stats.eligible,poolCreated:end.created,capacity:end.capacity}
  console.log('ROTLINE_ACTIVE_VIEWPORT_LIVE '+JSON.stringify(summary))
  await view.shot('actual-active-viewport-'+label)
 })
}
