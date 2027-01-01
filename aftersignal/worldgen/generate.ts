import {byId,distance,around,contains,worldBounds,GENERATOR,SpatialIndex} from './spatial.ts'
import type {XY} from './spatial.ts'
import {axis,clearance,offset,leftNormal,nearest,lerp,snapped,inShape,type Shape} from './shape.ts'
import {resolveSolids,overlap,type Diagnostic} from './solids.ts'
import {attachFunctions} from './roles.ts'
import {mapPurposeCode} from './map-purpose.ts'
import {buildPerimeters} from './doors.ts'
import {cropMasks,mappedParcels,fillParcels} from './terrain.ts'
import {createScene,carFits,doorwayPoint,traversable,planAt,
 type Scene,type DistrictMap,type Plan,type Header,type Landmark,type Overview} from './scene.ts'
import {trainingSites} from './training.ts'
import {findRoute} from './route.ts'
import {checkAccess} from './roads.ts'
import type {Layer} from './osm.ts'
import {installFuelStations,makeFuelStations} from './fuel-sites.ts'

export type Recipe=Pick<Header,'name'|'lat'|'lon'|'source'|'date'|'seed'|'id'|'kind'|'terrain'|'mode'|'vector'>
type Usable=Plan & {access:XY,approach:XY,entry:string}
const empty={sites:[]}
const roles=['laundry','car_repair','police','hospital']
const closeTo=(p:XY)=>(a:XY,b:XY)=>distance(a,p)-distance(b,p)
function approachValid(scene:Scene,p:Plan):p is Usable{
 if(!p.entry||!p.approach||!p.access||!p.usable||p.level!==0||p.kind==='abandoned')return false
 if(distance(doorwayPoint(p),p.access)<2.9||!contains(worldBounds,p.access,6))return false
 return traversable(scene,empty,p.access,p.approach,'unlocked')
}

/** Reserve interaction points with an actual route and sufficient room on both sides. */
function secondary(p:Usable,scene:Scene,target=3){
 const a=p.access
 const candidates:XY[]=[]
 for(const r of [target,target+.5,target+.9,target+1.4,target+2]){
  for(let i=0;i<16;i++){
   const point=snapped({x:a.x+r*Math.cos(i*Math.PI/8),y:a.y+r*Math.sin(i*Math.PI/8)})
   if(clearance(point,p.shape)<1.1||distance(point,doorwayPoint(p))<2.8)continue
   if(traversable(scene,empty,a,point,'cart'))candidates.push(point)
  }
  if(candidates.length)return candidates[0]
 }
}
function spawns(p:Usable,scene:Scene){
 const q=doorwayPoint(p),normal=axis(q,p.access),side=leftNormal(normal)
 const out:XY[]=[]
 for(const [d,t] of [[1,0],[1,.85],[1,-.85],[1.75,0],[2,.75],[2,-.75],[2.5,0],[2.5,-1],[2.5,1]]){
  const c=snapped(offset(offset(q,normal,d),side,t))
  if(out.some(v=>distance(v,c)<.7)||!traversable(scene,empty,c,p.access,'walk'))continue
  out.push(c)
  if(out.length===4)return out
 }
}

function connected(scene:Scene,a:XY,b:XY){
 const route=findRoute(scene,empty,a,b,'cart',2.5,30000)??findRoute(scene,empty,a,b,'cart',1,50000)
 if(!route)return
 return route
}
class MissingLandmark extends Error {}
function reserveLandmarks(scene:Scene){
 const {map}=scene
 const eligible=map.plans.filter((p):p is Usable=>approachValid(scene,p))
 const centre={x:1024,y:1024}
 // Vector buildings lack verified roles. Prefer compact ground plans for
 // mandatory interiors. Keep actual footprints and all access checks.
 const upstairs=new Set(map.header.vector?map.plans.filter(p=>p.level>0).map(p=>p.building):[])
 const chosen:Usable[]=[],routes:XY[][]=[]
 const reserved=new Set<string>()
 for(const [i,role] of roles.entries()){
  const target=[centre,{x:965,y:1010},{x:1120,y:1040},{x:1140,y:930}][i]
  const score=(p:Usable)=>{
   const match=p.uses.some(u=>u.kind===role&&(role!=='laundry'||!u.campus))
   const cost=map.header.vector?Math.min(2500,Math.abs(p.area-190)*2)+(upstairs.has(p.building)?180:0)+(p.shape.length>1||p.shape[0].length>7?120:0):0
   return cost+(p.id.startsWith('game/0/'+role+'@')?-20000:match?-10000:
    role==='car_repair'&&p.kind==='garage'?-120:0)+distance(p.access,target)
  }
  const candidates=eligible.filter(p=>!reserved.has(p.building)&&
   (p.uses.some(u=>u.kind===role&&(role!=='laundry'||!u.campus))||
    ['unknown','house','detached','garage','apartments','warehouse','shop','office'].includes(p.kind))&&
   (i===0||distance(chosen[0].access,p.access)>28)).sort((a,b)=>score(a)-score(b)||byId(a,b))
  let success=false
  for(const p of candidates){
   if(i===0){
    const points=spawns(p,scene),cot=secondary(p,scene,3.8)
    if(!points||!cot)continue
    map.spawn=points;map.cot=cot
   }
   if(i===3){
    const spot=secondary(p,scene)
    if(!spot)continue
    map.case=spot
   }
   if(i>0){
    const route=connected(scene,chosen.at(-1)!.approach,p.approach)
    if(!route)continue
    routes.push(route)
   }
   reserved.add(p.building)
   chosen.push(p)
   success=true;break
  }
  if(!success)throw new MissingLandmark('Не удалось разместить объекты задания в этом районе.')
 }
 const [home,garage,police,hospital]=chosen
 const homeRoute=connected(scene,hospital.approach,home.approach)
 if(!homeRoute)throw Error('Не найден обратный путь из больницы')
 routes.push(homeRoute)
 const lanes=scene.roads.query(around(home.access,150)).filter(r=>r.vehicle&&!r.level&&!r.tunnel&&!r.bridge&&r.width>=3)
 const candidates=lanes.flatMap(r=>[nearest(home.approach,r),lerp(r.a,r.b,.5),r.a,r.b].map(snapped))
 if(!lanes.length)for(const d of [5,8,11,14,18])for(let i=0;i<16;i++)candidates.push(snapped(
  offset(home.approach,{x:Math.cos(i*Math.PI/8),y:Math.sin(i*Math.PI/8)},d)))
 const van=candidates.sort(closeTo(home.approach)).find(c=>distance(home.approach,c)>=4&&
  carFits(scene,c,{x:1,y:0})&&traversable(scene,empty,c,c,'car')&&connected(scene,home.approach,c))
 if(!van)throw Error('Нет доступной стоянки рядом с прачечной')
 const spot=(p:Usable,kind:string):Landmark=>{
  if(!p.uses.some(u=>u.kind===kind)){
   // Functional overlays are fictional. Never forge OSM tags to satisfy a quest.
   p.uses.unshift({kind,ref:'game/'+kind,source:'scenario',confidence:1})
  }
  return {...p.access,plan:p.id,kind,door:doorwayPoint(p),outside:p.approach}
 }
 map.places=[spot(home,'laundry'),{...van,kind:'van'},spot(garage,'car_repair'),spot(police,'police'),spot(hospital,'hospital')]
 map.routes=routes
 return chosen
}

export function verifyMap(scene:Scene){
 const {map}=scene
 const index=new SpatialIndex<Plan>([],32)
 for(const p of map.plans){
  if(!inShape(p.anchor,p.shape))throw Error('Опорная точка снаружи '+p.id)
  for(const prev of index.query(p.bounds)){
   if(prev.level===p.level&&overlap(prev.shape,p.shape)>1e-7)throw Error('Наложение '+p.id+' '+prev.id)
  }
  index.add(p)
 }
 const targets:string[]=[],links:{a:string,b:string,width:number,lock?:string}[]=[]
 for(const [i,s] of map.places.entries()){
  if(i===1){
   if(!carFits(scene,s,{x:1,y:0}))throw Error('Недоступная машина')
   continue
  }
  const p=scene.plans.get(s.plan!)
  if(!p||!p.entry||planAt(scene,s)?.id!==s.plan||!traversable(scene,empty,s,s.outside!,'unlocked'))
   throw Error('Нет прохода к '+s.kind)
  const door=scene.byEntry.get(p.entry)!
  targets.push(p.id)
  links.push({a:'street',b:p.id,width:distance(door.a,door.b),lock:door.key})
 }
 if(new Set(targets).size!==4||!checkAccess({start:'street',targets,links,keys:{}},'cart').ok)
  throw Error('Не все функции доступны с тележкой')
 if(map.spawn.length!==4||map.spawn.some(p=>!traversable(scene,empty,p,p)))throw Error('Ошибка позиции старта')
 for(const path of map.routes)for(let i=1;i<path.length;i++){
  if(!traversable(scene,empty,path[i-1],path[i],'cart'))throw Error('Разрыв пути')
 }
 return true
}

export function overview(map:DistrictMap):Overview{
 // Separate low-detail copy. Rounding here cannot modify a wall or a road.
 const rough=(shape:Shape):Shape=>shape.map(r=>r.map(([x,y])=>[Math.round(x),Math.round(y)]))
 const ground=map.plans.filter(p=>!p.level),index=new Map(ground.map((p,i)=>[p.id,i]))
 return {header:map.header,missing:map.missing,
  paths:map.roads.filter(r=>r.vehicle).map(r=>[r.a.x,r.a.y,r.b.x,r.b.y,r.width,r.level].map(Math.round)),
  footprints:ground.map(p=>rough(p.shape)),purposes:ground.map(mapPurposeCode),siteFootprints:map.places.map(p=>index.get(p.plan??'')??-1),
  water:map.masks.filter(m=>m.kind==='water').map(m=>rough(m.shape)),
  green:map.masks.filter(m=>m.kind==='forest'||m.kind==='park').map(m=>rough(m.shape))}
}
/** Preserve every playable snapshot. Only an impossible scenario needs a camp. */
export function generateLive(layer:Layer,recipe:Recipe){
 try{return generate(layer,recipe)}
 catch(error){if(!(error instanceof MissingLandmark))throw error}
 // Forest is traversable. Keep its rendering and all OSM features, exclude
 // only woodland from the parcel reservation pass for the fictional camp.
 const site={...layer,masks:layer.masks.filter(m=>m.kind!=='forest')}
 for(const [x,y] of [[1024,1024],[768,1024],[1280,1024],[1024,768],[1024,1280]]){
  const parcels=roles.map((kind,i)=>({kind,id:'game/0/'+kind,direction:{x:1,y:0},
   centre:{x:x+(i%2?40:-40),y:y+(i<2?-40:40)},width:20,depth:15}))
  const camp=fillParcels(site,parcels,recipe.seed)
  if(camp.length!==roles.length)continue
  try{return generate({...layer,features:[...layer.features,...camp]},recipe)}
  catch(error){if(!(error instanceof MissingLandmark))throw error}
 }
 throw new MissingLandmark('Нет свободного места для лагеря. Выберите соседний участок суши.')
}

export function generate(layer:Layer,recipe:Recipe){
 const data={...layer,masks:cropMasks(layer.masks)}
 const attempts:{id:string,attempt:number,cause:string}[]=[]
 const extra=recipe.kind==='osm'&&recipe.mode==='fill'?
  fillParcels(data,mappedParcels(data,recipe.seed),recipe.seed,attempts):[]
 const {solids,diagnostics}=resolveSolids([...data.features,...extra])
 const binding=attachFunctions(solids,data)
 const plans=buildPerimeters(solids,data,binding,recipe.seed)
 const ground=plans.filter(p=>!p.level)
 const medical=ground.filter(p=>p.uses.some(u=>['hospital','clinic','pharmacy'].includes(u.kind)&&!p.synthetic)).length
 const known=ground.filter(p=>!p.synthetic&&p.uses.some(u=>u.kind!=='unknown'&&u.kind!=='abandoned')).length
 const modeled=ground.filter(p=>p.synthetic).length
 const absent=new Set(binding.unplaced.map(issue=>issue.id))
 const missing=data.pois.filter(q=>q.active&&absent.has(q.id)).sort(byId).map(({x,y,kind})=>({x,y,kind}))
 const header:Header={...recipe,bounds:worldBounds,version:GENERATOR,roles:known,medical,
  count:ground.length,modeled,missing:missing.length,
  coverage:Math.round(100*known/Math.max(1,ground.length-modeled))}
 const map:DistrictMap={header,missing,plans,masks:data.masks,roads:data.roads,places:[],spawn:[],routes:[],fuelStations:[],
  cot:{x:0,y:0},case:{x:0,y:0},overview:{header,paths:[],footprints:[],water:[],green:[]}}
 const scene=createScene(map)
 installFuelStations(scene,makeFuelStations(scene,data.pois))
 reserveLandmarks(scene)
 if(recipe.terrain==='training')trainingSites(scene)
 verifyMap(scene)
 map.overview=overview(map)
 const lost=ground.filter(p=>!p.entry&&p.usable).map(p=>({id:p.id,cause:'Не подтверждён наружный вход'}))
 const issues:Diagnostic[]=[...data.diagnostics,...diagnostics,...lost,...binding.unplaced]
 return {scene,issues,attempts,campuses:binding.campuses}
}
