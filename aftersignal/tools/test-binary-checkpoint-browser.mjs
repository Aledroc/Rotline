import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {spawnHero} from '../sim.ts'
import {readyActor} from '../inventory/state.ts'
import {grant} from '../inventory/actors.ts'
import {roadDoorPoint} from '../worldgen/road-control.ts'
import {roadVehicleLabel,roadCount} from '../worldgen/road-vehicle-state.ts'
import {roadCargoKey,roadCargoPoint,roadCargoRear} from '../inventory/road-cargo.ts'
import {verify} from '../inventory/ledger.ts'
import {naturalFleet,probeDirection,distance} from '../tests/road-density-fixture.ts'
import {playtest} from './playtest.mjs'

// Real native two-profile play: physical cargo transfer, actual vehicle
// board/move/park/exit, crash while the latest authoritative file is
// BINARY, then flag-off current server validates and materializes JSON.
// No invented save state, direct teleport or artificial gameplay receipt.
assert.equal(process.env.ROTLINE_DURABLE_BINARY,'1','candidate operator-only flag')
const {scene,world:w}=naturalFleet();w.mobs=[]
const chosen=w.roadVehicles.flatMap(v=>{const input=probeDirection(w,scene,v,v,true);return input?[{v,input}]:[]}).find(x=>x.v.kind==='sedan')
assert.ok(chosen,'actual natural sedan with physical drive route')
const {v,input}=chosen,key=roadCargoKey(v),driver=randomUUID(),helper=randomUUID(),start={x:v.x,y:v.y},fuel=v.fuelMl
const a=w.players[driver]=spawnHero(w,'mechanic',0);Object.assign(a,roadDoorPoint(v,0));readyActor(w,driver)
const b=w.players[helper]=spawnHero(w,'medic',1);Object.assign(b,roadCargoRear(v));readyActor(w,helper);assert.ok(roadCargoPoint(w,helper,v))
const item=grant(w,helper,'salvage_11').id,projection=state=>state.roadVehicles.map(v=>({id:v.id,x:v.x,y:v.y,fuelMl:v.fuelMl,condition:v.condition}))
await playtest({world:w,port:5438,production:true},async({open,read,readRecord,restart})=>{
 const d=await open('binary-driver',driver),h=await open('binary-helper',helper),car=state=>state.roadVehicles.find(o=>o.id===v.id)
 await h.page.bringToFront();await h.page.keyboard.press('v');const menu=h.page.locator('#quickWheel');await menu.waitFor();await menu.locator('[data-quick="cargo"][aria-disabled="false"]').click()
 await h.wait(()=>h.inventory?.contacts.some(c=>c.id===key&&c.vehicle),'actual rear contact')
 const kit=h.page.locator('#kit');await kit.waitFor();await kit.locator(`[data-search="${key}"]`).click()
 await h.wait((_,state)=>car(state).cargoOpen&&h.inventory?.roots.some(r=>r.id===key),'actual opened finite cargo')
 await kit.locator(`#kitList [data-id="${item}"]`).dragTo(kit.locator(`#kitNearbyTabs [data-container="${key}"]`))
 await h.wait(()=>read().store.items[item]?.parent===key,'actual physical item transfer durable')
 await h.shot('actual-binary-cargo-transfer');await h.page.keyboard.press('Escape');await kit.waitFor({state:'hidden'})
 await d.page.bringToFront();await d.page.locator('#use').filter({hasText:'Сесть за руль · '+roadVehicleLabel(v).toLocaleLowerCase('ru')}).waitFor();await d.page.keyboard.press('e')
 await d.wait((_,state)=>car(state).driver===driver&&!car(state).cargoOpen,'driver boards and closes own cargo')
 await d.page.keyboard.down(input.key)
 try{await d.wait((_,state)=>Math.abs(car(state).speed)>1.5&&distance(car(state),start)>1.4,'actual native movement')}
 finally{await d.page.keyboard.up(input.key)}
 await d.wait((_,state)=>car(state).speed===0,'actual native stopped');await d.shot('actual-binary-parked')
 await d.page.locator('#use').filter({hasText:'Выйти'}).waitFor();await d.page.keyboard.press('e')
 // The exact critical exit publishes only after durable synchronous commit.
 // Capture the binary file immediately while it is authoritative, before
 // an ordinary later periodic JSON checkpoint can replace it.
 let before
 await d.wait((_,state)=>{
  if(roadCount(car(state))||car(state).speed!==0)return false
  const record=readRecord(),disk=record.state
  if(record.format!=='binary'||roadCount(car(disk))||car(disk).speed!==0||disk.store.items[item]?.parent!==key)return false
  before=record;return true
 },'actual empty parked vehicle binary checkpoint')
 assert.ok(before&&verify(before.state.store));const parked=projection(before.state),tank=car(before.state).fuelMl;assert.ok(tank<fuel)
 const exactItem=structuredClone(before.state.store.items[item]),exactCargo=before.state.store.roots[key].contents.slice()
 await restart(async()=>{
  // The actual server process is stopped first while browser connections
  // are still open: no graceful disconnect JSON save. Prove the exact
  // binary authority remained on disk and then disable the operator flag
  // for the next current server. No simulated file overwrite.
  const afterStop=readRecord();assert.equal(afterStop.format,'binary');assert.deepEqual(projection(afterStop.state),parked);assert.deepEqual(afterStop.state.store.items[item],exactItem)
  await Promise.all([d.page.goto('about:blank'),h.page.goto('about:blank')])
  process.env.ROTLINE_DURABLE_BINARY='0'
 })
 const re=await open('binary-flag-off-restored',driver);await re.wait((_,state)=>!roadCount(car(state))&&car(state).speed===0&&distance(car(state),car(before.state))<.001,'actual resumed parked car from binary')
 const saved=readRecord();assert.equal(saved.format,'json','current flag-off loader materializes ordinary checkpoint')
 assert.deepEqual(projection(saved.state),parked);assert.deepEqual(saved.state.store.items[item],exactItem);assert.deepEqual(saved.state.store.roots[key].contents,exactCargo);assert.ok(verify(saved.state.store))
 await re.shot('actual-binary-flag-off-restored')
 console.log('ROTLINE_ACTUAL_BINARY_CHECKPOINT '+JSON.stringify({vehicle:v.id,item,root:key,tick:before.state.t,fuelBefore:fuel,fuelAfter:tank,travel:distance(start,car(before.state)),binaryBeforeCrash:true,realRestartWithFlagOff:true,jsonAfterRestore:true,exactCargo:true,exactPark:true}))
})
