import {between,clamp,distance,grow,stream,touches,type Bounds,type XY} from '../worldgen/spatial.ts'
import {inShape} from '../worldgen/shape.ts'
import {reserved} from './design.ts'
import {box,boxInside,centre,depth,enclosed,grid,inward,below,local,mid,width,world} from './geometry.ts'
import type {Design,Interior,Partition,Zone} from './model.ts'
import {modules,type RoomKind} from './presets.ts'
import {openProgram,type OpenProgram} from './open-program.ts'
import {compactInteriorVersion,openInteriorVersion,clinicalInterior,policeInterior,contiguousPolice} from './model.ts'
import {residentialRooms,clinicalBranchRooms,policeBranchRooms} from './residential.ts'

export type Bay={bounds:Bounds,side:number,door:number,kind?:RoomKind,extra?:number,ref?:string,open?:true}
const point=(x:number,y:number)=>({x,y})
function hospital(upper:boolean){
 const zones:Bay[]=[]
 function room(kind:RoomKind,l:number,r:number,side:number,door:number,extra?:number){
  zones.push({kind,bounds:box(l,side>0?10.5:0,r,side>0?18:7.5),side,door,extra})
 }
 room(upper?'ward':'reception',0,10,1,5)
 room(upper?'ward':'exam',10,18,1,14)
 room('post',18,26,1,22)
 room(upper?'ward':'medical',26,36,1,31)
 room('landing',0,8,-1,2.25,5.75)
 room('ward',8,20,-1,14)
 room('sterile',20,28,-1,24)
 room('service',28,36,-1,32)
 return zones
}
function nearFacade(d:Design){
 const {bounds:b,shape}=d.outline
 // A rectangle may have extra collinear facade vertices from adjoining walls.
 return shape.length===1&&Math.abs(width(b)*depth(b)-d.plan.area)<.035*(width(b)+depth(b))
}
function limitsFor(d:Design,b:Bounds,rect:boolean){
 if(!rect)return enclosed(d.outline,b,.105)
 return boxInside(b,d.outline.bounds,-1e-6)
}
function split(d:Design,f:Interior,l:number,r:number,y:number,side:number,rect:boolean,open=false){
 const b=d.outline.bounds
 const high=clinicalInterior(d)?(side>0?Math.min(b.top,y+9):Math.max(b.bottom,y-9)):side>0?b.top:b.bottom
 const room=(end:number)=>box(l,Math.min(end,y),r,Math.max(end,y))
 const depthMax=Math.abs(high-y)
 if(depthMax<2.5||l+.1>=r)return
 let fitting=room(high)
 if(!limitsFor(d,fitting,rect)){
  let lo=9,hi=Math.floor(depthMax*4)
  while(lo<hi){
   const test=Math.ceil((lo+hi+1)/2)
   if(limitsFor(d,room(y+test/4*side),rect))lo=test
   else hi=test-1
  }
  fitting=room(y+lo/4*side)
  if(lo<10||!limitsFor(d,fitting,rect))return
 }
 const intrusion=(obj:Bounds)=>{
  if(touches(fitting,obj,.08)&&!boxInside(obj,fitting,.15))return true
  return false
 }
 if(reserved(d,fitting,.1)||f.fixtures.some(v=>intrusion(v.bounds)||intrusion(v.approach)||
  ((v.binding||open&&v.kind==='steps')&&touches(v.bounds,fitting,.15))))return
 return fitting
}
function gap(d:Design,f:Interior,b:Bounds,side:number,frac:number){
 const w=d.program.vehicle?1.2:.9
 const y=side>0?b.bottom:b.top
 for(const ratio of [frac,.5,.28,.72,.16,.84]){
  const x=grid(clamp(b.left+width(b)*ratio,b.left+w/2+.24,b.right-w/2-.24))
  const sweep=box(x-w/2-.08,side>0?y-.82:y-w-.1,x+w/2+.08,side>0?y+w+.1:y+.82)
  const inside={x,y:y+side*.8},outside={x,y:y-side*.8}
  if(!enclosed(d.outline,sweep,.1)||f.fixtures.some(v=>touches(sweep,v.bounds,.05)||touches(sweep,v.approach)))continue
  if(d.points.main&&distance({x,y},d.points.main)<1.76)continue
  if([inside,outside].some(q=>!inShape(q,d.outline.shape)))continue
  return x
 }
}
function chooseSpine(d:Design,attempt:number,suggestion:number){
 const b=d.outline.bounds
 if(nearFacade(d))return grid(attempt%2?centre(b).y:suggestion)
 // Score usable frontage on both banks instead of assuming that the entrance lies on the main wing.
 const span=(y:number)=>{
  const xs:number[]=[]
  for(const {a,b} of d.outline.edges)if((a.y>y)!==(b.y>y))xs.push(a.x+(y-a.y)/(b.y-a.y)*(b.x-a.x))
  xs.sort((a,b)=>a-b)
  let length=0
  for(let i=1;i<xs.length;i+=2)length+=Math.max(0,xs[i]-xs[i-1]-1)
  return length
 }
 const choices:{y:number,score:number}[]=[]
 for(let y=inward(b.bottom+1.5);y<=b.top-1.5;y+=Math.max(.5,grid(depth(b)/90))){
  const at=Math.min(span(y),span(y-1),span(y+1))
  const banks=Math.min(span(y-4.25),at)+Math.min(span(y+4.25),at)
  choices.push({y,score:at*2+banks+.35*(span(y-6)+span(y+6))-.06*Math.abs(y-suggestion)})
 }
 const ranked=choices.sort((a,b)=>b.score-a.score)
 const picked=ranked[0]?.y??suggestion
 if(attempt===6)return suggestion
 return attempt%3===2?ranked.find(v=>Math.abs(picked-v.y)>2.5)?.y??picked:picked
}

function runs(d:Design,f:Interior,side:number,y:number,start:number,end:number,open=false){
 const spans=[{l:start,r:end}]
 const omit=(b:Bounds)=>{
  if(side>0?b.top<y-.1:b.bottom>y+.1)return
  const left=below(b.left-.19),right=inward(b.right+.19)
  for(let i=spans.length-1;i>=0;i--){
   const {l,r}=spans[i]
   if(l>=right||r<=left)continue
   const parts=[]
   if(l<left-2.6)parts.push({l,r:left})
   if(r>right+2.6)parts.push({l:right,r})
   spans.splice(i,1,...parts)
  }
 }
 for(const s of d.reserved)omit(grow(between(s.a,s.b),s.r))
 for(const v of f.fixtures)if(v.binding||open&&v.kind==='steps')omit(grow(v.bounds,open?.18:0))
 return spans
}
/** Narrow oblique OSM wings cannot always take a bank running the full
 * frontage. Fit one real compact room toward the rear, with a doorway into
 * the residual open area. Always use exact shell and existing swept gap. */
function edgeRoom(d:Design,f:Interior,bays:Bay[],side:number,cap:number,wide:number,attempt:number):Bay|undefined{
 const shell=d.outline.bounds,widthMax=Math.min(wide,width(shell)-.5),heightMax=Math.min(3.4,depth(shell)-3.0)
 if(widthMax<2.6||heightMax<2.5)return
 let tested=0
 for(const h of [heightMax,2.75,2.5])for(const w of [Math.min(widthMax,cap/h),3.25,2.75]){
  if(w<2.6||w>widthMax||w*h>cap+.001)continue
  const xs:number[]=[]
  for(let x=inward(shell.left+.15);x+w<shell.right-.10&&xs.length<28;x+=.5)xs.push(x)
  if(attempt%2)xs.reverse()
  const back=side>0?below(shell.top-.15):inward(shell.bottom+.15)
  for(let i=0;i<13&&tested<300;i++)for(const x of xs){
   if(++tested>300)break
   const edge=back-side*i*.5,front=edge-side*h
   if(side>0?front<shell.bottom+2.65:front>shell.top-2.65)continue
   const q=box(x,Math.min(edge,front),x+w,Math.max(edge,front))
   if(!enclosed(d.outline,q,.105)||reserved(d,q,.13)||bays.some(v=>touches(v.bounds,q,.16))||f.fixtures.some(v=>touches(v.bounds,q,.12)||touches(v.approach,q,.12)))continue
   const door=gap(d,f,q,side,.5)
   if(door!==undefined)return {bounds:q,side,door}
  }
 }
}
/** Open kitchen is a real semantic floor region (with furniture), not a
 * wall-less bedroom or fake door. Reuse the exact same room objects/paths. */
function openKitchen(d:Design,f:Interior,bays:Bay[],area:Bounds):Bay|undefined{
 let tested=0
 for(const [w,h] of [[3.4,3.2],[3.75,2.8],[2.8,3.5],[3.0,2.8],[2.8,2.8]]){
  const candidates:XY[]=[]
  for(const y of [area.top-h-.25,area.bottom+.25,centre(area).y-h/2])for(const x of [area.left+.25,area.right-w-.25,centre(area).x-w/2])candidates.push({x:grid(x),y:grid(y)})
  for(let y=inward(area.bottom+.15);y+h<=area.top-.10&&candidates.length<160;y+=.75)for(let x=inward(area.left+.15);x+w<=area.right-.10&&candidates.length<160;x+=.75)candidates.push({x,y})
  for(const p of candidates){
   if(++tested>450)return
   const q=box(p.x,p.y,p.x+w,p.y+h)
   if(!boxInside(q,area,.04)||!enclosed(d.outline,q,.105)||bays.some(v=>touches(v.bounds,q,.10))||f.fixtures.some(v=>touches(v.bounds,q,.07)||touches(v.approach,q,.07)))continue
   return {bounds:q,side:1,door:0,kind:'kitchen',open:true}
  }
 }
}
/** v2: a real common room plus a bounded rear cluster. The hall is the actual
 * residual floor area (not a thin strip), with one opening per private bay.
 * Existing shell/shaft/reserved/door proofs remain the source of truth. */
function divideOpen(d:Design,f:Interior,attempt:number,spec:OpenProgram):Bay[]{
 const b=d.outline.bounds,rect=nearFacade(d),hall=f.zones[0],module=modules[spec.kind]
 hall.openKind=spec.kind;hall.label=d.program.kind==='laundry'?'Зал прачечной':module.label;hall.floor=module.floor
 if(attempt===8||!spec.rooms.length||width(b)<3||depth(b)<4.8||d.plan.area<22){f.openBounds=b;f.unplaced.push(...d.program.uses.map(u=>u.ref));return []}
 const rand=stream(d.seed,'open-rear-v2',d.plan.id,attempt),side=attempt===4||attempt===6?-1:1
 const proportion=spec.style==='domestic'?.43:spec.style==='retail'?.30:spec.style==='work'?.24:.26
 const cap=d.plan.area*spec.share,desiredDepth=Math.min(depth(b)-2.6,Math.max(2.7,depth(b)*(proportion-(attempt%4)*.035)))
 if(desiredDepth<2.5)return []
 const y=side>0?inward(b.top-desiredDepth):below(b.bottom+desiredDepth)
 const pad=rect?0:.25,spans=runs(d,f,side,y,b.left+pad,b.right-pad,true)
 const privateRooms=spec.rooms.slice()
 if(spec.style==='domestic'&&d.plan.area>180)privateRooms.push('bedroom','study')
 if(spec.style==='domestic'&&d.plan.area>330)privateRooms.push('bedroom','bath','dining')
 const choices=[...privateRooms,...d.program.uses.map(u=>u.room)],bays:Bay[]=[]
 let occupied=0
 // Prefer enough frontage for a kitchen + bedroom in a house; warehouse
 // office/tool rooms occupy a compact corner rather than the whole wall.
 const wanted=Math.max(1,Math.min(choices.length,Math.floor(width(b)/(spec.style==='domestic'?2.9:3.5)))-(attempt>=5?1:0))
 if(attempt%2===1)spans.reverse()
 for(const span of spans){
  const count=Math.min(wanted-bays.length,Math.floor((span.r-span.l)/2.65))
  if(count<1)continue
  const length=Math.min(span.r-span.l,count*spec.wide,(cap-occupied)/Math.max(2.5,desiredDepth))
  if(length<2.65)continue
  const n=Math.min(count,Math.floor(length/2.65)),from=attempt%2?(span.r-length):span.l
  let l=Math.abs(from-span.l)<.025?span.l:inward(from)
  for(let i=1;i<=n&&choices.length;i++){
   const end=i===n?from+length:from+length*i/n+(rand()-.5)*.28
   const r=Math.abs(end-span.r)<.025?span.r:below(end)
   if(r-l>=2.6){
    const bounds=split(d,f,l,r,y,side,rect,true)
    const area=bounds?width(bounds)*depth(bounds):0
    if(bounds&&occupied+area<=cap+.001){
     const door=gap(d,f,bounds,side,.38+rand()*.24)
     if(door!==undefined){bays.push({bounds,side,door,kind:choices.shift()!});occupied+=area}
    }
   }
   l=r
  }
  if(bays.length>=wanted)break
 }
 if(choices.length&&!bays.length){
  const compact=edgeRoom(d,f,bays,side,cap,spec.wide,attempt)
  if(compact){compact.kind=choices.shift()!;bays.push(compact)}
 }
 // Protect real tenant refs in mixed-use laundry: retain one genuine
 // room per compatible frontage, assign the nearest bay to that tenant.
 if(d.program.uses.length){
  const available=bays.slice()
  for(const tenant of d.program.uses){
   const entry=d.plan.walls.find(e=>e.id===tenant.frontage)??d.plan.walls.find(e=>e.id===d.plan.entry)
   const near=entry?local(d.frame,mid(entry)):centre(b)
   const bay=available.slice().sort((a,b)=>distance(centre(a.bounds),near)-distance(centre(b.bounds),near))[0]
   if(!bay){f.unplaced.push(tenant.ref);continue}
   bay.kind=tenant.room;bay.ref=tenant.ref;available.splice(available.indexOf(bay),1)
  }
  for(const [i,bay] of available.entries())bay.kind=privateRooms[i]??'utility'
 }
 const front=bays.length?(side>0?box(b.left,b.bottom,b.right,Math.min(...bays.map(v=>v.bounds.bottom))):box(b.left,Math.max(...bays.map(v=>v.bounds.top)),b.right,b.top)):b
 f.openBounds=front
 if(spec.style==='domestic'&&!bays.some(v=>v.kind==='kitchen')){
  const kitchen=openKitchen(d,f,bays,front)
  if(kitchen)bays.push(kitchen)
 }
 return bays
}
/** Divide strips along the central passage. Irregular wings reduce the usable depth of their own bays. */
export function divide(d:Design,f:Interior,attempt:number):Bay[]{
 const {program:p,outline:{bounds:b}}=d
 if(d.reference){
  f.spine=box(0,7.5,36,10.5)
  return hospital(d.plan.level>0)
 }
 const open=openInteriorVersion(d.interiorVersion)&&openProgram(p)
 if(open){
  if(compactInteriorVersion(d.interiorVersion)&&open.style==='domestic')return residentialRooms(d,f,attempt,open)
  return divideOpen(d,f,attempt,open)
 }
 if(attempt===8||width(b)<3||depth(b)<4.8){
  f.unplaced.push(...p.uses.map(u=>u.ref))
  return []
 }
 if(policeInterior(d))return policeBranchRooms(d,f,attempt)
 const rect=nearFacade(d)
 const available=width(b)-(rect?0:.5)
 const rand=stream(d.seed,'partitions',d.plan.id,attempt)
 const primary=d.plan.walls.find(w=>w.id===d.plan.entry)
 const suggestion=primary?local(d.frame,mid(primary)).y:centre(b).y
 const centreY=chooseSpine(d,attempt,suggestion)
 const middle=clamp(centreY,b.bottom+1.25,b.top-1.25)
 const corridor=Math.max(p.passage+.10,d.spawn.length?2.75:d.points.main?2.5:0)
 let lower=below(middle-corridor/2),upper=inward(middle+corridor/2)
 const primaryBox=f.fixtures.find(v=>v.binding==='main')?.bounds
 if(primaryBox&&primaryBox.top>lower&&primaryBox.bottom<upper&&depth(b)>=8){
  if(centre(primaryBox).y>=middle)lower=below(Math.min(lower,primaryBox.bottom-p.passage-.09))
  else upper=inward(Math.max(upper,primaryBox.top+p.passage+.09))
 }
 f.spine=box(b.left,lower,b.right,upper)
 const bands=+(lower>=b.bottom+2.5)+ +(upper<=b.top-2.5)
 const need=Math.ceil((p.rooms.length+p.uses.length)/Math.max(1,bands))
 const cols=clamp(need+(attempt%3===1?1:attempt%3===2?-1:0),1,Math.max(1,Math.floor(available/(attempt<3?3.5:2.75))))
 const total=Math.min(14,Math.max(cols+(p.rooms.length>3&&d.points.main?1:0),Math.ceil(available/(rect?10:6))))
 const bays:Bay[]=[]
 for(const side of [1,-1]){
  const y=side>0?upper:lower
  const pad=rect?0:.25
  const start=b.left+pad,end=b.right-pad
  for(const span of runs(d,f,side,y,start,end)){
   const size=span.r-span.l
   const count=clamp(Math.round(size/(available/total)),1,Math.max(1,Math.floor(size/3.05)))
   let l=span.l
   for(let i=1;i<=count;i++){
    const r=i===count?span.r:grid(span.l+size*i/count+(rand()-.5)*Math.min(.8,size/count*.22))
    if(r-l>=2.6){
     const bounds=split(d,f,l,r,y,side,rect)
     if(bounds){
      const x=gap(d,f,bounds,side,.35+.30*rand())
      if(x!==undefined)bays.push({bounds,side,door:x})
     }
    }
    l=r
   }
  }
 }
 // Alternate wings along the actual route from the lobby. Tenants prefer their own facade.
 const order=stream(d.seed,'program-orientation',d.plan.id)()>.5?1:-1
 bays.sort((a,b)=>a.bounds.left-b.bounds.left||order*(a.side-b.side))
 const availableRooms=bays.slice()
 for(const tenant of p.uses){
  if(availableRooms.length<=1){f.unplaced.push(tenant.ref);continue}
  const entrances=d.plan.walls.filter(w=>w.kind==='door')
  const nearest=entrances.find(e=>e.id===tenant.frontage)??entrances.find(e=>e.id!==d.plan.entry)??entrances[0]
  const near=nearest?local(d.frame,mid(nearest)):centre(b)
  const room=availableRooms.slice().sort((a,b)=>distance(centre(a.bounds),near)-distance(centre(b.bounds),near))[0]
  room.kind=tenant.room;room.ref=tenant.ref
  availableRooms.splice(availableRooms.indexOf(room),1)
 }
 const choices=p.rooms.slice()
 for(const b of availableRooms){
  let k=choices.shift()??(clinicalInterior(d)?(['ward','ward','exam','post','linen','bath','service'] as RoomKind[])[availableRooms.indexOf(b)%7]:p.kind==='apartments'||p.kind==='hotel'?'bedroom':p.kind==='hospital'?'ward':'utility')
  if(k==='ward'&&(width(b.bounds)-.2)*(depth(b.bounds)-.2)<8)k='treatment'
  b.kind=k
 }
 return clinicalInterior(d)?clinicalBranchRooms(d,f,bays,attempt):bays
}
function vertical(f:Interior,z:Zone,x:number,y:number,u:number){
 const ranges=[{y,u}]
 for(const s of f.walls){
  if(s.local.a.x!==x||s.local.b.x!==x)continue
  const bottom=s.bounds.bottom,top=s.bounds.top
  for(let i=ranges.length-1;i>=0;i--){
   const r=ranges[i]
   if(r.u<=bottom||r.y>=top)continue
   ranges.splice(i,1)
   if(r.y<bottom)ranges.push({y:r.y,u:bottom})
   if(r.u>top)ranges.push({y:top,u:r.u})
  }
 }
 for(const v of ranges)add(f,z,point(x,v.y),point(x,v.u),'inside')
}
/** V8 only: back-to-back rooms can share exactly one horizontal inside
 * seam, with both doors facing the separate hall routes. No duplicate wall. */
function horizontalBack(f:Interior,z:Zone,y:number,left:number,right:number){
 const ranges=[{l:left,r:right}]
 for(const s of f.walls){if(s.kind!=='inside'||s.local.a.y!==y||s.local.b.y!==y)continue
  const a=Math.min(s.local.a.x,s.local.b.x),b=Math.max(s.local.a.x,s.local.b.x)
  for(let i=ranges.length-1;i>=0;i--){const r=ranges[i];if(r.r<=a||r.l>=b)continue;ranges.splice(i,1);if(r.l<a)ranges.push({l:r.l,r:a});if(r.r>b)ranges.push({l:b,r:r.r})}
 }
 for(const r of ranges)add(f,z,point(r.l,y),point(r.r,y),'inside')
}
function add(f:Interior,z:Zone,a:XY,b:XY,kind:Partition['kind'],normal?:XY){
 if(distance(a,b)<.01)return
 const id=f.id+'/partition/'+f.walls.length
 const part:Partition={id,a:world(f.frame,a,f.level),b:world(f.frame,b,f.level),
  local:{a,b},bounds:between(a,b),level:f.level,room:z.id,owner:f.id,kind,interior:true}
 if(normal)part.normal={x:normal.x*f.frame.right.x+normal.y*f.frame.up.x,y:normal.x*f.frame.right.y+normal.y*f.frame.up.y}
 if(kind==='door'&&z.kind==='vault'){part.key=f.id+'/lock/shift';part.heavy=true}
 if(kind==='door'&&f.program.kind==='apartments'&&z.kind==='bedroom')part.key=f.id+'/lock/flat'
 if(kind==='door'||kind==='arch')z.door??=id
 f.walls.push(part)
 return part
}
function portal(f:Interior,z:Zone,x:number,y:number,s:number,w:number){
 const passage=z.kind==='living'||z.kind==='groceries'||z.kind==='reception'?'arch':'door'
 const e=add(f,z,point(x-w/2,y),point(x+w/2,y),passage,{x:0,y:s})!
 for(const k of [-1,1])f.goals.push({id:e.id+'/'+k,local:point(x,y+s*k*.78),type:'portal',cart:w>=1.2})
}
export function partition(d:Design,f:Interior,bays:Bay[]){
 const b=d.outline.bounds
 for(const [i,slot] of bays.entries()){
  const {bounds:r,kind,side:s}=slot
  const {left:l,bottom:bot,right:u,top}=r
  const m=modules[kind!]
  const z:Zone={id:f.id+'/zone/'+(i+1),kind:kind!,label:m.label,floor:m.floor,bounds:r,
   ref:slot.ref,centre:world(f.frame,centre(r),f.level)}
  f.zones.push(z)
  if(slot.open){z.open=true;continue}
  const y=s>0?bot:top,back=s>0?top:bot
  if(Math.abs(l-b.left)>.025)vertical(f,z,l,bot,top)
  if(Math.abs(u-b.right)>.025)vertical(f,z,u,bot,top)
  if(Math.abs(back-(s>0?b.top:b.bottom))>.025){if(contiguousPolice(d))horizontalBack(f,z,back,l,u);else add(f,z,point(l,back),point(u,back),'inside')}
  const w=d.program.vehicle||d.reference||policeInterior(d)?1.2:.9
  let p=l
  const glass=kind==='duty'
  for(const x of [slot.door,...(slot.extra?[slot.extra]:[])]){
   if(glass&&x-w/2-p>.75){
    add(f,z,point(p,y),point(p+.18,y),'inside')
    add(f,z,point(p+.18,y),point(x-w/2-.18,y),'glass')
    p=x-w/2-.18
   }
   add(f,z,point(p,y),point(x-w/2,y),'inside')
   portal(f,z,x,y,s,w)
   p=x+w/2
  }
  add(f,z,point(p,y),point(u,y),'inside')
 }
 for(const v of f.fixtures){
  const z=f.zones.find(q=>q.kind!=='hall'&&boxInside(v.bounds,q.bounds))
  if(z)v.room=z.id
 }
}
