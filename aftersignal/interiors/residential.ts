import {between,distance,stream,touches,type Bounds,type XY} from '../worldgen/spatial.ts'
import {distance2,inShape} from '../worldgen/shape.ts'
import {reserved} from './design.ts'
import {below,box,boxHit,centre,depth,enclosed,grid,inward,insideSegment,width,local,mid} from './geometry.ts'
import {connectedInteriorVersion,clinicalInterior,policeInterior,contiguousPolice,type Design,type Interior} from './model.ts'
import type {Bay} from './rooms.ts'
import type {OpenProgram} from './open-program.ts'
import type {RoomKind} from './presets.ts'

type Pair=[number,number]
type Candidate={bay:Bay,score:number}
const area=(b:Bounds)=>width(b)*depth(b)
const overlap=(a:Bounds,b:Bounds)=>Math.min(a.right,b.right)-Math.max(a.left,b.left)>.01&&Math.min(a.top,b.top)-Math.max(a.bottom,b.bottom)>.01
const profiles:Partial<Record<RoomKind,Pair[]>>={
 bedroom:[[5.75,5.25],[4.75,4.0],[3.75,3.75]],kitchen:[[6,5.5],[4.75,4.5],[3.75,3.75]],
 bath:[[4.0,3.25],[3.5,3.0],[3.0,2.75]],study:[[5.75,4.75],[4.0,3.75],[3.25,3.25]],
 dining:[[7,6],[5,4.5],[3.75,3.75]],living:[[8,6],[5,4.5],[4.5,3.25],[3.75,3.25]],
 wash:[[5,4.5],[4,3.75],[3.25,3.25]],pantry:[[4.0,3.5],[3.5,3],[2.75,2.75]],utility:[[4.5,4.0],[3.5,3.0],[2.75,2.75]]
}
function doorSweep(b:Bounds,side:number,x:number,clinical=false){
 const y=side>0?b.bottom:b.top,half=clinical?.83:.64,outer=clinical?1.43:1.10,inner=clinical?1.05:.83
 return box(x-half,side>0?y-outer:y-inner,x+half,side>0?y+inner:y+outer)
}
function doorAt(d:Design,f:Interior,b:Bounds,side:number,rooms:Bay[]){
 const y=side>0?b.bottom:b.top
 for(const ratio of [.5,.3,.7,.2,.8]){
  const x=grid(b.left+width(b)*ratio),inside={x,y:y+side*.8},outside={x,y:y-side*.8}
  if(x<b.left+(policeInterior(d)?.85:.70)||x>b.right-(policeInterior(d)?.85:.70))continue
  const sweep=doorSweep(b,side,x,clinicalInterior(d)||policeInterior(d))
  if(!enclosed(d.outline,sweep,.10)||!inShape(inside,d.outline.shape)||!inShape(outside,d.outline.shape))continue
  if(rooms.some(v=>!v.open&&overlap(sweep,v.bounds))||f.fixtures.some(v=>touches(sweep,v.bounds,.05)||touches(sweep,v.approach)))continue
  return {x,sweep}
 }
}
function roomConflict(a:Bounds,b:Bay,open:boolean,clinical=false,contiguous=false){
 const r=b.bounds
 if(overlap(a,r))return true
 if(!b.open&&overlap(a,doorSweep(r,b.side,b.door,clinical)))return true
 if(open||b.open)return false
 // Shared vertical walls are permitted. Offset walls must leave a real
 // passage; the existing partition builder merges a common vertical seam.
 const dx=Math.max(a.left-r.right,r.left-a.right),dy=Math.max(a.bottom-r.top,r.bottom-a.top)
 if(dx>=-.01&&dy<-.01&&dx<(contiguous?1.50:1.10)&&dx>.01)return true
 if(dy>=-.01&&dx<-.01&&dy<(contiguous?1.50:1.10)&&(!contiguous||dy>.01))return true
 return false
}
function positions(low:number,high:number,size:number,edges:number[],prior:number[],step:number,contiguous=false){
 const out=new Set<number>()
 function add(n:number){const p=grid(n);if(p>=low-.0001&&p+size<=high+.0001)out.add(p)}
 add(inward(low));add(below(high-size))
 for(let a=inward(low);a+size<=high;a+=step)add(a)
 for(const x of edges){add(inward(x+.12));add(below(x-size-.12))}
 for(const x of prior){add(x);add(x-size);add(x+1.25);add(x-size-1.25);if(contiguous)for(const gap of [1.50,1.75,2,2.25]){add(x+gap);add(x-size-gap)}}
 return [...out].sort((a,b)=>a-b)
}
function dimensions(kind:RoomKind,large:boolean,attempt:number):Pair[]{
 const sets=profiles[kind]??profiles.utility!
 const index=large?0:1,ordered=attempt>=3?[...sets.slice(index)].reverse():sets.slice(index)
 return ordered.flatMap(([w,h])=>w===h?[[w,h] as Pair]:[[w,h],[h,w]] as Pair[])
}
/** Test the residual walkable space *while* fitting rooms. A bounded metre
 * grid is used only at generation; the physical route proof still runs
 * afterward at full precision. Keep one walkable route to each door clear
 * of new living-room furniture instead of solving a maze after decorating. */
function circulation(d:Design,f:Interior,rooms:Bay[],keep=false):Interior['hallRoutes']|undefined{
 const complete=connectedInteriorVersion(d.interiorVersion),clinical=clinicalInterior(d),contiguous=contiguousPolice(d),shell=d.outline,b=shell.bounds,step=complete?Math.max(.375,inward(Math.max(width(b),depth(b))/110)):Math.max(.5,inward(Math.max(width(b),depth(b))/75)),radius=clinical?.50:contiguous?.46:complete?.37:.43
 const blocks=[...rooms.filter(v=>!v.open).map(v=>v.bounds),...f.fixtures.map(v=>v.bounds)]
 const pass=(a:XY,p:XY)=>insideSegment(shell,a,p,clinical?.55:contiguous?.51:complete?.41:radius+.09)&&!blocks.some(v=>boxHit(a,p,between(a,p),v,radius))
 const points=f.goals.filter(g=>g.type==='entry'||g.type==='landing'||g.type==='reserved'||g.type==='furniture').map(g=>g.local)
 const targets=[...points,...rooms.filter(v=>!v.open).map(v=>({x:v.door,y:v.side>0?v.bounds.bottom-.78:v.bounds.top+.78})),...(complete?rooms.filter(v=>v.open).map(v=>centre(v.bounds)):[])]
 if(!targets.length)return
 const cols=Math.floor(width(b)/step),rows=Math.floor(depth(b)/step)
 const coords=(i:number):XY=>({x:b.left+(i%cols+.5)*step,y:b.bottom+(Math.floor(i/cols)+.5)*step})
 if(cols<1||rows<1)return
 const cells=new Int32Array(cols*rows);cells.fill(-2)
 for(let i=0;i<cells.length;i++){const p=coords(i);if(pass(p,p))cells[i]=-1}
 const near=(p:XY,requireReached:boolean)=>{
  let best=-1,length=Math.max(.9,step*1.5)
  const ix=Math.floor((p.x-b.left)/step),iy=Math.floor((p.y-b.bottom)/step)
  for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){
   const x=ix+dx,y=iy+dy,i=y*cols+x
   if(x<0||x>=cols||y<0||y>=rows||cells[i]===-2||requireReached&&cells[i]===-1)continue
   const q=coords(i),dist=distance(p,q)
   if(dist<length&&pass(p,q)){length=dist;best=i}
  }
  return best
 }
 const root=near(targets[0],false);if(root<0)return
 const queue=[root];cells[root]=root
 for(let k=0;k<queue.length;k++){
  const i=queue[k],x=i%cols,y=Math.floor(i/cols)
  for(const [dx,dy] of complete?[[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]]:[[1,0],[-1,0],[0,1],[0,-1]]){
   const u=x+dx,v=y+dy,j=v*cols+u
   if(u<0||u>=cols||v<0||v>=rows||cells[j]!==-1||!pass(coords(i),coords(j)))continue
   cells[j]=i;queue.push(j)
  }
 }
 if(complete){
  // Goals alone missed hall pockets in v4. Do not select a room that
  // leaves an independently standable cluster isolated from the entrance.
  let orphan=0;for(const value of cells)if(value===-1)orphan++
  if(orphan*step*step>=.75)return
 }
 const routes:NonNullable<Interior['hallRoutes']>=[]
 const used=new Set<number>()
 for(const target of targets){
  let i=near(target,true);if(i<0)return
  if(!keep)continue
  routes.push({a:target,b:coords(i)})
  while(i!==root&&!used.has(i)){
   used.add(i)
   const prev=cells[i];routes.push({a:coords(i),b:coords(prev)});i=prev
  }
 }
 return routes
}
const clinicalDimensions:Partial<Record<RoomKind,Pair[]>>={
 ward:[[9,8],[8,6.5],[6.5,5.75],[5.5,5]],exam:[[6.5,5.5],[5,4.5],[4.5,4]],treatment:[[7,6],[6,5],[4.5,4]],post:[[5.5,5],[4.5,4],[4,3.75]],linen:[[5.5,4.5],[4.5,4],[3.75,3.5]],bath:[[5,4.5],[4.5,4],[3.75,3.5]],service:[[6.5,5.5],[5,4.5],[4.5,4]],break:[[6,5],[5,4.5],[4,4]],waiting:[[8,6],[6,5],[4.5,4]],sterile:[[6,5],[5,4.5],[4,4]],medical:[[7,6],[6,5],[5,4.5]]
}
const policeDimensions:Partial<Record<RoomKind,Pair[]>>={
 duty:[[8,7],[7,6],[5.5,4.75]],office:[[7,6],[6,5],[5,4.5]],dispatch:[[7,6],[6,5],[4.75,4.5]],
 archive:[[7,6],[6,5],[5,4.5]],vault:[[6,5],[5,4.5],[4.5,4]],changing:[[7,6],[6,5],[5,4.5]],
 property:[[8,6.5],[7,5.5],[5.5,4.5]],break:[[7,6],[6,5],[4.5,4]],bath:[[5,4.5],[4.5,4],[3.75,3.5]],
 counter:[[8,7],[7,6],[5.5,5]],groceries:[[7,6],[6,5],[5,4.5]],waiting:[[8,7],[7,6],[6,4.5]],stock:[[7,6],[6,5],[4.5,4]],
 study:[[6,5],[5,4.5],[4.5,4]],interview:[[6,5],[5,4.5],[4.5,4]],briefing:[[8,6],[7,5.5],[6,4.5]],intake:[[7,6],[6,5],[5,4.5]],staff:[[6,5],[5,4.5],[4.5,4]],court:[[6,5],[5,4.5],[4.5,4]]
}
const sharedLength=(a:Bounds,b:Bounds)=>{
 const vertical=Math.abs(a.left-b.right)<.02||Math.abs(a.right-b.left)<.02?Math.max(0,Math.min(a.top,b.top)-Math.max(a.bottom,b.bottom)):0
 const horizontal=Math.abs(a.bottom-b.top)<.02||Math.abs(a.top-b.bottom)<.02?Math.max(0,Math.min(a.right,b.right)-Math.max(a.left,b.left)):0
 return vertical+horizontal
}
function backsAgree(a:Bounds,side:number,b:Bay){
 if(b.open||Math.min(a.right,b.bounds.right)-Math.max(a.left,b.bounds.left)<.02)return true
 if(Math.abs(a.top-b.bounds.bottom)<.02)return side>0&&b.side<0
 if(Math.abs(a.bottom-b.bounds.top)<.02)return side<0&&b.side>0
 return true
}
function facadeLength(b:Bounds,distanceToBoundary:(p:XY)=>number){
 let total=0
 const side=(x:number,y:number,dx:number,dy:number,length:number)=>{const count=Math.max(2,Math.ceil(length/.5));for(let i=0;i<count;i++){const u=(i+.5)*length/count;if(distanceToBoundary({x:x+dx*u,y:y+dy*u})<=.42)total+=length/count}}
 side(b.left,b.bottom,1,0,width(b));side(b.left,b.top,1,0,width(b));side(b.left,b.bottom,0,1,depth(b));side(b.right,b.bottom,0,1,depth(b));return total
}
function findRoom(d:Design,f:Interior,rooms:Bay[],kind:RoomKind,cap:number,attempt:number,open=false,preferred?:XY,maxDistance?:number,compact=false):Candidate|undefined{
 const complete=connectedInteriorVersion(d.interiorVersion),clinical=clinicalInterior(d),police=policeInterior(d),contiguous=contiguousPolice(d),shell=d.outline,b=shell.bounds,large=d.plan.area>=250
 const step=Math.max(.5,inward(Math.max(width(b),depth(b))/(contiguous?29:clinical||police?24:32)))
 const vertices=shell.shape.flat().slice(0,128)
 const xs=vertices.map(v=>v[0]),ys=vertices.map(v=>v[1])
 const prevX=rooms.flatMap(v=>[v.bounds.left,v.bounds.right]),prevY=rooms.flatMap(v=>[v.bounds.bottom,v.bounds.top])
 const entry=d.points.main??centre(b)
 const ranked:Candidate[]=[],random=complete?stream(d.seed,clinical?'clinical-shape-v6':contiguous?'police-bank-v8':police?'police-shape-v7':'residential-shape-v5',d.plan.id,kind):undefined;let examined=0
 const compactSizes:Pair[]=[[4.5,3.25],[4,3],[3.75,2.75],[3.25,2.75]]
 const base=contiguous&&compact?compactSizes.flatMap(([w,h])=>[[w,h] as Pair,[h,w] as Pair]):clinical||police?(clinical?(clinicalDimensions[kind]??clinicalDimensions.service!):(policeDimensions[kind]??policeDimensions.office!)).flatMap(([w,h])=>w===h?[[w,h] as Pair]:[[w,h],[h,w]] as Pair[]):dimensions(kind,large,attempt),variants:Pair[]=complete?base.flatMap(([w,h])=>{const width=grid(w+(random!()<.5?-.25:.25)),height=grid(h+(random!()<.5?-.25:.25));return width>=2.75&&height>=2.75?[[width,height] as Pair,[w,h] as Pair]:[[w,h] as Pair]}):base
 const limit=clinical?20:contiguous?48:police?28:complete?40:24
 for(const [w,h] of variants){
  if(w*h>cap+.01)continue
  const x0=positions(b.left+.108,b.right-.108,w,xs,prevX,step,contiguous),y0=positions(b.bottom+.108,b.top-.108,h,ys,prevY,step,contiguous)
  const target=w*h
  placements: for(const x of x0)for(const y of y0){
   if(++examined>22000)break placements
   const q=box(x,y,x+w,y+h)
   if(clinical&&f.spine&&touches(q,f.spine,.15)||rooms.some(v=>roomConflict(q,v,open,clinical||police,contiguous))||!enclosed(shell,q,.105)||(!(contiguous&&open&&kind==='intake')&&reserved(d,q,.12))||
    f.fixtures.some(v=>!(contiguous&&open&&kind==='intake'&&v.binding==='main')&&(touches(v.bounds,q,.12)||touches(v.approach,q,.12))))continue
   const c=centre(q);if(police&&preferred&&maxDistance!==undefined&&distance(c,preferred)>maxDistance)continue
   const boundary=(q:XY)=>Math.sqrt(Math.min(...shell.edges.map(e=>distance2(q,e.a,e.b))))
   const near=Math.min(boundary({x:c.x,y:q.bottom}),boundary({x:c.x,y:q.top}),boundary({x:q.left,y:c.y}),boundary({x:q.right,y:c.y}))
   const facade=contiguous&&!open?facadeLength(q,boundary):0,common=contiguous&&!open?rooms.filter(v=>!v.open).reduce((n,v)=>n+sharedLength(q,v.bounds),0):0
   if(contiguous&&!open&&Math.max(facade,common)<1.50)continue
   const adjacent=rooms.some(v=>!v.open&&(Math.abs(v.bounds.left-q.right)<.02||Math.abs(v.bounds.right-q.left)<.02)&&Math.min(v.bounds.top,q.top)-Math.max(v.bounds.bottom,q.bottom)>h*.4)
   const privacy=kind==='bedroom'||kind==='bath'||kind==='study'||police&&['vault','archive','property','changing','break','dispatch'].includes(kind)
   for(const side of open?[1]:[1,-1]){
    if(contiguous&&!open&&rooms.some(v=>!backsAgree(q,side,v)))continue
    const door=open?undefined:doorAt(d,f,q,side,rooms)
    if(!open&&!door)continue
    const front=side>0?q.bottom:q.top,back=side>0?q.top:q.bottom
    // Strongly prefer compact banks against actual walls and leave their
    // doors facing a broad common room; boundary distance is the real polygon.
    const facing=boundary({x:c.x,y:front})-boundary({x:c.x,y:back})
    const score=target*(attempt<3?.13:attempt<6?.04:-.08)+(near<.75?2.8:near<1.1?-.7:0)+(adjacent?1.5:0)+
      (open?0:Math.min(3,Math.max(-3,facing))*.42)+(privacy?1:-.5)*distance(c,entry)*.067+
      (attempt%2?c.x:-c.x)*.012+(random?(random()-.5)*1.1:0)+(clinical&&f.spine?Math.min(16,Math.abs(c.y-centre(f.spine).y))*.25:0)+(police&&preferred?-distance(c,preferred)*(contiguous?1.0:.48):0)+(contiguous&&!open?facade*1.35+common*2.15:0)
    if(ranked.length<limit||score>ranked.at(-1)!.score){
     ranked.push({score,bay:{bounds:q,side,door:door?.x??0,kind,...(open?{open:true as const}:{})}});ranked.sort((a,b)=>b.score-a.score);if(ranked.length>limit)ranked.pop()
    }
   }
  }
 }
 return ranked.find(v=>!complete&&open||circulation(d,f,[...rooms,v.bay])!==undefined)
}
/** V4 residential only. A house has useful, compact rooms along different
 * real wings and a connected residual living space. Do not cut its main room
 * at an arbitrary rear-bank line; hall furniture may use the whole contour.
 * Existing wall junctions and physical path/fixture validation remain authoritative. */
export function residentialRooms(d:Design,f:Interior,attempt:number,spec:OpenProgram):Bay[]{
 const complete=connectedInteriorVersion(d.interiorVersion),hall=f.zones[0],b=d.outline.bounds,areaTotal=d.plan.area
 hall.openKind=spec.kind;hall.label='Общая комната';hall.floor='home'
 f.openBounds=b
 if(attempt===8||areaTotal<22)return []
 const rooms:Bay[]=[]
 let remaining=areaTotal*(attempt<3?(complete?.69:.65):attempt<6?(complete?.60:.58):(complete?.48:.46))
 let roles:RoomKind[]=['bedroom','kitchen','bath']
 if(areaTotal>=95)roles.push('living','dining','bedroom','study','pantry')
 if(areaTotal>=225)roles.push('bath','bedroom','utility','study','bedroom','wash','pantry')
 if(areaTotal>=420)roles.push('dining','bedroom','utility')
 if(complete){
  const random=stream(d.seed,'residential-program-v5',d.plan.id,attempt),shuffle=<T>(a:T[])=>{const out=a.slice();for(let i=out.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[out[i],out[j]]=[out[j],out[i]]}return out}
  const required=shuffle<RoomKind>(['bedroom','kitchen','bath'])
  const small=areaTotal>=95?['living',...shuffle<RoomKind>(['dining','bedroom','study','pantry'])] as RoomKind[]:[]
  const large=areaTotal>=225?shuffle<RoomKind>(['bath','bedroom','utility','study','bedroom','wash','pantry']):[]
  const estate=areaTotal>=420?shuffle<RoomKind>(['dining','bedroom','utility']):[]
  roles=[...required,...small,...large,...estate]
 }
 for(const kind of roles){
  if(rooms.length>=16||remaining<7.5||attempt>=6&&rooms.length>=4)break
  // Dining/living/study can be open functional niches. Bedrooms and wet
  // rooms always have privacy, a real door and a role-specific furniture kit.
  const open=(kind==='living'||kind==='dining')&&rooms.some(v=>v.kind==='kitchen')
  const candidate=findRoom(d,f,rooms,kind,remaining,attempt,open)
  if(candidate){rooms.push(candidate.bay);remaining-=area(candidate.bay.bounds)}
 }
 if(complete&&remaining>=10&&rooms.length<16&&areaTotal>=95&&areaTotal-rooms.reduce((sum,z)=>sum+area(z.bounds),0)>areaTotal*.38){
  const options:RoomKind[]=['living','dining','study','pantry'].filter(k=>!rooms.some(v=>v.kind===k)) as RoomKind[]
  for(const kind of options){const extra=findRoom(d,f,rooms,kind,remaining,attempt,true);if(extra){rooms.push(extra.bay);remaining-=area(extra.bay.bounds);break}}
 }
 if(!rooms.some(v=>v.kind==='kitchen')){
  const niche=findRoom(d,f,rooms,'kitchen',remaining,attempt,true)
  if(niche)rooms.push(niche.bay)
 }
 f.hallRoutes=circulation(d,f,rooms,true)
 if(rooms.some(v=>v.kind==='living'))hall.label='Прихожая и проходы'
 return rooms
}

/** V6 large hospital only. The existing actual central corridor and
 * essential bindings are kept. Fit useful ward/service branches into the
 * newly opened wings with the same residual-connectivity and exact shape
 * proof as domestic v5; no blind long central-bank walls. */
export function clinicalBranchRooms(d:Design,f:Interior,initial:Bay[],attempt:number):Bay[]{
 const rooms=initial.slice(),total=d.plan.area
 let available=total*(attempt<3?.62:attempt<6?.57:.52)-rooms.reduce((sum,z)=>sum+area(z.bounds),0)
 const base:RoomKind[]=d.plan.level===0?['ward','ward','waiting','exam','sterile','ward','linen','break','bath','service']:['ward','ward','exam','ward','break','linen','bath','post','service','ward']
 const before=circulation(d,f,rooms)
 if(!before)return rooms
 for(const kind of base){
  if(rooms.length>=23||available<15)break
  const candidate=findRoom(d,f,rooms,kind,available,attempt,kind==='waiting'||kind==='break')
  if(!candidate)continue
  rooms.push(candidate.bay);available-=area(candidate.bay.bounds)
 }
 f.hallRoutes=circulation(d,f,rooms,true)
 return rooms
}

/** Coarse, generation-only unassigned broad component centers. Small room
 * selection is aimed at actual surplus geometry, not repeated decoration. */
function broadCommons(d:Design,rooms:Bay[]){
 const shell=d.outline,b=shell.bounds,step=.75,nx=Math.ceil(width(b)/step),ny=Math.ceil(depth(b)/step),cells=new Uint8Array(nx*ny),at=(i:number)=>({x:b.left+(i%nx+.5)*step,y:b.bottom+(Math.floor(i/nx)+.5)*step})
 for(let i=0;i<cells.length;i++){const q=at(i);if(!inShape(q,shell.shape)||rooms.some(z=>q.x>=z.bounds.left&&q.x<=z.bounds.right&&q.y>=z.bounds.bottom&&q.y<=z.bounds.top))continue
  const df=Math.sqrt(Math.min(...shell.edges.map(e=>distance2(q,e.a,e.b)))),dr=Math.min(...rooms.filter(z=>!z.open).map(z=>Math.hypot(Math.max(z.bounds.left-q.x,q.x-z.bounds.right,0),Math.max(z.bounds.bottom-q.y,q.y-z.bounds.top,0))))
  if(Math.min(df,dr)>=1.2)cells[i]=1
 }
 const groups:{area:number,c:XY,bounds:Bounds}[]=[]
 for(let i=0;i<cells.length;i++){if(cells[i]!==1)continue;const list=[i];cells[i]=2;for(let k=0;k<list.length;k++){const a=list[k],x=a%nx,y=Math.floor(a/nx);for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){const u=x+dx,v=y+dy,j=v*nx+u;if(u>=0&&u<nx&&v>=0&&v<ny&&cells[j]===1){cells[j]=2;list.push(j)}}}const pts=list.map(at);groups.push({area:list.length*step*step,c:at(list[Math.floor(list.length/2)]),bounds:box(Math.min(...pts.map(v=>v.x)),Math.min(...pts.map(v=>v.y)),Math.max(...pts.map(v=>v.x)),Math.max(...pts.map(v=>v.y)))})}
 return groups.sort((a,b)=>b.area-a.area)
}
/** Extend an actual bank into wide residual floor (not into the reserved
 * true entrance, a narrow circulation gap, or another function). This keeps
 * one passage rather than a rectangular island with a moat on every side.
 * At most one bounded extension per room; final exact native validation
 * still runs after furnishing and façade junctions. */
function stretchBanks(d:Design,f:Interior,rooms:Bay[]){
 const shell=d.outline
 for(let i=0;i<rooms.length;i++){
  const original=rooms[i];if(original.open)continue
  const others=rooms.filter((_,n)=>n!==i),r=original.bounds,c=centre(r)
  const directions=[{x:-1,y:0,q:{x:r.left,y:c.y}},{x:1,y:0,q:{x:r.right,y:c.y}},{x:0,y:-1,q:{x:c.x,y:r.bottom}},{x:0,y:1,q:{x:c.x,y:r.top}}]
  const wide=directions.filter(v=>{const q={x:v.q.x+1.3*v.x,y:v.q.y+1.3*v.y};return inShape(q,shell.shape)&&!others.some(z=>q.x>=z.bounds.left&&q.x<=z.bounds.right&&q.y>=z.bounds.bottom&&q.y<=z.bounds.top)&&Math.min(...shell.edges.map(e=>distance2(q,e.a,e.b)))>=1.15**2&&others.filter(z=>!z.open).every(z=>Math.hypot(Math.max(z.bounds.left-q.x,q.x-z.bounds.right,0),Math.max(z.bounds.bottom-q.y,q.y-z.bounds.top,0))>=1.15)})
  const options:Bay[]=[]
  for(const v of wide)for(const step of [1.50,1.0,.75]){
   const q=box(r.left+Math.min(0,v.x*step),r.bottom+Math.min(0,v.y*step),r.right+Math.max(0,v.x*step),r.top+Math.max(0,v.y*step))
   if(width(q)>10||depth(q)>10||!enclosed(shell,q,.105)||reserved(d,q,.12)||others.some(z=>roomConflict(q,z,false,true,true)||!backsAgree(q,original.side,z))||f.fixtures.some(z=>touches(z.bounds,q,.12)||touches(z.approach,q,.12)))continue
   const door=doorAt(d,f,q,original.side,others);if(!door)continue
   options.push({...original,bounds:q,door:door.x})
  }
  options.sort((a,b)=>area(b.bounds)-area(a.bounds))
  for(const option of options){const next=rooms.slice();next[i]=option;if(circulation(d,f,next)!==undefined){rooms[i]=option;break}}
 }
}
/** V7 large mapped police: one continuous circulation network through the
 * actual footprint, distinct compact work/service rooms, and actual other
 * tenant near its recorded frontage. Keep the existing key/door/furniture
 * ledger and exterior entries; no generic utility bays or new stock system. */
export function policeBranchRooms(d:Design,f:Interior,attempt:number):Bay[]{
 const rooms:Bay[]=[],total=d.plan.area,p=d.program
 const contiguous=contiguousPolice(d)
 let available=total*(contiguous?(attempt<3?.77:attempt<6?.70:.64):attempt<3?.69:attempt<6?.61:.56)
 const frontage=(id?:string)=>{const e=id&&d.plan.walls.find(v=>v.id===id);return e?local(d.frame,mid(e)):undefined}
 const entry=frontage(d.plan.uses.find(v=>v.kind==='police')?.frontage)??d.points.main??centre(d.outline.bounds)
 function add(kind:RoomKind,open=false,preferred?:XY,ref?:string,maxDistance?:number,compact=false){
  if(rooms.length>=(contiguous?22:18)||available<12)return false
  const found=findRoom(d,f,rooms,kind,available,attempt,open,preferred,maxDistance,compact)
  if(!found)return false
  if(ref)found.bay.ref=ref
  rooms.push(found.bay);available-=area(found.bay.bounds);return true
 }
 // Genuine mapped secondary use must own its room rather than disappearing
 // into a generic information counter. Reuse its exact ref and module.
 for(const tenant of p.uses)if(!add(tenant.room,false,frontage(tenant.frontage),tenant.ref))f.unplaced.push(tenant.ref)
 const shop=p.uses.find(t=>['convenience','shop','supermarket'].includes(t.kind)),shopRoom=shop&&rooms.find(r=>r.ref===shop.ref)
 if(contiguous&&shopRoom)add('groceries',true,centre(shopRoom.bounds),undefined,12)
 const required:RoomKind[]=['duty','office','archive',...(p.secure?['vault' as const]:[]),'changing','property','dispatch','break','bath',...(contiguous?['interview','briefing'] as RoomKind[]:[])]
 for(const kind of required)add(kind,false,kind==='duty'?entry:undefined)
 // The public waiting room belongs near the actual mapped approach; other
 // real work/storage roles can fill wide usable wings. No corridors as rooms.
 add('waiting',true,entry)
 if(contiguous)add('intake',true,entry)
 // A real shop tenant can also have one nearby open display, using the
 // same actual business (no new fictitious tenant, no duplicate till).
 if(!contiguous&&shopRoom)add('groceries',true,centre(shopRoom.bounds),undefined,12)
 if(contiguous){
  // An elongated residual along an actual facade needs a compact continuous
  // second bank, not a featureless strip beside the first bank. Target the
  // real ends/centre of the component; no fixed map coordinates.
  const long=broadCommons(d,rooms).filter(v=>v.area>=18&&Math.max(width(v.bounds),depth(v.bounds))>=9&&Math.max(width(v.bounds),depth(v.bounds))>=2.4*Math.max(.75,Math.min(width(v.bounds),depth(v.bounds))))
  for(const group of long.slice(0,2)){const b=group.bounds,h=width(b)>=depth(b),targets=[.78,.30].map(q=>h?{x:b.left+width(b)*q,y:centre(b).y}:{x:centre(b).x,y:b.bottom+depth(b)*q})
   for(const [j,target] of targets.entries())add(j?'records':'stock',false,target,undefined,4.5,true)
  }
  // Fit small actual rooms in the broad unassigned components, not another
  // generic row of big islands. Each must still touch a facade or bank,
  // have native doorway clearance and retain the full residual route.
  for(const kind of ['records','evidence','service','interview',...(total>=700?['server','bath','stock'] as RoomKind[]:[])] as RoomKind[]){
   if(available<12||rooms.length>=22)break
   for(const target of broadCommons(d,rooms).slice(0,3))if(target.area>=7&&add(kind,false,target.c,undefined,12,true))break
  }
 }
 if(contiguous){
  // Assign actual remaining broad floor beside the appropriate use, rather
  // than leave a featureless oversized intersection. Smaller open rooms
  // are not walls; the shared hall route remains exact.
  for(const [kind,near] of [['waiting','intake'],['staff','dispatch']] as [RoomKind,RoomKind][]){
   if(rooms.some(v=>v.kind===kind)||available<12)continue
   const parent=rooms.find(v=>v.kind===near)
   if(parent&&broadCommons(d,rooms).some(v=>v.area>=18&&distance(v.c,centre(parent.bounds))<12))add(kind,true,centre(parent.bounds),undefined,9,true)
  }
 }
 const extra:RoomKind[]=contiguous?['office','study','staff','stock']:['office','study','office','stock','dispatch','break']
 for(const kind of extra){if(available<18||rooms.length>=(contiguous?22:16))break;add(kind,contiguous&&kind==='staff')}
 if(contiguous){
  stretchBanks(d,f,rooms)
  // Public intake is a genuine open approach next to the recorded police
  // frontage, so the entrance route itself can belong to the function.
  // Native furniture placement still keeps every reserved path clear.
  if(!rooms.some(v=>v.kind==='intake')){available=Math.max(available,total*.80-rooms.reduce((n,z)=>n+area(z.bounds),0));add('intake',true,entry,undefined,8,true)}
 }
 f.hallRoutes=circulation(d,f,rooms,true)
 return rooms
}
