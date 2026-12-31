import assert from 'node:assert/strict'
import test from 'node:test'
import {createHash} from 'node:crypto'
import {buildScene} from '../worldgen/loader.ts'
import {OSM,TRAINING} from '../worldgen/catalog.ts'
import {floorOf,validationError} from '../interiors/layout.ts'
import {roomFinish,wallFinish} from '../interiors/finishes.ts'
import {centre} from '../interiors/geometry.ts'
import {profileOf} from '../inventory/profiles.ts'
import {district,spawnHero,clear,dist} from '../sim.ts'
import {sceneWithInteriors,sceneOf} from '../worldgen/scene.ts'
import {restore} from '../persistence.ts'
import {decodeTiles,encodeTiles,nextTiles,receiveTiles,streamState} from '../worldgen/sync.ts'
import {INTERIOR_VERSION,SEMANTIC_INTERIOR_VERSION,OPEN_INTERIOR_VERSION} from '../interiors/model.ts'
import {segmentDistance2} from '../worldgen/shape.ts'

// These are the full pre-v4 layouts at main 403bd2d. Its already shipped
// 40cm central facade pier preserves two panes; the older 06e96e2 framing
// produces the former hashes of way/1209337485 and way/364643864.
const oldHashes:Record<string,string>={
 'way/1056616220':'cf148011727a24aa0707a0f8d8cd12cf87799801fe505ed3acd4f3c866f07fc7',
 'way/297699575':'aa7998fda9c28200575dbec481765013c2a3133d170bd30b8da6ec6c9815dbf5',
 'way/164674463':'672904630cd61d21a7738468e91b02fa9997f61cf7b52fdf820a2f2f58891486',
 'way/399332644':'778c5a1c378e7ef16b97291e8a44c2b57fc12efa577b334b4755b5844e2a83e0',
 'way/362578293':'27036e05640bfe638312b463d22ce89ea8240b4bd90ec8b22c08740487378aba',
 'way/298497551':'aa3450be802cfe2547b0733c06c9fafa7f7158737cf03e22e47ec4401601ab43',
 'way/1057614986':'61fd05a8f80641ce42af83b00bb92d2dd0874236fc8978a0099a44349ef1200c',
 'way/1209337485':'06452a6fc30b11519c0baf37a11164610fcb620e7195eb6c0521aef878e88c0f',
 'way/1410009171':'15c76d0bb3abd5be3f9d4cc3e1d17d4b2d5d69629311e2eed485736f50358dd3',
 'way/364643864':'c50fd9043667d7a64b887172e2cdea1521a644128fcda50cf0a89343eac2ca14',
 'way/408835086':'dbb939ed20af96ef049adf402c460fa1fdd825324877e6e66deeb5abfa6e8200',
 'relation/14710393':'9580edc61b9f256808727481fa5379ecf21633481e028803fef02c01241f5967'}
const digest=(v:unknown)=>createHash('sha256').update(JSON.stringify(v)).digest('hex')
test('Functional interior v3: coherent furnishing and room materials, bound counts, exact existing v2 saves and tile reproduction',()=>{
 const key=OSM[0].map.id,base=buildScene(key),scene=sceneWithInteriors(base,SEMANTIC_INTERIOR_VERSION),v2=sceneWithInteriors(scene,OPEN_INTERIOR_VERSION)
 assert.equal(base.interiorVersion,INTERIOR_VERSION);assert.equal(scene.interiorVersion,SEMANTIC_INTERIOR_VERSION);assert.equal(buildScene(TRAINING).interiorVersion,1)
 const plans=Object.keys(oldHashes).map(id=>scene.plans.get('osm/'+id+'@0/0/0')!)
 const finishes=new Set<string>()
 for(const [i,p] of plans.entries()){
  const old=floorOf(v2,p)!,v3=floorOf(scene,p)!
  assert.equal(digest(old),Object.values(oldHashes)[i],p.id+' exact old full layout')
  assert.ok(v3&&!v3.legacyFallback);assert.equal(validationError(v3),undefined,p.id)
  for(const z of v3.zones){const style=roomFinish(z);assert.equal(roomFinish(z),style);assert.deepEqual(roomFinish({...z}),style);finishes.add(style.id)}
  for(const w of v3.walls){if(w.facadeJamb||w.kind!=='inside')continue;for(const e of v3.facade??p.walls)if(e.kind==='window'||e.kind==='door'||e.kind==='arch')assert.ok(segmentDistance2(w.a,w.b,e.a,e.b)>=.145**2-1e-8,p.id+' aperture conflict')}
  for(const wall of old.walls)wallFinish(old,p,wall)
  for(const z of old.zones)roomFinish(z)
  assert.equal(digest(old),Object.values(oldHashes)[i],p.id+' visual decor must not mutate old fixture data')
 }
 assert.ok(finishes.size>=10,'real diverse palette choices')
 const [house,shop,laundry,garage]=[1056616220,1057614986,364643864,1410009171].map(n=>floorOf(scene,scene.plans.get('osm/way/'+n+'@0/0/0')!)!)
 const hall=(f:typeof house)=>(f.fixtures.filter(v=>v.room===f.zones[0].id))
 const kinds=(f:typeof house)=>hall(f).map(v=>v.kind)
 const machines=hall(laundry).filter(v=>v.kind==='dryer');assert.ok(machines.length>=2&&machines.length<=3)
 assert.ok(machines.every((v,i)=>i===0||dist(centre(machines[i-1].bounds),centre(v.bounds))<1.4),'physically adjacent machine bank')
 for(const needed of ['table','sink','basket','bench','till','roll'])assert.ok(kinds(laundry).includes(needed as never),needed)
 assert.ok(laundry.zones.some(z=>z.ref==='osm/node/4759798726')&&laundry.zones.some(z=>z.ref==='osm/node/4759903022'))
 assert.ok(hall(laundry).filter(v=>v.semantic==='linen').every(v=>profileOf(laundry,v)==='cleaning'))
 assert.ok(hall(shop).some(v=>v.semantic==='display'&&profileOf(shop,v)==='pantry'));assert.ok(hall(shop).some(v=>v.semantic==='reserve'&&profileOf(shop,v)==='provisions_bulk'))
 assert.ok(hall(shop).some(v=>v.semantic==='produce-display'&&profileOf(shop,v)==='produce_display'))
 assert.equal(hall(shop).filter(v=>v.semantic==='cold-display'&&profileOf(shop,v)==='fridge').length,2)
 assert.ok(hall(shop).some(v=>v.semantic==='service-counter'))
 assert.ok(hall(shop).filter(v=>v.kind==='shelf').length<=4);assert.ok(kinds(shop).includes('till')&&kinds(shop).includes('cold'));assert.ok(shop.zones.some(z=>z.kind==='stock'))
 assert.ok(kinds(house).includes('couch')&&kinds(house).includes('table'));assert.ok(house.zones.some(z=>z.kind==='kitchen')&&house.zones.some(z=>z.kind==='bedroom'))
 assert.ok(kinds(garage).includes('workbench')&&kinds(garage).includes('parts'))
 const p=scene.plans.get(house.id)!,old=floorOf(v2,p)!,w=district(key,v2),owner=w.players.p=spawnHero(w,'mechanic');Object.assign(owner,old.zones[0].centre);assert.ok(clear(w,owner))
 const fixture=old.fixtures.find(v=>v.kind==='shelf')!;w.geo!.changes[fixture.id]={empty:true,rev:3}
 const loaded=restore(JSON.parse(JSON.stringify(w)),key,scene);assert.equal(sceneOf(loaded),v2);assert.deepEqual(loaded.geo!.changes,w.geo!.changes);assert.equal(loaded.players.p.x,owner.x);assert.equal(digest(floorOf(sceneOf(loaded)!,p)),oldHashes['way/1056616220'])
 const fresh=district(key,scene);assert.equal(fresh.geo!.interiors,3);assert.equal(sceneOf(restore(JSON.parse(JSON.stringify(fresh)),key,v2)),scene)
 const packet=decodeTiles(encodeTiles(nextTiles(scene,streamState(),house.zones[0].centre,true)!)),client=receiveTiles(undefined,packet)
 assert.equal(packet.interiorVersion,3);assert.equal(digest(floorOf(client,client.plans.get(p.id)!)),digest(house));assert.equal(roomFinish(floorOf(client,client.plans.get(p.id)!)!.zones[0]).id,roomFinish(house.zones[0]).id)
 console.log('12 exact v2 physical digests; v3 role samples validated; '+finishes.size+' distinct finish variants among real rooms; laundry dryers '+machines.length+', shop shelves '+hall(shop).filter(v=>v.kind==='shelf').length)
})
