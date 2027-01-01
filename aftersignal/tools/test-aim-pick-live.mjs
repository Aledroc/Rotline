import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {naturalFleet,distance} from '../tests/road-density-fixture.ts'
import {makeFleetStress} from '../tests/fleet-stress-fixture.ts'
import {infectedRenderer} from '../infected/art.ts'
import {weatherAt} from '../survival/weather.ts'
import {playtest} from './playtest.mjs'
// Same real natural Vaduz fleet/120 live/storm/two-fire prior save. One
// actually controlled foot player per isolated A/B arm; no other browsers
// consume client CPU. AI, native input, wounds, geometry and art unchanged.
const ids=Array.from({length:3},()=>randomUUID()),fixture=makeFleetStress(naturalFleet(),ids,true,false),{world,footIds}=fixture,id=footIds[0],k=21
assert.equal(world.mobs.length,120);assert.equal(world.roadVehicles.length,11)
const pct=(v,p)=>{const a=[...v].sort((a,b)=>a-b);return a.length?Math.round(a[Math.max(0,Math.ceil(a.length*p)-1)]*100)/100:null}
const modes=[['legacy-ab',true],['bounded-ab',false],['bounded-ba',false],['legacy-ba',true]]
for(const [label,legacy] of modes){
 await playtest({world,port:5486,production:true},async({open})=>{
  const wire=[],view=await open('aim-pick-'+label,id,{query:'&aimPick='+(legacy?'legacy':'bounded'),beforeGoto:async page=>{
   page.on('websocket',socket=>{if(new URL(socket.url()).pathname!=='/play')return;socket.on('framesent',({payload})=>{const p=JSON.parse(payload.toString());if(p.key==='hit')wire.push(p)})})
  }}),page=view.page
  await page.bringToFront()
  await view.wait((me,w)=>w.mobs.length===120&&w.roadVehicles.length===11&&w.fires?.length===2,'actual native storm crowd')
  await page.waitForFunction(()=>performance.getEntriesByName('rotline.localPose').length>0)
  assert.equal(view.world.geo.source,world.geo.source)
  const first=new Map(view.world.mobs.map(m=>[m.uid,{x:m.x,y:m.y}])),origin={x:view.me.x,y:view.me.y},begun=view.world.t
  await page.mouse.move(1190,625)
  await page.evaluate(()=>{
   for(const name of ['rotline.draw','rotline.snapshot','rotline.visual','rotline.aimPick','rotline.districtPaint','rotline.dynamicPaint','rotline.environmentPaint'])performance.clearMeasures(name)
   performance.clearMarks('rotline.localPose');performance.clearMarks('rotline.infectedTiles')
  })
  // Actual native cursor and held on-foot movement, identical direction/tick
  // windows in every pair. No teleports, scene injection or replayed frames.
  const path=[]
  for(const [key,mouse] of [['d',[1190,625]],['a',[995,385]],['d',[420,245]],['a',[900,590]]]){
   await page.mouse.move(...mouse)
   const start=view.world.t
   await page.keyboard.down(key)
   try{await view.wait((_,w)=>w.t>=start+16,'actual moving player window',12000);path.push({x:view.me.x,y:view.me.y,t:view.world.t})}
   finally{await page.keyboard.up(key)}
  }
  const sample=await page.evaluate(()=>{
   const time=performance.getEntriesByName('rotline.draw').map(m=>({at:m.startTime,ms:m.duration}))
   return {draw:time.map(m=>m.ms),gaps:time.slice(1).map((m,i)=>m.at-time[i].at),picks:performance.getEntriesByName('rotline.aimPick').map(m=>({ms:m.duration,...m.detail})),
    district:performance.getEntriesByName('rotline.districtPaint').map(m=>m.duration),dynamic:performance.getEntriesByName('rotline.dynamicPaint').map(m=>m.duration),environment:performance.getEntriesByName('rotline.environmentPaint').map(m=>m.duration),
    visible:performance.getEntriesByName('rotline.infectedTiles').map(m=>m.detail.drawn),poses:performance.getEntriesByName('rotline.localPose').map(m=>m.detail)}
  })
  const state=view.world,moved=state.mobs.filter(m=>first.has(m.uid)&&distance(m,first.get(m.uid))>.12).length,travel=path.reduce((n,q,i)=>n+distance(q,i?path[i-1]:origin),0)
  assert.equal(state.mobs.length,120);assert.equal(moved,120,'all 120 genuine infected actually moved')
  assert(sample.draw.length>35&&sample.picks.length>25);assert(Math.max(...sample.visible)>=110,'actual native crowded presentation')
  assert(travel>1.5&&sample.poses.some(p=>p.motion.pace>.3),'actual player moved and local presentation remained responsive')
  assert(view.me.hp>0,'alive player during actual render window')
  const rain=weatherAt(state.t,state.region,state.geo.seed,state.geo.climateProfile,state.geo.calendarStart).rain;assert(rain>=.65)
  const totals=sample.picks.reduce((n,p)=>({mobs:n.mobs+p.mobs,parts:n.parts+p.partQueries,rejected:n.rejected+p.broadRejected,zoneChecks:n.zoneChecks+p.zoneChecks}),{mobs:0,parts:0,rejected:0,zoneChecks:0})
  if(legacy)assert.equal(totals.parts,totals.mobs);else assert(totals.parts<totals.mobs*.15)
  // After timing, move pointer onto an actual visible native anatomy zone.
  // Read actual profile result, then verify the real normal click's hitZone
  // matches the exact aim pick performed during that input.
  const art=infectedRenderer()
  let match
  for(let attempt=0;attempt<14&&!match;attempt++){
   const player=view.me,centre=await page.evaluate(()=>performance.getEntriesByName('rotline.localPose').at(-1)?.detail)
   const o=centre??player
   art.observe(view.world.mobs,view.world.t)
   const nearby=view.world.mobs.filter(m=>distance(m,player)>1.3).sort((a,b)=>distance(a,player)-distance(b,player))
   const m=nearby[attempt%nearby.length],part=m&&art.parts(m,view.world.t,0).find(q=>q.zone==='torso')
   if(!m||!part)continue
   const x=640+k*(m.x-o.x+m.y-o.y+part.x),y=360+k*((m.x-o.x)-(m.y-o.y))/2+part.y*k
   if(x<85||x>1195||y<115||y>650||x<340&&y<230)continue
   const at=await page.evaluate(()=>performance.now());await page.mouse.move(x,y);await page.waitForTimeout(70)
   match=await page.evaluate(t=>performance.getEntriesByName('rotline.aimPick').filter(e=>e.startTime>=t&&e.detail.match).at(-1)?.detail.match,at)
  }
  assert(match,'a real native hovered infected hit zone is visible')
  await view.shot('aim-pick-'+label)
  // No input override: call the actual same hovered click and compare actual
  // transmitted hit-zone label with its original render/input pick.
  const at=await page.evaluate(()=>performance.now());await page.mouse.down();await page.mouse.up()
  await page.waitForTimeout(70)
  const inputMatch=await page.evaluate(t=>performance.getEntriesByName('rotline.aimPick').find(e=>e.startTime>=t&&e.detail.source==='input')?.detail.match,at)
  assert(wire.length&&inputMatch&&wire.at(-1).hitZone===inputMatch.zone,'actual input hit zone equals current native exact pick')
  console.log('ROTLINE_AIM_PICK_LIVE '+JSON.stringify({label,legacy,region:state.region,live:state.mobs.length,moved,rain,fires:state.fires?.length,playerTravel:travel,playerHp:view.me.hp,ticks:state.t-begun,frames:sample.draw.length,localPoseFrames:sample.poses.length,maxDrawn:Math.max(...sample.visible),medianDrawn:pct(sample.visible,.5),drawP50:pct(sample.draw,.5),drawP95:pct(sample.draw,.95),drawP99:pct(sample.draw,.99),intervalP95:pct(sample.gaps,.95),pickP95:pct(sample.picks.map(p=>p.ms),.95),picks:sample.picks.length,...totals,districtP95:pct(sample.district,.95),dynamicP95:pct(sample.dynamic,.95),environmentP95:pct(sample.environment,.95),hover:match.zone,inputZone:wire.at(-1).hitZone}))
 })
}
