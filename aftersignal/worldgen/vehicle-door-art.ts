import {doorOpenedNormal,roadDoorGap,roadDoors,roadDoorTransform,type RoadDoor} from './road-door-geometry.ts'
import type {RoadVehicleKind} from './road-prototypes.ts'
// Same native metre-scale facets as the existing vehicle renderer. The
// closed branch never cuts or transforms a facet; only actual open leaves.
type V=[number,number,number]
type XZ=[number,number]
export type RoadFacet={pts:V[],normal:V,color:string,edge:string,weight:number,group:number,closed:boolean,doorLeaf?:number}
const eps=1e-8,delta=(a:XZ,b:XZ,p:V)=>(b[0]-a[0])*(p[2]-a[1])-(b[1]-a[1])*(p[0]-a[0])
const lerp=(a:V,b:V,t:number):V=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t]
const area=(p:readonly V[])=>Math.abs(p.reduce((sum,a,i)=>{const b=p[(i+1)%p.length];return sum+a[0]*b[2]-a[2]*b[0]},0))*.5
function half(poly:readonly V[],a:XZ,b:XZ,sign:number){
 const points:V[]=[];for(let i=0;i<poly.length;i++){
  const p=poly[i],q=poly[(i+1)%poly.length],d=sign*delta(a,b,p),e=sign*delta(a,b,q),inside=d>=-eps,after=e>=-eps
  if(inside)points.push(p)
  if(inside!==after&&Math.abs(d-e)>eps)points.push(lerp(p,q,d/(d-e)))
 }
 return points
}
/** Subtract actual convex lower/upper aperture, retaining all original
 * pieces outside and moving precisely the cut skin, pane and seam facets. */
function partition(f:RoadFacet,mask:readonly XZ[]):{out:RoadFacet[],door:RoadFacet[]}{
 if(f.closed){let points=f.pts;const out:RoadFacet[]=[]
  for(let i=0;i<mask.length;i++){
   if(points.length<3)break
   const a=mask[i],b=mask[(i+1)%mask.length],away=half(points,a,b,-1);if(away.length>=3&&area(away)>eps)out.push({...f,pts:away})
   points=half(points,a,b,1)
  }
  if(points.length<3||area(points)<=eps)return {out:[f],door:[]}
  return {out,door:[{...f,pts:points}]}
 }
 const out:RoadFacet[]=[],door:RoadFacet[]=[]
 for(let j=1;j<f.pts.length;j++){
  const p=f.pts[j-1],q=f.pts[j];let from=0,to=1
  for(let i=0;i<mask.length;i++){
   const a=mask[i],b=mask[(i+1)%mask.length],d=delta(a,b,p),e=delta(a,b,q),s=e-d
   if(Math.abs(s)<eps){if(d<-eps){from=2;break}continue}
   const t=-d/s;if(s>0)from=Math.max(from,t);else to=Math.min(to,t)
  }
  if(to-from<=eps){out.push({...f,pts:[p,q]});continue}
  const lo=lerp(p,q,from),hi=lerp(p,q,to)
  if(from>eps)out.push({...f,pts:[p,lo]});if(to<1-eps)out.push({...f,pts:[hi,q]});door.push({...f,pts:[lo,hi]})
 }
 return door.length?{out,door}:{out:[f],door:[]}
}
const dark=(color:string)=>/^#[0-9a-f]{6}$/i.test(color)?'#'+[1,3,5].map(i=>Math.round(parseInt(color.slice(i,i+2),16)*.76).toString(16).padStart(2,'0')).join(''):color
function moved(kind:RoadVehicleKind,d:RoadDoor,f:RoadFacet):RoadFacet[]{
 const normal=doorOpenedNormal(d,f.normal),pts=f.pts.map(p=>roadDoorTransform(kind,d,p)),base={...f,pts,normal,doorLeaf:d.side}
 return [base,{...base,normal:normal.map(n=>-n) as V,color:dark(f.color),edge:dark(f.edge)}]
}
/** Actual side skin only, after wheels and before unrelated bed/fascia
 * facets. The inner cabin uses the clipped original base shapes, not a
 * generic black rectangle over the adjacent wheels or other glass. */
export function openNativeSideDoors(M:RoadFacet[],begin:number,kind:RoadVehicleKind,side:number,active:readonly number[]|undefined){
 if(!active?.length)return
 const doors=roadDoors(kind).filter(d=>d.side===side&&active.includes(d.slot));if(!doors.length)return
 let source=M.splice(begin),inside:RoadFacet[]=[],leaves:RoadFacet[]=[]
 for(const d of doors){
  const masks=roadDoorGap(kind,d),next:RoadFacet[]=[]
  for(const f of source){
   const lower=partition(f,masks.lower),outside:RoadFacet[]=[],cut=[...lower.door]
   for(const g of lower.out){const upper=partition(g,masks.upper);outside.push(...upper.out);cut.push(...upper.door)}
   next.push(...outside)
   for(const leaf of cut){
    // Real dark recess from the very same clipped base skin/floor and roof
    // contours. Trim/windows/shards are moved, not copied into the hole.
    if(leaf.closed&&leaf.group===1&&leaf.color)inside.push({...leaf,pts:leaf.pts.map(([x,y,z])=>[x,y-side*.115,z] as V),color:'#293733',edge:'#53615a',weight:.028,group:1.15})
    leaves.push(...moved(kind,d,leaf))
   }
  }
  source=next
 }
 M.push(...source,...inside,...leaves)
}
export function nativeDoorExtent(facets:readonly RoadFacet[],width:number,height:number){
 let max=width,z=height;for(const f of facets)for(const p of f.pts){max=Math.max(max,Math.SQRT2*Math.hypot(p[0],p[1]));z=Math.max(z,p[2])}return {radius:max,visualH:z}
}
