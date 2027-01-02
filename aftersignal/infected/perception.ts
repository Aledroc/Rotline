import {inMobVehicle} from '../worldgen/van-seats.ts'
import {dist,visible,type Mob,type World} from '../sim.ts'
import {solarSampler} from '../worldgen/solar.ts'
import {sceneOf,geometryRevision,blocking,onMap,planAt,pointOf,traversable,type Scene,type Position,type VisionMemo,type Piece} from '../worldgen/scene.ts'
import {floorOf} from '../interiors/layout.ts'
import {axis,distance2,inShape,leftNormal,offset} from '../worldgen/shape.ts'
import {around,distance,type XY} from '../worldgen/spatial.ts'
import {conditions} from '../survival/conditions.ts'

/** The same native centre-first/shoulder-fallback checks now retain which
 * actual ray succeeded, without adding a third ray or changing geometry. */
export const partialCoverRange=.65
export type SightCoverage=0|1|2 // fully hidden / shoulder only / centre visible
type ExactSight={x:number,y:number,level:number,deck:number,tracked:boolean,seen:SightCoverage}
type StationaryMemo={world:World,scene:Scene,geo:NonNullable<World['geo']>,changes:NonNullable<World['geo']>['changes'],revision:number,x:number,y:number,level:number,deck:number,tracked:boolean,rows?:Map<string,ExactSight>}
const stationaryMemos=new WeakMap<Mob,StationaryMemo>()
const stationaryLimit=64
/** Only memoize rays from an exactly stationary body in the same immutable
 * scene and exact mutable-geometry revision. Moving bodies take the original
 * path. A player changing any coordinate, level or deck must be checked anew.
 * The cache is never a perception/target/progress decision and is bounded. */
function stationaryMemo(w:World,m:Mob){
 const scene=sceneOf(w);if(!w.geo||!scene)return
 const revision=geometryRevision(w),level=m.level??0,deck=m.track?.deck??0,tracked=!!m.track
 const old=stationaryMemos.get(m)
 if(old&&old.world===w&&old.scene===scene&&old.geo===w.geo&&old.changes===w.geo.changes&&old.revision===revision&&old.x===m.x&&old.y===m.y&&old.level===level&&old.deck===deck&&old.tracked===tracked)return old
 if(old){
  if(old.rows?.size)old.rows.clear()
  Object.assign(old,{world:w,scene,geo:w.geo,changes:w.geo.changes,revision,x:m.x,y:m.y,level,deck,tracked})
 }else stationaryMemos.set(m,{world:w,scene,geo:w.geo,changes:w.geo.changes,revision,x:m.x,y:m.y,level,deck,tracked})
}
function physicalCoverage(w:World,m:Mob,p:Position,d:number,dx:number,dy:number,geometry?:VisionMemo):SightCoverage{
 if(visible(w,m,p,true,geometry))return 2
 return visible(w,m,d?{x:p.x-dy/d*.22,y:p.y+dx/d*.22,level:p.level,track:p.track}:p,true,geometry)?1:0
}
function exactVisible(w:World,m:Mob,p:Position,d:number,dx:number,dy:number,id:string,memo?:StationaryMemo,geometry?:VisionMemo):SightCoverage{
 if(!memo)return physicalCoverage(w,m,p,d,dx,dy,geometry)
 const rows=memo.rows??=new Map(),old=rows.get(id),level=p.level??0,deck=p.track?.deck??0,tracked=!!p.track
 if(old&&old.x===p.x&&old.y===p.y&&old.level===level&&old.deck===deck&&old.tracked===tracked)return old.seen
 const seen=physicalCoverage(w,m,p,d,dx,dy,geometry)
 if(old)Object.assign(old,{x:p.x,y:p.y,level,deck,tracked,seen})
 else if(rows.size<stationaryLimit)rows.set(id,{x:p.x,y:p.y,level,deck,tracked,seen})
 return seen
}


type PlayerEntry=[string,World['players'][string]]
const cellWidth=24
/** Exact player broad phase for a single synchronous mob pass. Entries retain
 * original roster order and live vitality. Player movement is completed before
 * the pass; mob attacks may change HP/status but do not reposition players. */
export function createSenseRoster(players:PlayerEntry[]){
 if(players.length<24)return
 let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity
 for(const [,p] of players){
  if(!Number.isFinite(p.x)||!Number.isFinite(p.y))return
  minX=Math.min(minX,p.x);maxX=Math.max(maxX,p.x);minY=Math.min(minY,p.y);maxY=Math.max(maxY,p.y)
 }
 if(maxX-minX<48&&maxY-minY<48)return
 const cells=new Map<string,Array<{entry:PlayerEntry,order:number}>>(),members=new Map<string,PlayerEntry[1]>()
 for(const [order,entry] of players.entries()){
  const [id,p]=entry
  members.set(id,p)
  const key=Math.floor(p.x/cellWidth)+','+Math.floor(p.y/cellWidth),bucket=cells.get(key)
  if(bucket)bucket.push({entry,order});else cells.set(key,[{entry,order}])
 }
 if(cells.size<=1)return
 function nearby(m:Position,range:number):PlayerEntry[]|undefined{
  if(!Number.isFinite(m.x)||!Number.isFinite(m.y))return
  const x0=Math.floor((m.x-range)/cellWidth),x1=Math.floor((m.x+range)/cellWidth)
  const y0=Math.floor((m.y-range)/cellWidth),y1=Math.floor((m.y+range)/cellWidth)
  const bucketsFound:Array<Array<{entry:PlayerEntry,order:number}>>=[]
  let count=0
  for(let x=x0;x<=x1;x++)for(let y=y0;y<=y1;y++){
   const bucket=cells.get(x+','+y)
   if(bucket){count+=bucket.length;bucketsFound.push(bucket)}
  }
  // Dense rooms retain the original simple ordered loop, avoiding sort/dedup.
  if(count*4>=players.length*3)return
  if(bucketsFound.length===1)return bucketsFound[0].map(v=>v.entry)
  return bucketsFound.flat().sort((a,b)=>a.order-b.order).map(v=>v.entry)
 }
 return {nearby,members}
}
export type SenseRoster=NonNullable<ReturnType<typeof createSenseRoster>>

export type Sight={yaw:number,progress:Record<string,number>,last?:Position & {until:number},
 search?:{until:number,points:Position[],next:number},alertReady?:number,
 investigatedSeq?:number,soundSearch?:{seq:number,origin:Position,until:number,points:Position[],next:number}}

const sunByWorld=new WeakMap<World,ReturnType<typeof solarSampler>>()
/** The simulation computes this once per tick for the entire infected set.
 * Old no-calendar worlds retain the exact historical clock threshold. */
function sightSun(w:World){
 if(w.geo?.calendarStart===undefined)return
 const scene=sceneOf(w);if(!scene)return
 let sample=sunByWorld.get(w);if(!sample){sample=solarSampler();sunByWorld.set(w,sample)}
 return sample(w.t,scene.map.header.lat,w.geo.calendarStart)
}
export function infectedSightRange(w:World){
 const sun=sightSun(w);if(sun)return sun.daylight?24:8
 const minutes=(1100+Math.floor(w.t/50))%1440
 return minutes<360||minutes>=1200?8:24
}

/** GDD §09: a bright actual exterior pane can make a target distinguishable
 * slightly farther away. This is a conservative gameplay cue, not a full
 * luminance simulation. Every extra detection still requires the original
 * centre ray and view cone. The ordinary range and shoulder ray stay exact. */
export const backlitRange=1.12
const backgroundReach=3,skyDepth=4
type BrightPane={piece:Piece}
type BacklitRow={x:number,y:number,panes:BrightPane[]}
const cross=(a:XY,b:XY)=>a.x*b.y-a.y*b.x
/** Exact direction from observer through the actual target to a real inset
 * aperture segment BEHIND it. No near-target window proximity shortcut. */
function paneBehind(target:Position,ray:XY,pane:Piece){
 const a={x:pane.a.x-target.x,y:pane.a.y-target.y},v={x:pane.b.x-pane.a.x,y:pane.b.y-pane.a.y},den=cross(ray,v)
 if(Math.abs(den)<1e-8)return
 const t=cross(a,v)/den,u=cross(a,ray)/den
 return t>.2&&t<=backgroundReach&&u>=.08&&u<=.92?t:undefined
}
/** One bounded lazy target context for a synchronous mob pass. Only actors
 * outside the original radius in an eligible cone request it. Revalidate on
 * actual geometry revision even if another body damaged a door in this pass.
 * No global pane scan, persistent sight result or new player/network state. */
export function createBacklitSight(w:World,range:number){
 const scene=sceneOf(w),sun=sightSun(w)
 if(range!==24||!scene||!w.geo?.interiors||!sun?.daylight||sun.altitude<5)return
 const weather=conditions(w);if(weather.rain>=.5||weather.tempC<=0)return
 const light={x:-sun.shadowX,y:-sun.shadowY};if(Math.hypot(light.x,light.y)<.9)return
 let revision=geometryRevision(w)
 const rows=new WeakMap<Position,BacklitRow>()
 // A revision clears logical reuse without retaining any prior player rows.
 let current=rows
 function read(p:Position){
  const rev=geometryRevision(w);if(rev!==revision){current=new WeakMap();revision=rev}
  const cached=current.get(p);if(cached?.x===p.x&&cached.y===p.y)return cached.panes
  const panes:BrightPane[]=[];current.set(p,{x:p.x,y:p.y,panes})
  if(p.track||(p.level??0)!==0||!onMap(scene!,p,backgroundReach+skyDepth+.1))return panes
  const plan=planAt(scene!,p);if(!plan)return panes
  const raw=scene!.walls.query(around(p,backgroundReach)).filter(e=>e.owner===plan.id&&e.level===0&&e.kind==='window'&&distance2(p,e.a,e.b)<=backgroundReach**2)
  if(!raw.length||raw.length>8)return panes
  const floor=floorOf(scene!,plan);if(!floor)return panes
  const facade=floor.facade??plan.walls;if(facade.length>512)return panes
  const ids=new Set(raw.map(e=>e.id))
  for(const piece of facade){
   if(!ids.has(piece.id)||piece.kind!=='window'||piece.interior||piece.shared||piece.court||blocking(w,piece,'vision',scene!)||distance(piece.a,piece.b)<.65||distance2(p,piece.a,piece.b)>backgroundReach**2)continue
   const q=pointOf(piece),n=leftNormal(axis(piece.a,piece.b)),left=inShape(offset(q,n,.15),plan.shape),right=inShape(offset(q,n,-.15),plan.shape)
   if(left===right)continue
   const outward=left?{x:-n.x,y:-n.y}:n
   if(outward.x*light.x+outward.y*light.y<=.45)continue
   const outside={...offset(q,outward,2),level:0},sky={...offset(q,light,skyDepth),level:0}
   if(!onMap(scene!,outside)||!onMap(scene!,sky)||planAt(scene!,outside)||planAt(scene!,sky)||!traversable(scene!,w,outside,sky,'vision'))continue
   if(panes.length>=8){panes.length=0;break} // unknown/oversized context is ordinary-only
   panes.push({piece})
  }
  return panes
 }
 return (m:Position,p:Position,d:number,dx:number,dy:number)=>{
  if(m.track||p.track||(m.level??0)!==0||(p.level??0)!==0||!Number.isFinite(d)||d<=0)return false
  const ray={x:dx/d,y:dy/d}
  for(const {piece} of read(p)){
   const t=paneBehind(p,ray,piece);if(t===undefined)continue
   const outside={...offset(p,ray,t+2),level:0}
   // Actual continuation through the selected current pane: opaque wall,
   // curtain, boards, neighboring plan or closed interior route deny.
   return onMap(scene!,outside)&&!planAt(scene!,outside)&&traversable(scene!,w,p,outside,'vision')
  }
  return false
 }
}
export type BacklitSight=NonNullable<ReturnType<typeof createBacklitSight>>
/** Detection and last-seen position belong to this body, including across saves. */
export function detect(w:World,m:Mob,players=Object.entries(w.players),roster?:SenseRoster,geometry?:VisionMemo,range=infectedSightRange(w),initialOccupants?:ReadonlySet<string>,backlit?:BacklitSight){
 geometry?.actors.add(m)
 const state=m.sight??={yaw:0,progress:{}}
 const facingX=Math.cos(state.yaw),facingY=Math.sin(state.yaw),cone=Math.cos(55*Math.PI/180)
 let focus:string|undefined,nearest=Infinity
 const candidates=roster?.nearby(m,backlit?range*backlitRange:range)
 const memo=stationaryMemo(w,m)
 for(const [id,p] of candidates??players){
  if(!p.online||p.hp<=0||inMobVehicle(w,id,initialOccupants)){delete state.progress[id];continue}
  const d=dist(m,p),dx=p.x-m.x,dy=p.y-m.y
  const crouch=p.motion.crouch>.5?.7:1
  const r=range*crouch
  // GDD §09: only real close movement bypasses the normal sight cone.
  // trackProgress publishes actual displacement ×20 (zero at a wall or
  // release), not held input. Keep existing frontal/LOS/memory/decay.
  const closeMoving=d<1.1&&Number.isFinite(p.motion.pace)&&p.motion.pace>.02
  const facing=closeMoving||dx*facingX+dy*facingY>=cone*d
  // Original inside-range path, including the shoulder fallback, is exact.
  // Only beyond that range may actual natural backlighting help, and then
  // only with the original clear centre and cone; never an added shoulder.
  const cover=d<r&&facing?exactVisible(w,m,p,d,dx,dy,id,memo,geometry):0
  const bright=!cover&&d>=r&&d<r*backlitRange&&facing&&backlit?.(m,p,d,dx,dy)&&visible(w,m,p,true,geometry)
  // GDD §09: partial cover reduces the already stance-adjusted range to
  // 65%. The original detection/decay cadence is unchanged.
  const effective=cover===1?r*partialCoverRange:r,seen=!!bright||cover>0&&d<effective
  const previous=state.progress[id]??0
  const value=seen?Math.min(1,previous+1/(20*(.2+1.4*Math.min(1,d/r)))):Math.max(0,previous-1/60)
  if(value)state.progress[id]=value
  else delete state.progress[id]
  if(seen&&value>=1&&d<nearest){focus=id;nearest=d}
 }
 // Outside broad-phase cells cannot be seen (even standing at max range).
 // Decay only existing progress entries for roster members skipped above;
 // absent player keys remain untouched exactly as the original loop does.
 if(candidates){
  const tested=new Set(candidates.map(([id])=>id))
  for(const id of Object.keys(state.progress)){
   const p=roster!.members.get(id)
   if(tested.has(id)||!p)continue
   if(!p.online||p.hp<=0||inMobVehicle(w,id,initialOccupants)){delete state.progress[id];continue}
   const value=Math.max(0,(state.progress[id]??0)-1/60)
   if(value)state.progress[id]=value;else delete state.progress[id]
  }
 }
 if(focus){
  const p=w.players[focus]
  delete state.search;delete state.soundSearch
  state.last={x:p.x,y:p.y,level:p.level,...(p.track?{track:{...p.track}}:{}),until:w.t+200}
 }
 return focus
}
