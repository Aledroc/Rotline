import test from 'node:test'
import assert from 'node:assert/strict'
import {crowdFixture,crowdMetrics} from './crowd-fixture.ts'
import {crowdGrid,crowdHeading} from '../infected/crowd.ts'
import {dist,tick,type Mob} from '../sim.ts'
import {pointOf,traversable} from '../worldgen/scene.ts'
import {floorOf} from '../interiors/layout.ts'
import {axis,leftNormal,offset} from '../worldgen/shape.ts'
import {worldFrame} from '../inventory/public.ts'

test('Moving infected crowd separates locally without losing bodies, forward progress, geometry or private ownership',()=>{
 const {world:w,scene,bodies,id,cell}=crowdFixture(),start=crowdMetrics(bodies),roots=bodies.map(m=>m.lootRoot!)
 assert.equal(start.close,66)
 const inputs=new Map([[id,{x:0,y:0,run:false,slow:false}]])
 for(let i=0;i<60;i++){
  const before=bodies.map(m=>({...m}));tick(w,inputs)
  for(let n=0;n<bodies.length;n++){
   assert.ok(dist(before[n],bodies[n])<=1.35/20+1e-6,'ordinary movement speed unchanged')
   assert.ok(traversable(scene,w,before[n],bodies[n]),'every movement segment physically accessible')
  }
 }
 const after=crowdMetrics(bodies)
 assert.ok(after.close<=6,JSON.stringify(after));assert.ok(after.spread>1.8);assert.ok(after.left>955)
 assert.equal(w.population!.groups[cell].budget,12);assert.equal(w.mobs.length,12)
 for(const [i,body] of bodies.entries()){assert.equal(body.lootRoot,roots[i]);assert.equal(w.store!.roots[roots[i]].where!.x,body.x);assert.equal(w.store!.roots[roots[i]].where!.y,body.y);assert.ok(body.hp===100&&body.sight!.last===undefined)}
 const publicFrame=JSON.parse(worldFrame(w,id));assert.ok(!('crowd' in publicFrame));assert.ok(publicFrame.mobs.every((m:Record<string,unknown>)=>!('crowd' in m)&&!('sight' in m)&&!('heard' in m)))
 console.log('Initial '+start.close+' close pairs; t60 '+after.close+', width '+after.spread.toFixed(2)+'m, trailing x '+after.left.toFixed(2))
 // Explicit single/floor/wall fallback. A body across a real medical wing
 // partition must not exert separation; the normal heading is returned.
 const f=floorOf(scene,scene.plans.get(w.sites[4].plan!)!)!,wall=f.walls.find(e=>e.kind==='inside'&&dist(e.a,e.b)>1.1)!
 const mid=pointOf(wall),normal=leftNormal(axis(wall.a,wall.b)),at={...offset(mid,normal,.25),level:0,hp:100,cool:0},other={...offset(mid,normal,-.25),level:0,hp:100,cool:0}
 assert.ok(!traversable(scene,w,at,other,'hand'))
 const h={x:normal.y,y:-normal.x};assert.equal(crowdHeading(w,crowdGrid([at,other]),at,h),h)
 assert.equal(crowdHeading(w,crowdGrid([at,{...other,level:1}]),at,h),h)
 assert.equal(crowdHeading(w,crowdGrid([at]),at,h),h)
 const single:Mob={x:955,y:910,level:0,hp:100,cool:0},near:Mob={x:955,y:910,level:0,hp:100,cool:0}
 const adjusted=crowdHeading(w,crowdGrid([single,near]),single,{x:1,y:0});assert.ok(adjusted.x>0&&Math.abs(adjusted.y)>0)
})
