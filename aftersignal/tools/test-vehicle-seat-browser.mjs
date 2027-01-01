import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {spawnHero,interaction} from '../sim.ts'
import {readyActor} from '../inventory/state.ts'
import {roadDoorPoint} from '../worldgen/road-control.ts'
import {hullOverlap,roadBounds,roadKinds,roadPrototype} from '../worldgen/road-vehicle-state.ts'
import {advanceVan,normalizeYaw,vanPhysics} from '../worldgen/van-dynamics.ts'
import {carObstruction,onMap,traversable} from '../worldgen/scene.ts'
import {nextSurface} from '../worldgen/transport.ts'
import {vehicleSteering} from '../worldgen/vehicle-steering-art.ts'
import {snapshotReader} from '../network/snapshots.ts'
import {naturalFleet,prepareFleet,actualKeys,distance} from '../tests/road-density-fixture.ts'
import {playtest} from './playtest.mjs'
// Use real bundled OSM Vaduz vehicle placements and the production swept
// geometry. Choose a safe input before launch; native browser input, not
// test state mutation, must cause every observed steering/movement result.
const {scene,world}=naturalFleet();world.mobs=[]
const ids=[randomUUID(),randomUUID(),randomUUID(),randomUUID()];for(const [i,id] of ids.entries()){world.players[id]=spawnHero(world,i?'medic':'mechanic',i);readyActor(world,id)}
prepareFleet(world,scene,[ids[0]],roadKinds)
const van=world.sites[1]
const vanDoor=(v)=>({x:v.x+.65*Math.cos(v.yaw)-1.56*Math.sin(v.yaw),y:v.y+.65*Math.sin(v.yaw)+1.56*Math.cos(v.yaw),level:0})
function probe(vehicle,reverse,road){
 const physics=road?roadPrototype(road.kind).physics:vanPhysics,cap=road?roadPrototype(road.kind).speed*Math.max(.28,road.condition/100):12
 const yaw=normalizeYaw(vehicle.yaw)
 return actualKeys.flatMap(input=>{
  const error=normalizeYaw(Math.atan2(input.y,input.x)-yaw),back=Math.abs(error)>Math.PI*.60,turn=normalizeYaw(error+(back?Math.PI:0))
  if(back!==reverse||Math.abs(turn)<.45||Math.abs(turn)>1.35)return []
  let pose={...vehicle,yaw,speed:0},ok=true,atTurn=0
  for(let i=0;i<26;i++){
   pose=advanceVan(pose,i<18?input:{x:0,y:0},(from,to)=>{
    const track=nextSurface(scene,world,from,to,true,physics.halfWidth)
    if(track!==undefined||carObstruction(scene,to,{x:Math.cos(to.yaw),y:Math.sin(to.yaw)},physics.halfLength,physics.halfWidth)||
       (road&&hullOverlap(to,physics,van,vanPhysics))||world.roadVehicles.some(v=>v!==road&&hullOverlap(to,physics,v,roadBounds(v)))){ok=false;return}
    return {level:0}
   },cap,20,1,undefined,physics)
   if(!ok)return []
   if(i===12)atTurn=Math.abs(normalizeYaw(pose.yaw-yaw))
  }
  return atTurn>.14&&distance(vehicle,pose)>.5?[{input,sign:Math.sign(turn)*(reverse?-1:1),travel:distance(vehicle,pose)}]:[]
 }).sort((a,b)=>b.travel-a.travel)[0]
}
const original={...van},p=world.players[ids[0]],q=world.players[ids[1]];let forward
// Only the isolation fixture's parked starting pose may be adjusted; the
// vehicle's live position is never overwritten. Real door and hull required.
search:for(const [dx,dy] of [[0,0],[4,0],[-4,0],[0,4],[0,-4],[8,0],[-8,0],[0,8],[0,-8],[12,0],[-12,0],[0,12],[0,-12]])for(const yaw of [normalizeYaw(original.yaw),0,Math.PI/2,Math.PI, -Math.PI/2]){
 const v={...original,x:original.x+dx,y:original.y+dy,yaw,speed:0,track:undefined},door=vanDoor(v)
 if(carObstruction(scene,v,{x:Math.cos(yaw),y:Math.sin(yaw)})||!onMap(scene,door,.41)||!traversable(scene,world,v,door,'walk')||world.roadVehicles.some(o=>distance(o,v)<6||hullOverlap(v,vanPhysics,o,roadBounds(o))))continue
 Object.assign(van,v);Object.assign(p,door,{track:undefined});if(!interaction(world,ids[0])?.label.startsWith('Сесть за руль'))continue
 const step=probe(van,false);if(step){forward=step;break search}
}
assert.ok(forward,'actual original van forward turning path')
let reverse,road
for(const v of world.roadVehicles){const step=probe(v,true,v);if(!step)continue;Object.assign(q,roadDoorPoint(v,0),{track:undefined});if(!interaction(world,ids[1])?.label.startsWith('Сесть за руль'))continue;road=v;reverse=step;break}
assert.ok(road&&reverse,'a genuinely naturally parked civilian model has a reverse turning path')
// Separate actual right-front door positions, never directly assign seats.
const passengerVan=world.players[ids[2]],passengerRoad=world.players[ids[3]]
Object.assign(passengerVan,{x:van.x+.65*Math.cos(van.yaw)+1.56*Math.sin(van.yaw),y:van.y+.65*Math.sin(van.yaw)-1.56*Math.cos(van.yaw),level:0,track:undefined});Object.assign(passengerRoad,roadDoorPoint(road,1),{track:undefined})
passengerVan.profile.look.topColor=8;passengerRoad.profile.look.topColor=8;p.profile.look.topColor=0;q.profile.look.topColor=0
// Passive observation of the exact native World packets, identical inputs to
// the presentation observer. No page injection and no manual simulated turn.
function watch(page){
 const observer=vehicleSteering(),record={observer,packet:undefined,samples:0}
 page.on('websocket',socket=>{
  if(new URL(socket.url()).pathname!=='/play')return
  const snapshots=snapshotReader()
  socket.on('framereceived',({payload})=>{
   let packet=JSON.parse(payload.toString());if(packet.snapshotV1===1)packet=snapshots.read(packet);if(!packet?.players)return
   const v=packet.sites[1],poses=[{key:'van',x:v.x,y:v.y,yaw:v.yaw??0,speed:v.speed??0,level:v.level??0,deck:v.track?.deck??0,driver:packet.driver,maxSpeed:12}]
   for(const a of packet.roadVehicles??[]){const proto=roadPrototype(a.kind);poses.push({key:a.id,x:a.x,y:a.y,yaw:a.yaw,speed:a.speed,level:a.level??0,deck:a.track?.deck??0,driver:a.driver,maxSpeed:proto.speed,maxYawRate:proto.physics.maxYawRate})}
   observer.observe(poses,packet.t);record.packet=packet;record.samples++
  })
 });return record
}
await playtest({world,port:5391,production:true,viewport:{width:1366,height:768}},async({open})=>{
 let sa,sb;const a=await open('seated-van-driver',ids[0],{beforeGoto(page){sa=watch(page)}}),b=await open('seated-road-driver',ids[1],{beforeGoto(page){sb=watch(page)}}),c=await open('seated-van-passenger',ids[2]),d=await open('seated-road-passenger',ids[3])
 const cases=[{view:a,rider:c,other:b,record:sa,key:'van',name:'van-forward',spec:forward,select:w=>w.sites[1],driven:w=>w.driver===ids[0],aboard:w=>w.vanPassengers?.[0]===ids[2],reverse:false},{view:b,rider:d,other:a,record:sb,key:road.id,name:road.kind+'-reverse',spec:reverse,select:w=>w.roadVehicles.find(v=>v.id===road.id),driven:w=>w.roadVehicles.find(v=>v.id===road.id)?.driver===ids[1],aboard:w=>w.roadVehicles.find(v=>v.id===road.id)?.passenger===ids[3],reverse:true}]
 for(const x of cases){const page=x.view.page;await page.bringToFront();await page.locator('#use').filter({hasText:'Сесть за руль'}).waitFor();for(let n=0;n<7;n++){await page.mouse.wheel(0,-100);await page.waitForTimeout(20)}await page.keyboard.press('e');await x.view.wait((_,w)=>x.driven(w),'native driver boarding '+x.name);await x.other.wait((_,w)=>x.driven(w),'peer sees actual driver')}
 for(const x of cases){const page=x.rider.page;await page.bringToFront();await page.locator('#use').filter({hasText:'Сесть пассажиром'}).waitFor();await page.keyboard.press('e');await x.rider.wait((_,w)=>x.aboard(w),'actual passenger door '+x.name);await x.view.wait((_,w)=>x.aboard(w),'driver sees physically seated passenger')}
 // Choose the actual front-facing native camera before movement. Camera
 // quadrants rotate keyboard world directions; preserve the preflight input.
 const keys=['d','s','a','w']
 for(const x of cases){
  const {view,rider,other,record,key,name,spec,select}=x,page=view.page;await page.bringToFront();await view.wait((_,w)=>Math.abs(select(w).speed??0)<.04&&record.observer.look(key)===0&&x.aboard(w),'parked actual dual occupants')
  const initial={...select(view.world)},yaw=normalizeYaw(initial.yaw),frontCam=[0,1,2,3].map(cam=>{const theta=Math.round((yaw+cam*Math.PI/2)*16/(2*Math.PI))*2*Math.PI/16;return {cam,front:Math.cos(theta)-Math.sin(theta)}}).sort((a,b)=>b.front-a.front)[0].cam
  for(let n=0;n<frontCam;n++)await page.keyboard.press('x');await page.waitForTimeout(120);await view.shot('seated-'+name+'-front-parked')
  const actualKey=keys[(keys.indexOf(spec.input.key)-frontCam+4)%4]
  await page.keyboard.down(actualKey);let motion
  try{
   await view.wait((_,w)=>{const a=select(w);return x.driven(w)&&x.aboard(w)&&Math.sign(a.speed)===(x.reverse?-1:1)&&Math.abs(a.speed)>.5&&distance(a,initial)>.24&&Math.abs(normalizeYaw(a.yaw-initial.yaw))>.065&&record.observer.look(key)===spec.sign},'confirmed signed steering with actual passenger '+name,5000)
   motion={...select(view.world)};await view.shot('seated-'+name+'-front-moving')
  }finally{await page.keyboard.up(actualKey)}
  await view.wait((_,w)=>Math.abs(select(w).speed??0)<.04&&record.observer.look(key)===0&&x.aboard(w),'return to parked driver posture '+name)
  await other.wait((_,w)=>distance(select(w),initial)>.24&&Math.abs(select(w).speed??0)<.04&&x.aboard(w),'peer sees real moved stopped and seats')
  await rider.wait((p,w)=>distance(p,select(w))<.05&&x.aboard(w),'passenger remains in actual moving hull')
  await view.shot('seated-'+name+'-front-stopped');await page.keyboard.press('x');await page.waitForTimeout(100);await view.shot('seated-'+name+'-side');await page.keyboard.press('x');await page.waitForTimeout(100);await view.shot('seated-'+name+'-opposite')
  console.log('Native seated',name,'actual front camera',frontCam,'steer',spec.sign,'signed speed',motion.speed.toFixed(3),'yaw delta',normalizeYaw(motion.yaw-initial.yaw).toFixed(3),'actual independent driver/passenger, peer moved, neutral after stop and opposite cameras')
 }
})
