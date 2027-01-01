import {byId,distance,between,grow,SpatialIndex,type XY,type Bounds} from './spatial.ts'
import {distance2,segmentDistance2,nearest,edges,orientedBox,axis,lerp,inShape,type Shape} from './shape.ts'

export type RoadPoint=XY & {node:string}
export type Road={
 id:string,way:string,a:RoadPoint,b:RoadPoint,width:number,level:number,
 kind:string,surface:string,bridge:boolean,tunnel:boolean,link:boolean,
 oneway:number,foot:boolean,vehicle:boolean,clearance:number
}
export type Lane=Road & {from:string,to:string,za:number,zb:number,meters:number,bounds:Bounds}
export type Mode='foot'|'cart'|'car'
export type Travel={mode:Mode,height?:number,width?:number,closed?:Set<string>}
export const roadBox=(r:Road)=>grow(between(r.a,r.b),r.width/2)
export const roadShape=(r:Road)=>orientedBox(lerp(r.a,r.b,.5),axis(r.a,r.b),distance(r.a,r.b)/2,r.width/2)
export function crossesRoad(p:XY,q:XY,r:Road,margin=0){
 return segmentDistance2(p,q,r.a,r.b)<(r.width/2+margin)**2
}
export function occupiesRoad(shape:Shape,r:Road,margin=0){
 return inShape(r.a,shape)||inShape(r.b,shape)||edges(shape).some(e=>crossesRoad(e.a,e.b,r,margin))
}

export type Route={points:XY[],lanes:string[],distance:number}

/** Numeric queue with a stable tie break. */
export class Frontier<T>{
 heap:{key:number,value:T,seq:number}[]=[]
 n=0
 before(a:{key:number,seq:number},b:{key:number,seq:number}){return a.key<b.key||a.key===b.key&&a.seq<b.seq}
 push(key:number,value:T){
  const next={key,value,seq:this.n++}
  let i=this.heap.length
  while(i){
   const j=(i-1)>>1
   if(!this.before(next,this.heap[j]))break
   this.heap[i]=this.heap[j];i=j
  }
  this.heap[i]=next
 }
 pop(){
  const top=this.heap[0],last=this.heap.pop()
  if(this.heap.length&&last){
   let i=0
   while(2*i+1<this.heap.length){
    let j=2*i+1
    if(j+1<this.heap.length&&this.before(this.heap[j+1],this.heap[j]))j++
    if(this.before(last,this.heap[j]))break
    this.heap[i]=this.heap[j];i=j
   }
   this.heap[i]=last
  }
  return top
 }
}
export function allowed(edge:Lane,policy:Travel){
 const driving=policy.mode==='car'
 return !policy.closed?.has(edge.id)&&!policy.closed?.has(edge.way)&&
  (driving?edge.vehicle:edge.foot)&&edge.width>=(policy.width??(driving?2.1:policy.mode==='cart'?.9:.64))&&
  (!driving||edge.clearance>=(policy.height??2.25))
}

/** A geometric crossing is not an intersection. Connect only a common OSM node
 * and deck. A ramp, bridge or tunnel can switch decks at its actual ends. */
export function roadNetwork(roads:Road[]){
 const junctions=new Map<string,Road[]>()
 const sorted=[...roads].sort(byId)
 for(const r of sorted)for(const p of [r.a,r.b]){
  if(!junctions.has(p.node))junctions.set(p.node,[])
  junctions.get(p.node)!.push(r)
 }
 function endpoint(r:Road,p:RoadPoint){
  const at=junctions.get(p.node)!
  if(r.link){
   const other=at.find(v=>v.way!==r.way&&!v.link)
   if(other)return other.level
  }
  if((r.bridge||r.tunnel)&&!at.some(v=>v!==r&&v.level===r.level&&!v.link&&(v.bridge||v.tunnel))){
   const other=at.find(v=>!v.bridge&&!v.tunnel&&!v.link&&v.level===0)
   if(other)return other.level
  }
  return r.level
 }
 const adj=new Map<string,Lane[]>(),positions=new Map<string,XY>()
 const lanes:Lane[]=[]
 for(const r of sorted){
  const za=endpoint(r,r.a),zb=endpoint(r,r.b)
  const from=r.a.node+'@'+za,to=r.b.node+'@'+zb
  const meters=distance(r.a,r.b)
  if(!meters)continue
  const lane={...r,from,to,za,zb,meters,bounds:roadBox(r)}
  lanes.push(lane)
  positions.set(from,r.a);positions.set(to,r.b)
  for(const node of [from,to]){
   if(!adj.has(node))adj.set(node,[])
   adj.get(node)!.push(lane)
  }
 }
 const index=new SpatialIndex(lanes,64)
 const byLane=new Map(lanes.map(lane=>[lane.id,lane]))
 function closest(p:XY,level:number,policy:Travel,max=80){
  let near:Lane|undefined,dist=max*max
  const box={left:p.x-max,right:p.x+max,bottom:p.y-max,top:p.y+max}
  for(const r of index.query(box)){
   if(r.level!==level||!allowed(r,policy))continue
   const d=distance2(p,r.a,r.b)
   if(d<dist||d===dist&&near&&r.id<near.id){dist=d;near=r}
  }
  if(near){
   const q=nearest(p,near)
   return {lane:near,p:q,distance:Math.sqrt(dist),id:distance(q,near.a)<=distance(q,near.b)?near.from:near.to}
  }
 }
 function route(start:string,target:string,policy:Travel):Route|undefined{
  if(!positions.has(start)||!positions.has(target))return
  const open=new Frontier<{node:string,cost:number}>()
  const costs=new Map([[start,0]]),parent=new Map<string,{key:string,edge:string}>()
  const goal=positions.get(target)!
  open.push(0,{node:start,cost:0})
  while(open.heap.length){
   const {value:{node,cost}}=open.pop()
   if(cost!==costs.get(node))continue
   if(node===target){
    const points=[positions.get(node)!],ids:string[]=[]
    let cursor=node
    while(cursor!==start){
     const prev=parent.get(cursor)!
     points.push(positions.get(prev.key)!)
     ids.push(prev.edge);cursor=prev.key
    }
    return {points:points.reverse(),lanes:ids.reverse(),distance:cost}
   }
   for(const r of adj.get(node)!){
    if(!allowed(r,policy))continue
    const forward=r.from===node
    if(policy.mode==='car'&&(forward?r.oneway<0:r.oneway>0))continue
    const next=forward?r.to:r.from
    const d=cost+r.meters
    if(d>=(costs.get(next)??Infinity))continue
    costs.set(next,d);parent.set(next,{key:node,edge:r.id})
    open.push(d+distance(positions.get(next)!,goal),{node:next,cost:d})
   }
  }
 }
 /** Connect points in the middle of lanes, respecting the direction at both ends. */
 function betweenPoints(a:XY,b:XY,policy:Travel,levelA=0,levelB=0,max=120,local?:{startLane?:string,endLane?:string,maxNodes?:number}){
  // Optional actual lane anchors / bounded search for local AI. Existing
  // player cartography and road routing retain their original defaults.
  const anchor=(p:XY,level:number,id?:string)=>{if(!id)return closest(p,level,policy,max);const lane=byLane.get(id);if(!lane||lane.level!==level||!allowed(lane,policy))return;const q=nearest(p,lane),d=distance(p,q);if(d>max)return;return {lane,p:q,distance:d,id:distance(q,lane.a)<=distance(q,lane.b)?lane.from:lane.to}}
  const first=anchor(a,levelA,local?.startLane),last=anchor(b,levelB,local?.endLane)
  if(!first||!last)return
  const p=first.p,q=last.p,start=first.lane,end=last.lane
  const options:Route[]=[]
  const one=policy.mode==='car'
  if(start.id===end.id){
   const relative=distance(start.a,q)-distance(start.a,p)
   if(!one||relative*start.oneway>=0)options.push({points:[p,q],lanes:[start.id],distance:distance(p,q)})
  }
  // Connect two virtual vertices, with both partial-lane costs. One search is enough.
  const queue=new Frontier<{node:string,cost:number}>()
  const costs=new Map<string,number>(),ends=new Map<string,number>()
  const parent=new Map<string,{key:string,edge:string}>()
  for(const [from,entry] of [[start.from,start.a],[start.to,start.b]] as const){
   if(one&&distance(p,entry)>.01&&(from===start.from?start.oneway>0:start.oneway<0))continue
   const cost=distance(p,entry)
   costs.set(from,cost)
   queue.push(cost+distance(entry,q),{node:from,cost})
  }
  for(const [to,exit] of [[end.from,end.a],[end.to,end.b]] as const){
   if(one&&distance(q,exit)>.01&&(to===end.from?end.oneway<0:end.oneway>0))continue
   ends.set(to,distance(q,exit))
  }
  let expanded=0
  while(queue.heap.length&&expanded<(local?.maxNodes??Infinity)){
   const {value:{node,cost}}=queue.pop()
   if(cost!==costs.get(node))continue
   expanded++
   if(ends.has(node)){
    const points=[q,positions.get(node)!],ids=[end.id]
    let cursor=node
    while(parent.has(cursor)){
     const step=parent.get(cursor)!
     points.push(positions.get(step.key)!)
     ids.push(step.edge);cursor=step.key
    }
    options.push({points:[p,...points.reverse()],lanes:[start.id,...ids.reverse()],distance:cost+ends.get(node)!})
    break
   }
   for(const r of adj.get(node)!){
    if(!allowed(r,policy))continue
    const forward=r.from===node
    if(one&&(forward?r.oneway<0:r.oneway>0))continue
    const next=forward?r.to:r.from,d=cost+r.meters
    if(d>=(costs.get(next)??Infinity))continue
    costs.set(next,d);parent.set(next,{key:node,edge:r.id})
    queue.push(d+distance(positions.get(next)!,q),{node:next,cost:d})
   }
  }
  return options.sort((a,b)=>a.distance-b.distance)[0]
 }
 return {lanes,index,byLane,adj,route,closest,positions,betweenPoints}
}

export type Portal={a:string,b:string,width:number,lock?:string,alternative?:string,unpowered?:boolean}
export type AccessGraph={start:string,targets:string[],links:Portal[],keys:Record<string,string[]>}
/** Acquire reachable keys before re-evaluating locked portals. Never grant a key behind itself. */
export function checkAccess(plan:AccessGraph,mode:Mode='foot',power=false){
 const visited=new Set([plan.start]),inventory=new Set<string>()
 const width=mode==='foot'?.64:mode==='cart'?.9:2.1
 let changed=true
 while(changed){
  changed=false
  for(const room of visited)for(const key of plan.keys[room]??[])inventory.add(key)
  for(const edge of plan.links){
   if(edge.width<width||!power&&edge.unpowered===false)continue
   if(edge.lock&&!inventory.has(edge.lock)&&edge.alternative!=='noise'&&
    !(edge.alternative&&inventory.has(edge.alternative)))continue
   if(visited.has(edge.a)===visited.has(edge.b))continue
   visited.add(edge.a);visited.add(edge.b);changed=true
  }
 }
 const missing=plan.targets.filter(k=>!visited.has(k))
 return {ok:missing.length===0,visited,missing,inventory}
}
