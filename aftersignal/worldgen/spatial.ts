/** Coordinates are east/north metres. Floor numbers and cell indices are zero based. */
export type XY = { x:number, y:number }
export type Bounds = { left:number, bottom:number, right:number, top:number }
export const worldBounds:Bounds = { left:0, bottom:0, right:2048, top:2048 }
export const CELL = 64
export const GENERATOR = 2
export const cm = (n:number) => Math.round(n*100)/100
export const clamp = (x:number,lo:number,hi:number) => Math.max(lo,Math.min(x,hi))
export const distance = (a:XY,b:XY) => Math.hypot(a.x-b.x,a.y-b.y)
export const byId = (a:{id:string},b:{id:string}) => a.id<b.id?-1:a.id>b.id?1:0
export const cellId = ({x,y}:XY) => Math.floor(x/CELL)+','+Math.floor(y/CELL)
export const contains = (b:Bounds,p:XY,pad=0) =>
 p.x>=b.left+pad&&p.y>=b.bottom+pad&&p.x<b.right-pad&&p.y<b.top-pad
export const touches = (a:Bounds,b:Bounds,pad=0) =>
 a.right+pad>=b.left&&b.right+pad>=a.left&&a.top+pad>=b.bottom&&b.top+pad>=a.bottom
export const around = (p:XY,r:number):Bounds => ({left:p.x-r,bottom:p.y-r,right:p.x+r,top:p.y+r})
export const between = (a:XY,b:XY):Bounds => ({
 left:Math.min(a.x,b.x),bottom:Math.min(a.y,b.y),right:Math.max(a.x,b.x),top:Math.max(a.y,b.y)
})

/** Half-open occupancy. An edge on a gridline never creates a second owner. */
export function cells(b:Bounds,size=CELL){
 const result:string[]=[]
 const x0=Math.floor(b.left/size),y0=Math.floor(b.bottom/size)
 const x1=Math.max(x0,Math.ceil(b.right/size)-1),y1=Math.max(y0,Math.ceil(b.top/size)-1)
 for(let x=x0;x<=x1;x++)for(let y=y0;y<=y1;y++)result.push(x+','+y)
 return result
}
export function grow(b:Bounds,margin:number):Bounds{
 return {left:b.left-margin,bottom:b.bottom-margin,right:b.right+margin,top:b.top+margin}
}
export function expand(b:Bounds,side:'north'|'south'|'east'|'west'){
 const n=8*CELL
 return {left:b.left-(side==='west'?n:0),bottom:b.bottom-(side==='south'?n:0),
  right:b.right+(side==='east'?n:0),top:b.top+(side==='north'?n:0)}
}
export type Traveller=XY & {vx?:number,vy?:number,driving?:boolean}
export function interest(players:Traveller[],bounds:Bounds=worldBounds,includeWarm=true){
 const active=new Set<string>(),warm=new Set<string>()
 // Exact union of the same cell windows, preserving first insertion order.
 // Nearby peers and lead samples often share a centre: each window need only
 // be enumerated once. Population uses active only and does not request tiles.
 const activeCentres=new Set<string>(),warmCentres=new Set<string>()
 const add=(p:XY,r:number,target:Set<string>,centres:Set<string>)=>{
  const x=Math.floor(p.x/CELL),y=Math.floor(p.y/CELL),key=x+','+y
  if(centres.has(key))return
  centres.add(key)
  for(let i=x-r;i<=x+r;i++)for(let j=y-r;j<=y+r;j++)
   if(contains(bounds,{x:i*CELL,y:j*CELL}))target.add(i+','+j)
 }
 for(const p of players){
  add(p,2,active,activeCentres)
  if(!includeWarm)continue
  add(p,4,warm,warmCentres)
  const speed=Math.hypot(p.vx||0,p.vy||0)
  if(p.driving&&speed>0){
   const lead=Math.max(128,speed*6)
   for(let d=0;d<=lead;d+=CELL/2)add({x:p.x+d*(p.vx||0)/speed,y:p.y+d*(p.vy||0)/speed},4,warm,warmCentres)
  }
 }
 return {active,warm}
}

/** Stable stream per system, owner and slot. No calls to the browser RNG. */
export function stream(seed:string,system:string,owner:string,slot=0){
 let state=2166136261
 const key=JSON.stringify([GENERATOR,seed,system,owner,slot])
 for(let i=0;i<key.length;i++)state=Math.imul(state^key.charCodeAt(i),16777619)
 return ()=>{
  state=(state+0x6d2b79f5)|0
  let x=Math.imul(state^(state>>>15),state|1)
  x^=x+Math.imul(x^(x>>>7),x|61)
  return ((x^(x>>>14))>>>0)/4294967296
 }
}

/** Candidate list only. Callers still test geometry after the broad phase. */
export class SpatialIndex<T extends {bounds:Bounds}> {
 size:number
 buckets=new Map<string,T[]>()
 constructor(values:T[]=[],size=16){
  this.size=size
  for(const v of values)this.add(v)
 }
 add(v:T){
  // Include touching edges on both sides for shared walls and segment queries.
  for(const k of cells(grow(v.bounds,.001),this.size)){
   const bucket=this.buckets.get(k)
   if(bucket)bucket.push(v)
   else this.buckets.set(k,[v])
  }
 }
 query(b:Bounds){
  const x0=Math.floor(b.left/this.size),y0=Math.floor(b.bottom/this.size)
  const x1=Math.max(x0,Math.ceil(b.right/this.size)-1),y1=Math.max(y0,Math.ceil(b.top/this.size)-1)
  // Most collision and sound queries stay in one bucket. Preserve the same
  // deduplication semantics even when the same object was added twice.
  if(x0===x1&&y0===y1){
   const bucket=this.buckets.get(x0+','+y0)
   if(!bucket?.length)return []
   if(bucket.length===1)return touches(b,bucket[0].bounds)?[bucket[0]]:[]
   const found=new Set<T>()
   for(const v of bucket)if(touches(b,v.bounds))found.add(v)
   return [...found]
  }
  const found=new Set<T>()
  for(let x=x0;x<=x1;x++)for(let y=y0;y<=y1;y++){
   const bucket=this.buckets.get(x+','+y)
   if(bucket)for(const v of bucket)if(touches(b,v.bounds))found.add(v)
  }
  return [...found]
 }
}

