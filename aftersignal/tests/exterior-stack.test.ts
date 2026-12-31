import test from 'node:test'
import assert from 'node:assert/strict'
import {buildScene} from '../worldgen/loader.ts'
import {OSM} from '../worldgen/catalog.ts'
import {layoutMap} from '../interiors/layout.ts'
import {exteriorFamilies,exteriorLayer,exposedRoof,stackQuery,storeyHeight} from '../district-stack.ts'
import {projectionBounds,occupiedSilhouetteOverlap,exteriorWallFacing} from '../district-cut.ts'
import {surface} from '../worldgen/shape.ts'
import {overlap} from '../worldgen/solids.ts'
const scene=buildScene(OSM[0].map.id),prepared=layoutMap(scene).results.size
const families=exteriorFamilies(scene,scene.map.header.bounds)
const family=(id:string)=>families.find(v=>v.id==='osm/way/'+id)!
const eq=(a:number,b:number)=>Math.abs(a-b)<1e-5
const area=(v:ReturnType<typeof exposedRoof>)=>v.reduce((n,r)=>n+surface(r),0)
test('Actual OSM single/4-floor hospital/6-floor setback/18-floor tower: true roof coverage and levels',()=>{
 const home=family('1056616220'),hospital=family('298497551'),setback=family('28712183'),tower=family('28712150')
 assert.ok(home&&hospital&&setback&&tower);assert.equal(home.plans.length,1);assert.deepEqual(exteriorLayer(scene,home,home.plans[0],0).roofs,[home.plans[0].shape]);assert.equal(exteriorLayer(scene,home,home.plans[0],0).top,storeyHeight)
 for(const [f,count] of [[hospital,4],[setback,6],[tower,18]] as const){
  assert.deepEqual(f.plans.map(p=>p.level),Array.from({length:count},(_,i)=>i))
  for(const p of f.plans){
   const layer=exteriorLayer(scene,f,p,0),above=f.plans.filter(v=>v.level===p.level+1),expected=p.area-above.reduce((a,v)=>a+overlap(p.shape,v.shape),0)
   assert.ok(eq(layer.top,(p.level+1)*storeyHeight));assert.ok(eq(area(layer.roofs),expected),p.id+' visible top area differs');assert.ok(layer.roofs.every(r=>above.every(v=>overlap(r,v.shape)<1e-6)),p.id+' roof occludes higher actual footprint')
  }
  console.log(f.id,count+' mapped floors; exposed roof per level '+f.plans.map(p=>area(exteriorLayer(scene,f,p,0).roofs).toFixed(1)).join('/'))
 }
 assert.ok(hospital.plans.slice(0,-1).every(p=>!exteriorLayer(scene,hospital,p,0).roofs.length))
 assert.ok(area(exteriorLayer(scene,setback,setback.plans[3],0).roofs)>300,'actual setback terrace')
 assert.equal(exteriorLayer(scene,hospital,hospital.plans[2],2).base,0);assert.equal(exteriorLayer(scene,hospital,hospital.plans[3],2).base,storeyHeight)
 assert.equal(layoutMap(scene).results.size,prepared,'render stack never prepares an upstairs interior')
})
test('Tall exterior broad phase includes true projected height and extends only camera foreground',()=>{
 const f=family('298497551'),p=f.plans[3],layer=exteriorLayer(scene,f,p,0)
 for(const [x,y] of [[1,-1],[1,1],[-1,1],[-1,-1]]){
  const xy=(u:number,v:number,h=0)=>[y*u-x*v,(x*u+y*v)/2-h]
  const one=projectionBounds(p.shape,xy,storeyHeight),upper=projectionBounds(p.shape,xy,layer.top,layer.base)
  assert.ok(eq(one.top-upper.top,3*storeyHeight));assert.ok(eq(one.bottom-upper.bottom,3*storeyHeight));assert.equal(one.left,upper.left)
  const expanded=stackQuery(p.bounds,layer.top,{x,y});assert.ok(expanded.right-expanded.left>p.bounds.right-p.bounds.left&&expanded.top-expanded.bottom>p.bounds.top-p.bounds.bottom)
  const displaced=p.shape.map(r=>r.map(([a,b])=>[a-layer.base*x,b-layer.base*y] as [number,number]));assert.ok(occupiedSilhouetteOverlap(p.shape,displaced,xy,layer.base,layer.top))
 }
})


test('Actual opaque hospital boundary faces retain near side and reduce hidden back-side wall draws in each quadrant',()=>{
 const f=family('298497551'),p=f.plans[2]
 for(const [x,y] of [[1,-1],[1,1],[-1,1],[-1,-1]]){
  const front=p.walls.filter(w=>exteriorWallFacing(p,w,{x,y})),back=p.walls.filter(w=>!exteriorWallFacing(p,w,{x,y}))
  assert.ok(front.length>20&&back.length>20&&front.length+back.length===p.walls.length)
  assert.ok(back.every(w=>exteriorWallFacing(p,w,{x:-x,y:-y})), 'every removed exterior wall faces reverse camera')
  console.log('Opaque upper hospital quadrant '+x+'/'+y+' retains '+front.length+' / '+p.walls.length+' faces')
 }
})
