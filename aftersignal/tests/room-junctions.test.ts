import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {buildScene} from '../worldgen/loader.ts'
import {TRAINING,OSM} from '../worldgen/catalog.ts'
import {floorOf} from '../interiors/layout.ts'
import {axis,leftNormal,offset,segmentDistance2} from '../worldgen/shape.ts'
import {distance} from '../worldgen/spatial.ts'
import {district} from '../sim.ts'
import {pointOf,traversable,sceneWithInteriors,type Piece} from '../worldgen/scene.ts'

test('Actual training and both OSM districts: room boundaries do not overlap; no partitions in clear apertures; durable base room/fixture/door identities unchanged',()=>{
 const fingerprints:unknown[]=[];let piers=0,floors=0
 for(const key of [TRAINING,...OSM.map(a=>a.map.id)]){
  const scene=sceneWithInteriors(buildScene(key),1),all=scene.map.plans,plans=key===TRAINING?all:[...new Set([...scene.map.places.map(q=>q.plan?scene.plans.get(q.plan):undefined).filter(Boolean),...all.filter(p=>p.usable&&p.entry).slice(0,20)])]
  for(const p of plans){if(!p)continue;const f=floorOf(scene,p);if(!f)continue;floors++
   fingerprints.push([key,p.id,f.attempt,f.zones.map(z=>[z.id,z.bounds]),f.fixtures.map(v=>[v.id,v.bounds]),f.walls.filter(w=>w.kind==='door'||w.kind==='arch').map(w=>[w.id,w.a,w.b])])
   const rooms=f.zones.filter(z=>z.kind!=='hall');for(let i=0;i<rooms.length;i++)for(let j=i+1;j<rooms.length;j++){const a=rooms[i].bounds,b=rooms[j].bounds;assert.ok(Math.min(a.right,b.right)-Math.max(a.left,b.left)<=1e-6||Math.min(a.top,b.top)-Math.max(a.bottom,b.bottom)<=1e-6,p.id+' overlapping rooms')}
   const facade:Piece[]=f.facade??p.walls
   for(const w of f.walls){if(w.facadeJamb){piers++;continue}if(w.kind!=='inside')continue;for(const e of facade)if(e.kind==='window'||e.kind==='door'||e.kind==='arch')assert.ok(segmentDistance2(w.a,w.b,e.a,e.b)>=.145**2-1e-8,p.id+' partition crosses clear opening')}
   if(f.facade){const sum=(pieces:typeof p.walls)=>pieces.reduce((n,e)=>n+distance(e.a,e.b),0);assert.ok(Math.abs(sum(f.facade)-sum(p.walls))<1e-6,p.id+' facade gaps');for(const e of p.walls.filter(e=>e.kind!=='window'))assert.ok(f.facade.includes(e),'authored door or shell segment changed')}
  }
 }
 assert.equal(floors,69);assert.ok(piers>0)
 assert.equal(createHash('sha256').update(JSON.stringify(fingerprints)+'\n').digest('hex'),'89238fe86fcccd04496fefbdd5c1ea2619bd8b992f870b0822678f0f0c86fbd3','pre-change room/fixture/door IDs and geometry')
 const scene=buildScene(TRAINING),w=district(TRAINING,scene),plan=scene.map.plans.find(p=>p.level===0&&floorOf(scene,p)?.walls.some(e=>e.facadeJamb))!,f=floorOf(scene,plan)!,pier=f.walls.find(e=>e.facadeJamb)!,q=pointOf(pier),normal=leftNormal(axis(pier.a,pier.b)),a={...offset(q,normal,.12),level:0},b={...offset(q,normal,-.12),level:0}
 const assembly=pier.id.split('/pier/')[0];w.geo!.changes[assembly]={open:true,broken:true};assert.equal(traversable(scene,w,a,b,'hand',assembly),false,'solid pier remains even after original window broken/opened');assert.equal(traversable(scene,w,a,b,'vision'),false,'opaque pier blocks sight')
 console.log('Room geometry: 69 existing floors, 0 overlaps or aperture conflicts, '+piers+' real opaque junctions; old room/fixture/door fingerprint exact')
})
