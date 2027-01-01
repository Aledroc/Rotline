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
 const memo=newVisionMemo(s,points),tight=newVisionMemo(s,points,true)
 let rays=0
 for(const a of points)for(const b of points){
  if(Math.hypot(a.x-b.x,a.y-b.y)>24)continue
  const expected=traversable(s,w,a,b,'vision');assert.equal(traversable(s,w,a,b,'vision','',memo),expected,JSON.stringify([a,b]));assert.equal(traversable(s,w,a,b,'vision','',tight),expected,'tight actual endpoint ray '+JSON.stringify([a,b]))
  rays++
 }
 return {memo,tight,rays}
}
test('vision pass on real OSM plans: same rays, dynamic apertures, moved actors, decks, versions and ignored IDs',()=>{
 const house=scene.plans.get('osm/way/1056616220@0/0/0')!,hospital=scene.plans.get('osm/way/298497551@0/0/0')!
 let count=0
 for(const plan of [house,hospital]){
  const w=world(),points:Position[]=[]
  for(const x of [-7,-3,0,3,7])for(const y of [-7,-3,0,3,7])points.push({x:plan.anchor.x+x,y:plan.anchor.y+y,level:plan.level})
  const apertures=plan.walls.filter(e=>e.kind==='door'||e.kind==='window').slice(0,8)
  for(const e of apertures){
   const q=lerp(e.a,e.b,.5),dx=e.b.x-e.a.x,dy=e.b.y-e.a.y,n=Math.hypot(dx,dy)
   for(const side of [-1,1])points.push({...offset(q,{x:-dy/n,y:dx/n},side*.7),level:plan.level})
  }
  const {memo,tight,rays}=verify(w,scene,points);count+=rays
  for(const e of apertures){
   if(e.kind==='door')setOpen(w,e,true)
   else change(w,e.id,{curtain:true,windowBoards:20})
  }
  for(const a of points)for(const b of points){
   if(Math.hypot(a.x-b.x,a.y-b.y)>24)continue
   const expected=traversable(scene,w,a,b,'vision');assert.equal(traversable(scene,w,a,b,'vision','',memo),expected,'dynamic aperture');assert.equal(traversable(scene,w,a,b,'vision','',tight),expected,'tight dynamic aperture')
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
   const expected=traversable(scene,w,a,b,'vision');assert.equal(traversable(scene,w,a,b,'vision','',memo),expected,'pose/revision changed');assert.equal(traversable(scene,w,a,b,'vision','',tight),expected,'tight pose/revision changed')
  }
  assert.equal(traversable(scene,w,points[0],points[1],'vision',apertures[0].id,memo),traversable(scene,w,points[0],points[1],'vision',apertures[0].id),'ignore bypasses fusion');assert.equal(traversable(scene,w,points[0],points[1],'vision',apertures[0].id,tight),traversable(scene,w,points[0],points[1],'vision',apertures[0].id),'tight ignore bypasses fusion')
 }
 const old=sceneWithInteriors(scene,3),around=[house.anchor,...house.walls.filter(e=>e.kind==='door').map(e=>lerp(e.a,e.b,.5))]
 count+=verify(world(3),old,around).rays
 // Invalid owner metadata must fail closed to the original broad-phase
 // predicate, never discard an aperture as an optimization.
 const malformed:Plan={...house,walls:house.walls.map((e,i)=>i===0?{...e,owner:'mismatching-owner'}:e)}
 const fallback=createScene({...map,plans:map.plans.map(p=>p===house?malformed:p)}),fw=world()
 count+=verify(fw,fallback,around).rays
 console.log(count+' exact ray parity pairs before mutable-geometry and moved-actor rechecks')
})

