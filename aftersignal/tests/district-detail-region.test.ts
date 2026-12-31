import test from 'node:test'
import assert from 'node:assert/strict'
import {buildScene} from '../worldgen/loader.ts'
import {approachFor,roofDetail,roofClass} from '../district-detail.ts'
import {planAt,traversable,waterAt} from '../worldgen/scene.ts'
import {distance,type XY} from '../worldgen/spatial.ts'
import {floorOf} from '../interiors/layout.ts'
import {profileOf} from '../inventory/profiles.ts'

test('Real districts: native roles, exact geometry, real route and original interiors retained',()=>{
 for(const key of ['training','55.79,49.12~city','55.79,49.12~forest']){
  const scene=buildScene(key),before=JSON.stringify(scene.map.plans),ground=scene.map.plans.filter(p=>p.level===0&&p.usable)
  const valid=(a:XY,b:XY)=>!planAt(scene,a)&&!planAt(scene,b)&&!waterAt(scene,a,.32)&&!waterAt(scene,b,.32)&&traversable(scene,{sites:[]},a,b,'walk')
  let marked=0;const classes=new Set()
  for(const p of ground){
   const detail=roofDetail(p)
   assert.ok(detail.marks<=48)
   if(detail.marks)classes.add(detail.kind)
   const way=approachFor(scene,p,valid)
   if(!way)continue
   marked++
   assert.equal(way.kind,roofClass(p));assert.ok(scene.map.roads.find(r=>r.id===way.road&&r.level===0&&r.foot&&!r.bridge&&!r.tunnel))
   assert.ok(p.approach);assert.ok(distance(way.points[0],p.approach)<1.6)
   for(let i=1;i<way.points.length;i++)assert.ok(valid(way.points[i-1],way.points[i]),p.id)
   if(way.apron)for(let i=0;i<way.apron.length;i++)assert.ok(valid(way.apron[i],way.apron[(i+1)%way.apron.length]))
  }
  assert.ok(classes.size>=2,key)
  if(!key.endsWith('~forest'))assert.ok(marked>0,key+' real approach')
  assert.equal(JSON.stringify(scene.map.plans),before)
  for(const p of ground.filter(p=>p.uses.some(u=>['hospital','warehouse','convenience'].includes(u.kind))).slice(0,3)){
   const f=floorOf(scene,p)
   if(f)assert.ok(f.fixtures.some(v=>!!profileOf(f,v)),p.id)
  }
  console.log(key,ground.length,'physical contours',classes.size,'roof families',marked,'actual approaches')
 }
})
