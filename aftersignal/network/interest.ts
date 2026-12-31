import {compare} from '../vendor/json-patch/index.mjs'

/** Only already-public mob snapshots enter this module. The authoritative
 * world, population, AI, collision, saves and player roster remain whole. */
export type InterestMob={x:number,y:number,grab?:{target?:string},[k:string]:unknown}
export type InterestViewer={id:string,x:number,y:number,radius?:number}
type ViewGroup={key:string,viewers:InterestViewer[],radius:number,cell:number}
export type InterestGroup={key:string,ids:string[],mobs:InterestMob[]}
export type InterestBudget={removed:number,compact:boolean,entry:number}
export type InterestFrame={key:string,tick:number,base?:number,full:string,compact?:string}
const MAX_GROUPS=16,MAX_GROUP_MOBS=512,MAX_REFERENCES=4096
const PAD=32,GRID=64
function partition(viewers:InterestViewer[],cell:number){
 const groups=new Map<string,ViewGroup>()
 for(const v of viewers){
  // Until a client has sent a valid view radius, retain the global frame.
  // Very large viewports/zoom-outs also retain global state.
  if(!Number.isFinite(v.x)||!Number.isFinite(v.y)||typeof v.radius!=='number'||
     !Number.isFinite(v.radius)||v.radius>512)continue
  const radius=Math.ceil(Math.max(256,v.radius)/128)*128
  const key=cell+':'+Math.floor(v.x/cell)+','+Math.floor(v.y/cell)+':'+radius
  let group=groups.get(key)
  if(!group){group={key,viewers:[],radius,cell};groups.set(key,group)}
  group.viewers.push(v)
 }
 return groups
}
/** At most 16 shared views; coarsen the cell once if too many individual
 * cells. Bounds are the union of each viewer's full radius, quantized outward
 * to 64m and expanded by 32m for continuous movement/handover. All floors and
 * decks retained because door occupancy and context rules inspect them. */
export function interestGroups(mobs:InterestMob[],viewers:InterestViewer[]):InterestGroup[]{
 if(mobs.length<24||viewers.length<2)return []
 let groups=partition(viewers,256)
 if(groups.size>MAX_GROUPS)groups=partition(viewers,512)
 const candidates=[...groups.values()].sort((a,b)=>b.viewers.length-a.viewers.length||a.key.localeCompare(b.key))
 const result:InterestGroup[]=[]
 let references=0
 for(const g of candidates.slice(0,MAX_GROUPS)){
  const ids=g.viewers.map(v=>v.id),members=new Set(ids)
  let left=Infinity,bottom=Infinity,right=-Infinity,top=-Infinity
  for(const v of g.viewers){
   left=Math.min(left,v.x);bottom=Math.min(bottom,v.y)
   right=Math.max(right,v.x);top=Math.max(top,v.y)
  }
  const pad=g.radius+PAD
  left=Math.floor(left/GRID)*GRID-pad;bottom=Math.floor(bottom/GRID)*GRID-pad
  right=Math.ceil(right/GRID)*GRID+pad;top=Math.ceil(top/GRID)*GRID+pad
  // Preserve the original mob array's relative order, including ties in the
  // aim UI. Keep any local grasp even if its position is unusual. An invalid
  // coordinate is conservatively included rather than silently discarded.
  const relevant=mobs.filter(m=>!Number.isFinite(m.x)||!Number.isFinite(m.y)||
    m.x>=left&&m.x<=right&&m.y>=bottom&&m.y<=top||
    !!m.grab?.target&&members.has(m.grab.target))
  // Dense crowds gain nothing from a separate projection. Never retain a
  // partial array to satisfy a quota: fall back to the full global baseline.
  if(relevant.length>MAX_GROUP_MOBS||references+relevant.length>MAX_REFERENCES||
     relevant.length>mobs.length*.70||mobs.length-relevant.length<12)continue
  references+=relevant.length
  result.push({key:g.key,ids,mobs:relevant})
 }
 return result
}
function fullSuffix(key:string,mobs:InterestMob[]){
 return ',"interestV1":1,"interestGroup":'+JSON.stringify(key)+',"interestMobs":'+JSON.stringify(mobs)
}
function deltaSuffix(key:string,base:number,previous:InterestMob[],current:InterestMob[]){
 return ',"interestV1":1,"interestGroup":'+JSON.stringify(key)+',"interestBase":'+base+
  ',"interestPatch":'+JSON.stringify(compare(previous,current,false))
}
type History={tick:number,mobs:InterestMob[],wins:number,credit:number,losses:number,active:boolean}
/** One mob baseline per group, no per-client mob history. The caller sends a
 * full group on join, group change, skipped tick, resync or common keyframe.
 * Entry hysteresis pays for the common keyframe; no mode churn on idle ticks. */
export function roomInterests(){
 let prior=new Map<string,History>()
 function reset(){prior.clear()}
 function capture(groups:InterestGroup[],tick:number,budget:InterestBudget){
  const next=new Map<string,History>(),frames=new Map<string,InterestFrame>()
  for(const group of groups){
   const old=prior.get(group.key),full=fullSuffix(group.key,group.mobs)
   const base=old&&old.tick<tick?old.tick:undefined
   const patch=base!==undefined?deltaSuffix(group.key,base,old!.mobs,group.mobs):undefined
   const compact=patch!==undefined&&patch.length<full.length*.80?patch:undefined
   const cost=budget.compact?(compact??full).length:full.length
   const saving=budget.removed-cost
   const good=saving>=256&&cost<=budget.removed*.75
   const wins=good?(old?.wins??0)+1:0
   const credit=good?Math.min(65536,(old?.credit??0)+saving):0
   const losses=good?0:(old?.losses??0)+1
   const enter=good&&wins>=3&&credit>=budget.entry
   // Once active, tolerate small metadata loss on static ticks, but leave
   // repeatedly expensive groups. Structural density/size limits above
   // immediately drop the view and the caller forces a global keyframe.
   const active=enter||!!old?.active&&losses<12
   next.set(group.key,{tick,mobs:group.mobs,wins,credit,losses,active})
   if(active){
    const frame={key:group.key,tick,base,full,compact}
    for(const id of group.ids)frames.set(id,frame)
   }
  }
  prior=next
  return frames
 }
 return {capture,reset}
}

type SharedSnapshot={full:string,compactFor:(base:number|undefined)=>string|undefined,
 interestFull:()=>string,interestCompactFor:(base:number|undefined)=>string|undefined}
export type SentInterest={tick:number,group?:string}
/** The common snapshot history knows global ticks, while each group has only
 * its previous mob tick. On any mode switch force a full common keyframe;
 * on group change/skipped mob tick send its full array. */
export function selectInterest(snapshot:SharedSnapshot,previous:SentInterest|undefined,frame?:InterestFrame){
 if(!frame){
  return {prefix:(previous?.group?snapshot.full:snapshot.compactFor(previous?.tick)??snapshot.full),group:undefined}
 }
 const shared=previous?.group?snapshot.interestCompactFor(previous.tick):undefined
 const mob=shared&&previous?.group===frame.key&&frame.base===previous.tick?frame.compact??frame.full:frame.full
 return {prefix:(shared??snapshot.interestFull())+mob,group:frame.key}
}
