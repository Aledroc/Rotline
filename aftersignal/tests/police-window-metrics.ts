import {axis,leftNormal,offset,inShape,distance2,segmentDistance2} from '../worldgen/shape.ts'
import type {Plan,Piece} from '../worldgen/scene.ts'
import type {XY} from '../worldgen/spatial.ts'
import type {Interior} from '../interiors/model.ts'
import {local,world,mid} from '../interiors/geometry.ts'
import {zoneAt} from '../interiors/layout.ts'
import {interiorPath,pass} from '../interiors/navigation.ts'
function inward(f:Interior,e:Piece){const a=local(f.frame,e.a),b=local(f.frame,e.b),n=leftNormal(axis(a,b));return inShape(offset(mid({a,b}),n,.12),f.outline.shape)?n:{x:-n.x,y:-n.y}}
function classify(f:Interior,q:XY,n:XY){const first=[.12,.35,.65,.95,1.25,1.5].map(t=>({t,zone:zoneAt(f,world(f.frame,offset(q,n,t),f.level))})).find(v=>v.zone.kind!=='hall');return {kind:first?first.t===.12?'direct' as const:'near' as const:'hall' as const,first}}
const counts=()=>({direct:0,near:0,hall:0})
export function physicalWindowMetrics(plan:Plan,old:Interior,now:Interior){
 const prior=counts(),current=counts(),effective=counts(),skipped:{id:string,frac:number}[]=[],hallReachable:{id:string,frac:number,stand:XY}[]=[],nearBarriers:string[]=[]
 const actual=(f:Interior,p:XY)=>(f.facade??plan.walls).some(e=>e.kind==='window'&&distance2(p,e.a,e.b)<1e-8),original=plan.walls.filter(e=>e.kind==='window'),panes=(now.facade??plan.walls).filter(e=>e.kind==='window')
 for(const e of original)for(const frac of [.25,.5,.75]){const p={x:e.a.x+(e.b.x-e.a.x)*frac,y:e.a.y+(e.b.y-e.a.y)*frac};if(!actual(old,p)||!actual(now,p)){skipped.push({id:e.id,frac});continue}prior[classify(old,local(old.frame,p),inward(old,e)).kind]++;current[classify(now,local(now.frame,p),inward(now,e)).kind]++}
 const entry=now.goals.find(g=>g.type==='entry'||g.type==='landing')!
 for(const e of panes){const a=local(now.frame,e.a),b=local(now.frame,e.b),n=inward(now,e)
  for(const frac of [.25,.5,.75]){const q={x:a.x+(b.x-a.x)*frac,y:a.y+(b.y-a.y)*frac},v=classify(now,q,n);effective[v.kind]++
   if(v.kind==='direct'&&now.walls.some(w=>!w.facadeJamb&&segmentDistance2(offset(q,n,.025),offset(q,n,.12),w.local.a,w.local.b)<.008**2))nearBarriers.push(e.id)
   if(v.kind==='hall'){const stand=[.65,.85,1.05,1.25,1.45].map(t=>offset(q,n,t)).find(p=>pass(now,p,p)&&zoneAt(now,world(now.frame,p,now.level)).kind==='hall'&&interiorPath(now,world(now.frame,entry.local,now.level),world(now.frame,p,now.level)));if(stand)hallReachable.push({id:e.id,frac,stand})}
  }
 }
 return {originalCount:original.length,comparable:prior.direct+prior.near+prior.hall,old:prior,new:current,skipped,panes:panes.length,effective,hallReachable,nearBarriers}
}
