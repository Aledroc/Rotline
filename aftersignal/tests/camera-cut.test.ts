import test from 'node:test'
import assert from 'node:assert/strict'
import {buildScene} from '../worldgen/loader.ts'
import {floorOf} from '../interiors/layout.ts'
import {wallCutHeight,projectionBounds,overlapsOccupiedProjection,occupiedSilhouetteOverlap} from '../district-cut.ts'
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


test('Actual Vaduz clinic detects foreground silhouettes across all four quadrants with bounded broad phase',()=>{
 const scene=buildScene('osm-47.141,9.521~map'),home=scene.plans.get('osm/way/408835086@0/0/0')!
 assert.ok(home)
 let intersections=0
 for(const [a,b] of [[1,-1],[1,1],[-1,1],[-1,-1]]){
  const xy=(x:number,y:number,h=0)=>[b*x-a*y,(a*x+b*y)/2-h]
  const bounds=projectionBounds(home.shape,xy,0)
  const neighbors=scene.index.query({left:home.bounds.left-20,right:home.bounds.right+20,bottom:home.bounds.bottom-20,top:home.bounds.top+20}).filter(p=>p!==home&&p.level===home.level)
  intersections+=neighbors.filter(p=>overlapsOccupiedProjection(p.shape,xy,bounds)&&occupiedSilhouetteOverlap(p.shape,home.shape,xy)).length
  const far=[[[home.anchor.x+500,home.anchor.y+500],[home.anchor.x+501,home.anchor.y+500],[home.anchor.x+501,home.anchor.y+501]]]
  assert.equal(overlapsOccupiedProjection(far as typeof home.shape,xy,bounds),false)
 }
 assert.ok(intersections>0,'real adjacent buildings have projected overlap')
})
