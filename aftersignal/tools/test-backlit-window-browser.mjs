import assert from 'node:assert/strict'
import {backlitWindowFixture,ids} from '../tests/backlit-window-fixture.ts'
import {playtest} from './playtest.mjs'
import {distance} from '../worldgen/spatial.ts'
import {snapshotReader} from '../network/snapshots.ts'
import {poseSnapshotReader} from '../network/pose-snapshots.ts'
import {columnSnapshotReader} from '../network/column-snapshots.ts'
const f=backlitWindowFixture(),uid=f.mob.uid,root=f.mob.lootRoot
const start=f.mob.stagger
const observer=(samples)=>async page=>page.on('websocket',socket=>{
 const url=new URL(socket.url());if(url.pathname!=='/play')return
 const decode=(url.searchParams.get('columns')==='1'?columnSnapshotReader:url.searchParams.get('pose')==='1'?poseSnapshotReader:snapshotReader)()
 socket.on('framereceived',({payload})=>{let frame=JSON.parse(payload.toString());if(frame.snapshotV1===1)frame=decode.read(frame)
  const z=frame?.mobs?.find(v=>v.uid===uid)
  if(z)samples.set(frame.t,{t:frame.t,x:z.x,y:z.y,hp:z.hp,level:z.level,stagger:z.stagger,curtain:!!frame.geo?.changes[f.pane.id]?.curtain})
 })
})
async function run(closed){
 const name=closed?'curtain':'bright',samplesA=new Map(),samplesB=new Map(),world=structuredClone(f.world)
 await playtest({world,production:true,port:closed?5497:5498,viewport:{width:1280,height:720}},async({open,read})=>{
  const a=await open('q21-backlit-target-'+name,ids[0],{beforeGoto:observer(samplesA)}),b=await open('q21-backlit-peer-'+name,ids[1],{beforeGoto:observer(samplesB)})
  const p=a.page,kb=p.keyboard
  await a.wait((m,w)=>w.players[ids[1]]?.online&&distance(m,f.target)<.02&&w.mobs.some(z=>z.uid===uid),'actual saved target + same real infected + independent peer')
  assert(a.world.t<start-35,'actual scenario still before native saved stagger expires '+a.world.t)
  await p.bringToFront()
  if(closed){
   await kb.press('i');await p.locator('#kitList .line').first().waitFor();await p.locator('[data-rail="0"]').click()
   await p.locator('#kitList [data-id="'+f.curtain+'"]').click({button:'right'});const primary=p.locator('#itemContext [data-item-action="primary"]');await primary.waitFor();assert.equal(await primary.getAttribute('aria-disabled'),'false');assert.match(await primary.textContent(),/штор/i)
   const n=a.receipts.length;await primary.click();const confirm=p.locator('#kitInspector #kitUse:enabled');await confirm.waitFor();await confirm.click()
   await a.wait((_,w)=>a.receipts.length>n&&w.geo.changes[f.pane.id]?.curtain,'real inventory curtain installed');assert.equal(a.receipts.at(-1).code,'OK');assert(!read().store.items[f.curtain])
   await b.wait((_,w)=>w.geo.changes[f.pane.id]?.curtain,'real peer sees same actual curtain')
   assert(a.world.t<start-20,'real curtain complete before native awareness')
   await kb.press('Escape');if(await p.locator('#kit').isVisible())await kb.press('Escape');await p.locator('#kit').waitFor({state:'hidden'})
  }
  await a.shot('actual-q21-backlit-'+name+'-real-window')
  await b.page.bringToFront();await b.page.mouse.move(640,350);for(let n=0;n<7;n++)await b.page.mouse.wheel(0,-100)
  await b.page.waitForFunction(()=>performance.getEntriesByName('rotline.cameraZoom').some(e=>e.detail.zoom===35&&e.detail.settled))
  await b.page.waitForFunction(id=>performance.getEntriesByName('rotline.infectedCone').some(e=>e.detail.ids.includes(id)),uid)
  await b.shot('actual-q21-backlit-'+name+'-before')
  await b.wait((_,w)=>w.t>=start+49&&[...samplesA.keys()].some(t=>t>=start+48&&samplesB.has(t)),'actual >32 fresh native sight ticks after prior saved stagger',18000)
  const end=[...samplesA.keys()].find(t=>t>=start+48&&samplesB.has(t)),from=samplesA.get(start)??samplesA.get(start-1),result=samplesA.get(end),peer=samplesB.get(end);assert(from&&result&&peer)
  const travel=distance(result,from);assert(distance(result,peer)<.001,'both real profiles same actual body position')
  const rows=[...samplesA.values()].filter(s=>s.t>=start&&s.t<=end);assert(rows.length>=45)
  const first=rows.find(s=>distance(s,from)>.03)
  if(closed){assert(!first&&travel<.005,'actual closed BACKGROUND prevents beyond-range acquisition '+JSON.stringify({travel,first}));assert(rows.every(s=>s.curtain))}
  else{assert(first&&first.t>=start+29&&first.t<=start+37&&travel>.35,'actual bright background produces real delayed chase '+JSON.stringify({travel,first,start}));assert(rows.every(s=>!s.curtain))}
  assert(distance(a.me,f.target)<.02&&a.me.motion.pace<.02&&a.me.hp>99&&b.me.hp>99,'same stationary native actors; no sound/input/teleport')
  await b.shot('actual-q21-backlit-'+name+'-after')
  const saved=read().mobs.find(z=>z.uid===uid);assert(saved&&saved.lootRoot===root&&saved.hp===100)
  console.log('ROTLINE_Q21_BACKLIGHT_NATIVE '+JSON.stringify({name,region:f.world.region,plan:f.plan,pane:f.pane.id,uid,distance:distance(f.at,f.target),windowInstalled:closed,staggerStart:start,actualTicks:rows.length,end,travel,first:first?.t,peerAgreement:distance(result,peer),sameRoot:true,actualNative:true}))
 })
}
await run(true)
await run(false)
