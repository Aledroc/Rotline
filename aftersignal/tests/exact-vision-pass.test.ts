import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {inflatePlan,type PackedPlan} from '../worldgen/plan-codec.ts'
import {createScene,sceneWithInteriors,newVisionMemo,traversable,setOpen,change,type DistrictMap,type GeoWorld,type Plan,type Position} from '../worldgen/scene.ts'
import {shapeBounds,offset,lerp} from '../worldgen/shape.ts'

/** Actual packaged plans; road surfaces/fuel pumps are irrelevant to vision
 * (not a simulation/load test). The complete building families, aperture IDs,
 * fixtures, source/geometry and terrain bounds are used without modification. */
const raw=JSON.parse(gunzipSync(readFileSync(new URL('../geo/city.json.gz',import.meta.url))).toString('utf8'))
const base=raw.base
const packed:PackedPlan[]=base.plans
const map={...base,plans:packed.map(inflatePlan),roads:[],masks:raw.masks.map(([id,kind,usage,shape]:[string,string,string,any])=>({id,kind,usage,shape,bounds:shapeBounds(shape)})),
 fuelStations:[],overview:{header:base.header,paths:[],footprints:[],water:[],green:[]}} as DistrictMap
const scene=createScene(map)
function world(interiors=scene.interiorVersion):GeoWorld{
 return {geo:{id:base.header.id,source:base.header.source,seed:base.header.seed,version:base.header.version,interiors,changes:{},blocked:[]},
  sites:base.places.map((p:Record<string,unknown>,i:number)=>({...p,id:'site'+i,open:false,empty:false}))}
}
function verify(w:GeoWorld,s=scene,points:Position[]){
 const memo=newVisionMemo(s,points,true)
 let rays=0
 for(const a of points)for(const b of points){
  if(Math.hypot(a.x-b.x,a.y-b.y)>24)continue
  assert.equal(traversable(s,w,a,b,'vision','',memo),traversable(s,w,a,b,'vision'),JSON.stringify([a,b]))
  rays++
 }
 return {memo,rays}
}
test('vision pass on real OSM plans: same rays, dynamic apertures, moved actors, decks, versions and ignored IDs',()=>{
 const house=scene.plans.get('osm/way/1056616220@0/0/0')!,hospital=scene.plans.get('osm/way/298497551@0/0/0')!
 let count=0,direct=0,outside=0,crossed=0,checkedPlans=0,shoulders=0
 for(const plan of [house,hospital]){
  const w=world(),points:Position[]=[]
  for(const x of [-7,-3,0,3,7])for(const y of [-7,-3,0,3,7])points.push({x:plan.anchor.x+x,y:plan.anchor.y+y,level:plan.level})
  const apertures=plan.walls.filter(e=>e.kind==='door'||e.kind==='window').slice(0,8)
  for(const e of apertures){
   const q=lerp(e.a,e.b,.5),dx=e.b.x-e.a.x,dy=e.b.y-e.a.y,n=Math.hypot(dx,dy)
   for(const side of [-1,1])points.push({...offset(q,{x:-dy/n,y:dx/n},side*.7),level:plan.level})
  }
  const {memo,rays}=verify(w,scene,points);count+=rays
  for(const a of points)for(const b of points.slice(0,8)){
   const shoulder={...b,x:b.x+.12,y:b.y-.12};if(Math.hypot(a.x-shoulder.x,a.y-shoulder.y)>24)continue
   assert.equal(traversable(scene,w,a,shoulder,'vision','',memo),traversable(scene,w,a,shoulder,'vision'),'ephemeral shoulder uses original exact fallback');shoulders++
  }
  for(const e of apertures){
   if(e.kind==='door')setOpen(w,e,true)
   else change(w,e.id,{curtain:true,windowBoards:20})
  }
  for(const a of points)for(const b of points){
   if(Math.hypot(a.x-b.x,a.y-b.y)>24)continue
   assert.equal(traversable(scene,w,a,b,'vision','',memo),traversable(scene,w,a,b,'vision'),'dynamic aperture')
  }
  for(const e of apertures){
   if(e.kind==='door')setOpen(w,e,false)
   else change(w,e.id,{curtain:false,windowBoards:0,broken:true})
  }
  // Existing identity, exact coordinates changed. No stale endpoint decision.
  points[0].x+=.38;points[1].y-=.19
  points[2].level=1
  points[3].track={deck:1} as Position['track']
  for(const a of points)for(const b of points){
   if(Math.hypot(a.x-b.x,a.y-b.y)>24)continue
   assert.equal(traversable(scene,w,a,b,'vision','',memo),traversable(scene,w,a,b,'vision'),'pose/revision changed')
  }
  assert.equal(traversable(scene,w,points[0],points[1],'vision',apertures[0].id,memo),traversable(scene,w,points[0],points[1],'vision',apertures[0].id),'ignore bypasses fusion')
  direct+=memo.stats!.queries;outside+=memo.stats!.outside;crossed+=memo.stats!.crossed;checkedPlans+=memo.stats!.plans
  assert.ok(memo.stats!.fallback>0,'ephemeral shoulders use exact old area path')
 }
 const old=sceneWithInteriors(scene,3),around=[house.anchor,...house.walls.filter(e=>e.kind==='door').map(e=>lerp(e.a,e.b,.5))]
 count+=verify(world(3),old,around).rays
 // Invalid owner metadata must fail closed to the original broad-phase
 // predicate, never discard an aperture as an optimization.
 const malformed:Plan={...house,walls:house.walls.map((e,i)=>i===0?{...e,owner:'mismatching-owner'}:e)}
 const fallback=createScene({...map,plans:map.plans.map(p=>p===house?malformed:p)}),fw=world()
 count+=verify(fw,fallback,around).rays
 // Invalid indexed bounds disable the entire direct proof, not clipping
 // the physical geometry or changing the old broad phase.
 const invalid:Plan={...house,bounds:{...house.bounds,right:house.bounds.right-.4}}
 const invalidScene=createScene({...map,plans:map.plans.map(p=>p===house?invalid:p)}),invalidWorld=world()
 const bad=verify(invalidWorld,invalidScene,[...around,{x:house.anchor.x+15,y:house.anchor.y+15,level:house.level}])
 assert.equal(bad.memo.stats!.queries,0,'malformed enclosure cannot use direct path')
 assert.ok(direct>0&&outside>0&&crossed>0&&checkedPlans>0,'actual direct, both-outdoors, crossed-aperture and interior routes must be exercised')
 // Test-only overlapping same-level plans, identical real physical outer
 // shape with separate exact owner and IDs, marked nonusable so no invented
 // building generation. Overlap is deliberately not a production OSM edit.
 const copy:Plan={...house,id:'vision-overlap-test',building:'vision-overlap-test',usable:false,layout:undefined,
  walls:house.walls.map(e=>({...e,id:'vision-overlap-test/'+e.id,owner:'vision-overlap-test'})),entry:undefined}
 const overlapScene=createScene({...map,plans:[...map.plans,copy]}),overlapWorld=world()
 const overlapPoints=[house.anchor,...house.walls.slice(0,5).map(e=>lerp(e.a,e.b,.5)),{x:house.anchor.x+8,y:house.anchor.y+8,level:house.level}]
 const overlap=verify(overlapWorld,overlapScene,overlapPoints)
 assert.ok(overlap.memo.stats!.queries>0,'overlap direct route exercises exact ordered plan union')
 console.log('ROTLINE_EXACT_VISION_REWRITE '+JSON.stringify({count,direct,outside,crossed,checkedPlans,shoulders,overlapRays:overlap.rays,invalidFallback:bad.memo.stats!.fallback}))

})
