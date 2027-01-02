import assert from 'node:assert/strict'
import {dormantDoorFixture,ids} from '../tests/dormant-door-fixture.ts'
import {playtest} from './playtest.mjs'
import {distance} from '../worldgen/spatial.ts'
import {snapshotReader} from '../network/snapshots.ts'
import {poseSnapshotReader} from '../network/pose-snapshots.ts'
import {columnSnapshotReader} from '../network/column-snapshots.ts'
const f=dormantDoorFixture(),{world,route,group,mob}=f,uid=mob.uid,root=mob.lootRoot,items=[...world.store.roots[root].contents],door=route.door.id,pane=route.pane.id
const dormant=s=>s.population.groups[group.id].dormant.find(z=>z.uid===uid)
const samples=new Map()
const observe=async page=>page.on('websocket',socket=>{
 const url=new URL(socket.url());if(url.pathname!=='/play')return
 const decode=(url.searchParams.get('columns')==='1'?columnSnapshotReader:url.searchParams.get('pose')==='1'?poseSnapshotReader:snapshotReader)()
 socket.on('framereceived',({payload})=>{let frame=JSON.parse(payload.toString());if(frame.snapshotV1===1)frame=decode.read(frame)
  if(frame?.players){const state=frame.geo?.changes[door];samples.set(frame.t,{t:frame.t,online:frame.players[ids[0]]?.online===true,glass:!!frame.geo?.changes[pane]?.broken,damage:state?.doorDamage??0,broken:!!state?.broken})}
 })
})
await playtest({world,production:true,port:5501,viewport:{width:1280,height:720}},async({open,read,restart})=>{
 const far=await open('q21-dormant-door-far',ids[1],{beforeGoto:observe}),near=await open('q21-dormant-door-source',ids[0])
 await near.wait((p,w)=>distance(p,route.near)<.02&&w.players[ids[1]]?.online&&!w.mobs.some(z=>z.uid===uid),'actual known dormant near source and independent far observer')
 assert(distance(far.me,route.body)>600&&near.world.geo.changes[door]?.doorDamage===undefined)
 await near.page.bringToFront();await near.page.mouse.move(640,350);for(let n=0;n<8;n++)await near.page.mouse.wheel(0,-100)
 await near.page.waitForFunction(()=>performance.getEntriesByName('rotline.cameraZoom').some(e=>e.detail.zoom===35&&e.detail.settled))
 await near.shot('actual-q21-dormant-door-closed')
 const buttons=await near.hold();const smash=buttons.filter({hasText:'Разбить стекло'});assert.equal(await smash.count(),1);await smash.click()
 await near.wait(p=>p.job?.subject===pane&&p.job?.op==='smash','real E timed glass action')
 await near.wait((_,w)=>w.geo.changes[pane]?.broken,'genuine physical glass and native sound')
 await far.wait(()=>{const s=read(),d=dormant(s);return d?.remoteGoal?.gate===door&&d.remoteGoal.seq>0&&s.geo.changes[pane]?.broken&&!s.geo.changes[door]?.doorDamage},'actual prior sound stored as exact dormant individual gate')
 const receipt=dormant(read()).remoteGoal,glassTick=near.world.t
 assert(receipt.steps?.[0]?.gate===door&&receipt.steps.at(-1)?.gate===pane&&receipt.seq<=read().eventSerial)
 await near.shot('actual-q21-dormant-door-real-glass')
 // Actual source profile leaves this world, while the independent actual
 // far profile stays connected. No player or known body is teleported.
 await near.page.goto('about:blank')
 await far.wait((_,w)=>w.players[ids[0]]?.online===false,'actual source socket disconnected')
 const disconnect=far.world.t
 await far.wait((_,w)=>w.geo.changes[door]?.broken===true&&w.geo.changes[door]?.doorDamage===4,'actual four timed ordinary hits at real far closed door',20000)
 const received=[...samples.values()].filter(s=>s.glass&&s.t>=glassTick-4)
 const hitRows=[1,2,3,4].map(d=>received.find(s=>s.damage===d)),observedOffline=received.find(s=>!s.online)
 assert(observedOffline&&hitRows.every(Boolean)&&hitRows.every(s=>!s.online)&&hitRows[0].t>=observedOffline.t+20&&hitRows.slice(1).every((s,i)=>s.t-hitRows[i].t===30),'actual four ordinary hit ticks exact, not instantaneous '+JSON.stringify({disconnect,hitRows}))
 assert(received.filter(s=>s.online).every(s=>s.damage===0))
 const after=read(),known=dormant(after)
 assert(known?.uid===uid&&known.lootRoot===root&&after.geo.changes[door].broken&&after.population.groups[group.id].pending.length===0)
 assert.deepEqual(after.store.roots[root].contents,items)
 // The already existing population sampler may now physically cross the
 // open real portal once at its actual 500-tick sampling boundary.
 await far.wait(()=>{const s=read(),d=dormant(s);return d&&distance(d,route.body)>1.2&&d.remoteGoal?.gate===pane&&distance(s.store.roots[root].where,d)<.001},'actual same body physically crossed verified real door on the existing group sampler',35000)
 const crossed=read(),afterCross=dormant(crossed),meters=distance(afterCross,route.body)
 assert.deepEqual(crossed.store.roots[root].contents,items);assert.equal(crossed.mobs.filter(z=>z.uid===uid).length,0)
 const returned=await open('q21-dormant-door-return-original',ids[0]);await returned.wait((p,w)=>distance(p,route.near)<.02&&w.players[ids[1]]?.online&&w.geo.changes[door]?.broken===true,'actual original saved source returns to genuinely broken door')
 assert(!returned.world.mobs.some(z=>z.uid===uid)&&returned.world.population===undefined,'no forced visible materialization or private population network')
 await returned.page.bringToFront();await returned.page.mouse.move(640,350);for(let i=0;i<8;i++)await returned.page.mouse.wheel(0,-100)
 await returned.page.waitForFunction(()=>performance.getEntriesByName('rotline.cameraZoom').some(e=>e.detail.zoom===35&&e.detail.settled))
 await returned.shot('actual-q21-dormant-door-return-broken')
 await Promise.all([returned,far].map(v=>v.page.goto('about:blank')));await restart()
 const again=await open('q21-dormant-door-restart',ids[0]),peer=await open('q21-dormant-door-restart-far',ids[1])
 await again.wait((p,w)=>w.players[ids[1]]?.online&&distance(p,route.near)<.02&&w.geo.changes[door]?.doorDamage===4&&w.geo.changes[door]?.broken,'actual broken door persists after true restart')
 await peer.wait((_,w)=>w.geo.changes[door]?.broken===true,'actual peer restart same damage')
 const final=read(),saved=dormant(final)
 assert(saved?.uid===uid&&saved.lootRoot===root&&distance(saved,afterCross)<.001&&final.population.groups[group.id].pending.length===0)
 assert.deepEqual(final.store.roots[root].contents,items)
 await again.shot('actual-q21-dormant-door-restart-broken')
 console.log('ROTLINE_Q21_DORMANT_DOOR_NATIVE '+JSON.stringify({plan:route.plan,pane,door,uid,sourceDistance:distance(route.near,route.body),farDistance:distance(route.far,route.body),actualReceipt:receipt,glassTick,disconnect,actualOffline:observedOffline.t,hits:hitRows,crossTick:crossed.t,crossMeters:meters,sameRoot:true,actualDormant:true,returned:true,restart:true,peer:true}))
})
