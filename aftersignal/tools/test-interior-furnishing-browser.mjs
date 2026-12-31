import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {OSM} from '../worldgen/catalog.ts'
import {buildScene} from '../worldgen/loader.ts'
import {sceneWithInteriors} from '../worldgen/scene.ts'
import {SEMANTIC_INTERIOR_VERSION} from '../interiors/model.ts'
import {district,spawnHero,clear} from '../sim.ts'
import {floorOf,zoneAt} from '../interiors/layout.ts'
import {roomFinish} from '../interiors/finishes.ts'
import {planAt} from '../worldgen/scene.ts'
import {readyActor} from '../inventory/state.ts'
import {playtest} from './playtest.mjs'
const scene=sceneWithInteriors(buildScene(OSM[0].map.id),SEMANTIC_INTERIOR_VERSION),world=district(scene.map.header.id,scene);world.mobs=[];assert.equal(world.geo.interiors,3)
const house=scene.plans.get('osm/way/1056616220@0/0/0'),home=floorOf(scene,house),kitchen=home.zones.find(z=>z.kind==='kitchen'),stove=home.fixtures.find(v=>v.room===kitchen.id&&v.kind==='table')
const laundry=scene.plans.get('osm/way/364643864@0/0/0'),wash=floorOf(scene,laundry)
const garage=scene.plans.get('osm/way/399332644@0/0/0'),repair=floorOf(scene,garage),bench=repair.fixtures.find(v=>v.room===repair.zones[0].id&&v.kind==='workbench')
const samples=[['living',1056616220,1819.7871,180.4494,'living'],['kitchen',1056616220,stove.stand.x,stove.stand.y,'kitchen'],['shop',1057614986,1080.6736,1008.7869,'groceries'],['laundry',364643864,wash.zones[0].centre.x,wash.zones[0].centre.y,'wash'],['garage',399332644,bench.stand.x,bench.stand.y,'garage']]
if(process.env.SHOP_DETAIL==='1'){const store=scene.plans.get('osm/way/1057614986@0/0/0'),display=floorOf(scene,store).fixtures.find(v=>v.semantic==='produce-display');samples.push(['shop-detail',1057614986,display.stand.x,display.stand.y,'groceries'])}
const actors=samples.filter(s=>!process.env.ROOM_ROLE||s[0].startsWith(process.env.ROOM_ROLE)).map(([name,way,x,y,role],i)=>{
 const plan=scene.plans.get('osm/way/'+way+'@0/0/0'),f=floorOf(scene,plan),id=randomUUID(),p=world.players[id]=spawnHero(world,'mechanic',i),q={x,y,level:0},z=zoneAt(f,q)
 assert.ok(clear(world,q));assert.equal(planAt(scene,q)?.id,plan.id);assert.equal(z.openKind??z.kind,role)
 Object.assign(p,q);readyActor(world,id);return {name,id,q,role,finish:roomFinish(z).id}
})
await playtest({world,port:5381,production:true,viewport:{width:1366,height:768}},async({open})=>{
 for(const {name,id,q,role,finish} of actors){
  const v=await open('functional-'+name,id),page=v.page
  await v.wait((p,w)=>w.geo?.interiors===3&&Math.hypot(p.x-q.x,p.y-q.y)<.2,'actual role '+role)
  assert.equal(v.tiles.interiorVersion,3)
  if(name==='kitchen'||name==='garage'){await page.mouse.move(680,384);for(let n=0;n<5;n++)await page.mouse.wheel(0,-100)}
  await page.waitForTimeout(180);await v.shot('v3-'+name+'-'+finish);await page.close()
  console.log('Actual OSM '+name+' • '+role+' • '+finish+' • version 3.')
 }
})
