import type {GeographicClimate} from '../survival/geographic-climate.ts'
import type {RoadVehicleWorld} from './road-vehicle-state.ts'
import {floorOf} from '../interiors/layout.ts'
import {INTERIOR_VERSION,LEGACY_INTERIOR_VERSION,validInteriorVersion,type InteriorVersion} from '../interiors/model.ts'
import {obstructed} from '../interiors/navigation.ts'
import {byId,cells,around,contains,between,distance,grow,touches,SpatialIndex,type Bounds,type XY} from './spatial.ts'
import {inShape,segmentDistance2,orientedBox,edges,intersects,lerp,offset,nearest,distance2,type Shape,type Edge} from './shape.ts'
import {roadBox,type Road} from './roads.ts'
import type {Solid} from './solids.ts'
import type {Mask} from './osm.ts'
import type {Use} from './roles.ts'

import type {Track} from './transport.ts'
import type {ColdPowerPublic} from '../inventory/refrigerator.ts'
import type {GeneratorPublic} from '../inventory/generator-state.ts'
import {makeFuelStations,installFuelStations,type FuelStation,type FuelStock} from './fuel-sites.ts'
export type Position=XY & {level?:number,track?:Track}
export type Piece=Edge & {
 id:string,owner:string,kind:'wall'|'window'|'door'|'arch'|'inside'|'glass',level:number,
 shared?:boolean,court?:boolean,normal?:XY,key?:string,interior?:boolean,heavy?:boolean
}
export type Plan=Solid & {
 uses:Use[],walls:Piece[],entry?:string,synthetic?:boolean,colour:number,
 history:string,access?:XY,approach?:XY,
 layout?:import('../interiors/model.ts').Receipt
}
export type Landmark=Position & {plan?:string,door?:XY,outside?:XY,kind?:string}
export type Header={
 id:string,source:string,date:string,lat:number,lon:number,name:string,bounds:Bounds,terrain:string,
 seed:string,version:number,mode:'fill'|'map',kind:'osm'|'synthetic',roles:number,medical:number,
 count:number,modeled:number,missing:number,coverage:number,testFixture?:boolean
}
export type MissingPoint=XY & {kind:string,level?:number}
export type Overview={header:Header,paths:number[][],footprints:Shape[],water:Shape[],green:Shape[],missing?:MissingPoint[],purposes?:string[],siteFootprints?:number[]}
export type DistrictMap={
 header:Header,plans:Plan[],masks:Mask[],roads:Road[],places:Landmark[],missing?:MissingPoint[],fuelStations?:FuelStation[],
 cot:XY,case:XY,service?:XY,spawn:XY[],routes:XY[][],overview:Overview
}
export type Patch={cleaned?:boolean,curtain?:boolean,windowBoards?:number,windowMounted?:boolean,strength?:number,doorDamage?:number,doorWarning?:number,open?:boolean,broken?:boolean,empty?:boolean,stockSection?:number,rev?:number,unlocked?:boolean,water?:number,read?:boolean,lit?:boolean,stoveUntil?:number,coldPower?:ColdPowerPublic,generator?:GeneratorPublic,fuel?:FuelStock}
export type GeoState={
 version:number,id:string,seed:string,source:string,changes:Record<string,Patch>,blocked:string[],interiors?:number,legacyHalls?:string[],calendarStart?:number,climateProfile?:GeographicClimate
}
export type GeoSite=Landmark & {id:string,open:boolean,empty:boolean,yaw?:number,speed?:number}
export type GeoWorld={geo?:GeoState,sites:GeoSite[]}&RoadVehicleWorld
type Segment=Piece & {bounds:Bounds}
type RoadWithBounds=Road & {bounds:Bounds}
export type Scene={
 map:DistrictMap,plans:Map<string,Plan>,index:SpatialIndex<Plan>,walls:SpatialIndex<Segment>,
 water:SpatialIndex<Mask>,roads:SpatialIndex<RoadWithBounds>,byEntry:Map<string,Piece>,
 obstacles:SpatialIndex<Mask>,fuel:SpatialIndex<FuelStation>,warm?:Set<string>,interiorVersion:InteriorVersion
}
const scenes=new WeakMap<object,Scene>()
const exactVisionOwners=new WeakMap<Scene,boolean>()
// A direct actor-centre query may replace the second ray-area plan scan
// ONLY when every immutable plan has valid enclosing bounds and its index
// insertion rank can be reproduced. Historical/malformed scenes retain
// exactly the existing candidate predicate.
type VisionPlanRank={order:number,x0:number,y0:number,x1:number,y1:number}
const exactVisionPlans=new WeakMap<Scene,ReadonlyMap<Plan,VisionPlanRank>>()
function visionPlanRank(p:Plan,order:number,size:number):VisionPlanRank|undefined{
 const b=p.bounds
 if(!Number.isFinite(b.left)||!Number.isFinite(b.right)||!Number.isFinite(b.bottom)||!Number.isFinite(b.top)||
    b.left>b.right||b.bottom>b.top||!Array.isArray(p.shape)||!p.shape.length)return
 for(const ring of p.shape){
  if(!Array.isArray(ring)||ring.length<3)return
  for(const point of ring){
   if(!Array.isArray(point)||point.length!==2)return
   const [x,y]=point;if(!Number.isFinite(x)||!Number.isFinite(y)||x<b.left||x>b.right||y<b.bottom||y>b.top)return
  }
 }
 // SpatialIndex.add uses grow(bounds,.001), cells()' half-open range.
 const x0=Math.floor((b.left-.001)/size),y0=Math.floor((b.bottom-.001)/size)
 return {order,x0,y0,x1:Math.max(x0,Math.ceil((b.right+.001)/size)-1),y1:Math.max(y0,Math.ceil((b.top+.001)/size)-1)}
}
export function sceneOf(w:GeoWorld){return scenes.get(w)}
const interiorVariants=new WeakMap<Scene,Map<InteriorVersion,Scene>>()
/** A scene's immutable geographic data may be shared; its interior layout
 * cache may not. Old save and new generation can coexist without mutation. */
export function sceneWithInteriors(scene:Scene,version:InteriorVersion):Scene{
 if(scene.interiorVersion===version)return scene
 let variants=interiorVariants.get(scene)
 if(!variants){variants=new Map([[scene.interiorVersion,scene]]);interiorVariants.set(scene,variants)}
 const old=variants.get(version)
 if(old)return old
 const variant={...scene,interiorVersion:version}
 const exact=exactVisionOwners.get(scene);if(exact!==undefined)exactVisionOwners.set(variant,exact)
 const direct=exactVisionPlans.get(scene);if(direct)exactVisionPlans.set(variant,direct)
 variants.set(version,variant);interiorVariants.set(variant,variants)
 return variant
}
export function bindScene(w:GeoWorld,scene:Scene){
 if(w.geo?.id!==scene.map.header.id||w.geo?.version!==scene.map.header.version||
  w.geo?.source!==scene.map.header.source||w.geo.seed!==scene.map.header.seed)throw Error('Снимок района не соответствует сохранённому плану')
 const version=w.geo?.interiors??LEGACY_INTERIOR_VERSION
 if(!validInteriorVersion(version))throw Error('Версия интерьера не поддерживается')
 const bound=sceneWithInteriors(scene,version)
 scenes.set(w,bound);return bound
}
export function createScene(map:DistrictMap,warm?:Set<string>,interiorVersion:InteriorVersion=map.header.terrain==='training'?LEGACY_INTERIOR_VERSION:INTERIOR_VERSION):Scene{
 const plans=new Map<string,Plan>(),segments:Segment[]=[],byEntry=new Map<string,Piece>()
 let exactOwners=true,exactPlans=true
 const planRanks=new Map<Plan,VisionPlanRank>()
 const planCellSize=32
 for(const p of map.plans){
  if(plans.has(p.id))throw Error('Повторный план '+p.id)
  const rank=visionPlanRank(p,plans.size,planCellSize);if(rank)planRanks.set(p,rank);else exactPlans=false
  plans.set(p.id,p)
  for(const s of p.walls){
   if(s.owner!==p.id||s.level!==p.level||!s.id)exactOwners=false
   segments.push({...s,bounds:between(s.a,s.b)})
   if(s.kind==='door'||s.kind==='arch')byEntry.set(s.id,s)
  }
 }
 const scene:Scene={map,plans,index:new SpatialIndex(map.plans,planCellSize,128),walls:new SpatialIndex(segments,12,128),
  water:new SpatialIndex(map.masks.filter(m=>m.kind==='water'),64),
  obstacles:new SpatialIndex(map.masks,64),byEntry,
  roads:new SpatialIndex(map.roads.map(r=>({...r,bounds:roadBox(r)})),32),fuel:new SpatialIndex([],32),warm,interiorVersion}
 exactVisionOwners.set(scene,exactOwners)
 if(exactOwners&&exactPlans)exactVisionPlans.set(scene,planRanks)
 installFuelStations(scene,map.fuelStations??makeFuelStations(scene))
 return scene
}
export const pointOf=({a,b}:Edge)=>lerp(a,b,.5)
export const levelOf=(p:Position)=>p.level??0
export function siteFor(w:GeoWorld,id:string){
 return w.sites.find(s=>s.plan===id)
}
export function isOpen(w:GeoWorld,p:Piece,scene=sceneOf(w)){
 if(p.kind==='arch'||w.geo?.changes[p.id]?.broken)return true
 if(p.kind!=='door')return false
 if(scene?.plans.get(p.owner)?.entry===p.id){
  const s=siteFor(w,p.owner)
  if(s)return s.open
 }
 return !!w.geo?.changes[p.id]?.open
}
const geometryRevisions=new WeakMap<GeoWorld,number>()
const passageRevisions=new WeakMap<GeoWorld,number>()
const passageKeys=['open','broken','curtain','unlocked'] as const
/** Runtime-only revision for caches that depend on doors or other patches. */
export const geometryRevision=(w:GeoWorld)=>geometryRevisions.get(w)??0
/** Revision for passability, visibility and reach; damage and read state do
 * not alter any of those until their corresponding geometry patch changes. */
export const passageRevision=(w:GeoWorld)=>passageRevisions.get(w)??0
export function change(w:GeoWorld,id:string,value:Patch){
 const entry=w.geo!.changes[id]??={}
 if(Object.hasOwn(value,'windowBoards')&&!!value.windowBoards!==!!entry.windowBoards||passageKeys.some(key=>
  Object.hasOwn(value,key)&&entry[key]!==value[key]))
  passageRevisions.set(w,passageRevision(w)+1)
 Object.assign(entry,value)
 entry.rev=(entry.rev??0)+1
 geometryRevisions.set(w,geometryRevision(w)+1)
}
export function setOpen(w:GeoWorld,p:Piece,value:boolean){
 const scene=sceneOf(w)
 if(scene?.plans.get(p.owner)?.entry===p.id){
  const s=siteFor(w,p.owner)
  if(s){
   if(s.open!==value)passageRevisions.set(w,passageRevision(w)+1)
   s.open=value
  }
 }
 change(w,p.id,{open:value})
}
export function planAt(scene:Scene,p:Position){
 if(p.track)return
 return scene.index.query(around(p,.01)).find(b=>b.level===levelOf(p)&&inShape(p,b.shape))
}
export function waterAt(scene:Scene,p:XY,pad=0){
 const water=scene.water.query(around(p,pad)).some(m=>inShape(p,m.shape)||
  pad>0&&edges(m.shape).some(e=>distance2(p,e.a,e.b)<pad*pad))
 return water
}
export function onMap(scene:Scene,p:XY,r=0){
 if(!contains(scene.map.header.bounds,p,r))return false
 if(scene.warm&&cells(around(p,r)).some(c=>!scene.warm!.has(c)))return false
 return true
}

export function windowBoardHealth(w:GeoWorld,p:Piece){return p.kind==='window'&&!p.interior?Math.max(0,w.geo?.changes[p.id]?.windowBoards??0):0}
export type Passage='walk'|'cart'|'car'|'vision'|'shot'|'projectile'|'hand'|'unlocked'
export const blocking=(w:GeoWorld,p:Piece,kind:Passage,scene:Scene)=>{
 if(p.kind==='arch')return false
 if(p.kind==='glass')return kind!=='vision'&&kind!=='shot'&&kind!=='projectile'&&!w.geo?.changes[p.id]?.broken
 if(windowBoardHealth(w,p)>0&&(kind==='hand'||kind==='vision'))return true
 if(p.kind==='window')return kind!=='shot'&&kind!=='projectile'&&(!!w.geo?.changes[p.id]?.curtain&&kind==='vision'||kind!=='vision'&&(kind!=='hand'||!(w.geo?.changes[p.id]?.broken||w.geo?.changes[p.id]?.open)))
 if(p.kind==='door')return kind==='car'||(kind==='unlocked'?!(!p.key||isOpen(w,p,scene)):!isOpen(w,p,scene))
 return true
}

/** A single mob pass may reuse only exact static point/plan membership.
 * No mutable passage result is cached; doors, glass, shutters and damage
 * still run through blocking for every ray. Ephemeral shoulder rays are
 * not actor identities and do not allocate memo rows. */
type VisionPoint={x:number,y:number,level:number,entries:Map<Plan,boolean>,containing?:readonly Plan[]|null}
type VisionStats={queries:number,outside:number,plans:number,fallback:number,crossed:number}
export type VisionMemo={scene:Scene,actors:WeakSet<Position>,points:WeakMap<Position,VisionPoint>,stats?:VisionStats}
export function newVisionMemo(scene:Scene,actors:readonly Position[],diagnostics=false):VisionMemo{
 return {scene,actors:new WeakSet(actors),points:new WeakMap(),...(diagnostics?{stats:{queries:0,outside:0,plans:0,fallback:0,crossed:0}}:{})}
}
function visionPoint(memo:VisionMemo,p:Position){
 if(!memo.actors.has(p))return
 const level=levelOf(p)
 let entry=memo.points.get(p)
 if(!entry||entry.x!==p.x||entry.y!==p.y||entry.level!==level){
  entry={x:p.x,y:p.y,level,entries:new Map()}
  memo.points.set(p,entry)
 }
 return entry
}
function pointInPlan(memo:VisionMemo,p:Position,plan:Plan){
 const entry=visionPoint(memo,p)
 if(!entry)return inShape(p,plan.shape)
 if(entry.containing)return entry.containing.includes(plan)
 const old=entry.entries.get(plan)
 if(old!==undefined)return old
 const value=inShape(p,plan.shape)
 if(entry.entries.size<24)entry.entries.set(plan,value)
 return value
}
/** Exact actual endpoint membership, independent of doors/furniture.
 * At most one small native point query per unchanged actor pose. Unknown
 * shoulder points and unusually overlapping/invalid plans keep old rays. */
function containingVisionPlans(memo:VisionMemo,p:Position){
 const v=visionPoint(memo,p)
 if(!v)return
 if(v.containing!==undefined)return v.containing??undefined
 if(!Number.isFinite(v.x)||!Number.isFinite(v.y)||!Number.isFinite(v.level)){v.containing=null;return}
 const found=memo.scene.index.query(around(p,.01)).filter(plan=>plan.level===v.level&&inShape(p,plan.shape))
 if(found.length>24){v.containing=null;return}
 v.containing=found
 return found
}
/** Algebraic replacement for the existing exact ray-area plan predicate:
 * after the unchanged continuous wall scan, only a containing endpoint or
 * an actually intersected/passable owned aperture can request an interior
 * floor. No line-of-sight result, live door state or AI decision is cached.
 * Reproduce the original first bucket + insertion order for real overlap.
 * Undefined means conservatively run the existing ray-area query. */
function directInteriorVision(scene:Scene,w:GeoWorld,a:Position,b:Position,area:Bounds,crossed:Set<string>|undefined,memo:VisionMemo):boolean|undefined{
 const ranks=exactVisionPlans.get(scene)
 if(!ranks)return
 const from=containingVisionPlans(memo,a),to=containingVisionPlans(memo,b)
 if(!from||!to)return
 if(memo.stats){memo.stats.queries++;if(crossed?.size)memo.stats.crossed++}
 if(!from.length&&!to.length&&!crossed?.size){if(memo.stats)memo.stats.outside++;return false}
 // At most a few actual physical plans. Do not construct giant sets for a
 // malformed very-large aperture union, or use a rank outside the index.
 if(from.length+to.length+(crossed?.size??0)>48)return
 const candidates:Plan[]=[]
 const add=(p:Plan)=>{if(!candidates.includes(p))candidates.push(p)}
 for(const p of from)add(p)
 for(const p of to)add(p)
 if(crossed)for(const id of crossed){
  const p=scene.plans.get(id)
  if(!p||p.level!==levelOf(a))return
  add(p)
 }
 const size=scene.index.size,x0=Math.floor(area.left/size),y0=Math.floor(area.bottom/size),
  x1=Math.max(x0,Math.ceil(area.right/size)-1),y1=Math.max(y0,Math.ceil(area.top/size)-1)
 const ordered:Array<{p:Plan,x:number,y:number,order:number}>=[]
 for(const p of candidates){
  const rank=ranks.get(p)
  if(!rank)return
  if(!touches(area,p.bounds))continue
  const x=Math.max(x0,rank.x0),y=Math.max(y0,rank.y0)
  if(x>Math.min(x1,rank.x1)||y>Math.min(y1,rank.y1))continue
  ordered.push({p,x,y,order:rank.order})
 }
 if(ordered.length>1)ordered.sort((a,b)=>a.x-b.x||a.y-b.y||a.order-b.order)
 if(memo.stats)memo.stats.plans+=ordered.length
 for(const {p} of ordered){
  const floor=floorOf(scene,p)
  if(!floor){if(to.includes(p)&&!w.geo!.legacyHalls?.includes(p.id))return true}
  else if(obstructed(floor,w,a,b,0,'vision'))return true
 }
 return false
}
/** One continuous capsule/segment predicate for motion, sight and reach. */
export function traversable(scene:Scene,w:GeoWorld,a:Position,b:Position,kind:Passage='walk',ignore='',visionMemo?:VisionMemo){
 if(levelOf(a)!==levelOf(b)||(a.track?.deck??0)!==(b.track?.deck??0))return false
 const level=levelOf(a),r=kind==='walk'||kind==='unlocked'?.32:kind==='cart'?.45:kind==='car'?1.5:0
 const area=grow(between(a,b),r+.09)
 if(!onMap(scene,b,r))return false
 if(a.track&&b.track)return true
 if(r>0){
  if(level>0&&!planAt(scene,b))return false
  if(!level){
   const waters=scene.water.query(area)
   if(waters.length){
    const steps=Math.max(1,Math.ceil(distance(a,b)/.5))
    for(let i=1;i<=steps;i++)if(waterAt(scene,lerp(a,b,i/steps),r))return false
   }
   if(kind==='car'&&planAt(scene,b))return false
  }
 }
 // For a ray, an exact intersection is cheaper than reading mutable
 // door/site state. A non-intersecting candidate cannot block. Do not
 // materialize a result list or visit candidates after the first blocker.
 // The immutable Scene index contains every real exterior segment with its
 // owning plan and matching level. Reuse an *actual intersecting, passable*
 // aperture observed in this same ray instead of rescanning plan.walls.
 const exact=kind==='vision'&&!ignore&&visionMemo?.scene===scene&&exactVisionOwners.get(scene)&&w.geo?.interiors?visionMemo:undefined
 let crossed:Set<string>|undefined
 if(scene.walls.some(area,s=>{
  if(s.level!==level||s.id===ignore)return false
  if(!r){
   if(!exact)return intersects(a,b,s.a,s.b)&&blocking(w,s,kind,scene)
   if(!intersects(a,b,s.a,s.b))return false
   if(blocking(w,s,kind,scene))return true
   if(exact&&s.kind!=='wall')(crossed??=new Set()).add(s.owner)
   return false
  }
  return blocking(w,s,kind,scene)&&segmentDistance2(a,b,s.a,s.b)<(r+(s.kind==='inside'?.05:.09))**2-1e-8
 }))return false
 if(w.geo?.interiors&&kind!=='car'){
  const direct=exact?directInteriorVision(scene,w,a,b,area,crossed,exact):undefined
  if(direct!==undefined)return !direct
  if(exact?.stats)exact.stats.fallback++
  if(scene.index.some(area,plan=>{
   if(plan.level!==level)return false
   const inA=exact?pointInPlan(exact,a,plan):inShape(a,plan.shape),inB=exact?pointInPlan(exact,b,plan):inShape(b,plan.shape)
   if(!inA&&!inB&&!(exact?crossed?.has(plan.id):plan.walls.some(e=>e.kind!=='wall'&&intersects(a,b,e.a,e.b))))return false
   const floor=floorOf(scene,plan)
   if(!floor)return inB&&!w.geo!.legacyHalls?.includes(plan.id)
   return obstructed(floor,w,a,b,r,kind,ignore)
  }))return false
 }
 return true
}
/** Same geometry and tolerance as carFits. Only a verified solid obstacle
 * counts as a collision; terrain/map constraints are not physical impacts. */
export function carObstruction(scene:Scene,p:XY,direction:XY,halfLength=2.4,halfWidth=1.04):'solid'|'terrain'|undefined{
 const hull=orientedBox(p,direction,halfLength,halfWidth)
 const box=around(p,Math.hypot(halfLength,halfWidth)+.09)
 if(hull[0].some(([x,y])=>!onMap(scene,{x,y},.09)||waterAt(scene,{x,y},.09)))return 'terrain'
 // The centre alone misses a corner inside an irregular footprint or a
 // missing facade segment; preserve courtyards (inShape respects holes).
 if(scene.index.some(box,plan=>plan.level===0&&(inShape(p,plan.shape)
  ||hull[0].some(([x,y])=>inShape({x,y},plan.shape))
  ||plan.shape[0].some(([x,y])=>inShape({x,y},hull)))))return 'solid'
 const sides=edges(hull)
 if(scene.fuel.some(box,p=>inShape(p,hull)||sides.some(side=>distance2(p,side.a,side.b)<.27**2)))return 'solid'
 for(const s of scene.walls.query(box)){
  if(s.level!==0)continue
  if(inShape(s.a,hull)||sides.some(e=>segmentDistance2(e.a,e.b,s.a,s.b)<.09**2))return 'solid'
 }
}
export function carFits(scene:Scene,p:XY,direction:XY,halfLength=2.4,halfWidth=1.04){
 return carObstruction(scene,p,direction,halfLength,halfWidth)===undefined
}

export function floorAt(w:GeoWorld,p:Position){
 const scene=sceneOf(w)
 if(scene&&w.geo?.interiors&&!p.track)return floorOf(scene,planAt(scene,p))
}
export function localWalls(w:GeoWorld,p:Position,reach=1.4){
 const s=sceneOf(w)
 if(!s||p.track)return []
 const walls:Piece[]=[]
 for(const e of s.walls.query(around(p,reach))){
  if(e.level!==levelOf(p))continue
  const plan=s.plans.get(e.owner),floor=w.geo?.interiors&&e.kind==='window'?floorOf(s,plan):undefined
  const panes=floor?.facade?.filter(part=>part.id===e.id&&part.kind==='window')
  if(panes){const nearestPane=panes.filter(a=>distance2(p,a.a,a.b)<=reach*reach).sort((a,b)=>distance2(p,a.a,a.b)-distance2(p,b.a,b.b))[0];if(nearestPane)walls.push(nearestPane)}else walls.push(e)
 }
 const f=floorAt(w,p)
 if(f)for(const e of f.walls)if(distance2(p,e.a,e.b)<=reach*reach)walls.push(e)
 return walls
}
export function nearbyDoor(w:GeoWorld,p:Position,reach=1.4){
 const scene=sceneOf(w)
 if(!scene||p.track)return
 const candidates=localWalls(w,p,reach).filter(e=>e.kind==='door'&&!w.geo?.changes[e.id]?.broken)
  .map(e=>({e,q:nearest(p,{a:lerp(e.a,e.b,.06),b:lerp(e.a,e.b,.94)})})).filter(({q,e})=>distance(p,q)<=reach&&traversable(scene,w,p,{...q,level:p.level},'hand',e.id))
  .sort((a,b)=>distance(a.q,p)-distance(b.q,p)||byId(a.e,b.e))
 return candidates[0]?.e
}
export function doorwayFree(p:Piece,bodies:Position[]){
 return !bodies.some(v=>levelOf(v)===p.level&&distance2(v,p.a,p.b)<.41**2)
}
export function doorwayPoint(plan:Plan,depth=0){
 const entry=plan.walls.find(w=>w.id===plan.entry)
 return entry?offset(pointOf(entry),entry.normal!,depth):plan.anchor
}

