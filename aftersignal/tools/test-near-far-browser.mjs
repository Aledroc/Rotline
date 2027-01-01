import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {clear,interaction} from '../sim.ts'
import {naturalFleet,actualKeys,distance} from '../tests/road-density-fixture.ts'
import {makeFleetStress} from '../tests/fleet-stress-fixture.ts'
import {roadDoorPoint} from '../worldgen/road-control.ts'
import {roadBounds,roadPrototype,hullOverlap} from '../worldgen/road-vehicle-state.ts'
import {advanceVan,vanPhysics,normalizeYaw} from '../worldgen/van-dynamics.ts'
import {carObstruction,planAt,traversable} from '../worldgen/scene.ts'
import {nextSurface} from '../worldgen/transport.ts'
import {columnSnapshotReader,columnPrefix} from '../network/column-snapshots.ts'
import {snapshotReader} from '../network/snapshots.ts'
import {nearFarTemporalColumns} from '../network/near-far-columns.ts'
import {playtest} from './playtest.mjs'
const ids=Array.from({length:4},()=>randomUUID()),[viewer,driver,near,legacy]=ids
const {world,scene}=makeFleetStress(naturalFleet(),ids,true)
const source=world.roadVehicles,guard=320
// Choose an actual OSM parked body, ground-only route with a held native
// diagonal key and a clear physical viewing position across the far guard.
// Only initial saved, unoccupied actor poses are selected; there is no
// movement/teleport/ownership injection after the actual browsers connect.
const exterior=p=>clear(world,p)&&!planAt(scene,p)&&world.mobs.every(m=>distance(m,p)>65)&&source.every(v=>distance(v,p)>5)&&distance(world.sites[1],p)>5
const candidates=[]
for(const v of source)for(const input of actualKeys){
 const proto=roadPrototype(v.kind);let pose={...v,yaw:normalizeYaw(v.yaw),speed:0},ok=true
 const route=[]
 for(let i=0;i<100;i++){
  pose=advanceVan(pose,input,(from,to)=>{
   if(nextSurface(scene,world,from,to,true,proto.physics.halfWidth)!==undefined||carObstruction(scene,to,{x:Math.cos(to.yaw),y:Math.sin(to.yaw)},proto.physics.halfLength,proto.physics.halfWidth)||hullOverlap(to,proto.physics,world.sites[1],vanPhysics)||source.some(other=>other!==v&&hullOverlap(to,proto.physics,other,roadBounds(other)))||world.mobs.some(m=>distance(m,to)<30)){ok=false;return}
   return {level:0}
  },proto.speed,20,1,undefined,proto.physics)
  if(!ok)break
  route.push(pose)
 }
 const end=route.at(-1),travel=end?distance(v,end):0
 if(travel>=12)candidates.push({v,input,end,travel})
}
candidates.sort((a,b)=>b.travel-a.travel)
let chosen
search:for(const route of candidates){
 const {v,end,travel}=route,dx=end.x-v.x,dy=end.y-v.y,axis=Math.abs(dx)>=Math.abs(dy)?'x':'y',across=axis==='x'?'y':'x',direction=Math.sign(end[axis]-v[axis]),reach=Math.abs(end[axis]-v[axis])
 if(reach<10)continue
 for(const fraction of [.45,.35,.55,.25])for(const offset of [0,20,-20,40,-40,64,-64,96,-96,128,-128,176,-176,224,-224]){
  const p={x:v.x,y:v.y,level:0};p[axis]+=direction*(guard+reach*fraction);p[across]+=offset
  if(!exterior(p)||Math.max(Math.abs(end.x-p.x),Math.abs(end.y-p.y))>guard-3)continue
  if(world.mobs.filter(m=>Math.max(Math.abs(m.x-p.x),Math.abs(m.y-p.y))>guard+50).length<65)continue
  for(const key of actualKeys){
   const q={x:p.x+key.x*.6,y:p.y+key.y*.6,level:0},r={x:p.x-key.x*.85,y:p.y-key.y*.85,level:0},long={x:p.x+key.x*2,y:p.y+key.y*2,level:0}
   if(!exterior(q)||!exterior(r)||!exterior(long)||!traversable(scene,world,p,long,'walk')||!traversable(scene,world,p,r,'walk'))continue
   chosen={...route,p,q,r,walk:key.key,axis,initialDistance:Math.max(Math.abs(v.x-p.x),Math.abs(v.y-p.y))};break search
  }
 }
}
assert(chosen,'actual natural OSM clear road and genuine far-to-near viewing geometry')
const {v,p,q,r,input,walk,travel,initialDistance}=chosen
Object.assign(world.players[viewer],p,{track:undefined});Object.assign(world.players[near],q,{track:undefined,water:73,food:64});Object.assign(world.players[legacy],r,{track:undefined})
Object.assign(world.players[driver],roadDoorPoint(v,0),{track:undefined})
assert.match(interaction(world,driver).label,/Сесть за руль/)
const vehicleId=v.id,start={x:v.x,y:v.y}
console.log('ROTLINE_NEAR_FAR_NATIVE_ROUTE '+JSON.stringify({vehicleId,kind:v.kind,start,viewer:p,preflightMetres:travel,initialDistance,input:input.key,farMobs:world.mobs.filter(m=>Math.max(Math.abs(m.x-p.x),Math.abs(m.y-p.y))>guard+50).length}))
await playtest({world,port:5382,production:true},async({open})=>{
 const obs={},sent=[]
 function watch(page,kind){
  const o=obs[kind]={ticks:new Map(),acks:[],refresh:0,sockets:0,unexpected:0,privateInventory:0}
  page.on('websocket',socket=>{
   const url=new URL(socket.url());if(url.pathname!=='/play')return
   o.sockets++;const read=kind==='legacy'?snapshotReader():columnSnapshotReader()
   socket.on('framesent',({payload})=>{const x=JSON.parse(payload.toString());if(x.type==='SnapshotRefresh')o.refresh++;if(kind==='far'&&Number.isSafeInteger(x.inputSeq)&&!x.key)sent.push(x)})
   socket.on('framereceived',({payload})=>{
    const packet=JSON.parse(payload.toString())
    if(packet.inventory)o.privateInventory++
    if(!packet.snapshotV1&&!packet.players)return
    assert.equal(typeof payload,'string')
    if(kind!=='far'&&packet.nearFarAck!==undefined)o.unexpected++
    if(kind==='legacy'&&packet.snapshotV1||kind!=='legacy'&&packet.columnsV1!==1)o.unexpected++
    const frame=read.read(packet);if(!frame?.players)return
    if(packet.nearFarAck)o.acks.push({tick:frame.t,full:!packet.snapshotPatch,...packet.nearFarAck})
    o.ticks.set(frame.t,frame);while(o.ticks.size>240)o.ticks.delete(o.ticks.keys().next().value)
   })
  })
 }
 const a=await open('far-viewer',viewer,{query:'&columns=1&nearfar=1',beforeGoto:async page=>{
  watch(page,'far')
  await page.addInitScript(()=>{
   const Native=WebSocket,send=Native.prototype.send
   window.dropNextFarDelta=false;window.droppedFarTick=0
   window.WebSocket=class extends Native{
    constructor(url,...args){super(url,...args);this.addEventListener('message',e=>{if(!window.dropNextFarDelta||typeof e.data!=='string')return;try{const p=JSON.parse(e.data);if(p.columnsV1===1&&p.snapshotPatch){window.dropNextFarDelta=false;window.droppedFarTick=p.snapshotTick;e.stopImmediatePropagation()}}catch{}})}
   }
   Native.prototype.send=function(data){
    let frame;try{frame=typeof data==='string'?JSON.parse(data):null}catch{}
    if(frame&&Number.isSafeInteger(frame.inputSeq)&&!frame.key){const ws=this;setTimeout(()=>{if(ws.readyState===1)send.call(ws,data)},150);return}
    return send.call(this,data)
   }
  })
 }})
 const b=await open('current-driver',driver,{query:'&columns=1',beforeGoto:page=>watch(page,'driver')})
 const c=await open('current-health-peer',near,{query:'&columns=1',beforeGoto:page=>watch(page,'near')})
 const d=await open('legacy-exact',legacy,{beforeGoto:async page=>{
  watch(page,'legacy');await page.addInitScript(()=>{const Native=WebSocket;window.WebSocket=class extends Native{constructor(url,...args){const u=new URL(String(url),location.href);if(u.pathname==='/play')u.searchParams.delete('snapshot');super(u.toString(),...args)}}})
 }})
 await a.wait((_,w)=>Object.values(w.players).filter(p=>p.online).length===4&&obs.far.acks.some(x=>x.mode==='group'),'actual near/far negotiation and four peer roster',20000)
 await b.page.bringToFront()
 await b.page.locator('#use').filter({hasText:'Сесть за руль'}).waitFor()
 await b.page.keyboard.press('e')
 await b.wait((_,w)=>w.roadVehicles.find(v=>v.id===vehicleId)?.driver===driver,'real E boarding in exact vehicle')
 // Wait for a current full group after actual seat transition. The subsequent
 // movement, including crossing the guard, is actual keyboard + server.
 await a.wait((_,w)=>w.roadVehicles.find(v=>v.id===vehicleId)?.driver===driver,'actual remote seat handover')
 await b.page.keyboard.down(input.key)
 try{
  await b.wait((_,w)=>distance(w.roadVehicles.find(v=>v.id===vehicleId),start)>2,'actual remote road movement',10000)
  await b.shot('near-far-actual-remote-driver')
  await b.wait((_,w)=>{const car=w.roadVehicles.find(v=>v.id===vehicleId),me=w.players[viewer];return Math.max(Math.abs(car.x-me.x),Math.abs(car.y-me.y))<guard-1},'actual driver physically crosses viewer guard',20000)
 }finally{await b.page.keyboard.up(input.key)}
 await b.wait((_,w)=>Math.abs(w.roadVehicles.find(v=>v.id===vehicleId).speed)<.05,'actual driver stops',15000)
 await a.wait((_,w)=>w.t>=b.world.t-1,'viewer receives same current tick')
 const compare=()=>{
  let pairs=0,staleCar=0,nearCar=0,staleMob=0
  for(const [tick,far] of obs.far.ticks){
   const truth=obs.driver.ticks.get(tick),old=obs.legacy.ticks.get(tick);if(!truth||!old)continue
   const x=columnPrefix(far),y=columnPrefix(truth),z=columnPrefix(old);if(!x||!y||!z)continue
   assert.deepEqual(y.columns,z.columns,'ordinary accepted columns and legacy same tick')
   for(let i=0;i<x.columns.length;i++)if(!nearFarTemporalColumns.includes(i))assert.deepEqual(x.columns[i],y.columns[i],'nonpresentation data exact '+i)
   assert.deepEqual(far.players[viewer],truth.players[viewer]);assert.deepEqual(far.players[near],truth.players[near])
   const car=truth.roadVehicles.find(v=>v.id===vehicleId),seen=far.roadVehicles.find(v=>v.id===vehicleId),me=truth.players[viewer]
   assert.equal(car.driver,seen.driver);assert.equal(car.fuelMl,seen.fuelMl)
   const range=Math.max(Math.abs(car.x-me.x),Math.abs(car.y-me.y)),lag=distance(car,seen)
   if(range<=guard){assert.deepEqual(seen,car,'native road pose current before near guard');assert.deepEqual(far.players[driver],truth.players[driver]);if(distance(car,start)>2)nearCar++}
   if(range>guard&&lag>.015&&car.driver===driver)staleCar++
   for(const [i,m] of truth.mobs.entries())if(far.mobs[i]?.uid===m.uid&&Math.max(Math.abs(m.x-me.x),Math.abs(m.y-me.y))>guard&&distance(m,far.mobs[i])>.015)staleMob++
   pairs++
  }
  return {pairs,staleCar,nearCar,staleMob}
 }
 const approach=compare();assert(approach.pairs>=8&&approach.staleCar>0&&approach.nearCar>0,'actual sampled remote moving car then exact approaching pose '+JSON.stringify(approach))
 await b.page.bringToFront();await b.page.locator('#use').filter({hasText:'Выйти'}).waitFor();await b.page.keyboard.press('e')
 await b.wait((_,w)=>!w.roadVehicles.find(v=>v.id===vehicleId).driver,'real vehicle exit')
 await a.wait((_,w)=>!w.roadVehicles.find(v=>v.id===vehicleId).driver,'peer exact exit')
 await a.page.bringToFront()
 const initial={x:a.me.x,y:a.me.y}
 await a.page.waitForFunction(()=>performance.getEntriesByName('rotline.localPose').length>0)
 await a.page.evaluate(()=>performance.clearMarks('rotline.localPose'))
 await a.page.keyboard.down(walk)
 try{await a.page.waitForFunction(()=>performance.getEntriesByName('rotline.localPose').some(({detail:v})=>v.seq>v.ack&&v.motion.pace>.3&&Math.hypot(v.x-v.authoritativeX,v.y-v.authoritativeY)>.01),undefined,{timeout:3500})}finally{await a.page.keyboard.up(walk)}
 await a.wait(me=>distance(me,initial)>.01,'actual delayed own movement')
 // Max legal zoom radius, not current zoom, and no expanded rendering until
 // a positively decoded full matching the new epoch.
 const markBefore=await a.page.evaluate(()=>performance.getEntriesByName('rotline.nearFarViewport').length)
 await a.page.setViewportSize({width:2560,height:1600})
 await a.page.waitForFunction(n=>performance.getEntriesByName('rotline.nearFarViewport').slice(n).some(e=>e.detail.waiting===true),markBefore)
 await a.page.waitForFunction(n=>{const a=performance.getEntriesByName('rotline.nearFarViewport').slice(n),b=a.find(e=>e.detail.waiting),c=b&&a.find(e=>!e.detail.waiting&&e.detail.epoch===b.detail.epoch&&e.startTime>=b.startTime);if(!b||!c)return false;return performance.getEntriesByName('rotline.draw').some(e=>e.startTime>c.startTime)},markBefore,{timeout:10000})
 const resize=await a.page.evaluate(n=>{const a=performance.getEntriesByName('rotline.nearFarViewport').slice(n).map(e=>({at:e.startTime,...e.detail})),b=a.find(e=>e.waiting),c=a.find(e=>!e.waiting&&e.epoch===b.epoch&&e.at>=b.at);return {start:b,end:c,intermediatePaints:performance.getEntriesByName('rotline.draw').filter(e=>e.startTime>b.at&&e.startTime<c.at).length}},markBefore)
 assert.equal(resize.intermediatePaints,0);assert(obs.far.acks.some(x=>x.full&&x.epoch===resize.end.epoch&&x.radius>=resize.end.radius&&x.mode==='exact'))
 await a.page.setViewportSize({width:1280,height:720})
 await a.page.mouse.wheel(0,100);await a.page.mouse.wheel(0,100)
 await a.shot('near-far-actual-viewport-confirmed')
 // A deliberately lost actual column delta is recovered through the
 // existing native SnapshotRefresh, never by applying an old cohort base.
 const refresh=obs.far.refresh,acks=obs.far.acks.length
 await a.page.evaluate(()=>window.dropNextFarDelta=true)
 await a.page.waitForFunction(()=>window.droppedFarTick>0)
 await a.wait(()=>obs.far.refresh>refresh&&obs.far.acks.slice(acks).some(x=>x.full&&x.mode==='exact'),'native dropped delta exact full refresh')
 const sockets=obs.far.sockets
 await a.page.reload();await a.page.locator('#enter').waitFor();await a.enter()
 await a.wait(()=>obs.far.sockets>sockets,'actual connection new baseline')
 assert.equal(obs.driver.unexpected+obs.near.unexpected+obs.legacy.unexpected,0)
 await a.page.keyboard.press('i');await a.page.locator('#kit .holdings').waitFor();await a.wait(()=>obs.far.privateInventory>0,'own actual inventory private packet');assert.equal(obs.driver.privateInventory+obs.near.privateInventory+obs.legacy.privateInventory,0)
 await a.page.locator('[data-field-panel="health"]').click()
 await a.page.locator('#health[open]').waitFor()
 await a.page.locator('[data-patient="'+near+'"]').click()
 await a.page.locator('[data-patient="'+near+'"][aria-pressed="true"]').waitFor()
 await a.page.locator('#healthStats').click()
 const reading=a.page.locator('[data-reading="Вода"] [role="meter"]');await reading.waitFor()
 const water=Number(await reading.getAttribute('aria-valuenow'));assert.equal(water,Math.ceil(a.world.players[near].water));assert(water>50&&water<90)
 await a.shot('near-far-actual-health')
 console.log('ROTLINE_ACTUAL_NEAR_FAR_BROWSER '+JSON.stringify({approach,resize,remoteTravel:distance(b.world.roadVehicles.find(v=>v.id===vehicleId),start),water,refresh:obs.far.refresh,sockets:obs.far.sockets,acks:obs.far.acks}))
})
