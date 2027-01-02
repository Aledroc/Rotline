import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {clear,visible,spawnHero} from '../sim.ts'
import {readyActor} from '../inventory/state.ts'
import {grant,refresh,owned} from '../inventory/actors.ts'
import {verify} from '../inventory/ledger.ts'
import {naturalFleet} from '../tests/road-density-fixture.ts'
import {nearRoadVehicle} from '../worldgen/road-control.ts'
import {roadCabService,roadElectricalPoint,roadElectricalReach} from '../inventory/road-electrical-service.ts'
import {roadBounds} from '../worldgen/road-vehicle-state.ts'
import {playtest} from './playtest.mjs'
// Real bundled Vaduz and the actual already-spawned different road bodies.
// Prepared prior save with severe aggregate body condition only; actual V
// repair must consume real material and cross the existing 45 threshold.
const {scene,world}=naturalFleet(),s=world.store,ids=[randomUUID(),randomUUID()];world.mobs=[]
const chosen=ids.map((id,i)=>{
 const p=world.players[id]=spawnHero(world,'mechanic',i);readyActor(world,id)
 const candidates=world.roadVehicles.filter(v=>v.kind!=='sedan'&&roadCabService(v)===!!i&&!v.serviceOpen)
 let v
 for(const car of candidates){const q=roadElectricalPoint(car);if(!clear(world,q)||!visible(world,q,car,false))continue
  Object.assign(p,q,{track:undefined});if(roadElectricalReach(world,id,car)&&nearRoadVehicle(world,id)===car){v=car;break}}
 assert(v,'actual existing reachable '+(i?'cab-side':'bonnet')+' non-sedan body in Vaduz')
 v.condition=35
 const metal=grant(world,id,'salvage_11'),fastener=grant(world,id,'salvage_12'),hammer=owned(s,id,'tools_01').find(x=>x.durability>0)??grant(world,id,'tools_01'),key=owned(s,id,'tools_04').find(x=>x.durability>0)??grant(world,id,'tools_04');refresh(world,id)
 const physical=store=>Object.entries(store.roots).filter(([root,r])=>root.startsWith(v.id+'/')&&(r.kind==='installed'||root===v.id+'/cargo')).map(([root,r])=>[root,r.contents.map(id=>[id,store.items[id]?.definitionId,store.items[id]?.durability])])
 return {id,v,metal,fastener,hammer,key,physical,before:physical(s),pose:{x:v.x,y:v.y,yaw:v.yaw},bounds:roadBounds(v)}
})
assert(verify(s));const state=(w,v)=>w.roadVehicles.find(o=>o.id===v.id)
async function zoom(a){for(let i=0;i<7;i++)await a.page.mouse.wheel(0,-100);await a.page.waitForFunction(()=>performance.getEntriesByName('rotline.cameraZoom').some(e=>e.detail.zoom===35&&e.detail.settled))}
function bestAngle(yaw){const dist=a=>Math.abs(Math.atan2(Math.sin(a),Math.cos(a)));return [0,-1,-2,-3].reduce((a,b)=>dist(yaw+a*Math.PI/2)<=dist(yaw+b*Math.PI/2)?a:b)}
async function rotate(a,key){await a.page.keyboard.press(key);await a.page.waitForTimeout(100)}
// The actual cab-side service point overlaps the native front tyre's
// contextual wheel menu. Open the existing real Other actions submenu only
// when the requested enabled native option is not on its first page.
async function roadAction(a,action,open=true){
 if(open)await a.page.keyboard.press('v')
 const menu=a.page.locator('#quickWheel'),direct=menu.locator('[data-quick="'+action+'"][aria-disabled="false"]'),other=menu.locator('[data-quick="road-wheel-other"][aria-disabled="false"]')
 await direct.or(other).first().waitFor()
 if(!await direct.count()&&await other.count())await other.click()
 await direct.waitFor();return direct
}
async function openService(a,v){await (await roadAction(a,'road-panel')).click();await a.wait((_,w)=>state(w,v).serviceOpen,'actual parked panel open');await roadAction(a,'road-body');await (await roadAction(a,'road-workshop',false)).click();const panel=a.page.locator('#roadWorkshop');await panel.locator('[data-part="body"]').click();return panel}
await playtest({world,port:5487,production:true,viewport:{width:1280,height:720}},async({open,read})=>{
 const views=[await open('q12-severe-bonnet',ids[0]),await open('q12-severe-cab',ids[1])]
 await views[0].wait((_,w)=>w.players[ids[1]].online&&chosen.every(o=>state(w,o.v).condition===35),'actual two live profiles and native severe bodies')
 const jobs=[]
 for(const [i,o] of chosen.entries()){
  const a=views[i],v=o.v;await a.page.bringToFront();await zoom(a)
  const angle=bestAngle(v.yaw);for(let n=0;n>angle;n--)await rotate(a,'q')
  await a.shot('actual-q12-'+v.kind+'-severe')
  // An actual camera turn shows the same body at the other front/side angle.
  await rotate(a,'q');await a.shot('actual-q12-'+v.kind+'-severe-rotated');await rotate(a,'x')
  const panel=await openService(a,v);await panel.locator('[data-part="body"]').filter({hasText:'35%'}).waitFor()
  await a.shot('actual-q12-'+v.kind+'-severe-panel')
  const receipt=a.receipts.length;await panel.locator('[data-road-action="road-body"]:enabled').click()
  jobs.push({o,a,panel,receipt,angle})
 }
 const repairs=[]
 for(const {o,a,panel,receipt,angle} of jobs){
  const {v}=o;await a.wait((_,w)=>a.receipts.length>receipt&&state(w,v).condition===53&&read().roadVehicles.find(x=>x.id===v.id).condition===53,'actual finite body repair across severe/mild threshold '+v.kind,40000)
  assert.equal(a.receipts.at(-1).code,'OK')
  const peer=views.find(view=>view!==a);await peer.wait((_,w)=>state(w,v).condition===53,'peer sees actual same repaired vehicle '+v.kind)
  const after=read(),sv=after.roadVehicles.find(x=>x.id===v.id)
  assert.deepEqual({x:sv.x,y:sv.y,yaw:sv.yaw},o.pose);assert.equal(sv.kind,v.kind);assert.equal(sv.id,v.id)
  assert.deepEqual(o.physical(after.store),o.before,'actual independent mounted parts and cargo remain same IDs/state')
  assert.equal(after.store.items[o.metal.id],undefined);assert.equal(after.store.items[o.fastener.id],undefined)
  assert(after.store.items[o.hammer.id].durability<o.hammer.durability&&after.store.items[o.key.id].durability<o.key.durability,'physical tool wear')
  assert(verify(after.store))
  await a.page.bringToFront();await panel.locator('[data-part="body"]').filter({hasText:'53%'}).waitFor();await a.shot('actual-q12-'+v.kind+'-mild-panel')
  await a.page.keyboard.press('Escape');await panel.waitFor({state:'hidden'});await (await roadAction(a,'road-panel')).click();await a.wait((_,w)=>!state(w,v).serviceOpen,'actual close after repair')
  await a.shot('actual-q12-'+v.kind+'-mild');await rotate(a,'q');await a.shot('actual-q12-'+v.kind+'-mild-rotated')
  repairs.push({kind:v.kind,id:v.id,conditionBefore:35,conditionAfter:sv.condition,actualPose:o.pose,actualBounds:o.bounds,angle,peerConfirmed:true,metalUsed:true,fastenerUsed:true,sameMountedAndCargo:true})
 }
 assert(chosen.every(o=>o.v.id&&state(views[0].world,o.v).condition===53))
 console.log('ROTLINE_ACTUAL_Q12_SEVERE_BODY '+JSON.stringify({region:world.region,actualTwoProfiles:true,repairs}))
})
