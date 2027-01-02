import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {nearStealthFixture} from '../tests/near-stealth-fixture.ts'
import {distance} from '../worldgen/spatial.ts'
import {snapshotReader} from '../network/snapshots.ts'
import {poseSnapshotReader} from '../network/pose-snapshots.ts'
import {columnSnapshotReader} from '../network/column-snapshots.ts'
import {playtest} from './playtest.mjs'
// Actual existing native training, genuine .95m rear stance, ordinary
// body with loot identity, independent rear witness. Prior saved stagger
// permits both profiles to join; no injected after-entry movement.
const ids=[randomUUID(),randomUUID()],id=ids[0],{world,mob,rear,key}=nearStealthFixture(ids),uid=mob.uid,root=mob.lootRoot
mob.stagger=world.t+100;const stagger=mob.stagger;assert.ok(uid&&root)
const aFrames=new Map(),bFrames=new Map()
const observe=samples=>async page=>page.on('websocket',socket=>{
 const url=new URL(socket.url());if(url.pathname!=='/play')return
 const decode=(url.searchParams.get('columns')==='1'?columnSnapshotReader:url.searchParams.get('pose')==='1'?poseSnapshotReader:snapshotReader)()
 socket.on('framereceived',({payload})=>{
  let frame=JSON.parse(payload.toString());if(frame.snapshotV1===1)frame=decode.read(frame)
  const z=frame?.mobs?.find(v=>v.uid===uid),p=frame?.players?.[id]
  if(z&&p)samples.set(frame.t,{t:frame.t,x:p.x,y:p.y,pace:p.motion.pace,quiet:p.motion.quiet,step:p.motion.step,hp:p.hp,zx:z.x,zy:z.y,strike:z.strike?.target,strikeStart:z.strike?.start,privateSight:'sight' in z,steps:(frame.events??[]).filter(e=>e.type==='step').map(e=>({t:e.t,x:e.x,y:e.y}))})
 })
})
await playtest({world,production:true,port:5487,viewport:{width:1280,height:720}},async({open,read})=>{
 const a=await open('rear-stationary',id,{beforeGoto:observe(aFrames)}),b=await open('rear-witness',ids[1],{beforeGoto:observe(bFrames)})
 const z=v=>v.world.mobs.find(m=>m.uid===uid)
 await a.wait((p,w)=>distance(p,rear)<.02&&w.players[ids[1]].online&&z(a)?.uid===uid,'actual saved rear and real peer')
 await a.page.bringToFront();await a.page.mouse.move(900,400);for(let n=0;n<7;n++)await a.page.mouse.wheel(0,-100)
 await a.page.waitForFunction(()=>performance.getEntriesByName('rotline.cameraZoom').some(e=>e.detail.zoom===35&&e.detail.settled))
 await a.wait((p,w)=>w.t>=stagger+40&&p.motion.pace===0,'actual stationary rear observation after saved stagger',15000)
 const still=[...aFrames.values()].filter(f=>f.t>=stagger&&f.t<=a.world.t)
 assert.ok(still.length>=30&&still.every(f=>!f.strike&&f.pace===0&&Math.hypot(f.zx-mob.x,f.zy-mob.y)<.01&&Math.hypot(f.x-rear.x,f.y-rear.y)<.01),'actual stationary nearby behind is not detected, body/hero not moved')
 await a.shot('actual-near-stealth-stationary-rear')
 await a.page.keyboard.down('z')
 try{
  await a.wait(p=>p.motion.quiet&&p.motion.pace===0,'actual trusted quiet key held')
  const start=a.world.t,origin={x:a.me.x,y:a.me.y},step0=a.me.motion.step
  assert.ok(step0<.001,'actual initial stride before any footstep')
  await a.page.keyboard.down(key)
  try{await a.wait(()=>z(a)?.strike?.target===id,'real direct reaction to short trusted quiet rear movement',6000)}finally{await a.page.keyboard.up(key)}
  const strike=[...aFrames.values()].find(f=>f.t>start&&f.strike===id)
  assert.ok(strike&&strike.strikeStart===strike.t,'actual server strike began after movement')
  const actual=[...aFrames.values()].filter(f=>f.t>start&&f.t<=strike.t),moving=actual.filter(f=>f.pace>.02),travel=distance(origin,strike)
  assert.ok(moving.length>=3&&moving.every(f=>f.quiet&&Math.abs(f.pace-.9)<.003)&&travel>.12&&travel<.504&&strike.step<.5,'actual quiet rear movement before first physical footstep')
  assert.ok(actual.every(f=>f.steps.every(e=>e.t<=start||Math.hypot(e.x-f.x,e.y-f.y)>.7)),'no audible step source before actual reaction')
  assert.ok(actual.every(f=>!f.privateSight),'private detection state stays private')
  await a.shot('actual-near-stealth-reaction')
  await b.wait(()=>[...bFrames.values()].some(f=>f.strike===id&&f.strikeStart===strike.strikeStart),'independent peer observes same native attack',6000)
  const saved=read().mobs.find(m=>m.uid===uid);assert.ok(saved&&saved.lootRoot===root&&saved.form==='ordinary','same real body/loot')
  console.log('ROTLINE_ACTUAL_NEAR_STEALTH '+JSON.stringify({uid,region:world.region,rearDistance:distance(rear,mob),stillTicks:still.length,actualMovingTicks:moving.length,actualQuietMetres:travel,strikeTick:strike.strikeStart,stepPhase:strike.step,noStep:true,peer:true,sameRoot:true,actualPace:moving[0].pace}))
 }finally{await a.page.keyboard.up('z')}
})
