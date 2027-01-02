import {bicycleBlocksFoot} from './bicycle-state.ts'
import {roadDoorBlocksMove} from './road-door-geometry.ts'
import {roadHullContains} from './road-vehicle-state.ts'
/** Shared fixed-step positional kernel. The server calls this for all
 * geospatial movement; the presentation client only on disposable plain-foot
 * copies with a separately certified local tile region. No gameplay state. */
import {carFits,onMap,traversable,type GeoWorld,type Position,type Scene} from './scene.ts'
import {nextSurface} from './transport.ts'
import {canAdvance,type RegionStream} from './sync.ts'
import type {XY} from './spatial.ts'
export const movementHz=20,ordinaryWalk=3.6,runningSpeed=6,slowWalk=1.7,quietWalk=.9
export type DestinationGuard=(point:XY,radius:number)=>boolean
export function movementTarget(p:XY,d:XY,speed:number,hz=movementHz):XY{
 const k=speed/hz/(Math.hypot(d.x,d.y)||1)
 return {x:p.x+d.x*k,y:p.y+d.y*k}
}
/** Same diagonal -> x -> y fallback and tile gate as the original move(). */
export function moveInScene(scene:Scene,w:GeoWorld,p:Position,d:XY,speed:number,car=false,cart=false,tiles?:RegionStream,guard?:DestinationGuard,hz=movementHz){
 if(!d.x&&!d.y)return
 const k=speed/hz/(Math.hypot(d.x,d.y)||1),x=p.x+d.x*k,y=p.y+d.y*k
 if(tiles&&!canAdvance(tiles,{x,y},car?2.7:.41))return
 if(guard&&!guard({x,y},car?2.7:.41))return
 const attempt=(x:number,y:number)=>{
  const next={x,y,level:p.level}
  const track=nextSurface(scene,w,p,next,car)
  if(track===null)return false
  if(!car&&bicycleBlocksFoot(w,p,{...next,track},cart?.55:.32))return false
  if(!car&&w.roadVehicles?.some(v=>roadHullContains(v,{...next,track},cart?.55:.32)&&(!roadHullContains(v,p,cart?.55:.32)||Math.hypot(next.x-v.x,next.y-v.y)<=Math.hypot(p.x-v.x,p.y-v.y))||roadDoorBlocksMove(v,p,{...next,track},cart?.55:.32)))return false
  if(track){if(!onMap(scene,next,car?2.7:.41))return false}
  else if(car?!carFits(scene,next,{x:1,y:0}):!traversable(scene,w,p.track?next:p,next,cart?'cart':'walk'))return false
  p.track=track;p.x=x;p.y=y;return true
 }
 if(!attempt(x,y)){attempt(x,p.y);attempt(p.x,y)}
}

