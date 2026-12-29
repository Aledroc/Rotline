import {byId,distance,around,stream,SpatialIndex,clamp,type XY} from './spatial.ts'
import {axis,leftNormal,offset,lerp,inShape,clearance,distance2,nearest,edges,segmentDistance2,snapped} from './shape.ts'
import {roadBox} from './roads.ts'
import {sharedWalls,type Wall,type Solid} from './solids.ts'
import type {Layer,Entrance} from './osm.ts'
import type {FunctionPlan} from './roles.ts'
import type {Piece,Plan} from './scene.ts'

type Opening={wall:Wall,normal:XY,width:number,at:number,point:XY,score:number}

function pointInside(s:Solid,wall:Wall){
 const mid=lerp(wall.a,wall.b,.5),normal=leftNormal(axis(wall.a,wall.b))
 return inShape(offset(mid,normal,.02),s.shape)?normal:{x:-normal.x,y:-normal.y}
}
export function lineOfApproach(s:Solid,point:XY,normal:XY,max=4.8){
 let best=0
 for(let d=.55;d<=max+.01;d+=.25){
  const q=offset(point,normal,d)
  if(clearance(q,s.shape)<.5)break
  best=d
 }
 return best
}
function makePieces(s:Solid,wall:Wall,opening?:Opening){
 const parts:Piece[]=[]
 const len=distance(wall.a,wall.b)
 const side=axis(wall.a,wall.b)
 const at=(d:number)=>d===0?wall.a:d===len?wall.b:offset(wall.a,side,d)
 const add=(start:number,end:number,kind:Piece['kind'],normal?:XY)=>{
  if(end-start<.001)return
  const piece:Piece={id:s.id+':'+wall.id+':'+parts.length,owner:s.id,a:at(start),b:at(end),kind,level:s.level}
  if(normal)piece.normal=normal
  if(wall.court)piece.court=true
  if(wall.owners.length>1)piece.shared=true
  parts.push(piece)
 }
 const facade=(from:number,to:number)=>{
  if(wall.owners.length>1||to-from<3.6){add(from,to,'wall');return}
  const n=Math.max(1,Math.floor((to-from)/4.2))
  const span=(to-from)/n
  for(let i=0;i<n;i++){
   const k=from+i*span
   add(k,k+span/2-.76,'wall')
   add(k+span/2-.76,k+span/2+.76,'window')
   add(k+span/2+.76,i===n-1?to:k+span,'wall')
  }
 }
 if(!opening)facade(0,len)
 else{
  const a=opening.at-opening.width/2,b=opening.at+opening.width/2
  facade(0,a)
  add(a,b,wall.court?'arch':'door',opening.normal)
  facade(b,len)
 }
 return parts
}
export function buildPerimeters(solids:Solid[],layer:Pick<Layer,'roads'|'masks'|'entrances'>,roles:FunctionPlan,seed:string){
 const shells=new SpatialIndex(solids,32)
 const water=new SpatialIndex(layer.masks.filter(m=>m.kind==='water'),64)
 const roads=new SpatialIndex(layer.roads.filter(r=>r.foot&&r.level===0).map(r=>({...r,bounds:roadBox(r)})),32)
 const entrances=new SpatialIndex(layer.entrances.map(p=>({...p,bounds:around(p,.4)})),32)
 const runByOwner=new Map<string,Wall[]>()
 for(const wall of sharedWalls(solids)){
  const owner=wall.owners[0]
  if(!runByOwner.has(owner))runByOwner.set(owner,[])
  runByOwner.get(owner)!.push(wall)
 }
 const plans:Plan[]=[]
 for(const s of [...solids].sort(byId)){
  const lines=runByOwner.get(s.id)??[]
  const mapped=entrances.query(s.bounds).filter(q=>q.level===s.level)
  const uses=roles.uses[s.id]??[]
  const candidates:Opening[]=[]
  if(s.usable&&s.level===0){
   const outline=edges(s.shape)
   // Reserve an uninterrupted landing on both sides. A corner or a party wall is not an entrance.
   for(const w of lines){
    const len=distance(w.a,w.b)
    if(len<1.6||w.owners.length!==1)continue
    const normal=pointInside(s,w)
    const width=len>=2.2?1.2:.9
    const tagged=mapped.filter(e=>distance2(e,w.a,w.b)<.3**2)
    const positions=[...tagged.map(e=>({at:clamp(distance(w.a,nearest(e,w)),width/2+.28,len-width/2-.28),tag:e as Entrance|undefined})),
     ...[.5,...(len>6?[.28,.72]:[])].map(t=>({at:len*t,tag:undefined as Entrance|undefined}))]
    for(const {at,tag} of positions){
     const point=lerp(w.a,w.b,at/len),outside=offset(point,normal,-1.7)
     if(inShape(outside,s.shape)||clearance(offset(point,normal,.85),s.shape)<.54)continue
     if(outline.some(e=>distance2(point,e.a,e.b)>.0001&&segmentDistance2(outside,point,e.a,e.b)<.55**2))continue
     if(shells.query(around(point,2.4)).some(other=>other.level===s.level&&other!==s&&
      (inShape(outside,other.shape)||edges(other.shape).some(e=>segmentDistance2(point,outside,e.a,e.b)<.55**2))))continue
     if(water.query(around(point,2.4)).some(m=>inShape(outside,m.shape)))continue
     const depth=lineOfApproach(s,point,normal)
     if(depth<1.5)continue
     const path=roads.query(around(outside,32)).reduce((closest,r)=>Math.min(closest,Math.sqrt(distance2(outside,r.a,r.b))-r.width/2),40)
     const score=(tag?tag.access==='main'?1000:500:0)+depth*4-path+Math.min(len,8)-Math.abs(at-len/2)*.2
     candidates.push({wall:w,normal,point,width,at,score})
    }
   }
  }
  candidates.sort((a,b)=>b.score-a.score||byId(a.wall,b.wall)||a.at-b.at)
  const front=candidates.find(o=>!o.wall.court)
  const openings=new Map<Wall,Opening>()
  if(front)openings.set(front.wall,front)
  // One courtyard portal per ring. Identify the ring from the actual boundary.
  for(const ring of s.shape.slice(1)){
   const boundary=edges([ring])
   const gate=candidates.find(o=>o.wall.court&&boundary.some(e=>distance2(o.point,e.a,e.b)<1e-8))
   if(gate)openings.set(gate.wall,gate)
  }
  if(front&&(s.area>=260||mapped.length>1&&s.id.startsWith('game/')||uses.length>1||uses.some(u=>u.kind==='hospital'))){
   const rear=candidates.find(o=>!o.wall.court&&o.wall!==front.wall&&distance(o.point,front.point)>5)
   if(rear)openings.set(rear.wall,rear)
  }
  const walls:Piece[]=[]
  let entry:string|undefined
  for(const w of lines){
   const pieces=makePieces(s,w,openings.get(w))
   pieces.forEach((piece,i)=>{piece.id=s.id+'~'+(walls.length+i)})
   if(w===front?.wall)entry=pieces.find(p=>p.kind==='door')?.id
   walls.push(...pieces)
  }
  if(uses.length>1){
   const doors=walls.filter(w=>w.kind==='door')
   const unclaimed=new Set(doors)
   const tenants=uses.slice().sort((a,b)=>Number(!!b.entrance)-Number(!!a.entrance))
   for(const tenant of tenants){
    const ref=mapped.find(p=>p.id===tenant.entrance)
    const preferred=unclaimed.size?[...unclaimed]:doors.slice()
    const door=ref?preferred.sort((a,b)=>distance2(ref,a.a,a.b)-distance2(ref,b.a,b.b))[0]:
     preferred.find(w=>w.id===entry)??preferred[0]
    if(door){
     tenant.frontage=door.id
     unclaimed.delete(door)
    }
   }
  }
  const u=stream(seed,'history',s.building)()
  const plan:Plan={...s,walls,uses,entry,colour:Math.floor(6*stream(seed,'facade',s.building)()),
   synthetic:s.id.startsWith('game/'),history:u<.45?'normal':u<.7?'evacuation':u<.9?'looted':u<.97?'headquarters':'accident'}
  if(front){
   plan.access=snapped(offset(front.point,front.normal,Math.min(4.5,lineOfApproach(s,front.point,front.normal)-.2)))
   plan.approach=snapped(offset(front.point,front.normal,-1.5))
  }
  plans.push(plan)
 }
 return plans
}
