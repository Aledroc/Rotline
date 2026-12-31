/** Real mapped station sites; modeled playable pump poses/stock.
 * Neither an OSM amenity coordinate nor these model quantities assert
 * actual pump locations, usable fuel or real-world operating status. */
import {around,byId,distance,stream,SpatialIndex,type XY,type Bounds} from './spatial.ts'
import {axis,leftNormal,nearest,offset,snapped,inShape,edges,type Shape} from './shape.ts'
import {carFits,planAt,traversable,type Scene,type GeoWorld} from './scene.ts'
import type {Interest,Tags} from './osm.ts'
export type FuelGrade='petrol'|'diesel'
export type FuelKinds={petrol?:boolean,diesel?:boolean,known:boolean}
export type FuelStock=Partial<Record<FuelGrade,number>>
export type FuelStation=XY & {id:string,bounds:Bounds,level:0,source:string,anchor:XY,modeled:true,
 kinds:FuelKinds,initial:FuelStock,park:XY&{yaw:number}}
export const fuelTag=(key:string)=>/^fuel:(?:octane_\d{2,3}|diesel(?:_\w+)?|biodiesel|GTL_diesel|gasoline|petrol|e5|e10|e85|lpg|cng|hydrogen|electricity|hvo100)$/.test(key)
export function fuelKinds(t:Tags):FuelKinds{
 const entries=Object.entries(t).filter(([k,v])=>fuelTag(k)&&['yes','no'].includes(v))
 const positive=entries.filter(([,v])=>v==='yes').map(([k])=>k)
 const petrol=positive.some(k=>/^fuel:(?:octane_\d+|gasoline|petrol|e5|e10)$/.test(k))
 const diesel=positive.some(k=>/^fuel:(?:diesel(?:_\w+)?|biodiesel|GTL_diesel)$/.test(k))
 // Only assume ordinary game gasoline when there is no mapped type at all.
 // Explicit non-supported fuels or negative information are not gasoline.
 return entries.length?{petrol,diesel,known:true}:{petrol:true,known:false}
}
type Source=XY & {id:string,area?:Shape,kinds:FuelKinds}
const idle:GeoWorld={sites:[]}
function oldSources(scene:Scene):Source[]{
 // Old signed geographic archives retain the original amenity use ref.
 // A guessed building role, abandoned facility or scenario override is
 // NOT an actual mapped fuel station. Do not mutate archived footprints.
 const unique=new Map<string,Source>()
 if(scene.map.header.kind!=='osm')return []
 for(const p of scene.map.plans)if(!p.level&&!p.synthetic&&p.kind!=='abandoned')for(const u of p.uses)
  if(u.kind==='fuel'&&u.source==='amenity'&&u.confidence===1&&u.ref.startsWith('osm/')&&!unique.has(u.ref))
   unique.set(u.ref,{id:u.ref,...p.anchor,area:p.shape,kinds:{petrol:true,known:false}})
 return [...unique.values()]
}
export function makeFuelStations(scene:Scene,pois?:Interest[]):FuelStation[]{
 if(scene.map.header.kind!=='osm')return []
 const selected:Source[]=[]
 const arrivals:Source[]=pois?pois.filter(v=>v.kind==='fuel'&&v.active&&v.source==='amenity'&&!v.level&&v.id.startsWith('osm/')).map(v=>({
  id:v.id,x:v.x,y:v.y,area:v.area,kinds:v.fuel??{petrol:true,known:false}
 })):oldSources(scene)
 // Polygon and its in-bound node often describe the same facility. Avoid
 // two independent stocks and do not fold separate adjacent facilities.
 for(const s of arrivals.sort((a,b)=>Number(!!b.area)-Number(!!a.area)||byId(a,b))){
  const other=selected.find(t=>t.id===s.id||(!s.area&&t.area&&inShape(s,t.area))||
   (!s.area&&!t.area&&distance(s,t)<3))
  if(other){if(s.kinds.known)other.kinds=other.kinds.known?{known:true,petrol:!!(other.kinds.petrol||s.kinds.petrol),diesel:!!(other.kinds.diesel||s.kinds.diesel)}:s.kinds;continue}
  selected.push(s)
 }
 const result:FuelStation[]=[]
 for(const s of selected){
  if(!s.kinds.petrol&&!s.kinds.diesel)continue
  const candidates:{pump:XY,park:XY,yaw:number,score:number}[]=[]
  // Prefer modeled forecourt at the same tagged property. A normal
  // vehicle road supplies an approach, not an invented building.
  for(const road of scene.roads.query(around(s,36))){
   if(!road.vehicle||road.level||road.bridge||road.tunnel||road.width<3)continue
   const along=axis(road.a,road.b),normal=leftNormal(along),near=nearest(s,road)
   for(const d of [0,-3,3,-6,6,-9,9])for(const sign of [1,-1]){
    const centre=nearest(offset(near,along,d),road)
    const pump=snapped(offset(centre,normal,sign*(road.width/2+.76)))
    const park=snapped(offset(centre,normal,sign*Math.max(0,road.width/2-1.15)))
    const gap=distance(pump,s)
    if(gap>24||planAt(scene,pump)||!traversable(scene,idle,pump,pump,'walk')||
       !carFits(scene,park,along)||!traversable(scene,idle,pump,park,'hand'))continue
    // If the tag is a polygon, a spot just outside its boundary may be
    // necessary for a roof/building footprint. Never move it far away.
    if(s.area&&!inShape(pump,s.area)&&Math.min(...edges(s.area).map(e=>distance(pump,nearest(pump,e))))>8)continue
    const score=gap+(s.area&&!inShape(pump,s.area)?10:0)
    candidates.push({pump,park,yaw:Math.atan2(along.y,along.x),score})
   }
  }
  const best=candidates.sort((a,b)=>a.score-b.score).find(v=>!result.some(p=>distance(v.pump,p)<2))
  if(!best)continue // Never promise access to a station without valid land/approach.
  const random=stream(scene.map.header.seed,'station-stock',s.id),initial:FuelStock={}
  if(s.kinds.petrol)initial.petrol=30000+Math.floor(random()*26)*1000
  if(s.kinds.diesel)initial.diesel=16000+Math.floor(random()*25)*1000
  result.push({id:'fuel/'+s.id,source:s.id,anchor:{x:s.x,y:s.y},...best.pump,level:0,bounds:around(best.pump,.45),
   modeled:true,kinds:s.kinds,initial,park:{...best.park,yaw:best.yaw}})
 }
 return result.sort(byId)
}
export function installFuelStations(scene:Scene,sites:FuelStation[]){
 scene.map.fuelStations=sites
 scene.fuel=new SpatialIndex(sites,32,32)
}
export function stationStock(w:GeoWorld,s:FuelStation,grade:FuelGrade){
 const base=s.initial[grade]??0,raw=w.geo?.changes[s.id]?.fuel?.[grade]
 return raw===undefined?base:Math.max(0,Math.min(base,Number.isSafeInteger(raw)?raw:0))
}
export function nearbyFuelStations(scene:Scene,p:XY,r=1.5){return scene.fuel.query(around(p,r)).filter(s=>distance(p,s)<=r).sort((a,b)=>distance(p,a)-distance(p,b)||byId(a,b))}
