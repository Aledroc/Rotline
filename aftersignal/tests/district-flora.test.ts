import test from 'node:test'
import assert from 'node:assert/strict'
import {buildScene} from '../worldgen/loader.ts'
import {around,contains,cellId} from '../worldgen/spatial.ts'
import {floraIn,floraForView,floraAtTile,isCanopy,vegetationClear} from '../district-flora.ts'
import {planAt,waterAt} from '../worldgen/scene.ts'
import {distance2} from '../worldgen/shape.ts'
test('Native flora is seeded, differs by region, and does not occupy buildings, roads or water',()=>{
 for(const key of ['training','47.14,9.52~forest','47.15,9.53~rural','osm-47.141,9.521~map']){
  const scene=buildScene(key),area=around(scene.map.spawn[0],42),items=floraIn(scene,area),next=floraIn(buildScene(key),area)
  assert.deepEqual(items,next);assert.ok(items.length>12,key);assert.equal(new Set(items.map(f=>f.id)).size,items.length)
  for(const f of items){assert.ok(contains(area,f)&&!planAt(scene,f)&&!waterAt(scene,f));const pad=isCanopy(f)?1.05:.30;assert.ok(vegetationClear(scene,f,pad));assert.ok(!scene.roads.query(around(f,8)).some(r=>r.level===0&&distance2(f,r.a,r.b)<(r.width/2+pad)**2))}
  if(key.includes('forest'))assert.ok(['pine','birch','oak','fern'].every(t=>items.some(f=>f.type===t)))
 }
})
test('Incremental view budgets cache work, stable zoom and warm geometry',()=>{
 const scene=buildScene('47.14,9.52~forest'),area=around(scene.map.spawn[0],100)
 let now=0,steps=0,view=floraForView(scene,area,()=>now+=.8)
 assert.ok(!view.complete&&view.generated<=8)
 while(!view.complete&&steps++<100){view=floraForView(scene,area,()=>now+=.8);assert.ok(view.generated<=8)}
 assert.ok(view.complete);assert.deepEqual(view.items,floraIn(scene,area));assert.equal(floraForView(scene,area).generated,0)
 const fresh=buildScene('47.14,9.52~forest');fresh.warm=new Set([cellId(fresh.map.spawn[0])]);const local=floraIn(fresh,area);assert.ok(local.length>0&&local.every(f=>fresh.warm!.has(cellId(f))))
 const edge=floraAtTile(fresh,'-1,-1');assert.equal(edge.length,0)
})
