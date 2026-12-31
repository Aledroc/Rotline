import type {GeoWorld,Passage,Position} from '../worldgen/scene.ts'
import {between,distance,touches,grow,SpatialIndex,type Bounds,type XY} from '../worldgen/spatial.ts'
import {intersects,segmentDistance2} from '../worldgen/shape.ts'
import {Frontier,checkAccess,type Portal} from '../worldgen/roads.ts'
import {palette} from './presets.ts'
import {boxHit,centre,corners,insideSegment,local,mid,world} from './geometry.ts'
import {externalWall,internalWall,type Interior,type Goal} from './model.ts'

// Runtime interiors have immutable layouts: generation/validation uses
// pass(), and runtime doors, furniture and damage live in GeoState.changes.
// Filter only material classes that cannot ever occlude ordinary vision;
// retain object references, exact geometry and all mutable patch checks.
type SightGeometry={sourceWalls:Interior['walls'],sourceFixtures:Interior['fixtures'],
 wallCount:number,fixtureCount:number,walls:Interior['walls'],fixtures:Interior['fixtures'],
 wallIndex?:SpatialIndex<Interior['walls'][number]>,fixtureIndex?:SpatialIndex<Interior['fixtures'][number]>}
const sightGeometry=new WeakMap<Interior,SightGeometry>()
function visibleObstacles(f:Interior){
 let g=sightGeometry.get(f)
 if(!g||g.sourceWalls!==f.walls||g.sourceFixtures!==f.fixtures||
    g.wallCount!==f.walls.length||g.fixtureCount!==f.fixtures.length){
  g={sourceWalls:f.walls,sourceFixtures:f.fixtures,wallCount:f.walls.length,fixtureCount:f.fixtures.length,
   walls:f.walls.filter(w=>w.kind!=='arch'&&w.kind!=='glass'),
   fixtures:f.fixtures.filter(v=>!(palette[v.kind].height<1.38))}
  // Small rooms are cheaper as contiguous arrays. Large interiors query only
  // the exact expanded local ray bounds using the existing immutable grid.
  if(g.walls.length>=12)g.wallIndex=new SpatialIndex(g.walls,4,16)
  if(g.fixtures.length>=12)g.fixtureIndex=new SpatialIndex(g.fixtures,4,16)
  sightGeometry.set(f,g)
 }
 return g
}
function blocked(f:Interior,a:XY,b:XY,r:number,kind:Passage,area:Bounds,w?:GeoWorld,skip=''){
 const geometry=w&&kind==='vision'&&!r?visibleObstacles(f):undefined
 if(geometry?.wallIndex){
  if(geometry.wallIndex.some(grow(area,internalWall/2+1e-8),wall=>{
   if(wall.id===skip||!touches(area,wall.bounds,internalWall/2)||!intersects(a,b,wall.local.a,wall.local.b))return false
   const patch=w?.geo?.changes[wall.id]
   return !patch?.broken&&(wall.kind!=='door'||!patch?.open)
  }))return true
 }else for(const wall of geometry?.walls??f.walls){
  if(wall.id===skip||wall.kind==='arch'||!touches(area,wall.bounds,r+internalWall/2))continue
  const e=wall.local
  if(!r&&!intersects(a,b,e.a,e.b))continue
  const patch=w?.geo?.changes[wall.id]
  if(patch?.broken)continue
  if(wall.kind==='door'&&(!w||patch?.open||kind==='unlocked'&&(!wall.key||patch?.unlocked)))continue
  if(wall.kind==='glass'&&(kind==='vision'||kind==='shot'||kind==='projectile'))continue
  if(!r||segmentDistance2(a,b,e.a,e.b)<(r+internalWall/2)**2-1e-8)return true
 }
 if(geometry?.fixtureIndex){
  if(geometry.fixtureIndex.some(area,v=>{
   if(v.id===skip||!touches(area,v.bounds))return false
   const patch=w?.geo?.changes[v.id]
   return !patch?.broken&&!(v.kind==='partition'&&patch?.open)&&boxHit(a,b,area,v.bounds,0)
  }))return true
 }else for(const v of geometry?.fixtures??f.fixtures){
  if(v.id===skip||!touches(area,v.bounds,r))continue
  const change=w?.geo?.changes[v.id]
  if(change?.broken||v.kind==='partition'&&change?.open)continue
  if(((kind==='vision'||kind==='shot')&&palette[v.kind].height<1.38)||(kind==='hand'&&palette[v.kind].height<.95))continue
  if(boxHit(a,b,area,v.bounds,r))return true
 }
 return false
}
export function obstructed(f:Interior,w:GeoWorld,start:XY,end:XY,r:number,kind:Passage,skip=''){
 const a=local(f.frame,start),b=local(f.frame,end)
 return blocked(f,a,b,r,kind,between(a,b),w,skip)
}
/** The inner routing boundary never leaves the shell, even through an open exterior door. */
export function pass(f:Interior,a:XY,b:XY,r=.32){
 const area=between(a,b)
 return !blocked(f,a,b,r,'walk',area)&&insideSegment(f.outline,a,b,r+externalWall/2,area)
}

const neighbors=[[0,1],[1,0],[0,-1],[-1,0],[1,1],[1,-1],[-1,1],[-1,-1]]
function localSearch(f:Interior,a:XY,b:XY,r:number,spacing=.25,budget=18000){
 type Vertex=XY & {x0:number,y0:number,length:number,prev?:Vertex}
 const queue=new Frontier<Vertex>()
 const seen=new Set<number>(),cost=new Map<number,number>()
 const id=(x:number,y:number)=>x*100000+y
 const offer=(x0:number,y0:number,prev:Vertex)=>{
  const k=id(x0,y0)
  if(seen.has(k))return
  const q={x:x0*spacing,y:y0*spacing}
  const length=prev.length+distance(prev,q)
  if(length>=(cost.get(k)??Infinity)-1e-7||!pass(f,prev,q,r))return
  cost.set(k,length)
  queue.push(length+distance(q,b)*1.12,{...q,x0,y0,length,prev})
 }
 const root={...a,x0:Math.round(a.x/spacing),y0:Math.round(a.y/spacing),length:0}
 for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)offer(root.x0+i,root.y0+j,root)
 while(queue.heap.length&&seen.size<budget){
  const v=queue.pop()!.value,k=id(v.x0,v.y0)
  if(seen.has(k))continue
  seen.add(k)
  if(distance(v,b)<1.5&&pass(f,v,b,r)){
   const result:XY[]=[b]
   for(let p:Vertex|undefined=v;p;p=p.prev)result.push({x:p.x,y:p.y})
   return result.reverse()
  }
  for(const [x,y] of neighbors)offer(v.x0+x,v.y0+y,v)
 }
}

function waypoints(f:Interior,goals:Goal[],r:number){
 const result:XY[]=[]
 const add=(q:XY)=>{if(pass(f,q,q,r))result.push(q)}
 const spine=f.spine
 if(spine){
  const {y}=centre(spine)
  for(const g of goals)if(g.local.x>=spine.left&&g.local.x<=spine.right)add({x:g.local.x,y})
 }
 if(f.outline.edges.length>4)for(const e of f.outline.edges){
  for(const dx of [-.65,.65])for(const dy of [-.65,.65])add({x:e.a.x+dx,y:e.a.y+dy})
 }
 for(const v of f.fixtures){
  const b=v.bounds
  const d=r+.07
  for(const p of corners({left:b.left-d,right:b.right+d,bottom:b.bottom-d,top:b.top+d}))add(p)
 }
 for(const e of f.walls)if(e.kind==='door'||e.kind==='arch')add(mid(e.local))
 return result
}
/** Prove reachability with actual unobstructed segments. Use a fine grid for concave and narrow detours. */
export function disconnected(f:Interior,cart=false){
 const r=cart?.45:.32
 const goals=f.goals.filter(q=>!cart||q.cart)
 if(!goals.length)return
 for(const q of goals)if(!pass(f,q.local,q.local,r))return q
 const reached:XY[]=[goals[0].local]
 const left=goals.slice(1)
 const optional:XY[]=[]
 let more=true,detours=false
 while(left.length){
  if(more){
   more=false
   for(let i=0;i<left.length;i++){
    const p=left[i].local
    if(reached.some(q=>pass(f,q,p,r))){
     reached.push(p)
     left.splice(i--,1)
     more=true
    }
   }
   if(!left.length)return
   if(more)continue
  }
  if(!detours){optional.push(...waypoints(f,goals,r));detours=true}
  for(let i=0;i<optional.length;i++){
   const p=optional[i]
   if(reached.some(q=>pass(f,q,p,r))){
    reached.push(p);optional.splice(i--,1);more=true
   }
  }
  if(!more){
   const target=left[0].local
   const near=reached.reduce((best,p)=>distance(p,target)<distance(best,target)?p:best)
   if(!localSearch(f,near,target,r,.25,f.attempt>=7?3200:340))return left[0]
   reached.push(target);left.shift()
   more=true
  }
 }
}
export function logicalAccess(f:Interior,allowNoise=true){
 const start=f.zones[0].id,keys:Record<string,string[]>={},links:Portal[]=[]
 const targets=f.zones.map(z=>z.id)
 for(const wall of f.walls)if(wall.kind==='door'||wall.kind==='arch')
  links.push({a:start,b:wall.room,width:distance(wall.a,wall.b),lock:wall.key,alternative:allowNoise?'noise':undefined})
 for(const v of f.fixtures){
  if(v.grants)(keys[v.room]??=[]).push(v.grants)
  if(v.key){
   targets.push(v.id);links.push({a:v.room,b:v.id,width:.9,lock:v.key,alternative:allowNoise?'noise':undefined})
  }
 }
 return checkAccess({start,targets,keys,links})
}

/** Return a walking path in world coordinates. Closed portals remain explicit player actions. */
export function interiorPath(f:Interior,from:Position,to:Position,cart=false){
 if((from.level??0)!==f.level||(to.level??0)!==f.level)return
 const a=local(f.frame,from),b=local(f.frame,to),r=cart?.45:.32
 if(!pass(f,a,a,r)||!pass(f,b,b,r))return
 const points=pass(f,a,b,r)?[a,b]:localSearch(f,a,b,r)
 if(!points)return
 const path=[world(f.frame,a,f.level)]
 for(let i=0;i<points.length-1;){
  let j=i+1
  while(j+1<points.length&&pass(f,points[i],points[j+1],r))j++
  path.push(world(f.frame,points[j],f.level));i=j
 }
 return path
}

