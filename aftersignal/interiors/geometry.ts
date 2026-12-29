import {around,between,touches,type Bounds,type XY} from '../worldgen/spatial.ts'
import {distance2,edges,inShape,intersects,lerp,segmentDistance2,shapeBounds,type Edge,type Shape} from '../worldgen/shape.ts'
import type {Plan,Position} from '../worldgen/scene.ts'
import type {Frame,Perimeter} from './model.ts'

export const grid=(v:number)=>Math.round(v*4)/4
export const inward=(v:number)=>Math.ceil(v*4-1e-5)/4
export const below=(v:number)=>Math.floor(v*4+1e-5)/4
export const box=(left:number,bottom:number,right:number,top:number):Bounds=>({left,right,bottom,top})
export const width=(b:Bounds)=>b.right-b.left
export const depth=(b:Bounds)=>b.top-b.bottom
export const centre=(b:Bounds):XY=>({x:(b.left+b.right)/2,y:(b.top+b.bottom)/2})
export const mid=(e:Edge)=>lerp(e.a,e.b,.5)
export const inBox=(q:XY,b:Bounds,pad=0)=>q.x>=b.left+pad&&q.x<=b.right-pad&&q.y>=b.bottom+pad&&q.y<=b.top-pad
export function boxInside(b:Bounds,r:Bounds,gap=0){
 return b.left>=r.left+gap&&b.bottom>=r.bottom+gap&&b.right<=r.right-gap&&b.top<=r.top-gap
}
export function local(f:Frame,q:XY):XY{
 const x=q.x-f.origin.x,y=q.y-f.origin.y
 return {x:x*f.right.x+y*f.right.y,y:x*f.up.x+y*f.up.y}
}
export function unproject(f:Frame,q:XY):XY{
 return {x:f.origin.x+q.x*f.right.x+q.y*f.up.x,y:f.origin.y+q.x*f.right.y+q.y*f.up.y}
}
export function world(f:Frame,q:XY,level:number):Position{
 return {...unproject(f,q),level}
}
export function corners(b:Bounds){
 return [{x:b.left,y:b.bottom},{x:b.right,y:b.bottom},{x:b.right,y:b.top},{x:b.left,y:b.top}]
}
export function footprint(f:Frame,b:Bounds):Shape{
 return [corners(b).map(p=>{const {x,y}=unproject(f,p);return [x,y]})]
}
export function perimeter(f:Frame,plan:Plan):Perimeter{
 const shape:Shape=plan.shape.map(r=>r.map(([x,y])=>{const q=local(f,{x,y});return [q.x,q.y]}))
 return {shape,bounds:shapeBounds(shape),edges:edges(shape)}
}
/** Align the long route with the entrance. The origin belongs to the lower-left of the rotated shell. */
export function axes(p:Plan):Frame{
 const door=p.walls.find(w=>w.id===p.entry)
 const longest=edges([p.shape[0]]).sort((a,b)=>Math.hypot(b.a.x-b.b.x,b.a.y-b.b.y)-Math.hypot(a.a.x-a.b.x,a.a.y-a.b.y))[0]
 const len=Math.hypot(longest.b.x-longest.a.x,longest.b.y-longest.a.y)||1
 const right=door?.normal??{x:(longest.b.x-longest.a.x)/len,y:(longest.b.y-longest.a.y)/len}
 const frame:Frame={origin:{x:0,y:0},right,up:{x:-right.y,y:right.x}}
 const {left,bottom}=perimeter(frame,p).bounds
 frame.origin=unproject(frame,{x:left,y:bottom})
 return frame
}
function distanceToBox(p:XY,b:Bounds){
 const x=Math.max(b.left-p.x,p.x-b.right,0),y=Math.max(b.bottom-p.y,p.y-b.top,0)
 return x*x+y*y
}
/** Exact capsule versus a filled rectangle. An expanded AABB alone catches on door jambs. */
export function boxHit(a:XY,b:XY,area:Bounds,obj:Bounds,r:number){
 if(!touches(area,obj,r))return false
 const d0=distanceToBox(a,obj),d1=distanceToBox(b,obj)
 const limit=r*r-1e-9
 if(d0<=1e-12||d1<=1e-12||Math.min(d0,d1)<limit)return true
 if(a.x===b.x&&a.y===b.y)return false
 const v=corners(obj)
 for(let i=0;i<4;i++){
  if(intersects(v[i],v[(i+1)%4],a,b)||distance2(v[i],a,b)<limit)return true
 }
 return false
}
export function enclosed(shell:Perimeter,b:Bounds,margin:number){
 if(!boxInside(b,shell.bounds,margin-1e-8)||!inShape(centre(b),shell.shape))return false
 return !shell.edges.some(e=>boxHit(e.a,e.b,e.bounds,b,margin))
}
export function insideSegment(shell:Perimeter,a:XY,b:XY,r:number,area=between(a,b)){
 if(!inShape(a,shell.shape)||!inShape(b,shell.shape))return false
 const d=r*r-1e-8
 for(const e of shell.edges)
  if(touches(area,e.bounds,r)&&segmentDistance2(a,b,e.a,e.b)<d)return false
 return true
}
export function rectangle(centre:XY,w:number,h:number){
 return box(centre.x-w/2,centre.y-h/2,centre.x+w/2,centre.y+h/2)
}
export const square=(p:XY)=>around(p,.4)
export function shelf(b:Bounds,front:XY){
 const c=centre(b)
 const face={x:c.x+front.x*width(b)/2,y:c.y+front.y*depth(b)/2}
 const stand={x:face.x+front.x*.575,y:face.y+front.y*.575}
 return {face,stand,approach:square(stand)}
}
export const directions=[{x:0,y:-1},{x:1,y:0},{x:0,y:1},{x:-1,y:0}]
