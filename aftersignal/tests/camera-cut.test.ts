import test from 'node:test'
import assert from 'node:assert/strict'
import {buildScene} from '../worldgen/loader.ts'
import {floorOf} from '../interiors/layout.ts'
import {wallCutHeight} from '../district-cut.ts'
import {axis} from '../worldgen/shape.ts'
import type {Piece} from '../worldgen/scene.ts'
const supports=(a:Piece,b:Piece)=>{const u=axis(a.a,a.b),v=axis(b.a,b.b);return Math.abs(u.x*v.y-u.y*v.x)<1e-5&&Math.abs((b.a.x-a.a.x)*u.y-(b.a.y-a.a.y)*u.x)<1e-4}
test('Actual facade and interior fragments share one coherent cut plane across four camera orientations',()=>{
 const scene=buildScene('training');let count=0
 for(const p of scene.map.plans.filter(p=>p.level===0&&p.entry)){
  const f=floorOf(scene,p);if(!f)continue;const focus=f.zones.find(z=>z.kind!=='hall')?.centre??p.anchor
  for(const [dx,dy] of [[1,1],[1,-1],[-1,-1],[-1,1]]){
   const depth=(q:{x:number,y:number})=>dx*q.x+dy*q.y
   const runs:Piece[][]=[f.facade??p.walls,f.walls.filter(w=>!w.facadeJamb)]
   for(const parts of runs)for(let i=0;i<parts.length;i++)for(let j=i+1;j<parts.length;j++){
    const a:Piece=parts[i],b:Piece=parts[j];if(!supports(a,b))continue;count++
    assert.equal(wallCutHeight(p,a,focus,depth,true),wallCutHeight(p,b,focus,depth,true),p.id+' fragments have different cut plane')
   }
  }
 }
 assert.ok(count>100);console.log('Coherent cutaway across '+count+' actual collinear fragment pairs and four camera angles')
})
