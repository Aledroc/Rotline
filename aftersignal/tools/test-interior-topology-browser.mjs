import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {OSM} from '../worldgen/catalog.ts'
import {buildScene} from '../worldgen/loader.ts'
import {district,spawnHero,clear} from '../sim.ts'
import {floorOf,zoneAt} from '../interiors/layout.ts'
import {planAt,sceneWithInteriors} from '../worldgen/scene.ts'
import {readyActor} from '../inventory/state.ts'
import {playtest} from './playtest.mjs'
// Deliberately identical entrance locations to the previous floor topology's
// real-world captures, on the prepared and attributed OSM Vaduz district.
const samples=[['house',1056616220,1819.7871,180.4494,'living'],['shop',1057614986,1080.6736,1008.7869,'groceries'],['garage',1410009171,403.5146,1665.1503,'garage'],['laundry',364643864,1042.5123,1007.1905,'wash']]
const scene=sceneWithInteriors(buildScene(OSM[0].map.id),2),world=district(scene.map.header.id,scene);world.mobs=[]
assert.equal(world.geo.interiors,2)
const actors=samples.map(([name,way,x,y,kind],i)=>{
 const plan=scene.plans.get('osm/way/'+way+'@0/0/0'),f=floorOf(scene,plan),id=randomUUID(),p=world.players[id]=spawnHero(world,'mechanic',i)
 const q={x,y,level:0};assert.ok(clear(world,q));assert.equal(planAt(scene,q)?.id,plan.id);assert.equal(zoneAt(f,q).openKind,kind)
 Object.assign(p,q);readyActor(world,id);return {name,kind,plan,f,id,q}
})
const laundry=actors.at(-1),outside={...laundry.plan.approach,level:0},exteriorId=randomUUID()
assert.ok(!planAt(scene,outside)&&clear(world,outside));world.players[exteriorId]=spawnHero(world,'mechanic');Object.assign(world.players[exteriorId],outside);readyActor(world,exteriorId)
await playtest({world,port:5336,production:true},async({open})=>{
 for(const {name,kind,id,plan,q} of actors){
  const view=await open('topology-'+name,id)
  await view.wait((p,w)=>w.geo?.interiors===2&&Math.hypot(p.x-q.x,p.y-q.y)<.2,'real v2 OSM actor '+name)
  assert.equal(view.tiles.interiorVersion,2);assert.ok(view.tiles.plans.length)
  await view.page.waitForTimeout(250);await view.shot('v2-'+name+'-entrance')
  await view.page.keyboard.press('m');await view.page.locator('#mapFloor:enabled').waitFor();await view.page.locator('#mapFloor').click();assert.equal(await view.page.locator('#mapTitle').textContent(),'План этажа');await view.shot('v2-'+name+'-floor')
  await view.page.keyboard.press('Escape');await view.page.close()
  console.log('Actual OSM '+name+': '+kind+' • '+plan.id+' • same entrance, real floor map and live world.')
 }
 const exterior=await open('topology-outside',exteriorId);await exterior.wait((p,w)=>w.geo?.interiors===2&&Math.hypot(p.x-outside.x,p.y-outside.y)<.2,'outside the actual laundry facade')
 await exterior.page.waitForTimeout(250);await exterior.shot('v2-laundry-outside');await exterior.page.close()
})
