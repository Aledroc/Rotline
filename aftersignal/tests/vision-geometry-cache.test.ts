import test from 'node:test'
import assert from 'node:assert/strict'
import {buildScene} from '../worldgen/loader.ts'
import {district} from '../sim.ts'
import {floorOf} from '../interiors/layout.ts'
import {boxHit,local,world as fromLocal} from '../interiors/geometry.ts'
import {obstructed} from '../interiors/navigation.ts'
import {palette} from '../interiors/presets.ts'
import {internalWall,type Interior} from '../interiors/model.ts'
import {cells,around,between,touches,grow,distance,SpatialIndex,type Bounds,type XY} from '../worldgen/spatial.ts'
import {inShape,intersects,segmentDistance2,lerp,edges,distance2,axis,leftNormal,offset} from '../worldgen/shape.ts'
import {change,blocking,levelOf,onMap,pointOf,setOpen,traversable,type GeoWorld,type Scene,type Position,type Passage} from '../worldgen/scene.ts'

// Pre-optimization implementation, deliberately independent of the new cache
// and short-circuit predicates. The original geometry/dynamic state rules are
// preserved rather than replacing them with a simplified visibility oracle.
function query<T extends {bounds:Bounds}>(index:SpatialIndex<T>,area:Bounds){
 const found=new Set<T>()
 for(const k of cells(area,index.size))for(const v of index.buckets.get(k)??[])
  if(touches(area,v.bounds))found.add(v)
 return [...found]
}
function oldObstructed(f:Interior,w:GeoWorld,start:XY,end:XY,r:number,kind:Passage,skip=''){
 const a=local(f.frame,start),b=local(f.frame,end),area=between(a,b)
 for(const wall of f.walls){
  if(wall.id===skip||wall.kind==='arch'||!touches(area,wall.bounds,r+internalWall/2))continue
  const patch=w.geo?.changes[wall.id]
  if(patch?.broken)continue
  if(wall.kind==='door'&&(patch?.open||kind==='unlocked'&&(!wall.key||patch?.unlocked)))continue
  if(wall.kind==='glass'&&(kind==='vision'||kind==='shot'||kind==='projectile'))continue
  const e=wall.local
  if(!r?intersects(a,b,e.a,e.b):segmentDistance2(a,b,e.a,e.b)<(r+internalWall/2)**2-1e-8)return true
 }
 for(const v of f.fixtures){
  if(v.id===skip||!touches(area,v.bounds,r))continue
  const patch=w.geo?.changes[v.id]
  if(patch?.broken||v.kind==='partition'&&patch?.open)continue
  if(((kind==='vision'||kind==='shot')&&palette[v.kind].height<1.38)||(kind==='hand'&&palette[v.kind].height<.95))continue
  if(boxHit(a,b,area,v.bounds,r))return true
 }
 return false
}
function oldTraversable(scene:Scene,w:GeoWorld,a:Position,b:Position,kind:Passage='walk',ignore=''){
 if(levelOf(a)!==levelOf(b)||(a.track?.deck??0)!==(b.track?.deck??0))return false
 const level=levelOf(a),r=kind==='walk'||kind==='unlocked'?.32:kind==='cart'?.45:kind==='car'?1.5:0
 const area=grow(between(a,b),r+.09)
 if(!onMap(scene,b,r))return false
 if(a.track&&b.track)return true
 const planAt=(p:Position)=>p.track?undefined:query(scene.index,around(p,.01)).find(b=>b.level===levelOf(p)&&inShape(p,b.shape))
 const waterAt=(p:XY,pad:number)=>query(scene.water,around(p,pad)).some(m=>inShape(p,m.shape)||
  pad>0&&edges(m.shape).some(e=>distance2(p,e.a,e.b)<pad*pad))
 if(r>0){
  if(level>0&&!planAt(b))return false
  if(!level){
   const waters=query(scene.water,area)
   if(waters.length){
    const steps=Math.max(1,Math.ceil(distance(a,b)/.5))
    for(let i=1;i<=steps;i++)if(waterAt(lerp(a,b,i/steps),r))return false
   }
   if(kind==='car'&&planAt(b))return false
  }
 }
 for(const s of query(scene.walls,area)){
  if(s.level!==level||s.id===ignore||!blocking(w,s,kind,scene))continue
  if(!r){
   if(intersects(a,b,s.a,s.b))return false
  }else if(segmentDistance2(a,b,s.a,s.b)<(r+(s.kind==='inside'?.05:.09))**2-1e-8)return false
 }
 if(w.geo?.interiors&&kind!=='car'){
  for(const plan of query(scene.index,area)){
   if(plan.level!==level)continue
   const inA=inShape(a,plan.shape),inB=inShape(b,plan.shape)
   if(!inA&&!inB&&!plan.walls.some(e=>e.kind!=='wall'&&intersects(a,b,e.a,e.b)))continue
   const floor=floorOf(scene,plan)
   if(!floor){if(inB&&!w.geo.legacyHalls?.includes(plan.id))return false;continue}
   if(oldObstructed(floor,w,a,b,r,kind,ignore))return false
  }
 }
 return true
}
test('Real training geometry · rays, door/curtain/fixture edits, floor and tile boundaries',()=>{
 const scene=buildScene('training'),w=district('training',scene)
 const police=scene.plans.get(scene.map.places[3].plan!)!
 const stack=scene.map.plans.filter(p=>p.building===police.building)
 assert.ok(stack.length>=2)
 const rays:{a:Position,b:Position,ignore?:string}[]=[]
 const portalChanges:Parameters<typeof change>[1][]=[]
 const externalDoors:typeof police.walls=[]
 const fixtureChanges:Parameters<typeof change>[1][]=[]
 for(const plan of stack){
  const floor=floorOf(scene,plan)
  assert.ok(floor)
  for(const wall of [...plan.walls,...floor.walls].filter(p=>p.kind!=='wall'&&p.kind!=='inside')){
   const m=pointOf(wall),n=leftNormal(axis(wall.a,wall.b))
   const a={...offset(m,n,-.8),level:plan.level},b={...offset(m,n,.8),level:plan.level}
   rays.push({a,b},{a:b,b:a},{a,b,ignore:wall.id},{a:{...m,level:plan.level},b})
   if(wall.kind==='door'&&!wall.interior)externalDoors.push(wall)
   else if(wall.kind==='door'||wall.kind==='window'||wall.kind==='glass')portalChanges.push(wall.id)
  }
  for(const v of floor.fixtures.slice(0,12)){
   const a={...v.stand,level:plan.level},b={...v.centre,level:plan.level}
   rays.push({a,b},{a:b,b:a},{a,b,ignore:v.id})
   fixtureChanges.push(v.id)
  }
  // Directions on both sides of 12/32m spatial cell boundaries.
  for(const x of [1007,1008,1008.001,1024])for(const y of [961,972]){
   rays.push({a:{x,y,level:plan.level},b:{x:1013.7,y:971,level:plan.level}})
  }
 }
 rays.push({a:{x:1013.7,y:971,level:0},b:{x:1013.7,y:971,level:1}},
  {a:{x:1013.7,y:971,track:{lane:'deck',deck:1}},b:{x:1014,y:970}},
  {a:{x:1013.7,y:971,track:{lane:'deck',deck:1}},b:{x:1014,y:970,track:{lane:'deck',deck:1}}},
  {a:{x:1013.7,y:971},b:{x:scene.map.header.bounds.right,y:971}})
 const kinds:Passage[]=['vision','hand','shot','projectile','walk','cart','car','unlocked']
 const compare=(phase:string)=>{
  for(const {a,b,ignore} of rays)for(const kind of kinds)
   assert.equal(traversable(scene,w,a,b,kind,ignore),oldTraversable(scene,w,a,b,kind,ignore),
    JSON.stringify({phase,a,b,kind,ignore}))
 }
 compare('closed')
 // Same cached windows; change door and occluder state, not the static index.
 for(const door of externalDoors)setOpen(w,door,true)
 for(const id of portalChanges)change(w,id,{open:true,curtain:true})
 for(const id of fixtureChanges)change(w,id,{broken:true,open:true})
 compare('opened and curtained')
 for(const door of externalDoors)setOpen(w,door,false)
 for(const id of portalChanges)change(w,id,{open:false,broken:true,curtain:false})
 for(const id of fixtureChanges)change(w,id,{broken:false,open:false})
 // Exercise onMap's streamed-cache guard without altering plan membership.
 scene.warm=new Set(cells(around({x:1013.7,y:971},8)))
 compare('broken and streamed')
})


test('Large interior local sight index · dense exact geometry and changing blocker state',()=>{
 const scene=buildScene('training'),w=district('training',scene)
 const plans=scene.map.plans.map(p=>floorOf(scene,p)).filter((f):f is Interior=>!!f)
 const original=plans.sort((a,b)=>b.walls.length+b.fixtures.length-a.walls.length-a.fixtures.length)[0]
 assert.ok(original)
 // Extra independent references preserve the same shapes while exercising dense buckets.
 // Use multiple distinct ids so that changes target only one physical candidate.
 const f:Interior={...original,walls:[...original.walls,...original.walls.map((v,i)=>({...v,id:v.id+'-index-test-'+i}))],
   fixtures:[...original.fixtures,...original.fixtures.map((v,i)=>({...v,id:v.id+'-index-test-'+i}))]}
 assert.ok(f.walls.filter(v=>v.kind!=='glass'&&v.kind!=='arch').length>=12||f.fixtures.filter(v=>palette[v.kind].height>=1.38).length>=12)
 const box=f.outline.bounds,rays:[XY,XY][]=[]
 for(let i=0;i<20;i++)for(let j=0;j<20;j++){
  const a=fromLocal(f.frame,{x:box.left+(box.right-box.left)*i/19,y:box.bottom+(box.top-box.bottom)*j/19})
  const b=fromLocal(f.frame,{x:box.right-(box.right-box.left)*j/19,y:box.top-(box.top-box.bottom)*i/19})
  rays.push([a,b])
 }
 const compare=()=>{for(const [a,b] of rays)assert.equal(obstructed(f,w,a,b,0,'vision'),oldObstructed(f,w,a,b,0,'vision'))}
 compare()
 for(const wall of f.walls.filter(v=>v.kind==='door'))change(w,wall.id,{open:true})
 for(const v of f.fixtures.filter(v=>v.kind==='partition'))change(w,v.id,{open:true})
 compare()
 for(const wall of f.walls.slice(0,12))change(w,wall.id,{broken:true})
 for(const v of f.fixtures.slice(0,12))change(w,v.id,{broken:true})
 compare()
})
