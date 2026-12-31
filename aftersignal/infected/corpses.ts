/** Visual information of one confirmed death, stored only on its existing
 * infected/<uid> remains root. No mob, inventory entry or timer is created. */
import type {Mob} from '../sim.ts'
import type {Ledger,Root} from '../inventory/model.ts'
import type {Position} from '../worldgen/scene.ts'
import type {Form} from './forms.ts'
import type {Origin} from './origin.ts'
import {isAppearanceForm} from './appearance.ts'
export type CorpseLook={uid:string,at:number,yaw:number,form?:Form,appearanceForm?:Form,origin?:Origin,arms?:[number,number],legs?:[number,number]}
export type CorpseVisual=CorpseLook&Position
export const corpseLimit=120
const forms=new Set(['ordinary','fresh','limping','heavy','crawling','caller'])
const origins=new Set(['technician','officer','patient','medical','visitor','resident','shopper'])
function hash(key:string){let n=2166136261;for(let i=0;i<key.length;i++)n=Math.imul(n^key.charCodeAt(i),16777619);return n>>>0}
function limbs(value:unknown):[number,number]|undefined{
 if(!Array.isArray(value)||value.length!==2||!value.every(v=>Number.isFinite(v)&&v>=0&&v<=45))return
 return [value[0],value[1]]
}
/** Return undefined for legacy/invalid roots rather than invent a body. */
function read(root:Root):CorpseVisual|undefined{
 const look=root.infectedCorpse,where=root.where
 if(root.kind!=='remains'||root.unavailable||!look||!where||
    typeof look.uid!=='string'||root.id!=='infected/'+look.uid||
    !Number.isSafeInteger(look.at)||look.at<0||!Number.isFinite(look.yaw)||
    !Number.isFinite(where.x)||!Number.isFinite(where.y))return
 return {uid:look.uid,at:look.at,yaw:look.yaw,x:where.x,y:where.y,level:where.level??0,
  ...(where.track?{track:{...where.track}}:{}),
  ...(look.form&&forms.has(look.form)?{form:look.form}:{}),
  ...(isAppearanceForm(look.appearanceForm)?{appearanceForm:look.appearanceForm}:{}),
  ...(look.origin&&origins.has(look.origin)?{origin:look.origin}:{}),
  ...(limbs(look.arms)?{arms:limbs(look.arms)}:{}),...(limbs(look.legs)?{legs:limbs(look.legs)}:{})}
}
const cellSize=16,cellLimit=192,checkLimit=384,maxRadius=256
const cell=(p:Position)=>Math.floor(p.x/cellSize)+':'+Math.floor(p.y/cellSize)+':'+(p.level??0)+':'+(p.track?.deck??0)
type Entry={root:Root,look:CorpseVisual}
class Index{
 cells=new Map<string,Entry[]>()
 private ranked=new Map<string,Entry[]>()
 private cellRevisions=new Map<string,number>()
 revision=0
 constructor(store:Ledger){for(const root of Object.values(store.roots))this.insert(root,false)}
 insert(root:Root,count=true){
  const look=read(root);if(!look)return
  const key=cell(look),rows=this.cells.get(key)??[]
  if(rows.some(row=>row.root===root))return
  const entry={root,look}
  if(rows.length<cellLimit)rows.push(entry)
  else{
   let oldest=0
   for(let i=1;i<rows.length;i++)if(rows[i].look.at<rows[oldest].look.at||
      rows[i].look.at===rows[oldest].look.at&&rows[i].look.uid<rows[oldest].look.uid)oldest=i
   if(look.at<rows[oldest].look.at||look.at===rows[oldest].look.at&&look.uid<rows[oldest].look.uid)return
   rows[oldest]=entry
  }
  this.cells.set(key,rows)
  if(count){
   this.revision++;this.cellRevisions.set(key,this.revision)
   for(const cached of this.ranked.keys())if(cached.startsWith(key+'|'))this.ranked.delete(cached)
  }
 }
 /** Monotonic maximum revision of the conservative view-cell rectangle.
  * A death elsewhere never invalidates local exact visibility. */
 regionRevision(x0:number,y0:number,x1:number,y1:number,level:number,deck:number){
  let latest=0
  for(let x=x0;x<=x1;x++)for(let y=y0;y<=y1;y++)latest=Math.max(latest,this.cellRevisions.get(x+':'+y+':'+level+':'+deck)??0)
  return latest
 }
 ordered(key:string,rows:Entry[],rank:Position){
  const id=key+'|'+rank.x+':'+rank.y;let found=this.ranked.get(id)
  if(found)return found
  found=rows.slice().sort((a,b)=>distance(rank,a.look)-distance(rank,b.look)||(a.look.uid<b.look.uid?-1:1))
  if(this.ranked.size>=128)this.ranked.delete(this.ranked.keys().next().value!)
  this.ranked.set(id,found);return found
 }
}
const indexes=new WeakMap<Ledger,Index>()
function index(store:Ledger){let value=indexes.get(store);if(!value){value=new Index(store);indexes.set(store,value)}return value}
/** Call after the ordinary stock release. Repeated release preserves original
 * timestamp, wounds and facing, even if a later call mutates the removed mob. */
export function recordCorpse(store:Ledger,root:Root,m:Mob,t:number){
 if(m.hp>0||!Number.isFinite(m.hp)||!Number.isSafeInteger(t)||t<0||!m.uid||root.id!=='infected/'+m.uid||root.kind!=='remains'||root.unavailable||root.infectedCorpse)return
 const yaw=Number.isFinite(m.sight?.yaw)?m.sight!.yaw:(hash(m.uid)%8)*Math.PI/4
 const arms=limbs(m.arms),legs=limbs(m.legs)
 root.infectedCorpse={uid:m.uid,at:t,yaw,...(m.form?{form:m.form}:{}),...(isAppearanceForm(m.appearanceForm)?{appearanceForm:m.appearanceForm}:{}),...(m.origin?{origin:m.origin}:{}),...(arms?{arms}:{}),...(legs?{legs}:{})}
 indexes.get(store)?.insert(root)
}
const distance=(a:Position,b:Position)=>(a.x-b.x)**2+(a.y-b.y)**2
/** Cells are a runtime index, not a second live population. The nearest cell
 * order and independent budgets bound the work even in a dense old kill site.
 * The cosmetic budget never removes roots/items from the persistent ledger. */
function select(store:Ledger,idx:Index,actor:Position,radius:number,visible:(a:Position,b:Position)=>boolean){
 if(!idx.cells.size)return []
 const rank={x:Math.floor(actor.x/2)*2+1,y:Math.floor(actor.y/2)*2+1}
 const level=actor.level??0,deck=actor.track?.deck??0,r2=radius*radius,cells:{rows:Entry[],near:number,key:string}[]=[]
 for(let x=Math.floor((actor.x-radius)/cellSize);x<=Math.floor((actor.x+radius)/cellSize);x++)
  for(let y=Math.floor((actor.y-radius)/cellSize);y<=Math.floor((actor.y+radius)/cellSize);y++){
   const key=x+':'+y+':'+level+':'+deck,rows=idx.cells.get(key);if(!rows)continue
   const dx=Math.max(0,x*cellSize-actor.x,actor.x-(x+1)*cellSize),dy=Math.max(0,y*cellSize-actor.y,actor.y-(y+1)*cellSize),near=dx*dx+dy*dy
   if(near<=r2){const rx=Math.max(0,x*cellSize-rank.x,rank.x-(x+1)*cellSize),ry=Math.max(0,y*cellSize-rank.y,rank.y-(y+1)*cellSize);cells.push({rows,near:rx*rx+ry*ry,key})}
  }
 // A fixed two-metre ranking centre prevents the cosmetic over-budget
 // set flickering on every tiny movement; exact distance and LOS still use actor.
 cells.sort((a,b)=>a.near-b.near||(a.key<b.key?-1:a.key>b.key?1:0))
 const result:CorpseVisual[]=[]
 let checked=0
 // Sort only each bounded cell, not every corpse in the room. One exact
 // visibility test per candidate, max checkLimit; never send an occluded body.
 for(const {rows,key} of cells){
  for(const row of idx.ordered(key,rows,rank)){
   if(store.roots[row.root.id]!==row.root||row.root.unavailable||row.root.infectedCorpse?.uid!==row.look.uid||row.root.infectedCorpse.at!==row.look.at||distance(actor,row.look)>r2)continue
   if(checked++>=checkLimit)return result
   if(visible(actor,row.look))result.push(row.look)
   if(result.length>=corpseLimit)return result
  }
 }
 return result
}
/** Per-WebSocket, reliable ordered private replacement, only on changes.
 * Reuses an exact stationary projection for the same geometry/index revision.
 * A reconnect/resync requests a complete current view (including empty). */
export function corpseProjection(phase=0){
 let previous:Ledger|undefined,signature:string|undefined,worldKey:string|undefined,urgentKey:string|undefined,geometry:unknown
 let regionKey:string|undefined,indexRevision=-1,localRevision=0
 function reset(){previous=undefined;signature=undefined;worldKey=undefined;urgentKey=undefined;geometry=undefined;regionKey=undefined;indexRevision=-1;localRevision=0}
 function update(store:Ledger|undefined,actor:Position,viewRadius:number,revision:string|number,scene:unknown,visible:(a:Position,b:Position)=>boolean,tick?:number):string|undefined{
  if(!store)return
  if(previous!==store||geometry!==scene){reset();previous=store;geometry=scene}
  const radius=Math.min(maxRadius,Math.max(12,Math.ceil(Number.isFinite(viewRadius)?viewRadius:96)))
  const idx=index(store),level=actor.level??0,deck=actor.track?.deck??0
  const x0=Math.floor((actor.x-radius)/cellSize),y0=Math.floor((actor.y-radius)/cellSize)
  const x1=Math.floor((actor.x+radius)/cellSize),y1=Math.floor((actor.y+radius)/cellSize)
  const region=[x0,y0,x1,y1,level,deck].join('|')
  if(region!==regionKey||indexRevision!==idx.revision){
   regionKey=region;indexRevision=idx.revision;localRevision=idx.regionRevision(x0,y0,x1,y1,level,deck)
  }
  const urgent=[localRevision,revision,level,+!!actor.track,deck,radius].join('|')
  const key=[urgent,actor.x,actor.y].join('|')
  if(key===worldKey)return
  // Only cosmetic ground props. Moving camera refreshes at 5Hz staggered by
  // connection, while a confirmed death, floor, topology or radius change
  // remains immediate. Exact visibility is rechecked at each refresh.
  if(tick!==undefined&&urgent===urgentKey&&((tick%4)+4)%4!==((phase%4)+4)%4)return
  worldKey=key;urgentKey=urgent
  const rows=select(store,idx,actor,radius,visible).sort((a,b)=>a.uid<b.uid?-1:a.uid>b.uid?1:0)
  const next=rows.map(v=>v.uid+':'+v.at).join(',')
  if(signature===next)return
  signature=next
  return JSON.stringify({corpseVisuals:rows})
 }
 return {update,reset}
}
