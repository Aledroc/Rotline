import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {spawnHero,interaction} from '../sim.ts'
import {readyActor} from '../inventory/state.ts'
import {roadDoorPoint} from '../worldgen/road-control.ts'
import {hullOverlap,roadBounds,roadKinds,roadPrototype} from '../worldgen/road-vehicle-state.ts'
import {advanceVan,normalizeYaw,vanPhysics} from '../worldgen/van-dynamics.ts'
import {carObstruction,onMap,traversable} from '../worldgen/scene.ts'
import {nextSurface} from '../worldgen/transport.ts'
import {vehicleTyreContact} from '../worldgen/vehicle-art.ts'
import {vehicleSteering} from '../worldgen/vehicle-steering-art.ts'
import {vehicleTreads,treadLife} from '../worldgen/vehicle-treads.ts'
import {groundTreadSurface} from '../worldgen/vehicle-tread-surface.ts'
import {snapshotReader} from '../network/snapshots.ts'
import {weatherAt} from '../survival/weather.ts'
import {fleetStorm} from '../tests/fleet-stress-fixture.ts'
import {naturalFleet,prepareFleet,actualKeys,distance} from '../tests/road-density-fixture.ts'
import {playtest} from './playtest.mjs'
// Actual bundled OSM Vaduz. Natural current weather, genuine scene road and
// soil classifications; preflight only selects native safe driving inputs.
const {scene,world}=naturalFleet();world.mobs=[];world.t=fleetStorm(world);delete world.settlement.day
const weather=weatherAt(world.t,world.region,world.geo.seed,world.geo.climateProfile,world.geo.calendarStart);assert.ok(weather.rain>.65&&!weather.snow)
const ids=[randomUUID(),randomUUID()];for(const [i,id] of ids.entries()){world.players[id]=spawnHero(world,i?'medic':'mechanic',i);readyActor(world,id)}
prepareFleet(world,scene,[ids[0]],roadKinds)
const van=world.sites[1],p=world.players[ids[0]],q=world.players[ids[1]]
for(const kind of ['van',...roadKinds]){const tyre=vehicleTyreContact(kind);assert.ok(tyre.axle<0&&tyre.side>.6&&tyre.width>.1&&tyre.width<.28,kind)}
function pose(v,kind,driver,key){const spec=kind==='van'?undefined:roadPrototype(kind);return {key,x:v.x,y:v.y,yaw:v.yaw??0,speed:v.speed??0,level:v.level??0,deck:v.track?.deck??0,driver,maxSpeed:spec?.speed??12,maxYawRate:spec?.physics.maxYawRate,tyre:vehicleTyreContact(kind)}}
const classify=p=>groundTreadSurface(scene,p,weather)
function route(v,target,road){
 const physics=road?roadPrototype(road.kind).physics:vanPhysics,cap=road?roadPrototype(road.kind).speed*Math.max(.28,road.condition/100):12
 // 1.5s held steering then braking. Do not select any route that meets an
 // invalid real hull/deck, road car or original van collision.
 return actualKeys.flatMap(input=>{
  const forward=Math.abs(normalizeYaw(Math.atan2(input.y,input.x)-normalizeYaw(v.yaw)))<=Math.PI*.60,holdTicks=target==='mud'?24:30
  if(target==='mud'&&!forward)return [] // exposed trail must follow the rear axle, not lie under the reversing hull
  let a={...v,yaw:normalizeYaw(v.yaw),speed:0},ok=true,rolling=0
  const sv=vehicleSteering(),tv=vehicleTreads(),kind=road?.kind??'van',key=road?.id??'van';tv.update(sv,[pose(a,kind,'probe',key)],0,classify)
  for(let i=1;i<=holdTicks+16;i++){
   a=advanceVan(a,i<=holdTicks?input:{x:0,y:0},(from,to)=>{
    const track=nextSurface(scene,world,from,to,true,physics.halfWidth)
    if(track!==undefined||carObstruction(scene,to,{x:Math.cos(to.yaw),y:Math.sin(to.yaw)},physics.halfLength,physics.halfWidth)||
       (road&&hullOverlap(to,physics,van,vanPhysics))||world.roadVehicles.some(o=>o!==road&&hullOverlap(to,physics,o,roadBounds(o)))){ok=false;return}
    return {level:0}
   },cap,20,1,undefined,physics)
   if(!ok)return []
   tv.update(sv,[pose(a,kind,'probe',key)],i,classify);if(i===holdTicks)rolling=distance(v,a)
  }
  const marks=tv.inspect().filter(m=>m.style===target),others=tv.inspect().filter(m=>m.style!==target)
  // Ensure at least a few actual visible contact stamps well behind the
  // stopped vehicle instead of all marks lying directly below the hull.
  const exposed=marks.filter(m=>distance(m.b,a)>physics.halfLength+.75)
  return rolling>(target==='mud'?4.7:3.1)&&marks.length>=8&&exposed.length>=3&&!others.length?[{input,marks:marks.length,exposed:exposed.length,rolling}]:[]
 }).sort((a,b)=>b.exposed-a.exposed||b.rolling-a.rolling)[0]
}
const origin={...van},doorPoint=v=>({x:v.x+.65*Math.cos(v.yaw)-1.56*Math.sin(v.yaw),y:v.y+.65*Math.sin(v.yaw)+1.56*Math.cos(v.yaw),level:0})
let mud,wet,road
// Find an actual undeveloped patch near the generated district. This is
// simply an isolated parked prior save, never a gameplay teleport.
const origins=[origin,scene.map.spawn[0],...scene.map.places.slice(0,14).map(s=>s.outside??s)]
search:for(const a of origins)for(const d of [0,5,10,16,24,32,45,65])for(let n=0;n<(d?8:1);n++)for(const key of actualKeys){
 const yaw=Math.atan2(key.y,key.x),x=a.x+Math.cos(n*Math.PI/4)*d,y=a.y+Math.sin(n*Math.PI/4)*d,v={...origin,x,y,yaw,speed:0,track:undefined},door=doorPoint(v)
 if(classify(v)!=='mud'||classify(door)!=='mud'||carObstruction(scene,v,{x:Math.cos(yaw),y:Math.sin(yaw)})||!onMap(scene,door,.41)||!traversable(scene,world,v,door,'walk')||world.roadVehicles.some(o=>distance(o,v)<6||hullOverlap(v,vanPhysics,o,roadBounds(o))))continue
 Object.assign(van,v);Object.assign(p,door,{track:undefined});if(!interaction(world,ids[0])?.label.startsWith('Сесть за руль'))continue
 const step=route(van,'mud');if(step){mud=step;break search}
}
assert.ok(mud,'actual open muddy terrain with playable van path')
for(const v of world.roadVehicles){const step=route(v,'wet',v);if(!step)continue;Object.assign(q,roadDoorPoint(v,0),{track:undefined});if(!interaction(world,ids[1])?.label.startsWith('Сесть за руль'))continue;road=v;wet=step;break}
assert.ok(road&&wet,'actual naturally parked road vehicle with wet paved route')
console.log('Real Vaduz preflight rain',weather.rain.toFixed(3),'mud van',mud,'wet',road.kind,wet)
function watch(page,key,kind){
 const steer=vehicleSteering(),treads=vehicleTreads(),record={treads,packet:undefined}
 page.on('websocket',socket=>{
  if(new URL(socket.url()).pathname!=='/play')return
  const snapshots=snapshotReader()
  socket.on('framereceived',({payload})=>{
   let packet=JSON.parse(payload.toString());if(packet.snapshotV1===1)packet=snapshots.read(packet);if(!packet?.players)return
   const v=key==='van'?packet.sites[1]:packet.roadVehicles.find(o=>o.id===key),driver=key==='van'?packet.driver:v?.driver
   if(!v)return
   const w=weatherAt(packet.t,packet.region,packet.geo.seed,packet.geo.climateProfile,packet.geo.calendarStart);treads.update(steer,[pose(v,kind,driver,key)],packet.t,point=>groundTreadSurface(scene,point,w));record.packet=packet
  })
 });return record
}
await playtest({world,port:5390,production:true,viewport:{width:1366,height:768}},async({open})=>{
 let ta,tb;const a=await open('tread-van',ids[0],{beforeGoto(page){ta=watch(page,'van','van')}}),b=await open('tread-road',ids[1],{beforeGoto(page){tb=watch(page,road.id,road.kind)}})
 const cases=[{view:a,other:b,record:ta,key:'van',kind:'van',style:'mud',route:mud,select:w=>w.sites[1],driven:w=>w.driver===ids[0]},{view:b,other:a,record:tb,key:road.id,kind:road.kind,style:'wet',route:wet,select:w=>w.roadVehicles.find(v=>v.id===road.id),driven:w=>w.roadVehicles.find(v=>v.id===road.id)?.driver===ids[1]}]
 for(const x of cases){const page=x.view.page;await page.bringToFront();await page.locator('#use').filter({hasText:'Сесть за руль'}).waitFor();for(let n=0;n<7;n++){await page.mouse.wheel(0,-100);await page.waitForTimeout(20)}await page.keyboard.press('e');await x.view.wait((_,w)=>x.driven(w),'native actual driver '+x.kind);await x.other.wait((_,w)=>x.driven(w),'peer sees actual driver')}
 for(const x of cases){
  const {view,other,record,kind,style,select,route}=x,page=view.page;await page.bringToFront();await view.wait((_,w)=>Math.abs(select(w).speed??0)<.04,'initial parked');assert.equal(record.treads.size(),0)
  const start={...select(view.world)};await view.shot('treads-'+style+'-'+kind+'-before')
  await page.keyboard.down(route.input.key)
  try{await view.wait((_,w)=>distance(select(w),start)>(style==='mud'?4.7:3.10)&&(style!=='mud'||select(w).speed>0)&&record.treads.inspect().filter(m=>m.style===style).length>=6,'native actual movement and ground contacts '+style,5000)}finally{await page.keyboard.up(route.input.key)}
  await view.wait((_,w)=>Math.abs(select(w).speed??0)<.04,'actual stopped vehicle '+style,8000)
  await other.wait((_,w)=>distance(select(w),start)>(style==='mud'?4.7:3.10)&&Math.abs(select(w).speed??0)<.04,'peer actual travelled and stopped')
  // Let client interpolation finish; no visual overlay or test page injection.
  await page.waitForTimeout(250)
  const parked={...select(view.world)},marks=record.treads.inspect().filter(m=>m.style===style);assert.ok(marks.length>=6)
  const fixed=rows=>JSON.stringify([...rows].sort((a,b)=>a.tick-b.tick||a.a.x-b.a.x||a.a.y-b.a.y)),frozen=fixed(marks);await view.shot('treads-'+style+'-'+kind+'-parked-visible')
  // Tall front-facing utility vans can hide their rear path under the roof
  // from one projection. Rotate the actual gameplay camera, not the vehicle.
  if(style==='mud'){await page.keyboard.press('q');await page.waitForTimeout(120);await view.shot('treads-'+style+'-'+kind+'-parked-side')}
  await page.waitForTimeout(500);assert.equal(fixed(record.treads.inspect().filter(m=>m.style===style)),frozen,'parked positions remain static while world moves')
  const nativePoint=marks[Math.floor(marks.length/2)].b;assert.equal(groundTreadSurface(scene,nativePoint,{rain:0,snow:false}),style==='wet'?undefined:'dust')
  assert.equal(groundTreadSurface(scene,nativePoint,{rain:0,snow:true}),'snow')
  await view.wait((_,w)=>record.treads.size()===0&&w.t>=Math.max(...marks.map(m=>m.tick))+treadLife[style],'naturally expired all actual contacts '+style,(treadLife[style]+80)*50)
  await page.waitForTimeout(200);assert.equal(distance(select(view.world),parked),0,'no vehicle movement during natural expiry');await view.shot('treads-'+style+'-'+kind+'-expired')
  console.log('ACTUAL TREADS',kind,style,'travel',distance(start,parked).toFixed(3),'contacts',marks.length,'latest tick',Math.max(...marks.map(m=>m.tick)),'expired world tick',view.world.t,'actual weather',weatherAt(view.world.t,view.world.region,view.world.geo.seed,view.world.geo.climateProfile,view.world.geo.calendarStart).rain.toFixed(3),'static while parked / zero after expiry / dry & snow classification good')
 }
})
