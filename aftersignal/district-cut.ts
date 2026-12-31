import {axis,leftNormal,offset,inShape,lerp} from './worldgen/shape.ts'
import type {XY} from './worldgen/spatial.ts'
import type {Plan,Piece} from './worldgen/scene.ts'
/** A cutaway is a property of a whole supporting wall line, not of its
 * individual window/door/solid fragments. Closing or breaking a window cannot
 * change the cut plane. Exterior foreground sides are determined by the true
 * shell interior and current camera projection; interior lines use the same
 * unbounded projection of the observer for every collinear fragment. */
export function wallCutHeight(plan:Plan,wall:Piece,player:XY,depth:(p:XY)=>number,cut:boolean){
 const full=wall.interior?2.45:3.1,low=wall.interior?.29:.43
 if(!cut)return full
 const d=axis(wall.a,wall.b)
 if(wall.interior){
  const t=(player.x-wall.a.x)*d.x+(player.y-wall.a.y)*d.y
  const onLine=offset(wall.a,d,t)
  return depth(onLine)>depth(player)+.1?low:full
 }
 const midpoint=lerp(wall.a,wall.b,.5),n=leftNormal(d)
 const inward=inShape(offset(midpoint,n,.035),plan.shape)?n:{x:-n.x,y:-n.y}
 return depth(offset(midpoint,inward,-1))>depth(midpoint)+.001?low:full
}
