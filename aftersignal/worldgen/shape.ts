import {clamp,cm,between,type XY,type Bounds} from './spatial.ts'

export type Pair=[number,number]
/** Open rings. The first is the exterior (CCW), the rest are courtyards (CW). */
export type Ring=Pair[]
export type Shape=Ring[]
export type Edge={a:XY,b:XY}
export const xy=([x,y]:Pair):XY=>({x,y})
export const pair=({x,y}:XY):Pair=>[x,y]
export const snapped=({x,y}:XY)=>({x:cm(x),y:cm(y)})
export const lerp=(a:XY,b:XY,t:number)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t})
export const length2=(a:XY,b:XY)=>(a.x-b.x)**2+(a.y-b.y)**2
export const turn=(a:XY,b:XY,p:XY)=>(b.x-a.x)*(p.y-a.y)-(b.y-a.y)*(p.x-a.x)
export function rect(x:number,y:number,width:number,depth:number):Shape{
 const u=width/2,v=depth/2
 return [[[x-u,y-v],[x+u,y-v],[x+u,y+v],[x-u,y+v]]]
}
export function shapeBounds(poly:Shape):Bounds{
 let left=Infinity,bottom=Infinity,right=-Infinity,top=-Infinity
 for(const [x,y] of poly[0]){
  left=Math.min(left,x);bottom=Math.min(bottom,y);right=Math.max(right,x);top=Math.max(top,y)
 }
 return {left,bottom,right,top}
}
export function signedArea(r:Ring){
 let a=0
 for(let i=0,j=r.length-1;i<r.length;j=i++)a+=r[j][0]*r[i][1]-r[i][0]*r[j][1]
 return a*.5
}
export const surface=(poly:Shape)=>poly.reduce((sum,r,i)=>sum+(i?-1:1)*Math.abs(signedArea(r)),0)
export function inRing(p:XY,r:Ring){
 let inside=false
 for(let i=0,j=r.length-1;i<r.length;j=i++){
  const [x,y]=r[i],[u,v]=r[j]
  if((y>p.y)!==(v>p.y)&&p.x<(u-x)*(p.y-y)/(v-y)+x)inside=!inside
 }
 return inside
}
export function inShape(p:XY,poly:Shape){
 if(!inRing(p,poly[0]))return false
 for(let j=1;j<poly.length;j++)if(inRing(p,poly[j]))return false
 return true
}
export function edges(poly:Shape){
 return poly.flatMap((r,hole)=>r.map((v,i)=>{
  const a=xy(v),b=xy(r[(i+1)%r.length])
  return {a,b,hole,bounds:between(a,b)}
 }))
}

export function fraction(p:XY,a:XY,b:XY){
 const dx=b.x-a.x,dy=b.y-a.y
 return clamp(((p.x-a.x)*dx+(p.y-a.y)*dy)/(dx*dx+dy*dy||1),0,1)
}
export function distance2(p:XY,a:XY,b:XY){
 const t=fraction(p,a,b)
 return (p.x-a.x-(b.x-a.x)*t)**2+(p.y-a.y-(b.y-a.y)*t)**2
}
export function nearest(p:XY,{a,b}:Edge){
 return lerp(a,b,fraction(p,a,b))
}
export function intersects(a:XY,b:XY,c:XY,d:XY){
 if(Math.max(a.x,b.x)<Math.min(c.x,d.x)||Math.max(a.y,b.y)<Math.min(c.y,d.y)||
    Math.max(c.x,d.x)<Math.min(a.x,b.x)||Math.max(c.y,d.y)<Math.min(a.y,b.y))return false
 return turn(a,b,c)*turn(a,b,d)<=0&&turn(c,d,a)*turn(c,d,b)<=0
}
/** Exact segment crossing AFTER an inclusive, unpadded AABB overlap
 * has already been established from the actual endpoints. Reuse only the
 * ray's original IEEE arithmetic; no quantization or endpoint movement.
 * Unknown/nonfinite ray coordinates retain the ordinary intersection path. */
export function preparedRayCrossing(a:XY,b:XY){
 const ax=a.x,ay=a.y,bx=b.x,by=b.y
 if(!Number.isFinite(ax)||!Number.isFinite(ay)||!Number.isFinite(bx)||!Number.isFinite(by))return
 const dx=bx-ax,dy=by-ay
 return (c:XY,d:XY)=>{
  const cx=c.x,cy=c.y,ex=d.x,ey=d.y
  // Keep the original <=0 test, including NaN/degenerate/collinear behavior.
  if(!((dx*(cy-ay)-dy*(cx-ax))*(dx*(ey-ay)-dy*(ex-ax))<=0))return false
  const ux=ex-cx,uy=ey-cy
  return (ux*(ay-cy)-uy*(ax-cx))*(ux*(by-cy)-uy*(bx-cx))<=0
 }
}
export function segmentDistance2(a:XY,b:XY,c:XY,d:XY){
 if(intersects(a,b,c,d))return 0
 return Math.min(distance2(a,c,d),distance2(b,c,d),distance2(c,a,b),distance2(d,a,b))
}
export function clearance(p:XY,poly:Shape){
 if(!inShape(p,poly))return -1
 let d=Infinity
 for(const r of poly)for(let i=0,j=r.length-1;i<r.length;j=i++)
  d=Math.min(d,distance2(p,xy(r[i]),xy(r[j])))
 return Math.sqrt(d)
}
export function covers(poly:Shape,object:Shape,margin=0){
 if(!inShape(xy(object[0][0]),poly))return false
 const outline=edges(poly)
 for(const {a,b} of edges(object))for(const {a:c,b:d} of outline)
  if(segmentDistance2(a,b,c,d)<=margin*margin)return false
 return !poly.slice(1).some(r=>inShape(xy(r[0]),object))
}
export function offset(p:XY,axis:XY,t:number):XY{
 return {x:p.x+t*axis.x,y:p.y+t*axis.y}
}
export function axis(a:XY,b:XY):XY{
 const len=Math.hypot(b.x-a.x,b.y-a.y)||1
 return {x:(b.x-a.x)/len,y:(b.y-a.y)/len}
}
export const leftNormal=({x,y}:XY)=>({x:-y,y:x})
export function orientedBox(p:XY,dir:XY,halfLength:number,halfWidth:number):Shape{
 const side=leftNormal(dir)
 const corners:Ring=[]
 for(const [u,v] of [[-1,-1],[1,-1],[1,1],[-1,1]])
  corners.push(pair(offset(offset(p,dir,u*halfLength),side,v*halfWidth)))
 return [corners]
}

/** Polygon path shared by minimap, floor and roof. Always fill and clip with evenodd. */
export function outlinePath(ctx:CanvasRenderingContext2D,shape:Shape,project:(x:number,y:number)=>number[]){
 ctx.beginPath()
 for(const ring of shape){
  for(let i=0;i<ring.length;i++){
   const [x,y]=project(...ring[i])
   if(i)ctx.lineTo(x,y)
   else ctx.moveTo(x,y)
  }
  ctx.closePath()
 }
}
