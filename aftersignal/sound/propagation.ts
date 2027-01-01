import {motorCueAction} from '../worldgen/vehicle-exhaust.ts'
import type {World} from '../sim.ts'
import {conditions} from '../survival/conditions.ts'
import {floorOf,layoutMap} from '../interiors/layout.ts'
import {Frontier} from '../worldgen/roads.ts'
import {around,between,distance,type XY} from '../worldgen/spatial.ts'
import {axis,inShape,intersects,leftNormal,offset,turn} from '../worldgen/shape.ts'
import {windowBoardHealth,isOpen,levelOf,planAt,pointOf,sceneOf,type Piece,type Plan,type Position,type Scene} from '../worldgen/scene.ts'
import type {Cue} from './events.ts'
import {trackedLane} from '../worldgen/transport.ts'

export const radii:Record<string,number>={
 step:5,glass:32,suspension:8,tyrePuncture:8,motor:18,horn:80,call:45,noise:28,shot:58,crack:26,hit:7,push:5,
 gate:17,bash:14,hurt:9,scrape:5,shuffle:5,attack:4,breath:8,grasp:6,use:3
}
export const loudness=(e:Cue)=>e.radius??radii[e.type]??4
/** nextLevel is private AI memory: the floor immediately beyond the last
 * audible stair, not the position or identity of the concealed source. */
export type SoundStep=Position & {gate:string,nextLevel?:number,toward?:XY,finish?:true}
export type Arrival=Position & {cost:number,gate?:string,loss:number,nextLevel?:number,steps?:SoundStep[],finishPortal?:SoundStep}
export function toll(w:World,e:Piece){
 if(e.kind==='wall'||e.kind==='inside')return Infinity
 if(windowBoardHealth(w,e)>0)return 9
 if(isOpen(w,e)||w.geo?.changes[e.id]?.open)return 0
 return e.kind==='door'?e.heavy?15:7:4
}
type Node=Position & {space:string,gate?:Piece,next?:Node,stairs?:string[],shaft?:string,stable?:boolean}
type Section={street:Node[],indoors:Node[],walls:Piece[],built:boolean,facade?:Piece[]}
// The same immutable Plan is reused by saved interior variants (v1–v4).
// Their generated facade, partitions and stairs are not interchangeable.
const geometry=new WeakMap<Scene,WeakMap<Plan,Section>>()
const eps=.002

// Two sides of each aperture. Only the crossing edge charges a toll. Geometry is
// immutable and shared across rooms on the server. Door states always come from w.
function portals(e:Piece,inside:Node[],outside:Node[],shell?:Plan){
 const at=pointOf(e),n={...(e.normal??leftNormal(axis(e.a,e.b)))}
 if(shell&&!inShape(offset(at,n,eps),shell.shape)){n.x=-n.x;n.y=-n.y}
 const node=(sign:number,space:string):Node=>({...offset(at,n,sign*eps),level:e.level,space,gate:e,stable:true})
 const a=node(1,e.owner),b=node(-1,e.interior?e.owner:'')
 a.next=b;b.next=a
 inside.push(a);outside.push(b)
}
function section(scene:Scene,p:Plan,inside=false){
 let sections=geometry.get(scene)
 if(!sections)geometry.set(scene,sections=new WeakMap())
 let g=sections.get(p)
 const f=g?.built?undefined:inside?floorOf(scene,p):layoutMap(scene).results.get(p.id)?.floor,facade=f?.facade??p.walls
 if(!g){
  g={street:[],indoors:[],walls:facade,built:false,facade:f?.facade}
  if(!p.level)for(const e of facade)if(e.kind!=='wall')portals(e,g.indoors,g.street,p)
  for(const ring of p.shape)for(let i=0;i<ring.length;i++){
   const [x,y]=ring[i],q={x,y}
   const prev=ring[(i+ring.length-1)%ring.length],next=ring[(i+1)%ring.length]
   const u=leftNormal(axis({x:prev[0],y:prev[1]},q)),v=leftNormal(axis(q,{x:next[0],y:next[1]}))
   const delta={x:u.x+v.x,y:u.y+v.y}
   if(!p.level)g.street.push({...offset(q,delta,-eps),space:'',level:0,stable:true})
   g.indoors.push({...offset(q,delta,eps),space:p.id,level:p.level,stable:true})
  }
  sections.set(p,g)
 }
 if(f?.facade&&g.facade!==f.facade){
  // Once the nearby floor is materialized, sound uses its actual clear panes,
  // not the old centre of a window now occupied by an opaque junction.
  g.facade=f.facade;g.street=g.street.filter(n=>n.gate?.kind!=='window');g.indoors=g.indoors.filter(n=>n.gate?.kind!=='window')
  if(!p.level)for(const e of f.facade)if(e.kind==='window')portals(e,g.indoors,g.street,p)
  g.walls=facade
 }
 if(inside&&!g.built){
  if(f){
   g.walls=[...facade,...f.walls.filter(e=>!e.facadeJamb)]
   for(const e of f.walls)if(e.kind!=='inside')portals(e,g.indoors,g.indoors)
   for(const v of f.fixtures)if(v.link)g.indoors.push({...v.stand,stairs:v.link,shaft:v.id,space:p.id,stable:true})
  }
  g.built=true
 }
 return g
}
function stairs(scene:Scene,n:Node){
 const out:Node[]=[]
 for(const id of n.stairs??[]){
  const p=scene.plans.get(id)
  if(!p||Math.abs(p.level-levelOf(n))!==1)continue
  const to=section(scene,p,true).indoors.find(q=>q.stairs?.includes(n.space)&&distance(q,n)<.01)
  if(to)out.push(to)
 }
 return out
}
// Portal geometry is immutable. Door and window state is evaluated separately
// when crossing a portal, so only unobstructed segments can be shared.
const segments=new WeakMap<Scene,WeakMap<Node,WeakMap<Node,boolean>>>()
type Metrics={rows:Map<Node,Map<Node,number>>,queue:[Node,Node][],head:number}
const metrics=new WeakMap<Scene,Metrics>()
function caches(scene:Scene){
 let edge=segments.get(scene),metric=metrics.get(scene)
 if(!edge)segments.set(scene,edge=new WeakMap())
 if(!metric)metrics.set(scene,metric={rows:new Map(),queue:[],head:0})
 return {edge,metric}
}
/** Geometry-only distances are directional and bounded per scene. No door,
 * weather, listener or source result is cached here. */
function metres(cache:Metrics,a:Node,b:Node){
 if(!a.stable||!b.stable)return distance(a,b)
 const prior=cache.rows.get(a)?.get(b)
 if(prior!==undefined)return prior
 const result=distance(a,b)
 if(cache.queue.length<25000)cache.queue.push([a,b])
 else{
  const slot=cache.queue[cache.head],old=cache.rows.get(slot[0])!
  old.delete(slot[1]);if(!old.size)cache.rows.delete(slot[0])
  slot[0]=a;slot[1]=b;cache.head=(cache.head+1)%cache.queue.length
 }
 let row=cache.rows.get(a)
 if(!row)cache.rows.set(a,row=new Map())
 row.set(b,result)
 return result
}
function free(scene:Scene,sceneCache:WeakMap<Node,WeakMap<Node,boolean>>,a:Node,b:Node){
 // A listener node is created for one search. Keeping its segment in a
 // shared cache cannot help later listeners and creates short-lived entries.
 if(!a.stable||!b.stable){
  const plan=scene.plans.get(a.space)
  const walls=plan?section(scene,plan,true).walls:scene.walls.query(between(a,b))
  return !walls.some(e=>e.level===levelOf(a)&&intersects(a,b,e.a,e.b))
 }
 let row=sceneCache.get(a)
 if(!row)sceneCache.set(a,row=new WeakMap())
 const cached=row.get(b)
 if(cached!==undefined)return cached
 const plan=scene.plans.get(a.space)
 const walls=plan?section(scene,plan,true).walls:scene.walls.query(between(a,b))
 const clear=!walls.some(e=>e.level===levelOf(a)&&intersects(a,b,e.a,e.b))
 row.set(b,clear)
 return clear
}
/** Only the private AI chain receives a door-centre crossing. Public audio
 * keeps the original measured intersection, attenuation and position. */
function directSteps(crossings:{edge:Piece,t:number}[],a:Node,b:Node):SoundStep[]|undefined{
 const ordered=crossings.slice().sort((x,y)=>y.t-x.t),steps:SoundStep[]=[],seen=new Set<string>()
 for(const {edge} of ordered){
  if(seen.has(edge.id))continue
  seen.add(edge.id)
  const n=leftNormal(axis(edge.a,edge.b)),mid=pointOf(edge),dot=(a.x-b.x)*n.x+(a.y-b.y)*n.y
  if(!Number.isFinite(dot)||Math.abs(dot)<1e-7||Math.abs(Math.hypot(n.x,n.y)-1)>1e-6||steps.length>=16)return
  const toward={x:n.x*Math.sign(dot),y:n.y*Math.sign(dot)}
  steps.push({x:mid.x-toward.x*eps,y:mid.y-toward.y*eps,level:levelOf(b),gate:edge.id,toward})
 }
 if(steps.length<2)return
 steps[steps.length-1].finish=true;return steps
}
function direct(w:World,scene:Scene,a:Node,b:Node,rain:number,traceSameFloor=false):Arrival|undefined{
 if(levelOf(a)!==levelOf(b))return
 const box=between(a,b)
 let street=!a.space||!b.space,loss=0,last=-1,gate:string|undefined
 const plans=new Set([a.space,b.space])
 let crossings:{edge:Piece,t:number}[]|undefined
 function cross(e:Piece){
  if(e.level!==levelOf(a)||!intersects(a,b,e.a,e.b))return true
  const penalty=toll(w,e)
  if(!Number.isFinite(penalty))return false
  if(!e.interior){street=true;plans.add(e.owner)}
  const u=turn(e.a,e.b,a),v=turn(e.a,e.b,b)
  const t=u===v?0:u/(u-v)
  if(t>last){last=t;gate=e.id}
  if(traceSameFloor)(crossings??=[]).push({edge:e,t})
  loss+=penalty
  return true
 }
 for(const e of scene.walls.query(box))if(!cross(e))return
 for(const id of plans){
  const p=scene.plans.get(id)
  if(p&&w.geo?.interiors){
   const f=floorOf(scene,p)
   if(!f)return
   for(const e of f.walls)if(!cross(e))return
  }
 }
 const cost=distance(a,b)+loss+(street?rain:0)
 const t=Math.max(0,last),steps=crossings&&crossings.length>1?directSteps(crossings,a,b):undefined
 const first=steps?.[0]
 // If a wall/geometry degeneracy prevents a complete chain, retain exactly
 // the old single measured opening instead of guessing its other side.
 if(first&&first.gate===gate)return {x:first.x,y:first.y,level:levelOf(b),cost,gate,loss,steps}
 return {x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,level:levelOf(b),cost,gate,loss}
}
type Trace={from:Node,to:Node,gate:string,stair:boolean,length:number,prior?:Trace}
type Step={point:Node,cost:number,loss:number,street:boolean,via?:Node,gate?:string,nextLevel?:number,trace?:Trace}
/** Search in metres. A listener learns the last opening on the path, never a
 * target ID or the coordinates of a source concealed behind that opening. */
export function propagate(w:World,source:Position,listener:Position,radius:number,origin?:Node,followSameFloor=false):Arrival|undefined{
 const d=distance(source,listener)
 if(d>=radius||radius<=0)return
 const scene=sceneOf(w),rain=conditions(w).rain?3:0
 if(!scene){
  if(levelOf(source)!==levelOf(listener))return
  return archived(w,source,listener,radius)
 }
 const node=(p:Position,stable=false):Node=>({x:p.x,y:p.y,level:levelOf(p),space:planAt(scene,p)?.id??'',stable})
 const from=origin??node(source,true),to=node(listener)
 const traceFloors=levelOf(from)!==levelOf(to)
 const directPath=direct(w,scene,from,to,rain,followSameFloor&&!traceFloors)
 let best:Arrival|undefined=directPath&&directPath.cost<radius?directPath:undefined
 let limit=best?.cost??radius
 if(best&&best.cost<=d+(!from.space||!to.space?rain:0)+1e-6)return best
 if(d+(!from.space||!to.space?rain:0)>=limit)return best
 const cache=caches(scene)
 const heap=new Frontier<Step>(),costs=new Map<Node,number>(),heuristics=new Map<Node,number>()
 const remaining=(p:Node)=>{
  const cached=heuristics.get(p)
  if(cached!==undefined)return cached
  const result=distance(p,to);heuristics.set(p,result);return result
 }
 const seed={point:from,cost:from.space?0:rain,street:!from.space,loss:0}
 heap.push(d,seed)
 let street:Node[]|undefined
 while(heap.heap.length){
  const {key,value:cur}=heap.pop()!
  const a=cur.point
  if(key>=limit-.00001)break
  if(cur.cost>(costs.get(a)??Infinity))continue
  function visit(b:Node,jump?:number,gate?:string,stair=false){
   const enters=!b.space&&!cur.street,extra=jump??0
   const c=cur.cost+metres(cache.metric,a,b)+extra+(enters?rain:0)
   if(c>=(costs.get(b)??Infinity)-1e-7)return
   const h=c+remaining(b)
   if(h>=limit-.00001||jump===undefined&&!free(scene!,cache.edge,a,b))return
   const via=jump!==undefined?b:cur.via,loss=cur.loss+extra,name=gate??cur.gate
   // A later door replaces the stair as the listener's last opening. Only
   // retain a floor transition when the stair is the last audible portal.
   const nextLevel=jump!==undefined?(stair?levelOf(a):undefined):cur.nextLevel
   let trace=cur.trace
   if((traceFloors||followSameFloor)&&jump!==undefined&&gate&&(trace?.length??0)<17)
    trace={from:a,to:b,gate,stair,length:(trace?.length??0)+1,prior:trace}
   if(b===to){
    const q=via??(a===from?from:a)
    let chain:SoundStep[]|undefined
    if(trace){
     const steps:SoundStep[]=[]
     for(let link:Trace|undefined=trace;link&&steps.length<=16;link=link.prior){
      const {from,to,gate,stair}=link
      if(stair){steps.push({x:to.x,y:to.y,level:levelOf(to),gate,nextLevel:levelOf(from)});continue}
      const dx=from.x-to.x,dy=from.y-to.y,length=Math.hypot(dx,dy)
      if(!length){steps.length=0;break}
      steps.push({x:to.x,y:to.y,level:levelOf(to),gate,toward:{x:dx/length,y:dy/length}})
     }
     // Store openings only; the hidden source itself is never a route step.
     if(steps.length>1&&steps.length<=16){
      if(steps.some(step=>step.nextLevel!==undefined))chain=steps // unchanged inter-floor path
      else if(followSameFloor){steps[steps.length-1].finish=true;chain=steps}
     }
    }
    best={x:q.x,y:q.y,level:levelOf(to),cost:c,gate:name,loss,...(nextLevel===undefined?{}:{nextLevel}),
     ...(chain?{steps:chain}:{})}
    limit=c;return
   }
   costs.set(b,c)
   heap.push(h,{point:b,cost:c,loss,street:cur.street||enters,via,gate:name,nextLevel,trace})
  }
  if(a.space===to.space&&a.level===to.level)visit(to)
  if(a.next)visit(a.next,toll(w,a.gate!),a.gate!.id)
  if(a.stairs)for(const b of stairs(scene,a))visit(b,3,a.shaft,true)
  const plan=scene.plans.get(a.space)
  if(plan){
   for(const v of section(scene,plan,true).indoors)if(v!==a)visit(v)
  }else if(!a.level){
   street??=scene.index.query(around(from,limit)).filter(p=>!p.level).flatMap(p=>section(scene,p).street)
    .filter(v=>distance(v,from)+distance(v,to)<limit)
   for(const v of street)if(v!==a)visit(v)
  }
 }
 return best
}

// Legacy five-site saves have fixed rectangular shells, no interior partitions.
function archived(w:World,source:Position,target:Position,radius:number):Arrival|undefined{
 let at=source,cost=0,loss=0,gate:string|undefined
 const inside=(p:XY,b:XY)=>Math.abs(p.x-b.x)<7&&Math.abs(p.y-b.y)<6
 for(const [index,b] of w.sites.entries()){
  if(index===1||inside(at,b)===inside(target,b))continue
  const choices=[{x:b.x,y:b.y-6,penalty:b.open?0:7},...[-4,4].flatMap(x=>[-6,6].map(y=>({x:b.x+x,y:b.y+y,penalty:4})))]
  const score=(v:typeof choices[number])=>distance(v,at)+distance(v,target)+v.penalty
  const q=choices.sort((a,b)=>score(a)-score(b))[0]
  loss+=q.penalty;cost+=distance(at,q)+q.penalty;at=q;gate=b.id
 }
 cost+=distance(at,target)
 if(cost<radius)return {x:at.x,y:at.y,level:levelOf(target),gate,cost,loss}
}

const sources=new WeakMap<Cue,{scene:Scene,origin:Node}>()
export function hear(w:World,cue:Cue,listener:Position,followSameFloor=false){
 const scene=sceneOf(w)
 if(!scene)return propagate(w,cue,listener,loudness(cue))
 let source=sources.get(cue)
 if(!source||source.scene!==scene||source.origin.x!==cue.x||source.origin.y!==cue.y||source.origin.level!==levelOf(cue)){
  source={scene,origin:{x:cue.x,y:cue.y,level:levelOf(cue),space:planAt(scene,cue)?.id??'',stable:true}}
  sources.set(cue,source)
 }
 const arrival=propagate(w,cue,listener,loudness(cue),source.origin,followSameFloor)
 // Only an already measured DIRECT source may carry its real deck receipt;
 // never reveal the source lane behind a wall/portal or invent a crossing.
 if(arrival&&!arrival.gate&&!arrival.steps&&cue.track&&Math.hypot(arrival.x-cue.x,arrival.y-cue.y)<1e-6&&trackedLane(scene,cue))return {...arrival,track:{...cue.track}}
 return arrival
}
const arrivals=new WeakMap<Cue,Map<string,Cue|null>>()
export function audible(w:World,id:string){
 const cues:Cue[]=[]
 for(const cue of w.events){
  if(cue.type==='motor'&&cue.action===motorCueAction)continue // actual continuous local motor handles audio, no duplicate propagation/packet
  let map=arrivals.get(cue)
  if(!map)arrivals.set(cue,map=new Map())
  if(!map.has(id)){
   const a=hear(w,cue,w.players[id])
   if(!a)map.set(id,null)
   else{
    const {x,y,level,cost,loss}=a
    const {emitter,track:_sourceTrack,...publicCue}=cue
    map.set(id,{...publicCue,x,y,level,...(a.track?{track:a.track}:{}),cost,loss,radius:loudness(cue),indirect:!!a.gate||cost>distance(cue,w.players[id])+3.01})
   }
  }
  const event=map.get(id)
  if(event)cues.push(event)
 }
 return cues
}

