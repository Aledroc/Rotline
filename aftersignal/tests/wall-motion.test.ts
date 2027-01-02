import test from 'node:test'
import assert from 'node:assert/strict'
import {wallCutEase,easedExteriorHeight,wallEaseMs} from '../district-wall-ease.ts'
import {wallCutHeight,wallRenderStrips} from '../district-cut.ts'
import {wallMotionFixture} from './wall-motion-fixture.ts'
import {floorOf} from '../interiors/layout.ts'
import {axis} from '../worldgen/shape.ts'
import type {Piece} from '../worldgen/scene.ts'
const supports=(a:Piece,b:Piece)=>{const u=axis(a.a,a.b),v=axis(b.a,b.b);return Math.abs(u.x*v.y-u.y*v.x)<1e-5&&Math.abs((b.a.x-a.a.x)*u.y-(b.a.y-a.a.y)*u.x)<1e-4}
const depth=(q:number,k=35)=>(p:{x:number,y:number})=>{const a=q*Math.PI/2,c=Math.cos(a),s=Math.sin(a);return k*((c-s)*p.x-(c+s)*p.y)/2}
test('actual native supporting plane lowers exactly over 150ms, all split facade/pane/door line fragments share it, reverse from painted value and reset correctly',()=>{
 const {world,scene,route}=wallMotionFixture(),{plan,inside}=route,s=wallCutEase(),scope=world.region+'|'+plan.id
 assert.equal(wallEaseMs,150);assert.equal(s.frame(undefined,0,0),undefined);assert(!s.active())
 const parts=(floorOf(scene,plan)!.facade??plan.walls).filter(w=>!w.interior).flatMap(w=>wallRenderStrips(w)),targets=parts.map(w=>wallCutHeight(plan,w,inside,depth(0),true));assert(targets.includes(.43)&&targets.includes(3.1))
 const start=s.frame(scope,0,10)!,middle=s.frame(scope,0,85)!,current=parts.map((w,i)=>easedExteriorHeight(plan,w,inside,targets[i],middle,35));assert(start.active&&middle.active);assert.equal(start.progress,0);assert.equal(middle.progress,.5)
 for(const [i,w] of parts.entries()){assert.equal(easedExteriorHeight(plan,w,inside,targets[i],start,35),3.1);assert(Math.abs(current[i]-(targets[i]===.43?1.765:3.1))<1e-9)}
 let pairs=0;for(let i=0;i<parts.length;i++)for(let j=i+1;j<parts.length;j++)if(supports(parts[i],parts[j])){pairs++;assert.equal(targets[i],targets[j]);assert.equal(current[i],current[j])}assert(pairs>0)
 // Interrupt with true next camera angle before the first transition ends.
 const reverse=s.frame(scope,1,92)!,other=parts.map(w=>wallCutHeight(plan,w,inside,depth(1),true));for(const [i,w] of parts.entries())assert(Math.abs(easedExteriorHeight(plan,w,inside,other[i],reverse,35)-current[i])<1e-9)
 const done=s.frame(scope,1,242)!;assert(!done.active&&!s.active());for(const [i,w] of parts.entries())assert.strictEqual(easedExteriorHeight(plan,w,inside,other[i],done,35),other[i]);assert.strictEqual(s.frame(scope,1,400),done)
 assert.equal(s.frame(undefined,1,400),undefined);assert(!s.active());assert(s.frame(scope,1,410)?.active);s.reset();assert(!s.frame(scope,1,420)!.active&&!s.active(),'restored inside begins exact settled')
 console.log('ROTLINE_Q13_WALL_FOCUS '+JSON.stringify({plan:plan.id,door:route.door.id,pairs,parts:parts.length,start:3.1,mid:1.765,final:.43,duration:150,trueRoute:route.key,inside:route.inside}))
})
