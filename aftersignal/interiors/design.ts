import type {Plan} from '../worldgen/scene.ts'
import {byId,distance,between,touches,grow,type Bounds,type XY} from '../worldgen/spatial.ts'
import {offset} from '../worldgen/shape.ts'
import {chooseProgram} from './presets.ts'
import {openProgram} from './open-program.ts'
import {LEGACY_INTERIOR_VERSION,openInteriorVersion} from './model.ts'
import {axes,box,boxHit,centre,depth,directions,enclosed,grid,local,mid,perimeter,rectangle,shelf,width,unproject} from './geometry.ts'
import type {Binding,Design,Shaft,SiteContext} from './model.ts'

function ingress(d:Design){
 const {plan:p,frame}=d
 for(const e of p.walls)if((e.kind==='door'||e.kind==='arch')&&e.normal){
  const a=local(frame,mid(e)),b=local(frame,offset(mid(e),e.normal,1.4))
  d.reserved.push({a,b,r:Math.max(.68,distance(e.a,e.b)*.6)})
  if(e.id===p.entry&&p.access)d.reserved.push({a,b:local(frame,p.access),r:.56})
 }
 if(d.points.main){
  for(const key of ['bed','case'] as Binding[])if(d.points[key]&&!d.reference)
   d.reserved.push({a:d.points.main,b:d.points[key]!,r:.56})
  for(const p of d.spawn)d.reserved.push({a:p,b:d.points.main,r:.47})
  for(const p of d.spawn)for(const q of d.spawn)if(p!==q)d.reserved.push({a:p,b:q,r:.42})
 }
}
export function reserved(d:Design,b:Bounds,pad=0){
 return d.reserved.some(s=>boxHit(s.a,s.b,between(s.a,s.b),b,s.r+pad))
}
function fits(d:Design,b:Bounds,front:XY){
 const {approach}=shelf(b,front)
 return enclosed(d.outline,b,.11)&&enclosed(d.outline,approach,.12)&&!reserved(d,b,.05)&&
  !d.shafts.some(s=>touches(grow(s.bounds,.25),b)||touches(shelf(s.bounds,s.front).approach,b,.1))
}
function findShaft(a:Design,b:Design){
 const first=a.outline.bounds,last=b.outline.bounds
 const common=box(Math.max(first.left,last.left),Math.max(first.bottom,last.bottom),
  Math.min(first.right,last.right),Math.min(first.top,last.top))
 const center=centre(common)
 const valid=(bounds:Bounds,front:XY)=>fits(a,bounds,front)&&fits(b,bounds,front)
 const candidates:XY[]=[]
 // Search from the facade inwards. Reserve a straight stair, then try a compact return.
 for(const t of [.125,.875,.25,.75,.5])for(const u of [.14,.86,.27,.73,.5])
  candidates.push({x:first.left+t*width(first),y:first.bottom+u*depth(first)})
 candidates.push(local(a.frame,a.plan.anchor),local(b.frame,b.plan.anchor))
 const preferred={x:center.x,y:a.points.main?.y??center.y}
 for(const [w,h] of [[1.5,2.5],[1.25,1.75]]){
  if(Math.min(width(common),depth(common))<w+.2)continue
  const tryAt=(q:XY)=>{
   const p={x:grid(q.x),y:grid(q.y)}
   const sides=directions.slice().sort((x,y)=>
    (y.x-x.x)*(preferred.x-p.x)+(y.y-x.y)*(preferred.y-p.y))
   for(const front of sides){
    const bounds=rectangle(p,front.x?h:w,front.x?w:h)
    if(valid(bounds,front))return {bounds,front}
   }
  }
  for(const c of candidates){const valid=tryAt(c);if(valid)return valid}
  let n=0
  for(let y=common.bottom+1;y<common.top&&n<4000;y+=.75){
   for(let x=common.left+1;x<common.right&&n<4000;x+=.75,n++){
    const valid=tryAt({x,y});if(valid)return valid
   }
  }
 }
}
export function designsFor(plans:Plan[],ctx:SiteContext){
 const sorted=[...plans].sort((a,b)=>a.level-b.level||byId(a,b))
 const base=sorted.find(p=>p.entry)??sorted[0]
 if(!base)return []
 const version=ctx.training?LEGACY_INTERIOR_VERSION:ctx.interiorVersion??LEGACY_INTERIOR_VERSION
 const programFor=(plan:Plan)=>{
  const assignment=ctx.roles?.get(plan.id),uses=plan.uses.slice()
  if(assignment)uses.sort((a,b)=>Number(b.kind===assignment)-Number(a.kind===assignment))
  return chooseProgram({...plan,uses},ctx.seed)
 }
 let frame=axes(base)
 // v2 rear service bands are perpendicular to the real entrance normal.
 // Rotate the common building frame once, not individual stair landings.
 if(openInteriorVersion(version)&&openProgram(programFor(base))){
  const turned={origin:frame.origin,right:{x:-frame.up.x,y:-frame.up.y},up:frame.right}
  const bounds=perimeter(turned,base).bounds
  frame={...turned,origin:unproject(turned,{x:bounds.left,y:bounds.bottom})}
 }
 const designs=sorted.map(plan=>{
  const outline=perimeter(frame,plan)
  const program=programFor(plan)
  const points:Design['points']={}
  if(plan.access)points.main=local(frame,plan.access)
  if(ctx.home===plan.id&&ctx.cot)points.bed=local(frame,ctx.cot)
  if(ctx.clinic===plan.id&&ctx.case)points.case=local(frame,ctx.case)
  const reference=!!ctx.training&&base.id===ctx.clinic
  if(reference&&plan.level===0){
   delete points.main
   points.service={x:30,y:4}
   points.case={x:31,y:15}
  }
  const spawn=ctx.home===plan.id?(ctx.spawn??[]).map(p=>local(frame,p)):[]
  const d:Design={plan,outline,frame,program,shafts:[],reserved:[],reference,points,spawn,seed:ctx.seed,interiorVersion:version}
  ingress(d)
  return d
 })
 const ground=designs.filter(d=>d.plan.entry&&d.plan.level===0)
 const reached=new Set(ground)
 for(const d of designs.filter(d=>d.plan.level>0&&d.plan.usable)){
  const prev=designs.filter(b=>reached.has(b)&&b.plan.level===d.plan.level-1&&touches(b.plan.bounds,d.plan.bounds))
  for(const lower of prev){
   if(lower.reference&&d.reference){
    for(const x of [2,34]){
     const shaft=lower.shafts.find(s=>centre(s.bounds).x===x)??{
      id:base.id+'/stairs-'+x,bounds:rectangle({x,y:2.5},1.5,2.5),front:{x:0,y:1},floors:[lower.plan.id]}
     if(!lower.shafts.includes(shaft))lower.shafts.push(shaft)
     shaft.floors.push(d.plan.id);d.shafts.push(shaft)
    }
   }else{
    const shared=lower.shafts.find(s=>s.floors.at(-1)===lower.plan.id&&fits(d,s.bounds,s.front))
    if(shared){shared.floors.push(d.plan.id);d.shafts.push(shared)}
    else{
     const rect=findShaft(lower,d)
     if(!rect)continue
     const shaft:Shaft={...rect,id:d.plan.id+'/stairs',floors:[lower.plan.id,d.plan.id]}
     lower.shafts.push(shaft);d.shafts.push(shaft)
    }
   }
   reached.add(d)
   break
  }
 }
 return designs
}
