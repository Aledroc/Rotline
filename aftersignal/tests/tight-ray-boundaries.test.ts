import test from 'node:test'
import assert from 'node:assert/strict'
import {intersects,preparedRayCrossing} from '../worldgen/shape.ts'
import {between,grow,SpatialIndex,type XY} from '../worldgen/spatial.ts'
test('tight native wall candidate boundary: point/gridline/endpoint/collinear/negative and level parity',()=>{
 // Explicit geometric edge fixture, not a loaded-world or gameplay claim.
 const point=(x:number,y:number):XY=>({x,y}),segments:Array<{id:number,a:XY,b:XY,bounds:ReturnType<typeof between>,level:number}>=[]
 const add=(a:XY,b:XY,level=0)=>{const s={id:segments.length,a,b,bounds:between(a,b),level};segments.push(s);return s}
 for(const grid of [-24,-12,0,12,24]){
  add(point(grid,-24),point(grid,24));add(point(-24,grid),point(24,grid))
  add(point(grid,grid),point(grid+6,grid+7));add(point(grid,grid),point(grid-6,grid-7))
  add(point(grid,grid),point(grid,grid));add(point(grid-.0005,grid),point(grid+.0005,grid))
  add(point(grid,grid-.0005),point(grid,grid+.0005),1)
 }
 const index=new SpatialIndex(segments,12,128),coords=[-24,-12,-12.0005,-11.9995,0,.0005,12,11.9995,12.0005,24]
 const points=coords.flatMap(x=>coords.map(y=>point(x,y)))
 let pairs=0,hits=0
 function verify(a:XY,b:XY,level:number){
  const box=between(a,b),oldBox=grow(box,.09),cross=preparedRayCrossing(a,b)!;assert(cross)
  const prior:number[]=[],tight:number[]=[]
  index.someStaticLevel(oldBox,level,s=>{if(intersects(a,b,s.a,s.b))prior.push(s.id);return false})
  index.someStaticLevel(box,level,s=>{if(cross(s.a,s.b))tight.push(s.id);return false})
  // Candidate bucket iteration order can differ, but exact intersections and
  // any blocking result are invariant; crossed aperture owners are a Set.
  assert.deepEqual(tight.sort((a,b)=>a-b),prior.sort((a,b)=>a-b),JSON.stringify({a,b,level}))
  assert.equal(index.someStaticLevel(box,level,s=>cross(s.a,s.b)&&s.id%3===0),index.someStaticLevel(oldBox,level,s=>intersects(a,b,s.a,s.b)&&s.id%3===0))
  pairs++;hits+=tight.length
 }
 for(const a of points)for(const b of points)if(Math.hypot(a.x-b.x,a.y-b.y)<=24){verify(a,b,0);verify(a,b,1)}
 // Actual add() invalidates the static union; touching boundary remains.
 index.add(add(point(12,12),point(12,14),0));verify(point(0,12),point(12,12),0)
 assert.equal(preparedRayCrossing(point(NaN,1),point(0,0)),undefined)
 assert.equal(preparedRayCrossing(point(1,Infinity),point(0,0)),undefined)
 console.log('ROTLINE_TIGHT_RAY_BOUNDARIES '+JSON.stringify({pairs,hits,gridSize:12,closedAABB:true}))
})
