/** V8 police and V9 conservative general ownership. A narrow, actually open strip left after joinFacade removed a
 * redundant parallel interior wall, or directly adjacent open-purpose area, is part of that room, not a second hall. Max 1.05m (less than a real public passage), no actual interior wall may cross it.
 * Derive exact facade quads from the native polygon and actual final walls.
 * No collision edges are added/removed and never bridge a real partition. */
import {inRing,inShape,segmentDistance2,signedArea,type Ring} from '../worldgen/shape.ts'
import {corners,inBox,local} from './geometry.ts'
import type {Bounds} from '../worldgen/spatial.ts'
import type {XY} from '../worldgen/spatial.ts'
import type {Interior,Zone} from './model.ts'
const maxStrip=1.05,eps=.015,cross=(a:XY,b:XY)=>a.x*b.y-a.y*b.x,sub=(a:XY,b:XY)=>({x:a.x-b.x,y:a.y-b.y}),move=(p:XY,n:XY,t:number)=>({x:p.x+n.x*t,y:p.y+n.y*t})
export const zoneContains=(z:Zone,p:XY)=>z.regions?z.regions.some(b=>inBox(p,b)):inBox(p,z.bounds)||!!z.aprons?.some(r=>inRing(p,r))
/** Never let the general version consume another real room's physical
 * activity/approach, entrance or stair landing. V8 remains exact. */
function intersectsBox(r:Ring,b:Bounds){
 const cornersB=corners(b),points=r.map(v=>({x:v[0],y:v[1]}))
 if(points.some(p=>inBox(p,b))||cornersB.some(p=>inRing(p,r)))return true
 return points.some((p,i)=>cornersB.some((q,j)=>segmentDistance2(p,points[(i+1)%points.length],q,cornersB[(j+1)%cornersB.length])<1e-10))
}
export function facadeAprons(f:Interior,protectActivity=false){
 const roles=f.zones.slice(1),edges=f.outline.edges
 function hit(p:XY,n:XY){let best=maxStrip+1,index=-1
  for(const [i,e] of edges.entries()){const v=sub(e.b,e.a),den=cross(n,v);if(Math.abs(den)<1e-8)continue
   const d=sub(e.a,p),t=cross(d,v)/den,u=cross(d,n)/den
   if(t>=-eps&&t<=maxStrip&&u>=-eps&&u<=1+eps&&t<best){best=Math.max(0,t);index=i}}
  return index<0?undefined:{index,t:best,point:move(p,n,best)}
 }
 for(const z of roles){const b=z.bounds,rings:Ring[]=[]
  const otherActivity=protectActivity?f.fixtures.filter(v=>v.room!==z.id):[]
  const access=protectActivity?f.goals.filter(g=>g.type==='entry'||g.type==='landing').map(g=>g.local):[]
  if(protectActivity)access.push(local(f.frame,f.zones[0].centre))
  const sides=[{p:{x:b.left,y:b.bottom},u:{x:1,y:0},n:{x:0,y:-1},len:b.right-b.left},{p:{x:b.left,y:b.top},u:{x:1,y:0},n:{x:0,y:1},len:b.right-b.left},{p:{x:b.left,y:b.bottom},u:{x:0,y:1},n:{x:-1,y:0},len:b.top-b.bottom},{p:{x:b.right,y:b.bottom},u:{x:0,y:1},n:{x:1,y:0},len:b.top-b.bottom}]
  for(const side of sides){let run:{a:XY,b:XY,A:XY,B:XY,index:number}|undefined
   const finish=()=>{if(run){const r:Ring=[[run.a.x,run.a.y],[run.b.x,run.b.y],[run.B.x,run.B.y],[run.A.x,run.A.y]];if(Math.abs(signedArea(r))>.02)rings.push(signedArea(r)>0?r:r.reverse());run=undefined}}
   const count=Math.ceil(side.len/.25)
   for(let i=0;i<count;i++){
    const a=move(side.p,side.u,side.len*i/count+.002),b=move(side.p,side.u,side.len*(i+1)/count-.002),m={x:(a.x+b.x)/2,y:(a.y+b.y)/2},ha=hit(a,side.n),hb=hit(b,side.n),hm=hit(m,side.n)
    if(!ha||!hb||!hm||ha.index!==hm.index||hb.index!==hm.index||hm.t<.04||ha.t<.005||hb.t<.005){finish();continue}
    // Real final wall/window junction or another true room must never be
    // covered. Check both ends and middle of each quarter-metre slice,
    // not only its centre. Ignore the actual exterior jamb at the far end.
    const blocked=([a,m,b] as const).some((p,j)=>{const t=[ha.t,hm.t,hb.t][j],inner=move(p,side.n,-.045),outer=move(p,side.n,t*.85),q=move(p,side.n,t*.5);return !inShape(q,f.outline.shape)||roles.some(other=>other!==z&&zoneContains(other,q))||f.walls.some(w=>!w.facadeJamb&&segmentDistance2(inner,outer,w.local.a,w.local.b)<eps*eps)})
    if(blocked){finish();continue}
    if(protectActivity){
     const strip:Ring=[[a.x,a.y],[b.x,b.y],[hb.point.x,hb.point.y],[ha.point.x,ha.point.y]]
     if(access.some(q=>inRing(q,strip))||otherActivity.some(v=>intersectsBox(strip,v.bounds)||intersectsBox(strip,v.approach)||inRing(local(f.frame,v.stand),strip))){finish();continue}
    }
    if(run&&run.index===hm.index){run.b=b;run.B=hb.point}else{finish();run={a,b,A:ha.point,B:hb.point,index:hm.index}}
   }
   finish()
  }
  if(rings.length)z.aprons=rings
 }
}
