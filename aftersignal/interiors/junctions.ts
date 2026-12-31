import {axis,distance2,lerp,segmentDistance2} from '../worldgen/shape.ts'
import {between,distance,type XY} from '../worldgen/spatial.ts'
import type {Piece,Plan} from '../worldgen/scene.ts'
import {local,world} from './geometry.ts'
import type {Interior,Partition} from './model.ts'
const margin=.19,wallBand=.72,snapBand=.76,halfPier=.34,minPane=.63,eps=1e-5
const dot=(a:XY,b:XY)=>a.x*b.x+a.y*b.y
const cross=(a:XY,b:XY)=>a.x*b.y-a.y*b.x
const delta=(a:XY,b:XY)=>({x:a.x-b.x,y:a.y-b.y})
const overlap=(a:number,b:number,l:number,r:number)=>[Math.max(a,l),Math.min(b,r)] as const
function merged(ranges:Array<readonly[number,number]>){
 const result:number[][]=[]
 for(const [a,b] of ranges.sort((x,y)=>x[0]-y[0])){if(b-a<eps)continue;const last=result.at(-1);if(last&&a<=last[1]+eps)last[1]=Math.max(last[1],b);else result.push([a,b])}
 return result
}
function part(f:Interior,w:Partition,a:XY,b:XY,id=w.id):Partition{
 const la=local(f.frame,a),lb=local(f.frame,b);return {...w,id,a:world(f.frame,la,f.level),b:world(f.frame,lb,f.level),local:{a:la,b:lb},bounds:between(la,lb)}
}
/** Existing layout IDs and room bounds remain unchanged. Redundant near-parallel
 * backwalls are clipped against the authoritative facade; short end gaps close
 * on a solid junction. A window is reframed around the meeting wall, keeping
 * its original change ID. Real panes and opaque piers share one derived layout. */
export function joinFacade(plan:Plan,f:Interior){
 const walls:Partition[]=[]
 for(const w of f.walls){
  if(w.kind!=='inside'){walls.push(w);continue}
  const len=distance(w.a,w.b),u=axis(w.a,w.b),ranges:Array<readonly[number,number]>=[]
  for(const e of plan.walls){
   if(Math.abs(dot(u,axis(e.a,e.b)))<.996)continue
   // Rectangular room fitting can place an entire redundant back wall
   // 20–55 cm inside a slightly rotated real facade. A strip narrower than
   // a walkable passage is not a second room wall. Clip only the overlap
   // with the actual facade, even when the separation changes along it.
   const da=cross(delta(e.a,w.a),u),db=cross(delta(e.b,w.a),u),dd=db-da
   let lo=0,hi=1
   if(Math.abs(dd)<eps){if(Math.abs(da)>wallBand)continue}
   else{
    const x=(-wallBand-da)/dd,y=(wallBand-da)/dd
    lo=Math.max(0,Math.min(x,y));hi=Math.min(1,Math.max(x,y));if(hi<=lo)continue
   }
   const a=dot(delta(lerp(e.a,e.b,lo),w.a),u),b=dot(delta(lerp(e.a,e.b,hi),w.a),u)
   ranges.push(overlap(0,len,Math.min(a,b),Math.max(a,b)))
  }
  let at=0,n=0
  const add=(a:number,b:number)=>{if(b-a<.025)return;walls.push(part(f,w,lerp(w.a,w.b,a/len),lerp(w.a,w.b,b/len),n++?w.id+'/joint/'+n:w.id))}
  const cuts=merged(ranges);if(!cuts.length){walls.push(w);continue}
  for(const [a,b] of cuts){add(at,a);at=b}add(at,len)
 }
 // Join only endpoints genuinely approaching the facade (not parallel trim).
 for(let i=0;i<walls.length;i++){
  const w=walls[i];if(w.kind!=='inside')continue
  const snap=(p:XY,other:XY)=>{
   const dir=axis(other,p);let best=snapBand,at=p
   for(const e of plan.walls){if(e.kind==='door'||e.kind==='arch'||distance2(p,e.a,e.b)>snapBand**2)continue
    const side=axis(e.a,e.b),den=cross(dir,side);if(Math.abs(den)<.20)continue
    const t=cross(delta(e.a,p),side)/den;if(t< -snapBand||Math.abs(t)>best)continue
    const q={x:p.x+dir.x*t,y:p.y+dir.y*t}
    if(distance2(q,e.a,e.b)>eps**2)continue
    best=Math.abs(t);at=q
   }
   return at
  }
  const a=snap(w.a,w.b),b=snap(w.b,w.a);if(a!==w.a||b!==w.b)walls[i]=part(f,w,a,b)
 }
 // A short redundant stub can snap both endpoints to the same joint.
 // Do not leave a zero-length axis in the collision/camera/render mesh.
 for(let i=walls.length-1;i>=0;i--)if(walls[i].kind==='inside'&&distance(walls[i].a,walls[i].b)<.025)walls.splice(i,1)
 const effective:Piece[]=[],piers:Partition[]=[]
 for(const e of plan.walls){
  if(e.kind!=='window'){effective.push(e);continue}
  const len=distance(e.a,e.b),u=axis(e.a,e.b),ranges:Array<readonly[number,number]>=[]
  for(const w of walls){
   if(w.kind!=='inside'||segmentDistance2(w.a,w.b,e.a,e.b)>margin**2)continue
   for(const p of [w.a,w.b])if(distance2(p,e.a,e.b)<=margin**2){const a=dot(delta(p,e.a),u),wide=halfPier/Math.max(.20,Math.abs(cross(axis(w.a,w.b),u)));ranges.push(overlap(0,len,a-wide,a+wide))}
  }
  const cuts=merged(ranges);if(!cuts.length){effective.push(e);continue}
  // A perpendicular partition near the centre of a 1.52 m opening
  // needs a 40 cm post. Keep two real panes when both clear 45 cm.
  // Leave oblique, edge and compound junctions on the wider support.
  let minimum=minPane
  if(cuts.length===1){
   const [a,b]=cuts[0],mid=(a+b)/2
   if(Math.abs(b-a-2*halfPier)<eps&&Math.min(mid,len-mid)>=.65){
    cuts[0]=[mid-.20,mid+.20]
    minimum=.45
   }
  }
  // Eliminate sub-window slivers rather than imply an impossible climb opening.
  if(cuts[0][0]<minimum)cuts[0][0]=0;if(len-cuts.at(-1)![1]<minimum)cuts.at(-1)![1]=len
  for(let i=1;i<cuts.length;i++)if(cuts[i][0]-cuts[i-1][1]<minPane){cuts[i-1][1]=cuts[i][1];cuts.splice(i--,1)}
  let at=0,n=0
  const pane=(a:number,b:number)=>{if(b-a>eps)effective.push({...e,a:lerp(e.a,e.b,a/len),b:lerp(e.a,e.b,b/len)})}
  for(const [a,b] of cuts){pane(at,a);const id=e.id+'/pier/'+n++,pa=lerp(e.a,e.b,a/len),pb=lerp(e.a,e.b,b/len);effective.push({...e,id,kind:'wall',a:pa,b:pb});const la=local(f.frame,pa),lb=local(f.frame,pb);piers.push({id,owner:f.id,room:f.zones[0].id,level:f.level,a:pa,b:pb,local:{a:la,b:lb},bounds:between(la,lb),kind:'inside',interior:true,facadeJamb:true});at=b}pane(at,len)
 }
 f.walls=[...walls,...piers];if(piers.length)f.facade=effective
}
