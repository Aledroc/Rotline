import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {OSM} from '../worldgen/catalog.ts'
import {buildScene} from '../worldgen/loader.ts'
import {sceneWithInteriors} from '../worldgen/scene.ts'
import {SEMANTIC_INTERIOR_VERSION} from '../interiors/model.ts'
import {district,spawnHero,clear} from '../sim.ts'
import {floorOf,zoneAt} from '../interiors/layout.ts'
import {furnitureLook} from '../interiors/fixture-look.ts'
import {readyActor} from '../inventory/state.ts'
import {playtest} from './playtest.mjs'
const scene=sceneWithInteriors(buildScene(OSM[0].map.id),SEMANTIC_INTERIOR_VERSION),world=district(scene.map.header.id,scene);world.mobs=[];assert.equal(world.geo.interiors,3)
const floor=n=>floorOf(scene,scene.plans.get('osm/way/'+n+'@0/0/0'))
const home=floor(1056616220),big=floor(1209337485),laundry=floor(364643864),shop=floor(1057614986)
const pick=(f,kind,role)=>f.fixtures.find(v=>v.kind===kind&&(f.zones.find(z=>z.id===v.room)?.openKind??f.zones.find(z=>z.id===v.room)?.kind)===role)
const beds=big.fixtures.filter(v=>v.kind==='cot'&&big.zones.find(z=>z.id===v.room)?.kind==='bedroom')
const platform=beds.find(v=>furnitureLook(big,v).shape==='platform-bed'),iron=beds.find(v=>furnitureLook(big,v).shape==='iron-bed')
const dryers=laundry.fixtures.filter(v=>v.kind==='dryer'&&v.room===laundry.zones[0].id),produce=shop.fixtures.find(v=>v.semantic==='produce-display')
const samples=[['living-same-room',home,pick(home,'table','living')],['bedroom-platform',big,platform],['bedroom-iron',big,iron],['kitchen-frame',home,pick(home,'table','kitchen')],['kitchen-cabinet',big,pick(big,'table','kitchen')],['laundry-three-bodies',laundry,dryers[1]],['shop-shelves-coolers',shop,produce]]
const actors=samples.map(([name,f,fixture],i)=>{assert.ok(fixture,name);const id=randomUUID(),p=world.players[id]=spawnHero(world,'mechanic',i),q=fixture.stand,z=zoneAt(f,q);assert.ok(clear(world,q));assert.equal(z.id,fixture.room);Object.assign(p,q);readyActor(world,id);return {name,id,q,shape:furnitureLook(f,fixture).shape}})
await playtest({world,port:5383,production:true,viewport:{width:1366,height:768}},async({open})=>{
 for(const {name,id,q,shape} of actors){const v=await open('look-'+name,id),page=v.page;await v.wait((p,w)=>w.geo?.interiors===3&&Math.hypot(p.x-q.x,p.y-q.y)<.2,'actual fixture location '+name)
  assert.equal(v.tiles.interiorVersion,3);await page.mouse.move(680,384);for(let i=0;i<(name.startsWith('shop')?3:7);i++)await page.mouse.wheel(0,-100)
  await page.waitForTimeout(160);await v.shot('fixture-'+name);await page.close();console.log('Actual real OSM '+name+' / '+shape)
 }
})
