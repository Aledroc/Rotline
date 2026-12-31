import assert from 'node:assert/strict'
import test from 'node:test'
import type {Mob} from '../sim.ts'
import {change,pointOf,traversable} from '../worldgen/scene.ts'
import {distance} from '../worldgen/spatial.ts'
import {axis,leftNormal,offset} from '../worldgen/shape.ts'
import {advanceWindow,cancelWindow} from '../infected/window-route.ts'
import {ward,scene} from './ward.ts'
import {floorOf} from '../interiors/layout.ts'
function fixture(){
 const {w,p}=ward(1,'window-travel')
 for(const plan of scene.map.plans){
  if(plan.level!==0)continue
  for(const e of floorOf(scene,plan)?.facade??plan.walls){
   if(e.kind!=='window'||e.interior||distance(e.a,e.b)<.82)continue
   const mid={...pointOf(e),level:0},n=leftNormal(axis(e.a,e.b))
   for(const sign of [-1,1]){
    const a={...offset(mid,n,.9*sign),level:0},b={...offset(mid,n,-.75*sign),level:0}
    if(traversable(scene,w,a,a)&&traversable(scene,w,b,b)&&traversable(scene,w,a,b,'walk',e.id)){
     Object.assign(p,b)
     return {w,p,e,mid,a,b}
    }
   }
  }
 }
 assert.fail('no actual accessible training window')
}
test('Actual ground-floor window: timed glass, cancellation, crossing; boards and impaired bodies cannot climb',()=>{
 const {w,p,e,mid,a,b}=fixture(),m:Mob={...a,hp:100,cool:0,form:'ordinary',heard:{...mid,seq:1,until:500,gate:e.id}}
 assert.ok(advanceWindow(w,m));w.t+=19;assert.ok(advanceWindow(w,m));assert.equal(w.geo!.changes[e.id]?.broken,undefined);assert.equal(distance(m,a),0)
 w.t++;assert.ok(advanceWindow(w,m));assert.equal(w.geo!.changes[e.id].broken,true);assert.equal(distance(m,a),0)
 assert.ok(advanceWindow(w,m));w.t+=10;cancelWindow(m);assert.equal(m.doorAttack,undefined)
 assert.ok(advanceWindow(w,m));w.t+=28;assert.ok(advanceWindow(w,m));assert.equal(distance(m,a),0)
 w.t++;assert.ok(advanceWindow(w,m));assert.ok(distance(m,b)<.001);assert.equal(m.heard,undefined)
 assert.equal(m.doorAttack,undefined);assert.ok(traversable(scene,w,m,m))
 Object.assign(m,a);m.heard={...mid,seq:2,until:w.t+160,gate:e.id};change(w,e.id,{windowBoards:80})
 assert.equal(advanceWindow(w,m),false);assert.equal(distance(m,a),0)
 change(w,e.id,{windowBoards:0});m.form='crawling';assert.equal(advanceWindow(w,m),false)
 m.form='ordinary';m.arms=[45,45];assert.equal(advanceWindow(w,m),false)
 m.arms=[0,0];delete m.heard;assert.equal(advanceWindow(w,m),false)
 assert.ok(advanceWindow(w,m,p));w.t+=29;assert.ok(advanceWindow(w,m,p));assert.ok(distance(m,b)<.001)
})
