import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district,spawnHero,clear,visible,move} from '../sim.ts'
import {initialize} from '../inventory/state.ts'
import {buildScene} from '../worldgen/loader.ts'
import {populate} from '../infected/origin.ts'
import {traversable,planAt} from '../worldgen/scene.ts'
import {axis,leftNormal,offset} from '../worldgen/shape.ts'
import {distance} from '../worldgen/spatial.ts'
import {snapshotReader} from '../network/snapshots.ts'
import {poseSnapshotReader} from '../network/pose-snapshots.ts'
import {columnSnapshotReader} from '../network/column-snapshots.ts'
import {playtest} from './playtest.mjs'
// Existing native training world. Physically clear outdoor path, living
// fresh body with real loot identity. A prior saved stagger gives two
// native profiles time to join and hold the actual crouch before exposure.
const scene=buildScene('training'),world=district('training',scene),ids=[randomUUID(),randomUUID()],id=ids[0]
const p=world.players[id]=spawnHero(world,'mechanic'),peer=world.players[ids[1]]=spawnHero(world,'mechanic',1)
world.mobs=[];initialize(world)
let chosen
const anchors=[{x:930,y:910,level:0},...scene.map.spawn.map(q=>({...q,level:0})),...[-8,-4,0,4,8].flatMap(x=>[-8,-4,0,4,8].map(y=>({x:930+x,y:910+y,level:0})))]
const angles=[3*Math.PI/4,Math.PI/2,Math.PI,5*Math.PI/8,7*Math.PI/8,0,Math.PI/4,5*Math.PI/4,3*Math.PI/2,7*Math.PI/4]
find:for(const target of anchors){
 if(!clear(world,target)||planAt(scene,target))continue
 for(const d of [17.4,18,19])for(const a of angles){
  const at={...offset(target,{x:Math.cos(a),y:Math.sin(a)},d),level:0}
  if(!clear(world,at)||planAt(scene,at)||!traversable(scene,world,at,target,'walk')||!visible(world,at,target,false))continue
  const forward=axis(at,target),side=leftNormal(forward),witness=[2.5,3,3.8].flatMap(r=>[0,.9,-.9,1.5,-1.5].map(q=>({...offset(offset(at,forward,-r),side,q),level:0}))).find(q=>clear(world,q)&&!planAt(scene,q)&&visible(world,q,at,false)&&distance(q,at)>1.5)
  if(!witness)continue
  const probe={...at};for(let k=0;k<140;k++){const old={x:probe.x,y:probe.y};move(world,probe,{x:target.x-probe.x,y:target.y-probe.y},1.35);if(distance(old,probe)<.06)break}
  if(distance(probe,at)<8.95)continue
  chosen={target,at,witness,forward};break find
 }
}
assert.ok(chosen,'actual native clear outdoor route > crouch sight limit and genuine behind-body witness')
Object.assign(p,chosen.target);Object.assign(peer,chosen.witness)
const mob={...chosen.at,hp:100,cool:0,form:'fresh',stagger:world.t+160,sight:{yaw:Math.atan2(chosen.forward.y,chosen.forward.x),progress:{}}}
populate(world,mob,'resident');mob.form='fresh';world.mobs=[mob]
const uid=mob.uid,root=mob.lootRoot,stagger=mob.stagger;assert.ok(uid&&root)
const direct=distance(chosen.target,chosen.at);assert.ok(direct>16.8&&direct<24)
const makeObserver=(samples)=>async page=>page.on('websocket',socket=>{
 const url=new URL(socket.url());if(url.pathname!=='/play')return
 const decode=(url.searchParams.get('columns')==='1'?columnSnapshotReader:url.searchParams.get('pose')==='1'?poseSnapshotReader:snapshotReader)()
 socket.on('framereceived',({payload})=>{
  let frame=JSON.parse(payload.toString());if(frame.snapshotV1===1)frame=decode.read(frame)
  const z=frame?.mobs?.find(v=>v.uid===uid)
  if(z)samples.set(frame.t,{t:frame.t,x:z.x,y:z.y,hp:z.hp,wind:z.rushWindupUntil,rush:z.rushUntil,privateTick:'rushWindupTick' in z})
 })
})
const seenA=new Map(),seenB=new Map()
await playtest({world,production:true,port:5487,viewport:{width:1280,height:720}},async({open,read})=>{
 const a=await open('fresh-target',id,{beforeGoto:makeObserver(seenA)}),b=await open('fresh-witness',ids[1],{beforeGoto:makeObserver(seenB)})
 await a.wait((_,w)=>w.players[ids[1]].online&&w.mobs.some(z=>z.uid===uid),'actual two profiles and native fresh')
 await b.page.bringToFront();await b.page.mouse.move(900,400);for(let i=0;i<7;i++)await b.page.mouse.wheel(0,-100)
 await b.page.waitForFunction(()=>performance.getEntriesByName('rotline.cameraZoom').some(e=>e.detail.zoom===35&&e.detail.settled))
 await b.shot('actual-fresh-before-warning')
 await a.page.bringToFront();await a.page.keyboard.down('c')
 try{
  await a.wait(v=>v.motion.crouch>.5,'actual held native crouch',9000)
  await a.wait((v,w)=>w.t>=stagger+10&&v.motion.crouch>.5,'actual saved stagger ended with target still below sight radius',15000)
  assert.ok([...seenA.values()].every(s=>!s.wind&&!(s.rush>s.t)),'no fake warning while true target outside crouched sight')
 }finally{await a.page.keyboard.up('c')}
 await a.wait(v=>v.motion.crouch<.5,'actual trusted keyup exposes standing target',8000)
 await b.page.bringToFront()
 await b.page.waitForFunction(id=>performance.getEntriesByName('rotline.freshWindup').some(v=>v.detail.uid===id),uid,{timeout:15000})
 const mark=await b.page.evaluate(id=>performance.getEntriesByName('rotline.freshWindup').filter(v=>v.detail.uid===id).at(-1)?.detail,uid)
 assert.ok(mark&&seenB.get(mark.tick)?.wind>mark.tick,'real native drawn warning, not a mock')
 await b.shot('actual-fresh-raised-shoulders')
 const first=[...seenA.values()].find(s=>s.wind>s.t)??[...seenB.values()].find(s=>s.wind>s.t);assert.ok(first)
 const start=first.wind-10,burst=start+10,end=burst+60
 await a.wait(()=>seenA.has(burst+4)&&seenB.has(burst+4),'actual same body rushing after warning',12000)
 await b.shot('actual-fresh-real-rush')
 await a.wait(()=>seenA.has(end)&&seenB.has(end),'actual sixty rush ticks complete',15000)
 for(let t=start;t<burst;t++){const s=seenA.get(t);assert.ok(s&&s.wind===burst&&!s.privateTick&&!(s.rush>t),'ten actual consecutive public warning frames')}
 for(let t=burst;t<end;t++){const s=seenA.get(t);assert.ok(s&&s.rush===end&&s.wind===undefined&&!s.privateTick,'sixty actual public active rush frames')}
 const normal=[],fast=[]
 for(let t=start;t<burst;t++){const a=seenA.get(t-1),b=seenA.get(t);if(a&&b)normal.push(distance(a,b)*20)}
 for(let t=burst;t<end;t++){const a=seenA.get(t-1),b=seenA.get(t);if(a&&b)fast.push(distance(a,b)*20)}
 const avg=v=>v.reduce((a,b)=>a+b,0)/v.length
 assert.ok(normal.length>=9&&fast.length>=59&&normal.every(v=>Math.abs(v-1.35)<.003)&&fast.every(v=>Math.abs(v-2.7)<.003),'genuine fixed movement pace, not animation alone '+JSON.stringify({normal,fast}))
 const final=seenA.get(end),prior=seenA.get(end-1);assert.ok(final.wind===undefined&&!(final.rush>end)&&Math.abs(distance(final,prior)*20-1.35)<.003)
 assert.ok([...seenB.values()].filter(s=>s.wind===burst&&s.t<burst).length>=8&&seenB.get(burst+4)?.rush===end,'independent peer observes same truthful warning/rush')
 const saved=read().mobs.find(z=>z.uid===uid);assert.ok(saved&&saved.form==='fresh'&&saved.lootRoot===root&&saved.hp===100)
 console.log('ROTLINE_ACTUAL_FRESH_WINDUP '+JSON.stringify({uid,region:world.region,direct,start,burst,end,warningTicks:10,rushTicks:60,normalFrames:normal.length,rushFrames:fast.length,normalMps:avg(normal),rushMps:avg(fast),actualRenderedMark:mark,peerWarning:[...seenB.values()].filter(s=>s.wind===burst&&s.t<burst).length,postRushMps:distance(final,prior)*20,actualCrouchRelease:true,sameRoot:true}))
})
