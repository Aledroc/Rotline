import {axis,leftNormal,offset,inShape,lerp,edges,turn,clearance,xy as pairPoint,type Pair,type Shape} from './worldgen/shape.ts'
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

// Draw-only strips: a long wall cannot have one painter depth at its midpoint
// or at the player-nearest point. Keep original geometry/IDs and keep complete
// doors, window frames and openings; split only opaque supporting surfaces.
const strips=new WeakMap<Piece,readonly Piece[]>()
export function wallRenderStrips(wall:Piece):readonly Piece[]{
 if(wall.kind!=='wall'&&wall.kind!=='inside')return [wall]
 const cached=strips.get(wall);if(cached)return cached
 const length=Math.hypot(wall.b.x-wall.a.x,wall.b.y-wall.a.y)
 const n=Math.min(24,Math.max(1,Math.ceil(length/1.35)))
 const result=n===1?[wall]:Array.from({length:n},(_,i)=>({...wall,a:i===0?wall.a:lerp(wall.a,wall.b,i/n),b:i===n-1?wall.b:lerp(wall.a,wall.b,(i+1)/n)}))
 strips.set(wall,result);return result
}

// Screen AABB of a world footprint swept vertically from floor to roof.
// Broad phase only: the precise occupied mask uses the actual rings+holes.
type Project=(x:number,y:number,h?:number)=>number[]
type ScreenBounds={left:number,right:number,top:number,bottom:number}
export function projectionBounds(shape:Shape,project:Project,height:number):ScreenBounds{
 let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity
 for(const [x,y] of shape[0])for(const h of height?[0,height]:[0]){
  const [u,v]=project(x,y,h)
  left=Math.min(left,u);right=Math.max(right,u);top=Math.min(top,v);bottom=Math.max(bottom,v)
 }
 return {left,right,top,bottom}
}
export function overlapsOccupiedProjection(shape:Shape,project:Project,occupied:ScreenBounds){
 const b=projectionBounds(shape,project,3.1)
 return b.left<occupied.right&&b.right>occupied.left&&b.top<occupied.bottom&&b.bottom>occupied.top
}

// A broad phase box alone clips many harmless neighbors. Detect genuine
// screen-space intersection between the occupied floor and the roof or
// swept facade, respecting holes and ignoring edge-only contact.
export function occupiedSilhouetteOverlap(shape:Shape,occupied:Shape,project:Project){
 const mask=occupied.map(r=>r.map(([x,y])=>project(x,y,0) as Pair))
 const roof=shape.map(r=>r.map(([x,y])=>project(x,y,3.1) as Pair))
 const ground=shape.map(r=>r.map(([x,y])=>project(x,y,0) as Pair))
 const crosses=(a:XY,b:XY,c:XY,d:XY)=>turn(a,b,c)*turn(a,b,d)<-1e-5&&turn(c,d,a)*turn(c,d,b)<-1e-5
 const maskEdges=edges(mask)
 const overlap=(a:Shape)=>a[0].some(v=>clearance(pairPoint(v),mask)>.25)||mask[0].some(v=>clearance(pairPoint(v),a)>.25)||
  edges(a).some(e=>maskEdges.some(f=>crosses(e.a,e.b,f.a,f.b)))
 if(overlap(roof))return true
 for(let j=0;j<ground.length;j++)for(let i=0;i<ground[j].length;i++){
  const n=(i+1)%ground[j].length
  const wall:Shape=[[ground[j][i],ground[j][n],roof[j][n],roof[j][i]]]
  if(overlap(wall))return true
 }
 return false
}
