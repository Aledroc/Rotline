import clip from 'polygon-clipping'
import earcut from 'earcut'
import {SpatialIndex,byId,cm,cellId,cells,touches,type Bounds,type XY} from './spatial.ts'
import {clearance,edges,shapeBounds,surface,signedArea,xy,turn,snapped,inShape,intersects,type Ring,type Shape,type Pair} from './shape.ts'

export type FloorSource='tag'|'height'|'default'|'mixed'
export type Feature={
 id:string,polygons:Shape[],priority:number,level:number,end:number,
 kind:string,parent?:string,part?:boolean,sourceRefs?:string[],floorSource?:FloorSource
}
export type Solid={
 id:string,building:string,sourceRefs:string[],level:number,shape:Shape,bounds:Bounds,area:number,
 kind:string,anchor:XY,ownerCell:string,cells:string[],usable:boolean,floorSource?:FloorSource
}
export type Diagnostic={id:string,cause:string,by?:string,conflict?:Shape[],area?:number}
const epsilon=1e-7
const pointOrder=(a:Pair,b:Pair)=>a[0]-b[0]||a[1]-b[1]
const shapeOrder=(a:Shape,b:Shape)=>pointOrder(a[0][0],b[0][0])||surface(b)-surface(a)

/** Rotate every ring to a canonical start. Preserve holes and winding after clipping. */
function clean(raw:Ring,hole:boolean){
 const ring:Ring=[]
 for(const [x,y] of raw){
  if(!Number.isFinite(x+y)||Math.abs(x)>1e6||Math.abs(y)>1e6)throw RangeError('Координата вне локального района')
  const q:Pair=[cm(x),cm(y)]
  if(!ring.length||pointOrder(q,ring.at(-1)!))ring.push(q)
 }
 if(ring.length>1&&!pointOrder(ring[0],ring.at(-1)!))ring.pop()
 if(ring.length<3)return []
 if((signedArea(ring)<0)!==hole)ring.reverse()
 let j=0
 for(let i=1;i<ring.length;i++)if(pointOrder(ring[i],ring[j])<0)j=i
 return [...ring.slice(j),...ring.slice(0,j)]
}
function normalize(shapes:Shape[]){
 const result:Shape[]=[]
 for(const shape of shapes){
  const [outside,...inside]=shape.map((r,i)=>clean(r,i!==0))
  if(!outside?.length||signedArea(outside)<epsilon)continue
  const p=[outside,...inside.filter(r=>r.length&&signedArea(r)<-epsilon).sort((a,b)=>pointOrder(a[0],b[0]))]
  if(surface(p)>epsilon)result.push(p)
 }
 return result.sort(shapeOrder)
}
export function triangles(p:Shape){
 const vertices=p.flat()
 const holes:number[]=[]
 let n=p[0].length
 for(const ring of p.slice(1)){holes.push(n);n+=ring.length}
 const order=earcut(vertices.flat(),holes,2)
 let area=0
 const result:[XY,XY,XY][]=[]
 for(let i=0;i<order.length;i+=3){
  const [a,b,c]=[0,1,2].map(j=>xy(vertices[order[i+j]]))
  area+=Math.abs(turn(a,b,c))*.5
  result.push([a,b,c])
 }
 if(!result.length||Math.abs(area-surface(p))>1e-5)throw Error('Площадь триангуляции не совпадает с полом')
 return result
}
function simple(r:Ring){
 const list=edges([r])
 for(let i=0;i<list.length;i++)for(let j=i+2;j<list.length;j++){
  if(i===0&&j===list.length-1)continue
  const a=list[i],b=list[j]
  if(intersects(a.a,a.b,b.a,b.b))return false
 }
 return true
}
export function repair(raw:Shape[]){
 const input:Shape[]=[]
 for(const shape of raw){
  const rings=shape.map((r,i)=>clean(r,i!==0))
  if(rings.some(r=>r.length<3))throw Error('Вырожденное кольцо')
  if(rings.length&&rings.every(simple)&&rings.every((r,i)=>!i||inShape(xy(r[0]),[rings[0]])))input.push(rings)
  else if(rings.length)input.push(...clip.difference([rings[0]],...rings.slice(1).map(r=>[r])))
 }
 if(!input.length)throw Error('Пустой контур')
 const shapes=normalize(clip.union(input))
 if(!shapes.length)throw Error('Нет пригодной площади')
 for(const p of shapes){
  if(!p.every(simple))throw Error('Самопересечение после округления')
  triangles(p)
 }
 return shapes
}
export function overlap(a:Shape,b:Shape){
 return clip.intersection(a,b).reduce((sum,p)=>sum+surface(p),0)
}

/** Search from triangle incentres, then refine the best point in local metres. */
export function interior(p:Shape){
 const box=shapeBounds(p)
 let best={x:0,y:0},space=-1
 function tryAt(q:XY){
  q=snapped(q)
  const d=clearance(q,p)
  if(d>space){space=d;best=q}
 }
 tryAt({x:(box.left+box.right)/2,y:(box.bottom+box.top)/2})
 for(const [a,b,c] of triangles(p)){
  const u=Math.hypot(b.x-c.x,b.y-c.y),v=Math.hypot(a.x-c.x,a.y-c.y),w=Math.hypot(b.x-a.x,b.y-a.y)
  tryAt({x:(u*a.x+v*b.x+w*c.x)/(u+v+w),y:(u*a.y+v*b.y+w*c.y)/(u+v+w)})
 }
 for(let step=Math.max(box.right-box.left,box.top-box.bottom)/4;step>.04;step/=2){
  const q=best
  for(const x of [-step,0,step])for(const y of [-step,0,step])if(x||y)tryAt({x:q.x+x,y:q.y+y})
 }
 if(space<=0)throw Error('Нет внутренней точки')
 return {point:best,space}
}

export function asSolid(id:string,building:string,shape:Shape,level:number,kind:string,sourceRefs=[building]):Solid{
 const {point:anchor,space}=interior(shape)
 const bounds=shapeBounds(shape),area=surface(shape)
 return {id,building,sourceRefs,level,kind,shape,anchor,bounds,area,ownerCell:cellId(anchor),cells:cells(bounds),
  usable:space>=1.15&&area>=9}
}

type Prepared=Feature & {shape:Shape,bounds:Bounds,component:number}
/** A mapped building:part is a vertical section, never a second tenant of
 * the same floor. Union active sections before resolving independent owners. */
function stackSections(group:Prepared[],diagnostics:Diagnostic[]){
 const families=Map.groupBy(group,f=>f.parent||f.id)
 const items:Prepared[]=[]
 for(const [id,family] of families){
  if(!family.some(f=>f.parent)){items.push(...family);continue}
  const shell=family.find(f=>f.id===id)??family[0]
  const levels=[...new Set(family.flatMap(f=>[f.level,f.end]))].sort((a,b)=>a-b)
  for(let j=1;j<levels.length;j++){
   const level=levels[j-1],end=levels[j]
   const active=family.filter(f=>f.level<=level&&f.end>=end)
   if(!active.length)continue
   const refs=[...new Set(active.flatMap(f=>[f.id,...(f.sourceRefs??[])]))].sort()
   try{
    const shapes=repair(active.map(f=>f.shape))
    for(const [component,shape] of shapes.entries())items.push({...shell,id,level,end,component,
     kind:shell.kind==='unknown'?active.find(f=>f.kind!=='unknown')?.kind??shell.kind:shell.kind,
     shape,bounds:shapeBounds(shape),sourceRefs:refs,floorSource:active.every(f=>f.floorSource===active[0].floorSource)?active[0].floorSource:'mixed'})
   }catch(error){
    diagnostics.push({id,cause:'Не удалось объединить секции, применено вычитание. '+String(error)})
    for(const f of active)items.push({...f,level,end})
   }
  }
 }
 return items
}
function components(items:Prepared[]){
 const index=new SpatialIndex<Prepared>([],64)
 const parent=new Map<Prepared,Prepared>()
 function root(x:Prepared):Prepared{
  while(parent.get(x)!==x){parent.set(x,parent.get(parent.get(x)!)!);x=parent.get(x)!}
  return x
 }
 for(const item of items){
  parent.set(item,item)
  for(const prev of index.query(item.bounds)){
   if(prev.end>item.level&&item.end>prev.level)parent.set(root(item),root(prev))
  }
  index.add(item)
 }
 const groups=new Map<Prepared,Prepared[]>()
 for(const v of items){
  const key=root(v)
  if(!groups.has(key))groups.set(key,[])
  groups.get(key)!.push(v)
 }
 return groups.values()
}

export function resolveSolids(features:Feature[]){
 const diagnostics:Diagnostic[]=[],solids:Solid[]=[],input:Prepared[]=[]
 const ids=new Set<string>()
 for(const f of [...features].sort(byId)){
  if(!f.id||ids.has(f.id))throw Error('Повторный корпус '+f.id)
  ids.add(f.id)
  if(!Number.isSafeInteger(f.level)||!Number.isSafeInteger(f.end)||f.end<=f.level||
   f.end-f.level>256||!Number.isFinite(f.priority)){
   diagnostics.push({id:f.id,cause:'Некорректная высота'});continue
  }
  try{
   const shapes=repair(f.polygons)
   shapes.forEach((shape,component)=>input.push({...f,shape,bounds:shapeBounds(shape),component}))
  }catch(error){diagnostics.push({id:f.id,cause:String(error)})}
 }
 const priority=(a:Prepared,b:Prepared)=>Number(!!b.part)-Number(!!a.part)||b.priority-a.priority||byId(a,b)||a.component-b.component
 for(const related of components(input)){
  const group=stackSections(related,diagnostics).sort(priority)
  const floors=new Map<number,SpatialIndex<Solid>>()
  for(const f of group){
   const building=f.parent||f.id
   for(let level=f.level;level<f.end;level++){
    const id=f.id+'@'+level+'/'+f.component
    const index=floors.get(level)??new SpatialIndex<Solid>([],32)
    floors.set(level,index)
    const neighbors=index.query(f.bounds).sort(byId)
    let pieces=[f.shape]
    try{
     for(const other of neighbors){
      if(!pieces.length)break
      const common=clip.intersection(pieces,other.shape)
      const area=common.reduce((n,s)=>n+surface(s),0)
      if(area<epsilon)continue
      const iou=area/(surface(f.shape)+other.area-area)
      if(iou>.92&&other.kind===f.kind&&other.building!==building){
       other.sourceRefs=[...new Set([...other.sourceRefs,...(f.sourceRefs??[f.id]),f.id])].sort()
       diagnostics.push({id,cause:'Дубль',by:other.id,area})
       pieces=[];break
      }
      diagnostics.push({id,cause:building===other.building?'Часть корпуса':'Вычтено пересечение',by:other.id,conflict:common,area})
      pieces=normalize(clip.difference(pieces,other.shape))
     }
     for(const [i,piece] of pieces.entries()){
      // Snapping a diagonal cut can reintroduce a sub-centimetre sliver. Reject, never publish an overlap.
      const collision=neighbors.find(s=>touches(shapeBounds(piece),s.bounds)&&overlap(piece,s.shape)>epsilon)
      if(collision){diagnostics.push({id,cause:'Конфликт после округления',by:collision.id});continue}
      const refs=[...new Set([building,f.id,...(f.sourceRefs??[])])].sort()
      const s=asSolid(id+'/'+i,building,piece,level,f.kind,refs)
      if(f.floorSource)s.floorSource=f.floorSource
      if(!s.usable)diagnostics.push({id:s.id,cause:'Нежилая пристройка',area:s.area})
      index.add(s);solids.push(s)
     }
    }catch(error){diagnostics.push({id,cause:String(error)})}
   }
  }
 }
 return {solids:solids.sort(byId),diagnostics:diagnostics.sort(byId)}
}

/** Split collinear runs at every endpoint before assigning the two owners. */
export type Wall={id:string,a:XY,b:XY,owners:string[],court:boolean,level:number}
function gcd(a:number,b:number):number{return b?gcd(b,a%b):a}
export function sharedWalls(solids:Solid[]){
 type Run={a:XY,b:XY,owner:string,hole:number,level:number}
 const groups=new Map<string,Run[]>()
 for(const s of solids)for(const e of edges(s.shape)){
  const [a,b]=e.a.x<e.b.x||e.a.x===e.b.x&&e.a.y<e.b.y?[e.a,e.b]:[e.b,e.a]
  let dx=Math.round(100*(b.x-a.x)),dy=Math.round(100*(b.y-a.y))
  const g=gcd(Math.abs(dx),Math.abs(dy))
  if(!g)continue
  dx/=g;dy/=g
  const k=[s.level,dx,dy,dx*Math.round(a.y*100)-dy*Math.round(a.x*100)].join(':')
  if(!groups.has(k))groups.set(k,[])
  groups.get(k)!.push({a,b,owner:s.id,hole:e.hole,level:s.level})
 }
 const walls:Wall[]=[]
 for(const [key,runs] of groups){
  const points=runs.flatMap(r=>[r.a,r.b]).sort((a,b)=>a.x-b.x||a.y-b.y)
  const value=runs[0].a.x===runs[0].b.x?(p:XY)=>p.y:(p:XY)=>p.x
  for(let i=1;i<points.length;i++){
   const a=points[i-1],b=points[i]
   if(value(a)===value(b))continue
   const owners=runs.filter(r=>value(r.a)<=value(a)&&value(r.b)>=value(b))
   if(!owners.length)continue
   walls.push({id:key+':'+value(a)+':'+value(b),a,b,level:runs[0].level,
    owners:owners.map(r=>r.owner).sort(),court:owners.some(r=>r.hole>0)})
  }
 }
 return walls.sort(byId)
}
