/** Draw-only party-wall adjacency and slab painter for actual adjoining OSM
 * buildings. No topology, imported footprints, wall IDs or saves change. */
import {edges,inShape,lerp,leftNormal,axis,offset,type Edge} from './worldgen/shape.ts'
import {between,grow,type XY} from './worldgen/spatial.ts'
import type {Piece,Plan,Scene} from './worldgen/scene.ts'
import type {ExteriorLayer} from './district-stack.ts'

type Party={wall:Piece,other:Plan}
const adjacency=new WeakMap<Scene,WeakMap<Plan,readonly Party[]>>()
const tolerance=.015
/** Shared OSM wall receipts can have only one owner in a Plan's wall array.
 * Require the entire receipt to be on the other native outline, and actual
 * solids on opposite sides. A mere near/parallel facade is not a party wall. */
function onBoundary(a:Edge,segments:readonly Edge[]){
 const dx=a.b.x-a.a.x,dy=a.b.y-a.a.y,L=Math.hypot(dx,dy)
 if(L<.02)return false
 const t=(p:XY)=>((p.x-a.a.x)*dx+(p.y-a.a.y)*dy)/L
 const d=(p:XY)=>Math.abs((p.x-a.a.x)*dy-(p.y-a.a.y)*dx)/L
 const ranges=segments.flatMap(e=>{
  if(d(e.a)>tolerance||d(e.b)>tolerance)return []
  const u=t(e.a),v=t(e.b),lo=Math.max(0,Math.min(u,v)),hi=Math.min(L,Math.max(u,v))
  return hi>lo?[[lo,hi]]:[]
 }).sort((u,v)=>u[0]-v[0])
 let end=0
 for(const [lo,hi] of ranges){if(lo>end+tolerance)return false;end=Math.max(end,hi);if(end>=L-tolerance)return true}
 return false
}
export function partyNeighbors(scene:Scene,plan:Plan):readonly Party[]{
 let byPlan=adjacency.get(scene);if(!byPlan){byPlan=new WeakMap();adjacency.set(scene,byPlan)}
 const old=byPlan.get(plan);if(old)return old
 const found:Party[]=[]
 for(const wall of plan.walls){
  if(!wall.shared||wall.kind!=='wall')continue
  const n=leftNormal(axis(wall.a,wall.b)),own=lerp(wall.a,wall.b,.5),left=inShape(offset(own,n,.045),plan.shape),right=inShape(offset(own,n,-.045),plan.shape)
  if(left===right)continue
  const outward=left?-1:1
  for(const other of scene.index.query(grow(between(wall.a,wall.b),tolerance))){
   if(other.level!==plan.level||other.building===plan.building)continue
   if(!onBoundary(wall,edges(other.shape)))continue
   if(![.2,.5,.8].every(t=>inShape(offset(lerp(wall.a,wall.b,t),n,outward*.045),other.shape)&&!inShape(offset(lerp(wall.a,wall.b,t),n,-outward*.045),other.shape)))continue
   found.push({wall,other})
  }
 }
 byPlan.set(plan,found)
 return found
}
type Stack={id:string,layers:readonly ExteriorLayer[],opaque:boolean}
const runCache=new WeakMap<Scene,Map<string,readonly {first:number,last:number}[]>>()
/** Only merge an uninterrupted run of actually opaque outside stacks. A
 * cutaway, occupied/faded ghost or absent floor is never moved through. Include
 * intervening opaque stacks to keep their ordering physically coherent. No
 * adjacency anywhere in a run means the existing standalone painter is exact. */
export function partyRuns(scene:Scene,stacks:readonly Stack[]):readonly {first:number,last:number}[]{
 let cache=runCache.get(scene);if(!cache){cache=new Map();runCache.set(scene,cache)}
 const key=stacks.map(s=>s.opaque?s.id+':'+s.layers.map(l=>l.plan.id).join(','):'!').join('|')
 const old=cache.get(key);if(old)return old
 const intervals:{first:number,last:number}[]=[]
 let run=0
 while(run<stacks.length){
  if(!stacks[run].opaque){run++;continue}
  let end=run+1;while(end<stacks.length&&stacks[end].opaque)end++
  if(end-run>1){
   const index=new Map(stacks.slice(run,end).map((s,i)=>[s.id,run+i]))
   const visible=new Set(stacks.slice(run,end).flatMap(s=>s.layers.map(l=>l.plan)))
   const related:{first:number,last:number}[]=[]
   for(let i=run;i<end;i++)for(const layer of stacks[i].layers)for(const {other} of partyNeighbors(scene,layer.plan)){
    if(!visible.has(other))continue
    const j=index.get(other.building)
    if(j!==undefined&&j!==i)related.push({first:Math.min(i,j),last:Math.max(i,j)})
   }
   related.sort((a,b)=>a.first-b.first||a.last-b.last)
   for(const interval of related){
    const prior=intervals.at(-1)
    if(prior&&interval.first<=prior.last)prior.last=Math.max(prior.last,interval.last)
    else intervals.push(interval)
   }
  }
  run=end
 }
 cache.set(key,intervals);if(cache.size>24)cache.delete(cache.keys().next().value!)
 return intervals
}
type Member={layer:ExteriorLayer,walls:readonly Piece[]}
type WallDraw={layer:ExteriorLayer,wall:Piece}
export type Slab={base:number,walls:readonly WallDraw[],roofs:readonly ExteriorLayer[]}
const arrays=new WeakMap<readonly Piece[],number>();let sequence=0
const bandCache=new WeakMap<Scene,Map<string,readonly Slab[]>>()
function arrayID(a:readonly Piece[]){let id=arrays.get(a);if(id===undefined){id=++sequence;arrays.set(a,id)}return id}
/** Same slab wall order derived from the exact overlapping projected X
 * interval, not a long facade's midpoint. Noncrossing native wall lines give
 * a partial depth order. Stable fallback handles a malformed/ambiguous cycle;
 * genuine roof tops still always follow the entire lower wall band. */
function orderWalls(walls:WallDraw[],signs:XY):WallDraw[]{
 const x=(p:XY)=>-signs.y*p.x+signs.x*p.y,y=(p:XY)=>(signs.x*p.x+signs.y*p.y)/2
 const rank=walls.map((v,i)=>{const a=v.wall.a,b=v.wall.b,u=x(a),z=x(b),p=y(a),q=y(b);return {v,i,l:Math.min(u,z),r:Math.max(u,z),u,z,p,q,mid:(p+q)/2}})
 const byX=rank.slice().sort((a,b)=>a.l-b.l||a.r-b.r||a.i-b.i)
 const after=rank.map(()=>[] as number[]),incoming=rank.map(()=>0)
 const at=(a:typeof rank[number],v:number)=>Math.abs(a.z-a.u)<1e-8?a.mid:a.p+(a.q-a.p)*(v-a.u)/(a.z-a.u)
 const active:typeof rank=[]
 for(const a of byX){
  for(let i=active.length-1;i>=0;i--)if(active[i].r<=a.l+1e-7)active.splice(i,1)
  for(const b of active){
   const lo=Math.max(a.l,b.l),hi=Math.min(a.r,b.r)
   if(hi-lo<=1e-7)continue
   const x=(lo+hi)/2,d=at(a,x)-at(b,x)
   if(Math.abs(d)<1e-7)continue
   const far=d<0?a.i:b.i,near=d<0?b.i:a.i;after[far].push(near);incoming[near]++
  }
  active.push(a)
 }
 const stable=(a:number,b:number)=>rank[a].mid-rank[b].mid||a-b
 const ready=rank.filter(a=>incoming[a.i]===0).map(a=>a.i).sort(stable),out:WallDraw[]=[]
 while(ready.length){
  const i=ready.shift()!;out.push(rank[i].v)
  for(const j of after[i])if(--incoming[j]===0){let at=0;while(at<ready.length&&stable(ready[at],j)<=0)at++;ready.splice(at,0,j)}
 }
 return out.length===walls.length?out:rank.sort((a,b)=>a.mid-b.mid||a.i-b.i).map(a=>a.v)
}
/** Cache immutable actual face arrays, exact member floor IDs and camera
 * quadrant; no per-frame all-city graph or new canvas. Only a proven same
 * level opaque neighbor may suppress its internal supporting wall. */
export function partySlabs(scene:Scene,members:readonly Member[],signs:XY):readonly Slab[]{
 let cache=bandCache.get(scene);if(!cache){cache=new Map();bandCache.set(scene,cache)}
 const key=[signs.x,signs.y,...members.map(m=>m.layer.plan.id+':'+m.layer.base+':'+Number(!!m.layer.cutCap)+':'+arrayID(m.walls))].join('|')
 const old=cache.get(key);if(old)return old
 const visible=new Set(members.map(m=>m.layer.plan)),byBase=new Map<number,{walls:WallDraw[],roofs:ExteriorLayer[]}>()
 for(const {layer,walls} of members){
  const band=byBase.get(layer.base)??{walls:[],roofs:[]};byBase.set(layer.base,band)
  const internal=partyNeighbors(scene,layer.plan).filter(p=>visible.has(p.other))
  for(const wall of walls){
   if(wall.shared&&wall.kind==='wall'&&internal.some(p=>p.wall===wall||p.wall.id===wall.id||onBoundary(wall,[p.wall])))continue
   band.walls.push({layer,wall})
  }
  if(layer.roofs.length||layer.cutCap)band.roofs.push(layer)
 }
 const result=[...byBase.entries()].sort((a,b)=>a[0]-b[0]).map(([base,band])=>({base,walls:orderWalls(band.walls,signs),roofs:band.roofs}))
 cache.set(key,result);if(cache.size>24)cache.delete(cache.keys().next().value!)
 return result
}
