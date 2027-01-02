import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district,spawnHero,clear} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {initialize} from '../inventory/state.ts'
import {grant} from '../inventory/actors.ts'
import {loadWeapon} from '../inventory/loadout.ts'
import {snapshotReader} from '../network/snapshots.ts'
import {columnSnapshotReader} from '../network/column-snapshots.ts'
import {poseSnapshotReader} from '../network/pose-snapshots.ts'
import {playtest} from './playtest.mjs'
const scene=buildScene('training'),world=district('training',scene),ids=[randomUUID(),randomUUID()],records=[[],[]]
world.mobs=[];ids.forEach((id,i)=>{const a=world.players[id]=spawnHero(world,'mechanic');Object.assign(a,{x:930,y:910-i*2,weaponYaw:0,aimYaw:0,alertness:i===0?60:20});assert.ok(clear(world,a))});initialize(world,'native-fatigue-aim')
for(const id of ids){grant(world,id,'ranged_01');grant(world,id,'ammo_08');grant(world,id,'ammo_01',2);assert.equal(loadWeapon(world,id),'')}
const arc=(a,b)=>Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)))
const observe=(i)=>page=>page.on('websocket',socket=>{const url=new URL(socket.url());if(url.pathname!=='/play')return
 const snapshots=(url.searchParams.get('columns')==='1'?columnSnapshotReader:url.searchParams.get('pose')==='1'?poseSnapshotReader:snapshotReader)()
 socket.on('framereceived',({payload})=>{let packet=JSON.parse(payload.toString());if(packet.snapshotV1===1)packet=snapshots.read(packet);if(!packet?.players)return
  records[i].push({t:packet.t,actors:Object.fromEntries(ids.filter(id=>packet.players[id]).map(id=>{const p=packet.players[id];return [id,{target:p.aimYaw,yaw:p.weaponYaw,aiming:p.aiming,alertness:p.alertness,x:p.x,y:p.y,pace:p.motion.pace}]}))})})
})
await playtest({world,production:true,port:5486},async({open})=>{
 const [a,b]=await Promise.all(ids.map((id,i)=>open('fatigue-aim-'+i,id,{beforeGoto:observe(i)})));await b.page.setViewportSize({width:800,height:600})
 assert.ok(a.me.alertness>=25&&b.me.alertness<25);await b.page.locator('[data-moodle="alertness"]').waitFor();assert.equal(await a.page.locator('[data-moodle="alertness"]').count(),0)
 const turn=async(x,peer,i)=>{
  const page=x.page;await page.bringToFront();const {width,height}=page.viewportSize(),cx=width/2,cy=height/2,step=Math.PI/10*(i?.7:1),target1={x:cx+120,y:cy+60},target2={x:cx-120,y:cy-60}
  await page.mouse.move(target1.x,target1.y);await page.mouse.down({button:'right'});await x.wait(p=>p.aiming&&arc(p.weaponYaw,p.aimYaw)<.001,'actual initial aim settles')
  const initial=x.me.aimYaw,startT=x.world.t,startPos={x:x.me.x,y:x.me.y};assert.ok(x.me.motion.pace===0);const aimSpread=x.me.weaponSpread;assert.ok(Number.isFinite(aimSpread));await x.shot('actual-aim-initial-'+i)
  await page.mouse.move(target2.x,target2.y);await x.wait(p=>p.aiming&&arc(p.aimYaw,initial)>3.10,'actual opposite cursor goal received')
  // Capture an actual native transient frame, independently retain all TCP
  // samples regardless of screenshot timing or client render cadence.
  const target=x.me.aimYaw;await x.shot('actual-aim-turn-'+i)
  await x.wait(p=>p.aiming&&arc(p.weaponYaw,target)<.001,'actual body pose completes turn')
  await peer.wait((_,w)=>w.players[x.id]?.aiming&&arc(w.players[x.id].weaponYaw,target)<.001,'same completed orientation visible on peer')
  const all=records[i].filter(f=>f.t>startT&&f.actors[x.id]?.aiming&&arc(f.actors[x.id].target,target)<.001),first=all[0],last=all.find(f=>arc(f.actors[x.id].yaw,target)<.001)
  assert.ok(first&&last&&all.length>=4);const turnArc=arc(initial,target),firstAdvance=arc(initial,first.actors[x.id].yaw),already=Math.round(firstAdvance/step),ticks=last.t-first.t+already
  assert.ok(Math.abs(turnArc-Math.PI)<.001);assert.equal(ticks,i===0?10:15);assert.ok(Math.abs(firstAdvance-Math.min(turnArc,already*step))<.001)
  for(const sample of all.filter(f=>f.t<=last.t))assert.ok(Math.abs(arc(initial,sample.actors[x.id].yaw)-Math.min(turnArc,(sample.t-first.t+already)*step))<.001)
  const peerSamples=records[1-i].filter(f=>f.t>=first.t&&f.t<=last.t&&f.actors[x.id]?.aiming&&arc(f.actors[x.id].target,target)<.001)
  assert.ok(peerSamples.length>=3);for(const sample of peerSamples){const own=all.find(f=>f.t===sample.t);if(own)assert.ok(arc(own.actors[x.id].yaw,sample.actors[x.id].yaw)<.001)}
  assert.deepEqual({x:x.me.x,y:x.me.y},startPos);assert.equal(x.me.motion.pace,0);await x.shot('actual-aim-aligned-'+i)
  await page.mouse.up({button:'right'});await x.wait(p=>!p.aiming,'actual aim release independent of low alertness')
  await peer.wait((_,w)=>!w.players[x.id]?.aiming,'peer sees immediate release')
  return {alertness:x.me.alertness,ticks,turnArc,firstAdvance,aimSpread,samples:all.filter(f=>f.t<=last.t).length,peerSamples:peerSamples.length,release:true}
 }
 const normal=await turn(a,b,0),tired=await turn(b,a,1)
 await b.page.bringToFront();await b.page.locator('[data-moodle="alertness"]').hover();await b.shot('actual-tired-moodle')
 assert.equal(a.me.ammo,2);assert.equal(b.me.ammo,2);assert.equal(normal.aimSpread,tired.aimSpread)
 console.log('ROTLINE_ACTUAL_FATIGUE_AIM '+JSON.stringify({normal,tired,actualNativeMouseInput:true,noShots:true,unchangedCursorAndRelease:true,profiles:2}))
})
