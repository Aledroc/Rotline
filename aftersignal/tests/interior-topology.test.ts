import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {buildScene} from '../worldgen/loader.ts'
import {OSM,TRAINING} from '../worldgen/catalog.ts'
import {floorOf,layoutMap,validationError} from '../interiors/layout.ts'
import {district,spawnHero,clear} from '../sim.ts'
import {restore} from '../persistence.ts'
import {sceneWithInteriors,sceneOf} from '../worldgen/scene.ts'
import {segmentDistance2} from '../worldgen/shape.ts'
import {decodeTiles,encodeTiles,nextTiles,receiveTiles,streamState} from '../worldgen/sync.ts'
import {OPEN_INTERIOR_VERSION,LEGACY_INTERIOR_VERSION} from '../interiors/model.ts'

const key=OSM[0].map.id,scene=sceneWithInteriors(buildScene(key),OPEN_INTERIOR_VERSION),legacy=sceneWithInteriors(scene,LEGACY_INTERIOR_VERSION)
const id=(way:string)=>'osm/'+way+'@0/0/0'
const sample=[
 ['way/1056616220','living',3,'cd3326bdf75962a236ea4eec8a020950f407da84a90b9ef53c7a0c8a2ca36213'],
 ['way/297699575','groceries',1,'d065caec2029fec31d531ea877579e1b15e244bd1bd09b5649055aece8e525c9'],
 ['way/164674463','counter',2,'49116f3d0bc30a5ddbb471b1490169790996ff946096b031dabd2d2512f9401e'],
 ['way/399332644','garage',1,'bb13f8275a1c7789fe55e70b6ed4945e54446231e80e44986fc3d7bde5196ad1'],
 // Pre-v4 source 403bd2d contains the already shipped 40cm central window pier.
 ['way/362578293','workshop',2,'7e3b1d80cb66aafc9a630472be41d2f54c1ccd350c738c721076b73a85d46f54'],
 ['way/298497551',null,0,'aa3450be802cfe2547b0733c06c9fafa7f7158737cf03e22e47ec4401601ab43'],
 ['way/1057614986','groceries',1,null],['way/1209337485','living',5,null],['way/1410009171','garage',1,null],
 ['way/364643864','wash',4,null],['way/408835086','reception',2,null],['relation/14710393','office',1,null]
] as const
const hash=(x:unknown)=>createHash('sha256').update(JSON.stringify(x)).digest('hex')
test('OSM interiors v2: designated halls, physical room/fixture reachability, unchanged v1 and distinct streamed/restored geometry',()=>{
 assert.equal(scene.interiorVersion,OPEN_INTERIOR_VERSION);assert.equal(legacy.interiorVersion,1)
 assert.equal(buildScene(TRAINING).interiorVersion,1)
 assert.equal(district(TRAINING,buildScene(TRAINING)).geo!.interiors,1)
 for(const [way,kind,minRooms,digest] of sample){
  const pid=id(way),p=scene.plans.get(pid)!;assert.ok(p,pid)
  const before=floorOf(legacy,p)!,after=floorOf(scene,p)!
  assert.ok(before&&after,pid);assert.equal(validationError(after),undefined,pid)
  if(digest)assert.equal(hash(before),digest,pid+' v1 bytes')
  if(kind){
   assert.equal(after.zones[0].openKind,kind,pid);assert.equal(after.spine,undefined,pid)
   assert.equal(after.legacyFallback,undefined,pid);assert.ok(after.zones.length>=minRooms+1,pid)
   assert.ok(after.fixtures.some(v=>v.room===after.zones[0].id),pid+' physical hall furniture')
  }else assert.ok(after.spine,pid+' medical circulation preserved')
  const rooms=after.zones.filter(z=>z.kind!=='hall');for(let i=0;i<rooms.length;i++)for(let j=i+1;j<rooms.length;j++){const a=rooms[i].bounds,b=rooms[j].bounds;assert.ok(Math.min(a.right,b.right)-Math.max(a.left,b.left)<=1e-6||Math.min(a.top,b.top)-Math.max(a.bottom,b.bottom)<=1e-6,pid+' private overlap')}
  for(const w of after.walls){if(w.facadeJamb||w.kind!=='inside')continue;for(const e of after.facade??p.walls)if(e.kind==='window'||e.kind==='door'||e.kind==='arch')assert.ok(segmentDistance2(w.a,w.b,e.a,e.b)>=.145**2-1e-8,pid+' aperture conflict')}
  console.log(pid,kind??'clinical spine',after.zones.length+' zones',after.fixtures.length+' fixtures',after.attempt+' attempt')
 }
 const laundry=floorOf(scene,scene.plans.get(id('way/364643864'))!)!
 assert.ok(laundry.zones.some(z=>z.ref==='osm/node/4759798726'));assert.ok(laundry.zones.some(z=>z.ref==='osm/node/4759903022'))
 assert.ok(laundry.fixtures.some(v=>v.binding==='main'));assert.ok(!laundry.unplaced.length)
 const plan=scene.plans.get(id('way/1056616220'))!,v1=floorOf(legacy,plan)!,v2=floorOf(scene,plan)!
 const oldWorld=district(key,legacy),p=oldWorld.players.p=spawnHero(oldWorld,'medic');Object.assign(p,v1.zones[0].centre);assert.ok(clear(oldWorld,p))
 const fixture=v1.fixtures.find(v=>v.kind==='shelf'||v.kind==='table')??v1.fixtures[0];oldWorld.geo!.changes[fixture.id]={empty:true,rev:3}
 const restored=restore(JSON.parse(JSON.stringify(oldWorld)),key,scene)
 assert.equal(restored.geo!.interiors,1);assert.equal(sceneOf(restored),legacy);assert.deepEqual(restored.geo!.changes,oldWorld.geo!.changes);assert.equal(restored.players.p.x,p.x);assert.equal(hash(floorOf(sceneOf(restored)!,plan)),hash(v1))
 const fresh=district(key,scene);assert.equal(fresh.geo!.interiors,2);assert.equal(sceneOf(restore(JSON.parse(JSON.stringify(fresh)),key,legacy)),scene)
 const stream=streamState(),packet=decodeTiles(encodeTiles(nextTiles(legacy,stream,v1.zones[0].centre,true)!))
 assert.equal(packet.interiorVersion,1)
 const oldClient=receiveTiles(undefined,packet),oldPlan=oldClient.plans.get(plan.id)!;assert.equal(hash(floorOf(oldClient,oldPlan)),hash(v1))
 const switched=receiveTiles(oldClient,{...packet,header:undefined,serial:packet.serial+1,plans:[],interiorVersion:2})
 assert.notEqual(layoutMap(oldClient),layoutMap(switched));assert.ok(!layoutMap(switched).results.has(plan.id));assert.equal(hash(floorOf(switched,switched.plans.get(plan.id)!)),hash(v2))
 assert.equal(hash(floorOf(oldClient,oldPlan)),hash(v1))
})
