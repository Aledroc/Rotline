import {roadNetwork,allowed,type Lane,type Travel,type Route} from './roads.ts'
import {distance,around,type XY} from './spatial.ts'
import {distance2,fraction} from './shape.ts'
import type {GeoWorld,Position,Scene} from './scene.ts'

export type Track={lane:string,deck:number}
export type Directions={target:number,mode:'car'|'foot',path?:Route,avoid?:string}
type Graph=ReturnType<typeof roadNetwork>
const nets=new WeakMap<Scene,Graph>()
export function streetsOf(scene:Scene){
 let graph=nets.get(scene)
 if(!graph){
  graph=roadNetwork(scene.map.roads)
  nets.set(scene,graph)
 }
 return graph
}
export const raised=(l:Lane)=>!!l.level||l.za!==l.zb||l.bridge||l.tunnel
const widthAt=(lane:Lane,padding:number)=>lane.width/2-padding
const fits=(lane:Lane,q:XY,padding:number)=>widthAt(lane,padding)>=0&&distance2(q,lane.a,lane.b)<=widthAt(lane,padding)**2
export const trackOf=(lane:Lane):Track=>({lane:lane.id,deck:lane.level||lane.za||lane.zb||(lane.tunnel?-1:1)})
/** Validate an actual native deck receipt against its immutable lane and
 * current physical position. No new track is granted by this query. */
export function trackedLane(scene:Scene,p:Position){
 if(!p.track||(p.level??0)!==0)return
 const lane=streetsOf(scene).byLane.get(p.track.lane)
 return lane&&raised(lane)&&trackOf(lane).deck===p.track.deck&&fits(lane,p,0)?lane:undefined
}
const goingIn=(lane:Lane,from:XY,to:XY,end:'a'|'b')=>{
 const start=lane[end],other=end==='a'?lane.b:lane.a
 const u=(other.x-start.x)*(to.x-from.x)+(other.y-start.y)*(to.y-from.y)
 return u>0&&fraction(to,start,other)>0
}

/**
 * Select the physical deck only at a connected end. A point under the middle
 * of a viaduct stays at ground level. null indicates a rail or closed junction.
 */
export function nextSurface(scene:Scene,w:GeoWorld,from:Position,to:XY,vehicle=false,halfWidth=1.04):Track|null|undefined{
 if((from.level??0)!==0)return
 const pad=vehicle?halfWidth:.32
 if(!from.track&&!scene.roads.query(around(from,8)).some(l=>l.level||l.link||l.tunnel||l.bridge))return
 const graph=streetsOf(scene)
 const policy:Travel={mode:vehicle?'car':'foot',closed:new Set(w.geo?.blocked)}
 if(!from.track){
  for(const lane of graph.index.query(around(to,1))){
   if(!raised(lane)||!allowed(lane,policy)||!fits(lane,to,pad))continue
   for(const end of ['a','b'] as const){
    const deck=end==='a'?lane.za:lane.zb
    if(deck||distance(from,lane[end])>lane.width/2+.5||!goingIn(lane,from,to,end))continue
    return trackOf(lane)
   }
  }
  return
 }
 const old=graph.byLane.get(from.track.lane)
 if(!old)return null
 const t=fraction(to,old.a,old.b)
 if(t>0&&t<1&&fits(old,to,pad))return from.track
 const end=t<.5?'a':'b'
 const at=old[end],node=end==='a'?old.from:old.to
 if(distance(to,at)>old.width/2+1)return null
 for(const candidate of graph.adj.get(node)??[]){
  if(candidate===old||!allowed(candidate,policy)||!fits(candidate,to,pad))continue
  if(!goingIn(candidate,from,to,candidate.from===node?'a':'b'))continue
  return raised(candidate)?trackOf(candidate):undefined
 }
 if((end==='a'?old.za:old.zb)===0&&(t===0||t===1))return
 if(fits(old,to,pad))return from.track
 return null
}

export function directions(scene:Scene,w:GeoWorld,from:Position,target:number,mode:'car'|'foot',avoid?:string):Directions{
 const graph=streetsOf(scene),site=w.sites[target]
 const closed=new Set(w.geo?.blocked)
 if(avoid&&graph.byLane.has(avoid))closed.add(avoid)
 const start=from.track?graph.byLane.get(from.track.lane)?.level:0
 const path=site&&graph.betweenPoints(from,site.outside??site,{mode,closed},start,0)
 return {target,mode,path,avoid}
}
