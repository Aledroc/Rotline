import test from 'node:test'
import assert from 'node:assert/strict'
import {roofClass,roofDetail,entrySign,approachFor} from '../district-detail.ts'
import {shapeBounds,rect} from '../worldgen/shape.ts'
import {SpatialIndex,grow,between} from '../worldgen/spatial.ts'
import type {Plan,Scene} from '../worldgen/scene.ts'

const plan=(kind:string,w=18,h=10):Plan=>{
 const shape=rect(0,8,w,h)
 return {kind,uses:[],shape,bounds:shapeBounds(shape),level:0,id:'p/'+kind,history:'normal',usable:true,
  approach:{x:0,y:1.5},entry:'door',walls:[{id:'door',a:{x:-.5,y:3},b:{x:.5,y:3}}]} as unknown as Plan
}
test('Roof materials follow actual building use, are bounded, stable and legible',()=>{
 const expected={house:'home',terrace:'home',warehouse:'industry',hospital:'civic',school:'civic',convenience:'market',barn:'rural',unknown:'ordinary'}
 for(const [role,kind] of Object.entries(expected)){
  const p=plan(role,70,50)
  assert.equal(roofClass(p),kind)
  const detail=roofDetail(p)
  assert.equal(detail.kind,kind);assert.ok(detail.marks<=48)
  assert.equal(roofDetail(p),detail)
  assert.deepEqual(roofDetail(plan(role,70,50)),detail)
 }
 assert.equal(entrySign(plan('hospital')).glyph,'cross')
 assert.notEqual(entrySign(plan('school')).glyph,'cross')
 assert.equal(entrySign(plan('convenience')).glyph,'awning')
})
test('Approach uses real ground road, a validated walk segment and stable negative cache',()=>{
 const road=(id:string,y:number)=>{const a={x:-20,y},b={x:20,y};return {id,a,b,width:1.5,level:0,foot:true,bridge:false,tunnel:false,bounds:grow(between(a,b),.75)}}
 const r=road('road',-2),raised={...road('raised',1),level:1}
 const scene={roads:new SpatialIndex([r,raised])} as unknown as Scene
 const p=plan('warehouse')
 let checks=0
 const route=approachFor(scene,p,()=>{checks++;return true})
 assert.ok(route);assert.equal(route.road,r.id);assert.equal(route.kind,'industry')
 assert.ok(Math.abs(route.points.at(-1)!.y+.8)<1e-8)
 const before=checks
 assert.equal(approachFor(scene,p,()=>{throw Error('cache re-evaluation')}),route)
 assert.equal(checks,before)
 const blocked=plan('warehouse')
 assert.equal(approachFor(scene,blocked,()=>false),undefined)
 assert.equal(approachFor(scene,blocked,()=>{throw Error('negative cache')}),undefined)
 const bridge={...r,bridge:true}
 assert.equal(approachFor({roads:new SpatialIndex([bridge])} as unknown as Scene,plan('market'),()=>true),undefined)
})
