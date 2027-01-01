import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {gripFixture} from '../tests/vehicle-grip-fixture.ts'
import {distance} from '../tests/road-density-fixture.ts'
import {roadGroundSurface} from '../worldgen/vehicle-tread-surface.ts'
import {weatherAt} from '../survival/weather.ts'
import {gddDryBrake,gddWetBrake} from '../worldgen/vehicle-traction.ts'
import {roadBrakePart,roadBrakeCondition} from '../worldgen/road-brakes.ts'
import {verify} from '../inventory/ledger.ts'
import {playtest} from './playtest.mjs'
const target=50/3.6,results=[]
for(const wet of [false,true]){
 const ids=[randomUUID(),randomUUID()],f=gripFixture(ids,wet),{world,v,key,scene}=f,id=v.id,mode=wet?'wet':'dry',viewport=wet?{width:800,height:600}:{width:1280,height:720};assert.ok(verify(world.store))
 await playtest({world,port:wet?5423:5422,production:true,viewport},async({open,read,restart})=>{
  const a=await open('grip-'+mode+'-driver',ids[0]),b=await open('grip-'+mode+'-peer',ids[1]),car=w=>w.roadVehicles.find(v=>v.id===id);await a.page.bringToFront();await a.page.locator('#use').filter({hasText:'Сесть за руль'}).waitFor();await a.page.keyboard.press('e');await a.wait((_,w)=>car(w).driver===a.id,'actual healthy sedan driver boarded');await a.page.locator('#task').filter({hasText:'Пробел · тормоз'}).waitFor();const before={...car(a.world)},front=roadBrakePart(read().store,v,'front').id,rear=roadBrakePart(read().store,v,'rear').id;await a.shot('actual-'+mode+'-driver-brake-hint')
  const sample=w=>{const p=car(w);assert.equal(roadGroundSurface(scene,p),'asphalt','real asphalt throughout measured route');const env=weatherAt(w.t,w.region,w.geo?.seed,w.geo?.climateProfile,w.geo?.calendarStart);assert.ok(wet?env.rain>=.15:env.rain===0);return p}
  for(const k of key.keys)await a.page.keyboard.down(k);let peak,stop
  try{await a.wait((_,w)=>sample(w).speed>=13.50,'real keyboard acceleration to approximately 50 km/h',16000);peak={...sample(a.world)};await a.page.keyboard.down('Space')
   // Keep the actual direction keys held while Space overrides throttle.
   // Observe the last maximum native speed before the first decelerating
   // authoritative frame; no artificial speed injection in browser.
   await a.wait((_,w)=>{const p=sample(w);if(p.speed>peak.speed)peak={...p};return p.speed<peak.speed-.18},'service brake beats held throttle',8000);await a.shot('actual-'+mode+'-space-braking');await a.wait((_,w)=>sample(w).speed===0,'actual service brake complete zero-speed stop',14000);stop={...sample(a.world)};assert.ok(stop.speed===0);await a.page.waitForTimeout(170);assert.equal(car(a.world).speed,0,'held throttle cannot reaccelerate while brake held')
   for(const k of key.keys.slice().reverse())await a.page.keyboard.up(k);await a.page.keyboard.up('Space')
  }finally{for(const k of key.keys.slice().reverse())await a.page.keyboard.up(k);await a.page.keyboard.up('Space')}
  const raw=distance(peak,stop),normalized=raw*(target/peak.speed)**2,expected=target*target/(2*(wet?gddWetBrake:gddDryBrake));assert.ok(peak.speed*3.6>=47&&peak.speed*3.6<=55,JSON.stringify({speed:peak.speed*3.6,raw}));assert.ok(Math.abs(normalized-expected)<1.15,JSON.stringify({speed:peak.speed*3.6,raw,normalized,expected}));assert.ok(distance(before,stop)>24);await b.wait((_,w)=>distance(car(w),stop)<.001&&car(w).speed===0,'real second profile sees same parked position');await a.wait(()=>roadBrakeCondition(read().store,v,'front')<100&&roadBrakeCondition(read().store,v,'rear')<100,'actual both installed brake axles wore');await a.shot('actual-'+mode+'-complete-stop');await a.page.keyboard.press('e');await a.wait((_,w)=>!car(w).driver,'actual driver exit at real parked pose');const saved=read();assert.equal(roadBrakePart(saved.store,v,'front').id,front);assert.equal(roadBrakePart(saved.store,v,'rear').id,rear);assert.ok(verify(saved.store));
  await Promise.all([a.page.goto('about:blank'),b.page.goto('about:blank')]);await restart();const re=await open('grip-'+mode+'-resume',ids[0]);await re.wait((_,w)=>distance(car(w),stop)<.001&&car(w).speed===0,'actual brake pose remains after restart');assert.equal(roadBrakePart(read().store,v,'front').id,front);assert.equal(roadBrakePart(read().store,v,'rear').id,rear);const result={mode,actualRoad:f.road,rain:f.weather.rain,rawStartKmh:peak.speed*3.6,actualBrakingMetres:raw,normalizedTo50:normalized,gdd50:expected,actualTotalTrip:distance(before,stop),heldThrottleBrake:true,peer:true,exactRestart:true,viewport};results.push(result);console.log('ROTLINE_ACTUAL_GRIP '+JSON.stringify(result));
 })
}
assert.ok(results[1].normalizedTo50>results[0].normalizedTo50*1.35);console.log('ROTLINE_ACTUAL_GRIP_PAIR '+JSON.stringify(results))
