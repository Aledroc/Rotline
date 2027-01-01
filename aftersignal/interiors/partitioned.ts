/** V10: program/entry graph first; contiguous orthogonal cells tile the
 * actual footprint. A cell is clipped by the native OSM shell, never a new
 * exterior. One physical shared boundary is built between adjacent roles. */
import {between,distance,stream,type Bounds,type XY} from '../worldgen/spatial.ts'
import {distance2,inShape} from '../worldgen/shape.ts'
import {box,boxHit,centre,corners,depth,enclosed,inBox,local,mid,width,world} from './geometry.ts'
import {modules,type FixtureKind,type RoomKind} from './presets.ts'
import type {Design,Interior,Partition,Zone} from './model.ts'
import {interiorPath} from './navigation.ts'
import {zoneContains} from './facade-aprons.ts'

type Role={kind:RoomKind|'hall',label?:string,open?:true,required?:FixtureKind}
type Graph={roles:Map<string,Role>,x:number[],y:number[],at:(x:number,y:number)=>string}
type Frame={w:number,h:number,to:(p:XY)=>XY,from:(p:XY)=>XY}
const EPS=.001,sort=(v:number[])=>[...new Set(v.map(v=>+v.toFixed(5)))].sort((a,b)=>a-b)
const bound=(x:number,l:number,h:number)=>Math.max(l,Math.min(h,x))
const open=(kind:RoomKind,label?:string,required?:FixtureKind):Role=>({kind,label,required,open:true})
const closed=(kind:RoomKind,label?:string,required?:FixtureKind):Role=>({kind,label,required})
const domestic=(d:Design)=>['house','detached','terrace','farm'].includes(d.program.kind)
export const partitionScope=(d:Design)=>!d.reference&&!d.program.secure&&d.plan.uses.length===1&&((domestic(d)&&d.plan.area>=80&&d.plan.area<=300&&d.plan.level===0&&d.shafts.length===0)||(d.program.kind==='office'&&d.plan.area>=200&&d.plan.area<=850))
function orient(d:Design,f:Interior):Frame|undefined{
 const b=d.outline.bounds,W=width(b),H=depth(b),entry=f.goals.find(g=>g.type==='entry'||g.type==='landing')?.local;if(!entry)return
 let spin=0
 if(domestic(d)){
  const ds=[entry.y-b.bottom,b.right-entry.x,b.top-entry.y,entry.x-b.left];spin=ds.indexOf(Math.min(...ds))
 }else if(H>=W)spin=entry.y-b.bottom>H*.5?2:0
 else spin=entry.x-b.left>W*.5?1:3
 const w=spin%2?H:W,h=spin%2?W:H
 function raw(p:XY){return spin===0?{x:p.x-b.left,y:p.y-b.bottom}:spin===1?{x:p.y-b.bottom,y:b.right-p.x}:spin===2?{x:b.right-p.x,y:b.top-p.y}:{x:b.top-p.y,y:p.x-b.left}}
 const mirror=domestic(d)&&raw(entry).x<w*.5
 const to=(p:XY)=>{const q=raw(p);return mirror?{x:w-q.x,y:q.y}:q}
 const from=(p:XY)=>{const x=mirror?w-p.x:p.x,y=p.y;return spin===0?{x:x+b.left,y:y+b.bottom}:spin===1?{x:b.right-y,y:x+b.bottom}:spin===2?{x:b.right-x,y:b.top-y}:{x:y+b.left,y:b.top-x}}
 return {w,h,to,from}
}
function cutChooser(d:Design,a:Frame,attempt:number){
 // Prefer real solid facade at a new shared seam. No pane is replaced by a
 // grid line just because the desired architectural size is a round number.
 const edges=d.plan.walls.map(e=>({kind:e.kind,a:a.to(local(d.frame,e.a)),b:a.to(local(d.frame,e.b))}))
 return (axis:'x'|'y',target:number,lo:number,hi:number,span?:[number,number])=>{
  if(lo>=hi)return (lo+hi)/2
  const desired=bound(target,lo,hi),offsets=[0,-.18,.18,-.36,.36,-.54,.54,-.72,.72,-.9,.9,-1.08,1.08,-1.26,1.26],ranked:number[]=[]
  for(const off of offsets){const n=bound(desired+off,lo,hi);ranked.push(n)}
  // Midpoints of genuine solid spans intersecting the proposed cut axis.
  const perp=axis==='x'?'y':'x',relevant=(e:typeof edges[number])=>!span||Math.min(e.a[perp],e.b[perp])<=span[1]+.01&&Math.max(e.a[perp],e.b[perp])>=span[0]-.01
  for(const e of edges)if(relevant(e)&&e.kind==='wall'&&Math.abs(e.a[axis]-e.b[axis])>.10){const n=(e.a[axis]+e.b[axis])/2;if(Math.abs(n-desired)<1.45&&n>=lo&&n<=hi)ranked.push(n)}
  const score=(n:number)=>{let hit=0
   for(const e of edges){if(!relevant(e)||e.kind==='wall'||Math.abs(e.a[axis]-e.b[axis])<.10)continue
    const low=Math.min(e.a[axis],e.b[axis]),high=Math.max(e.a[axis],e.b[axis]);if(n>=low-.13&&n<=high+.13)hit+=e.kind==='window'?2:5}
   return hit*4+Math.abs(n-desired)}
  const list=sort(ranked).sort((a,b)=>score(a)-score(b)||a-b)
  // Small bounded alternatives, not searching thousands of room placements.
  return list[Math.min(attempt%3,list.length-1)]??desired
 }
}
function makeHome(d:Design,f:Interior,a:Frame,attempt:number):Graph|undefined{
 const {w,h}=a,cut=cutChooser(d,a,attempt),entry=a.to(f.goals.find(g=>g.type==='entry')!.local),roles=new Map<string,Role>()
 const add=(id:string,r:Role)=>roles.set(id,r)
 add('hall',{kind:'hall',label:'Прихожая и короткий проход'});add('entry',open('utility','Прихожая'));add('living',open('living','Гостиная','couch'));add('kitchen',open('kitchen','Кухня','sink'));add('dining',open('dining','Столовая','table'));add('bed1',closed('bedroom','Спальня','cot'));add('bed2',closed('bedroom','Спальня','cot'));add('bath',closed('bath','Санузел','sink'))
 const actualReserved=Math.max(0,...f.goals.filter(q=>q.type==='reserved').map(q=>a.to(q.local).y+.45),...f.fixtures.flatMap(v=>corners(v.bounds).map(q=>a.to(q).y+.24)))
 const frontTarget=bound(Math.max(h*.44,actualReserved),4.5,h-3.85),notches=d.outline.edges.flatMap(e=>[a.to(e.a).y,a.to(e.b).y]).filter(n=>Math.abs(n-frontTarget)<.65&&n>=actualReserved&&n>3.7&&n<h-3.8).sort((a,b)=>Math.abs(a-frontTarget)-Math.abs(b-frontTarget)),front=notches[0]??frontTarget,split=cut('x',w*.42,3.0,w-4.5),entryDepth=bound(front*.30,1.5,2.1),entryX=bound(entry.x-1.6,split+.35,w-1.4)
 if(w<8.3||h<8.0||front<3.6)return
 if(d.plan.area<142||h-front<6.7||w<11){
  const right=cut('x',split+2.0,split+1.5,w-2.8),wet=cut('y',front+bound((h-front)*.38,1.6,2.4),front+1.35,h-2.4),kitchenCut=cut('y',front*.55,2.3,front-.65)
  return {roles,x:[0,split,right,entryX,w],y:[0,entryDepth,kitchenCut,front,wet,h],at:(x,y)=>{
   if(y<front){if(x>=entryX&&y<entryDepth)return 'entry';if(x<split)return y<kitchenCut?'kitchen':'dining';return 'living'}
   if(x<split)return 'bed1';if(x>=right)return 'bed2';return y<wet?'hall':'bath'
  }}
 }
 // Deep/irregular home: day zone follows the actual entrance, compact
 // private passage is an explicit T/bent core, wet facilities on one side.
 const left=cut('x',bound(w*.345,3.3,w-7),3.05,w-6.5),right=cut('x',bound(w*.69,left+3.7,w-3.2),left+3.4,w-2.85),wet=cut('x',right-bound(w*.14,1.65,2.15),left+1.9,right-1.35)
 const depthPrivate=h-front,lower=cut('y',front*.56,2.3,front-1.5),lowHall=front+bound(depthPrivate*.19,1.82,2.1),leftSplit=cut('y',front+depthPrivate*.34,lowHall+.12,h-3.4,[0,left+.1]),upperHall=cut('y',front+depthPrivate*.43,leftSplit+.35,h-3.1,[right-.1,w]),back=cut('y',front+depthPrivate*.60,upperHall+1.82,h-2.45),westEnd=cut('y',front+depthPrivate*.66,back+.20,h-.6),dayX=cut('x',w*.585,left+1.5,right+.1)
 if(right-left<3.1||wet-left<1.8||right-wet<1.3||back-upperHall<1.60)return
 roles.set('living',open('living','Гостевая зона','chair'));add('study',closed('study','Рабочий кабинет','desk'));add('family',open('living','Семейная зона отдыха','couch'));add('bed3',closed('bedroom','Спальня','cot'))
 return {roles,x:[0,left,wet,right,entryX,dayX,w],y:[0,entryDepth,lower,front,lowHall,leftSplit,upperHall,back,westEnd,h],at:(x,y)=>{
  if(y<lower){if(x>=entryX&&y<entryDepth)return 'entry';return 'living'}
  if(y<front)return x<dayX?'kitchen':'dining'
  if(y<lowHall)return x<left?'study':x<right?'hall':'family'
  if(y<leftSplit)return x<left?'study':x<wet?'bath':x<right?'hall':'family'
  if(y<upperHall)return x<left?'bed1':x<wet?'bath':x<right?'hall':'family'
  if(y<back)return x<left?'bed1':x<right?'hall':'bed3'
  if(y<westEnd&&x<left)return 'bed1';return x<right?'bed2':'bed3'
 }}
}
function makeOffice(d:Design,f:Interior,a:Frame,attempt:number):Graph|undefined{
 const {w,h}=a,cut=cutChooser(d,a,attempt);if(w<9.5||h<17)return
 const roles=new Map<string,Role>([['hall',{kind:'hall',label:'Основной проход'}],['reception',open('reception',d.plan.level?'Открытая рабочая зона':'Приёмная','desk')],['waiting',open('waiting',d.plan.level?'Зона ожидания':'Зал ожидания','bench')],['stairs',open('landing','Лестничный вестибюль')],['utility',closed('utility','Хозяйственное помещение','basket')]])
 const actualLanding=f.goals.filter(g=>g.type==='landing').map(g=>a.to(g.local)),actualMain=f.goals.filter(g=>g.type==='reserved').map(g=>a.to(g.local)),front=cut('y',bound(Math.max(6.2,...actualLanding.map(p=>p.y+2.45),...actualMain.map(p=>p.y+2.0)),6.1,h*.43),5.0,h-8.5)
 const corridor=bound(w*.17,2.1,2.6),left=cut('x',(w-corridor)/2,3.0,w-6),right=cut('x',left+corridor,left+2.05,w-3.05)
 const stairCut=cut('x',bound(Math.max(w*.30,...actualLanding.filter(p=>p.y<front).map(p=>p.x+.65)),2.8,left-.8),2.5,left-.3),utilityEnd=cut('y',bound(Math.min(front*.46,...actualLanding.filter(p=>p.x<stairCut).map(p=>p.y-1.8)),2.3,front-2.15),2.0,front-2.0),publicCut=cut('x',w*.72,right+.65,w-2.55)
 if(front>h-8||left<3||right-left<2.0||w-right<3)return
 const secondary=f.goals.filter(g=>g.type==='entry').slice(1).map(g=>a.to(g.local)).find(p=>p.y>front-.3&&(p.x<left||p.x>right))
 const gaps:{left?:[number,number],right?:[number,number]}={}
 if(secondary){const side=secondary.x<left?'left':'right',lo=Math.max(front,secondary.y-1.2),hi=Math.min(h,secondary.y+1.2);gaps[side]=[lo-front<2.5?front:lo,h-hi<2.5?h:hi]}
 const leftKinds:RoomKind[]=['staff','meeting','office','records','break','server'],rightKinds:RoomKind[]=['office','study','meeting','bath','utility','archive']
 const required:Partial<Record<RoomKind,FixtureKind>>={staff:'locker',meeting:'table',office:'desk',study:'desk',records:'desk',break:'table',server:'fuse',bath:'sink',utility:'basket',archive:'files'}
 const y:number[]=[0,utilityEnd,front,h],x=[0,left,right,stairCut,publicCut,w]
 type Row={from:number,to:number,id:string}
 function bank(side:'left'|'right',kinds:RoomKind[]){const result:Row[]=[];let serial=0;const gap=gaps[side],parts=gap?[[front,gap[0]],[gap[1],h]]:[[front,h]];if(gap){y.push(...gap);result.push({from:gap[0],to:gap[1],id:'hall'})}
  for(const [a0,b0] of parts){const length=b0-a0;if(length<2.7){if(length>.01){result.push({from:a0,to:b0,id:'hall'});y.push(a0,b0)}continue}
   const n=bound(Math.round(length/(d.plan.area>400?5.4:5.0)),1,7);let at=a0
   for(let i=0;i<n;i++){const end=i===n-1?b0:cut('y',a0+length*(i+1)/n,at+2.7,b0-2.7*(n-i-1)),kind=kinds[Math.min(serial,kinds.length-1)],id=side+'/'+serial++;if(kind==='bath'&&end-at>=4.5){const wetEnd=(at+end)/2;roles.set(id,closed('bath','Санитарная зона','sink'));roles.set(id+'/clean',closed('utility','Уборочная','sink'));y.push(at,wetEnd,end);result.push({from:at,to:wetEnd,id},{from:wetEnd,to:end,id:id+'/clean'})}else{roles.set(id,closed(kind,undefined,required[kind]));y.push(at,end);result.push({from:at,to:end,id})}at=end}
  }return result}
 const leftRows=bank('left',leftKinds),rightRows=bank('right',rightKinds)
 return {roles,x,y,at:(x,y)=>{if(y<front){if(x<stairCut)return y<utilityEnd?'utility':'stairs';return x<publicCut?'reception':'waiting'}if(x>=left&&x<right)return 'hall';const rows=x<left?leftRows:rightRows;return rows.find(r=>y>=r.from-EPS&&y<r.to+EPS)?.id??'hall'}}
}
function rectIn(a:Frame,x0:number,y0:number,x1:number,y1:number){const ps=[a.from({x:x0,y:y0}),a.from({x:x1,y:y1})];return box(Math.min(ps[0].x,ps[1].x),Math.min(ps[0].y,ps[1].y),Math.max(ps[0].x,ps[1].x),Math.max(ps[0].y,ps[1].y))}
/** Largest native rectangular furnishing core inside a contiguous assigned
 * region and actual shell. Raster only generation, bounds/paths exact after. */
function core(d:Design,regions:Bounds[],step=.25){
 const b={left:Math.min(...regions.map(r=>r.left)),right:Math.max(...regions.map(r=>r.right)),bottom:Math.min(...regions.map(r=>r.bottom)),top:Math.max(...regions.map(r=>r.top))},nx=Math.max(1,Math.floor(width(b)/step)),ny=Math.max(1,Math.floor(depth(b)/step));if(nx>240||ny>240)return
 const hist=new Array<number>(nx).fill(0);let best:Bounds|undefined,bestN=0
 for(let row=0;row<ny;row++){
  for(let col=0;col<nx;col++){const q={x:b.left+(col+.5)*step,y:b.bottom+(row+.5)*step};hist[col]=regions.some(r=>inBox(q,r))&&enclosed(d.outline,box(q.x-step*.51,q.y-step*.51,q.x+step*.51,q.y+step*.51),.045)?hist[col]+1:0}
  const stack:number[]=[]
  for(let col=0;col<=nx;col++){const h=col===nx?0:hist[col];while(stack.length&&hist[stack.at(-1)!]>h){const i=stack.pop()!,left=(stack.at(-1)??-1)+1,n=hist[i]*(col-left);if(n>bestN){const r=box(b.left+left*step,b.bottom+(row-hist[i]+1)*step,b.left+col*step,b.bottom+(row+1)*step);const q=box(r.left+.028,r.bottom+.028,r.right-.028,r.top-.028);if(enclosed(d.outline,q,.045)){bestN=n;best=q}}}stack.push(col)}
 }
 return best
}
type Edge={a:XY,b:XY,left:string,right:string,n:XY}
function insideParts(d:Design,a:XY,b:XY,n:XY){const dx=b.x-a.x,dy=b.y-a.y,len=distance(a,b),u={x:dx/len,y:dy/len},cuts=[0,len];if(len<EPS)return []
 for(const e of d.outline.edges){const v={x:e.b.x-e.a.x,y:e.b.y-e.a.y},den=u.x*v.y-u.y*v.x;if(Math.abs(den)<1e-8)continue;const q={x:e.a.x-a.x,y:e.a.y-a.y},t=(q.x*v.y-q.y*v.x)/den,s=(q.x*u.y-q.y*u.x)/den;if(t>EPS&&t<len-EPS&&s>=-EPS&&s<=1+EPS)cuts.push(t)}
 const at=(t:number)=>({x:a.x+u.x*t,y:a.y+u.y*t}),rows=sort(cuts),out:{a:XY,b:XY}[]=[]
 for(let i=1;i<rows.length;i++){const m=at((rows[i-1]+rows[i])/2);if(inShape({x:m.x+n.x*.035,y:m.y+n.y*.035},d.outline.shape)&&inShape({x:m.x-n.x*.035,y:m.y-n.y*.035},d.outline.shape))out.push({a:at(rows[i-1]),b:at(rows[i])})}
 return out
}
const pair=(a:string,b:string)=>a<b?a+'\0'+b:b+'\0'+a
function mergeRects(input:Bounds[]){const result=input.slice();let progress=true
 while(progress){progress=false;outer:for(let i=0;i<result.length;i++)for(let j=i+1;j<result.length;j++){const a=result[i],b=result[j],same=(x:number,y:number)=>Math.abs(x-y)<EPS;let joined:Bounds|undefined
  if(same(a.bottom,b.bottom)&&same(a.top,b.top)&&(same(a.right,b.left)||same(b.right,a.left)))joined=box(Math.min(a.left,b.left),a.bottom,Math.max(a.right,b.right),a.top)
  if(same(a.left,b.left)&&same(a.right,b.right)&&(same(a.top,b.bottom)||same(b.top,a.bottom)))joined=box(a.left,Math.min(a.bottom,b.bottom),a.right,Math.max(a.top,b.top))
  if(joined){result.splice(j,1);result[i]=joined;progress=true;break outer}}
 }return result}

function addWall(f:Interior,z:Zone,a:XY,b:XY,kind:Partition['kind'],normal?:XY,other?:Zone){
 if(distance(a,b)<.025)return
 const id=f.id+'/partition/'+f.walls.length,e:Partition={id,a:world(f.frame,a,f.level),b:world(f.frame,b,f.level),local:{a,b},bounds:between(a,b),level:f.level,room:z.id,owner:f.id,kind,interior:true}
 if(normal)e.normal={x:normal.x*f.frame.right.x+normal.y*f.frame.up.x,y:normal.x*f.frame.right.y+normal.y*f.frame.up.y}
 if(other)e.links=[z.id,other.id]
 if(kind==='door'||kind==='arch')z.door??=id
 f.walls.push(e);return e
}
/** Return a precise reason rather than retaining unreachable/wall-free fake rooms. */
export function partitioned(d:Design,f:Interior,attempt:number):string|undefined{
 const orientation=orient(d,f);if(!orientation)return 'Нет ориентации входа'
 const g=domestic(d)?makeHome(d,f,orientation,attempt):makeOffice(d,f,orientation,attempt);if(!g)return 'Не помещается архитектурная программа'
 const xs=sort(g.x),ys=sort(g.y),cells=new Map<string,Bounds[]>(),ids:string[][]=[]
 for(let j=0;j<ys.length-1;j++){ids[j]=[];for(let i=0;i<xs.length-1;i++){const id=g.at((xs[i]+xs[i+1])/2,(ys[j]+ys[j+1])/2);ids[j][i]=id;const b=rectIn(orientation,xs[i],ys[j],xs[i+1],ys[j+1]);(cells.get(id)??cells.set(id,[]).get(id)!).push(b)}}
 const vn={x:orientation.from({x:1,y:0}).x-orientation.from({x:0,y:0}).x,y:orientation.from({x:1,y:0}).y-orientation.from({x:0,y:0}).y},hn={x:orientation.from({x:0,y:1}).x-orientation.from({x:0,y:0}).x,y:orientation.from({x:0,y:1}).y-orientation.from({x:0,y:0}).y}
 const step=Math.max(.25,Math.ceil(Math.max(width(d.outline.bounds),depth(d.outline.bounds))/160*4)/4)
 // A notched shell can eliminate a proposed small study/entry. Absorb only
 // across a measured shared traversable seam, never keep an inaccessible nub.
 const optional=new Set(['study','entry','family','dining','utility'])
 if(domestic(d)&&g.roles.has('bed3')){const beds=['bed1','bed2','bed3'].map(id=>({id,b:cells.has(id)?core(d,mergeRects(cells.get(id)!),step):undefined}));if(beds.filter(v=>v.b&&width(v.b)*depth(v.b)>=7.0).length>=2)for(const v of beds.filter(v=>!v.b||width(v.b)*depth(v.b)<7.0))optional.add(v.id)}
 for(const [id,regions] of [...cells]){if(!optional.has(id))continue;const b=core(d,mergeRects(regions),step);if(b&&width(b)*depth(b)>=(id==='entry'?2.0:id.startsWith('bed')?7.0:6.0))continue
  const contacts=new Map<string,number>(),contact=(other:string,a:XY,b:XY,n:XY)=>{if(other===id||!cells.has(other))return;const length=insideParts(d,a,b,n).reduce((sum,e)=>sum+distance(e.a,e.b),0);if(length>.1)contacts.set(other,(contacts.get(other)??0)+length)}
  for(let j=0;j<ys.length-1;j++)for(let i=0;i<xs.length-1;i++)if(ids[j][i]===id){if(i>0)contact(ids[j][i-1],orientation.from({x:xs[i],y:ys[j]}),orientation.from({x:xs[i],y:ys[j+1]}),vn);if(i+1<xs.length-1)contact(ids[j][i+1],orientation.from({x:xs[i+1],y:ys[j]}),orientation.from({x:xs[i+1],y:ys[j+1]}),vn);if(j>0)contact(ids[j-1][i],orientation.from({x:xs[i],y:ys[j]}),orientation.from({x:xs[i+1],y:ys[j]}),hn);if(j+1<ys.length-1)contact(ids[j+1][i],orientation.from({x:xs[i],y:ys[j+1]}),orientation.from({x:xs[i+1],y:ys[j+1]}),hn)}
  const sameOpen=(n:string)=>!!g.roles.get(n)?.open===!!g.roles.get(id)?.open,actual=[...contacts].sort((a,b)=>(b[1]+(sameOpen(b[0])?.75:0))-(a[1]+(sameOpen(a[0])?.75:0))||a[0].localeCompare(b[0]))[0]?.[0]
  if(!actual)continue;cells.get(actual)!.push(...regions);cells.delete(id);for(const row of ids)for(let i=0;i<row.length;i++)if(row[i]===id)row[i]=actual
 }
 const zones=new Map<string,Zone>();f.architecture=10;f.openLinks=[]
 for(const [id,rawRegions] of cells){const role=g.roles.get(id);if(!role)return 'Нет назначения участка';const regions=mergeRects(rawRegions),b=core(d,regions,step);if(!b)continue
  const area=width(b)*depth(b),need=role.kind==='hall'||role.kind==='landing'||id==='entry'?1.0:role.kind==='bath'||role.kind==='utility'?3.0:role.kind==='bedroom'?7.0:6.0
  if(area<need){if(id==='entry'&&area>.4){/* open porch niche */}else return 'Непригодное ядро '+id+' '+area.toFixed(1)}
  const z:Zone=id==='hall'?f.zones[0]:{id:f.id+'/zone/'+(f.zones.length),kind:role.kind,label:role.label??modules[role.kind as RoomKind].label,floor:role.kind==='hall'?'public':modules[role.kind as RoomKind].floor,bounds:b,centre:world(f.frame,centre(b),f.level)}
  z.bounds=b;z.regions=regions;z.centre=world(f.frame,centre(b),f.level);z.label=role.label??z.label;if(role.open)z.open=true;zones.set(id,z);if(id!=='hall')f.zones.push(z)
 }
 if(!zones.has('hall'))return 'Нет реального прохода'
 const b=d.outline.bounds,probe=Math.max(.125,Math.ceil(Math.max(width(b),depth(b))/180*8)/8)
 for(let y=b.bottom+probe/2;y<b.top;y+=probe)for(let x=b.left+probe/2;x<b.right;x+=probe){const q={x,y};if(inShape(q,d.outline.shape)&&f.zones.filter(z=>zoneContains(z,q)).length!==1)return 'Не разделена реальная площадь этажа'}
 // Adjacent cell edges generated once. Merge along collinear edges with
 // the same two real roles; outside shell pieces are never physical walls.
 const raw:Edge[]=[];const add=(a:XY,b:XY,left:string,right:string,n:XY)=>{if(left===right||!zones.has(left)||!zones.has(right))return;for(const e of insideParts(d,a,b,n))raw.push({...e,left,right,n})}
 for(let j=0;j<ys.length-1;j++)for(let i=0;i<xs.length-1;i++){if(i+1<xs.length-1)add(orientation.from({x:xs[i+1],y:ys[j]}),orientation.from({x:xs[i+1],y:ys[j+1]}),ids[j][i],ids[j][i+1],vn);if(j+1<ys.length-1)add(orientation.from({x:xs[i],y:ys[j+1]}),orientation.from({x:xs[i+1],y:ys[j+1]}),ids[j][i],ids[j+1][i],hn)}
 const merged:Edge[]=[]
 for(const e of raw){const collinear=(x:Edge)=>x.left===e.left&&x.right===e.right&&Math.abs(x.n.x-e.n.x)<EPS&&Math.abs(x.n.y-e.n.y)<EPS;const last=merged.find(x=>collinear(x)&&distance(x.b,e.a)<.018);if(last)last.b=e.b;else{const next=merged.find(x=>collinear(x)&&distance(x.a,e.b)<.018);if(next)next.a=e.a;else merged.push(e)}}
 const isOpen=(id:string)=>id==='hall'||!!g.roles.get(id)?.open
 const links=new Set<string>(),doors=new Map<Edge,{at:number,width:number,owner:string}>(),doorW=domestic(d)?.9:1.2
 for(const [id,z] of zones){if(isOpen(id))continue
  const candidates=merged.filter(e=>(e.left===id&&isOpen(e.right)||e.right===id&&isOpen(e.left))&&distance(e.a,e.b)>doorW+.72).sort((a,b)=>distance(b.a,b.b)-distance(a.a,a.b))
  let done=false
  for(const e of candidates){const len=distance(e.a,e.b),u={x:(e.b.x-e.a.x)/len,y:(e.b.y-e.a.y)/len},sign=e.right===id?1:-1
   for(const ratio of [.5,.32,.68,.22,.78]){const at=bound(len*ratio,doorW/2+.34,len-doorW/2-.34),q={x:e.a.x+u.x*at,y:e.a.y+u.y*at},normal={x:e.n.x*sign,y:e.n.y*sign},inside={x:q.x+normal.x*.84,y:q.y+normal.y*.84},outside={x:q.x-normal.x*.84,y:q.y-normal.y*.84},other=zones.get(e.right===id?e.left:e.right)!
    if(!zoneContains(z,inside)||!zoneContains(other,outside)||!inShape(inside,d.outline.shape)||!inShape(outside,d.outline.shape)||f.fixtures.some(v=>boxHit(outside,inside,between(outside,inside),v.bounds,.44)||inBox(q,v.approach,-.1)))continue
    doors.set(e,{at,width:doorW,owner:id});done=true;break
   }if(done)break
  }
  if(!done)return 'Нет общей физической двери '+id
 }
 for(const e of merged){const A=zones.get(e.left)!,B=zones.get(e.right)!,len=distance(e.a,e.b)
  if(isOpen(e.left)&&isOpen(e.right)){if(len>=.84){const key=pair(e.left,e.right),q=mid(e),row={a:A.id,b:B.id,width:len,localA:{x:q.x-e.n.x*.55,y:q.y-e.n.y*.55},localB:{x:q.x+e.n.x*.55,y:q.y+e.n.y*.55}};if(!links.has(key)){links.add(key);f.openLinks!.push(row)}else{const old=f.openLinks!.findIndex(v=>pair(v.a,v.b)===pair(A.id,B.id));if(old>=0&&f.openLinks![old].width<len)f.openLinks![old]=row}}continue}
  const door=doors.get(e),u={x:(e.b.x-e.a.x)/len,y:(e.b.y-e.a.y)/len},at=(t:number)=>({x:e.a.x+u.x*t,y:e.a.y+u.y*t})
  if(!door){addWall(f,A,e.a,e.b,'inside');continue}
  const z=zones.get(door.owner)!,other=z===A?B:A,normal=z===B?e.n:{x:-e.n.x,y:-e.n.y},lo=door.at-door.width/2,hi=door.at+door.width/2
  addWall(f,z,e.a,at(lo),'inside');const p=addWall(f,z,at(lo),at(hi),'door',normal,other)!;addWall(f,z,at(hi),e.b,'inside')
  const q=at(door.at);for(const sign of [-1,1])f.goals.push({id:p.id+'/'+sign,type:'portal',local:{x:q.x+normal.x*sign*.84,y:q.y+normal.y*sign*.84},cart:door.width>=1.2})
 }
 // The immutable equipment, stairs and actual binding retain identities;
 // assign them to their actual physical zone, not the former residual hall.
 for(const v of f.fixtures){const q=centre(v.bounds),z=f.zones.find(z=>zoneContains(z,q));if(!z)return 'Оборудование вне зоны '+v.kind;if(v.binding==='main'&&!z.open&&z.kind!=='hall')return 'Основной доступ не в общей зоне';v.room=z.id}
 // Reserve the real entry/landing-to-portal route BEFORE furnishing. Only
 // open-room furniture must avoid this skeleton; closed rooms get their own
 // actual checked approach at the final validation stage.
 const entry=f.goals.find(g=>g.type==='entry'||g.type==='landing');if(!entry)return 'Нет входа';f.hallRoutes=[]
 // One actual route from the real entry to the nearest private/core portal.
 // Once within the deliberately unfurnished passage every branch is clear;
 // reserving independent fan-shaped paths through the living room for all
 // doors would artificially prohibit the proper day furniture.
 const central=f.zones[0],primary=f.goals.filter(g=>g.type==='portal'&&zoneContains(central,g.local)).sort((a,b)=>distance(entry.local,a.local)-distance(entry.local,b.local))[0]??{id:'common-centre',local:centre(central.bounds),type:'reserved' as const}
 for(const g of [primary,...f.goals.filter(g=>g.type==='entry'||g.type==='landing'||g.type==='reserved')]){
  const target=f.zones.find(z=>zoneContains(z,g.local));if(!target||target.kind!=='hall'&&!target.open)continue
  const path=interiorPath(f,world(f.frame,entry.local,f.level),world(f.frame,g.local,f.level));if(!path)return 'Не связан вход и проход '+g.id
  for(let i=1;i<path.length;i++)f.hallRoutes.push({a:local(f.frame,path[i-1]),b:local(f.frame,path[i])})
 }
 return
}
