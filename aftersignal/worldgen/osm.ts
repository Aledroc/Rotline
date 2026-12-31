import {projector,unwrap,type Location} from './geo.ts'
import {worldBounds,byId,grow,touches,contains,cm,clamp,SpatialIndex,type Bounds,type XY} from './spatial.ts'
import {inRing,inShape,pair,shapeBounds,surface,type Shape,type Ring} from './shape.ts'
import {interior,repair,type Feature,type Diagnostic,type FloorSource} from './solids.ts'
import {roadBox,type Road,type RoadPoint} from './roads.ts'
import {fuelKinds,type FuelKinds} from './fuel-sites.ts'

export type Tags=Record<string,string>
export type Node=Location & {type:'node',id:number,tags:Tags}
export type Way={type:'way',id:number,tags:Tags,refs:number[]}
export type Relation={type:'relation',id:number,tags:Tags,members:{type:string,id:number,role:string}[]}
export type Entity=Node|Way|Relation
export type Mask={id:string,kind:'water'|'green'|'parcel'|'coast'|'forest'|'park'|'buildingZone',usage:string,shape:Shape,bounds:Bounds}
export type Interest=XY & {id:string,kind:string,level:number,source:string,active:boolean,area?:Shape,building?:string,fuel?:FuelKinds}
export type Entrance=XY & {id:string,level:number,access:string}
export type Layer={features:Feature[],roads:Road[],masks:Mask[],pois:Interest[],entrances:Entrance[],diagnostics:Diagnostic[]}
export const osmId=(type:string,id:number)=>'osm/'+type+'/'+id
const num=(s:string|undefined,def:number)=>s&&Number.isFinite(parseFloat(s))?parseFloat(s):def

const integerTag=(value:string|undefined)=>value&&/^\d+$/.test(value.trim())&&Number.isSafeInteger(Number(value))?Number(value):undefined
function metreTag(value:string|undefined){
 const match=value?.trim().match(/^(\d+(?:\.\d+)?)\s*(m|ft|feet)?$/i)
 if(!match)return
 const n=Number(match[1])*(match[2]&&match[2].toLowerCase()!=='m'?.3048:1)
 return n>0&&Number.isFinite(n)?n:undefined
}
/** OSM non-roof above-ground levels include skipped base levels of parts.
 * Preserve explicit integer counts; height-derived values are labeled guesses.
 * Zero-level underground features are not falsely represented above ground.
 * Existing local gameplay supports above-ground levels, ceiling protects host. */
export function mappedLevels(tags:Tags):{level:number,end:number,source:FloorSource}|undefined{
 const min=integerTag(tags['building:min_level'])
 const level=clamp(min??Math.floor((metreTag(tags.min_height)??0)/3),0,127)
 const explicit=integerTag(tags['building:levels'])
 if(explicit===0&&integerTag(tags['building:levels:underground']))return
 if(explicit!==undefined&&explicit>level)return {level,end:Math.min(128,explicit),source:explicit>128?'mixed':'tag'}
 // A tall hall, church tower or depot is not evidence for many floors.
 if(['church','cathedral','chapel','mosque','synagogue','temple','sports_hall','stadium','warehouse','industrial','roof','hangar'].includes(tags.building)||tags.amenity==='place_of_worship')return {level,end:level+1,source:'default'}
 const height=metreTag(tags.height),roof=metreTag(tags['roof:height'])??0
 if(height!==undefined&&height>roof&&Math.round((height-roof)/3)>level)
  return {level,end:clamp(Math.round((height-roof)/3),level+1,128),source:'height'}
 return {level,end:level+1,source:'default'}
}
const flag=(s:string|undefined)=>!!s&&!['no','false','0'].includes(s)
const nonFunctional=new Set(['no','yes','disused','abandoned','vacant','construction','closed','empty'])
const allowedRoles=new Set(['hospital','clinic','pharmacy','police','fire_station','fuel','school','library','restaurant',
 'place_of_worship','post_office','supermarket','convenience','car_repair','hardware','hotel','sports_centre','station',
 'farm','barn','industrial','apartments','terrace','warehouse','house','detached','office','laundry','garage'])
const alias:Record<string,string>={
 doctors:'clinic',dentist:'clinic',hospital:'hospital',nursing_home:'clinic',cafe:'restaurant',fast_food:'restaurant',
 pub:'restaurant',bakery:'convenience',kiosk:'convenience',mall:'supermarket',department_store:'supermarket',
 car_parts:'car_repair',doityourself:'hardware',hostel:'hotel',motel:'hotel',university:'school',college:'school',
 residential:'apartments',semidetached_house:'house',garages:'garage',commercial:'office',retail:'shop',church:'place_of_worship'
}
const functions=['amenity','healthcare','shop','office','tourism','railway','leisure','craft']
export function classify(tags:Tags){
 const active=!(flag(tags.disused)||flag(tags.abandoned)||flag(tags.demolished)||flag(tags.construction)||
  ['abandoned','ruins','construction','disused'].includes(tags.building))
 for(const prefix of ['', 'disused:','abandoned:']){
  for(const key of functions){
   const value=tags[prefix+key]
   if(!value||nonFunctional.has(value)&&value!=='yes')continue
   const kind=alias[value]??(allowedRoles.has(value)?value:key==='shop'?'shop':key==='office'?'office':key==='healthcare'?'clinic':'')
   if(kind)return {kind,active:active&&!prefix,source:prefix+key}
  }
 }
 const form=tags.building||tags['building:part']
 return {kind:alias[form]??(allowedRoles.has(form)?form:'unknown'),active,source:'building'}
}

/** Join fragments by node id, including reversed member ways. Never bridge a missing reference. */
export function stitch(ways:Way[]){
 const remaining=ways.slice().sort((a,b)=>a.id-b.id)
 const closed:number[][]=[]
 while(remaining.length){
  const chain=[...remaining.shift()!.refs]
  if(chain.length<2)throw Error('Пустой участок кольца')
  while(chain[0]!==chain.at(-1)){
   const tail=chain.at(-1)
   const next=remaining.findIndex(w=>w.refs[0]===tail||w.refs.at(-1)===tail)
   if(next<0)throw Error('Незамкнутая граница отношения')
   const [w]=remaining.splice(next,1)
   const refs=w.refs[0]===tail?w.refs:[...w.refs].reverse()
   chain.push(...refs.slice(1))
  }
  if(chain.length<4)throw Error('Короткий контур')
  closed.push(chain)
 }
 return closed
}

const paved:Record<string,number>={motorway:12,trunk:10,primary:9,secondary:7,tertiary:6,
 residential:6,service:4,unclassified:5,living_street:5,track:3,road:5,busway:5}
const walking:Record<string,number>={footway:1.6,pedestrian:4,steps:1.2,path:1,cycleway:2,bridleway:2}
function roadInfo(t:Tags){
 const kind=t.highway?.replace(/_link$/,'')
 if(!Object.hasOwn(paved,kind)&&!Object.hasOwn(walking,kind))return
 const vehicle=!!paved[kind]&&t.motor_vehicle!=='no'&&t.motorcar!=='no'&&t.access!=='no'
 const foot=!['motorway','trunk'].includes(kind)&&t.foot!=='no'&&t.access!=='no'
 const tunnel=flag(t.tunnel),bridge=flag(t.bridge)
 const level=clamp(Math.trunc(num(t.layer,bridge?1:tunnel?-1:0)),-12,12)
 const width=cm(clamp(num(t.width,paved[kind]||walking[kind]),.4,32))
 return {kind:t.highway,width,foot,vehicle,tunnel,bridge,level,link:t.highway.endsWith('_link'),
  surface:t.surface||(['path','track'].includes(kind)?'ground':'asphalt'),
  oneway:t.oneway==='-1'?-1:(flag(t.oneway)||t.junction==='roundabout'?1:0),
  clearance:clamp(num(t.maxheight,tunnel?4.5:50),.2,50)}
}

function zone(t:Tags):Mask['kind']|undefined{
 if(t.natural==='water'||t.water||t.waterway==='riverbank'||t.landuse==='reservoir')return 'water'
 if(t.natural==='coastline')return 'coast'
 if(t.natural==='wood'||t.landuse==='forest')return 'forest'
 if(t.leisure==='park'||t.leisure==='garden')return 'park'
 if(['greenfield','meadow','grass','farmland','orchard'].includes(t.landuse)||['grassland','scrub'].includes(t.natural))return 'green'
 if(['residential','industrial','commercial','retail','farmyard'].includes(t.landuse))return 'buildingZone'
 if(t.landuse||t.amenity==='parking')return 'parcel'
}
const relevant=(t:Tags)=>flag(t.building)||flag(t['building:part'])||!!zone(t)||!!roadInfo(t)||classify(t).source!=='building'
const order=(a:Entity,b:Entity)=>a.id-b.id

export function extractLayer(all:{nodes:Map<number,Node>,ways:Map<number,Way>,relations:Relation[]},
 centre:Location,bounds=worldBounds):Layer{
 const {nodes,ways,relations}=all
 const layer:Layer={features:[],roads:[],masks:[],pois:[],entrances:[],diagnostics:[]}
 const {features,roads,masks,pois,entrances,diagnostics}=layer
 const {project}=projector(centre)
 const buffer=grow(bounds,48),cache=new Map<number,RoadPoint>()
 function position(id:number){
  const prev=cache.get(id)
  if(prev)return prev
  const p=nodes.get(id)
  if(!p)throw Error('Нет узла '+id)
  const q={...project(p),node:osmId('node',id)}
  cache.set(id,q);return q
 }
 function ring(refs:number[]):Ring{
  if(refs[0]!==refs.at(-1))throw Error('Незамкнутая область')
  return refs.slice(0,-1).map(id=>pair(position(id)))
 }
 function addArea(id:string,tags:Tags,polygons:Shape[],refs?:string[]){
  const matching=polygons.filter(p=>p[0]?.length&&touches(shapeBounds(p),buffer))
  if(!matching.length)return
  const building=flag(tags.building)||flag(tags['building:part'])
  const part=flag(tags['building:part'])
  const f=classify(tags)
  if(building){
   const floors=mappedLevels(tags)
   if(floors)features.push({id,polygons:matching,priority:id.startsWith('osm/relation/')?3:2,level:floors.level,
    end:floors.end,floorSource:floors.source,kind:f.active?f.kind:'abandoned',part,sourceRefs:refs})
   else diagnostics.push({id,cause:'Подземный объект; наземные этажи не выдуманы'})
  }
  const mask=zone(tags)
  if(mask||f.source!=='building'){
   const parsed=repair(matching)
   for(const [i,p] of parsed.entries()){
    if(mask)masks.push({id:id+'#'+i,kind:mask,usage:tags.landuse||tags.natural||tags.leisure||tags.amenity||mask,
     shape:p,bounds:shapeBounds(p)})
    if(f.source!=='building'){
     const anchor=interior(p).point
     pois.push({id:id+'#'+i,...f,level:Math.trunc(num(tags.level,0)),...anchor,area:p,building:building?id:undefined,...(f.kind==='fuel'?{fuel:fuelKinds(tags)}:{})})
    }
   }
  }
 }

 // Extract only role, confidence inputs and geometry. No address, private name, user id or contact data.
 for(const node of nodes.values()){
  const t=node.tags
  if(!t.entrance&&!functions.some(k=>t[k]||t['disused:'+k]||t['abandoned:'+k]))continue
  if(Math.abs(node.lat-centre.lat)>.04&&bounds===worldBounds)continue
  const {x,y}=position(node.id)
  if(!contains(buffer,{x,y}))continue
  const id=osmId('node',node.id),level=Math.trunc(num(t.level,0)),f=classify(t)
  if(t.entrance&&t.entrance!=='no')entrances.push({id,x,y,level,access:t.entrance})
  if(f.source!=='building')pois.push({id,x,y,level,...f,...(f.kind==='fuel'?{fuel:fuelKinds(t)}:{})})
 }
 const claimed=new Set<number>(),partParents=new Map<number,string>()
 for(const item of [...relations].sort(order)){
  const id=osmId('relation',item.id)
  if(item.tags.type==='building'){
   const shell=item.members.find(m=>m.role==='outline'&&m.type==='way')
   if(shell)for(const m of item.members)if(m.role==='part'&&m.type==='way')partParents.set(m.id,osmId('way',shell.id))
   continue
  }
  if(item.tags.type!=='multipolygon')continue
  const members=item.members.filter(m=>m.type==='way')
  const outer=members.filter(m=>m.role==='outer'||!m.role)
  const first=outer.map(m=>ways.get(m.id)).find(w=>w&&relevant(w.tags))
  const tags={...first?.tags,...item.tags}
  if(!relevant(tags))continue
  const get=(m:{id:number})=>{
   const w=ways.get(m.id)
   if(!w)throw Error('Нет пути '+m.id)
   return w
  }
  try{
   const shells:Shape[]=stitch(outer.map(get)).map(refs=>[ring(refs)])
   const holes=stitch(members.filter(m=>m.role==='inner').map(get)).map(ring)
   for(const h of holes){
    const parents=shells.filter(s=>inRing({x:h[0][0],y:h[0][1]},s[0])).sort((a,b)=>surface(a)-surface(b))
    if(!parents.length)throw Error('Двор вне внешнего контура')
    parents[0].push(h)
   }
   if(!shells.length)throw Error('Отношение без внешнего контура')
   addArea(id,tags,shells,outer.map(m=>osmId('way',m.id)).sort())
   for(const m of outer)claimed.add(m.id)
  }catch(err){diagnostics.push({id,cause:String(err)})}
 }

 for(const w of [...ways.values()].sort(order)){
  const t=w.tags
  if(!relevant(t))continue
  const id=osmId('way',w.id)
  try{
   // Avoid ellipsoidal projection of entire distant ways, but keep long crossings.
   if(bounds===worldBounds){
    const dy=.025,dx=Math.min(180,.03/Math.max(.0001,Math.cos((Math.abs(centre.lat)+dy)*Math.PI/180)))
    let n=90,s=-90,e=-180,west=180
    for(const ref of w.refs){
     const q=nodes.get(ref)
     if(!q)throw Error('Нет узла '+ref)
     n=Math.min(n,q.lat);s=Math.max(s,q.lat)
     const u=unwrap(q.lon,centre.lon)-centre.lon
     e=Math.max(e,u);west=Math.min(west,u)
    }
    if(n>centre.lat+dy||s<centre.lat-dy||west>dx||e< -dx)continue
   }
   const info=roadInfo(t)
   if(info&&t.area!=='yes'){
    for(let i=1;i<w.refs.length;i++){
     const a=position(w.refs[i-1]),b=position(w.refs[i])
     if(a.x===b.x&&a.y===b.y)continue
     const road={...info,a,b,id:id+'/'+i,way:id}
     if(touches(roadBox(road),buffer))roads.push(road)
    }
   }
   if(claimed.has(w.id))continue
   if(w.refs.length>=4&&w.refs.at(-1)===w.refs[0])addArea(id,t,[[ring(w.refs)]])
   else if(flag(t.building)||flag(t['building:part']))throw Error('Незамкнутое здание')
   else if(t.natural==='coastline'&&w.refs.length>=2){
    const shape=[w.refs.map(r=>pair(position(r)))],bounds=shapeBounds(shape)
    if(touches(bounds,buffer))masks.push({id,kind:'coast',usage:'coastline',shape,bounds})
   }
  }catch(err){diagnostics.push({id,cause:String(err)})}
 }
 const parents=features.filter(f=>!f.part).flatMap(f=>f.polygons.map(shape=>({id:f.id,shape,bounds:shapeBounds(shape)})))
 const index=new SpatialIndex(parents,64)
 for(const f of features.filter(f=>f.part)){
  const direct=partParents.get(Number(f.id.split('/').at(-1)))
  const shape=f.polygons[0],p=shape[0][0]
  const parent=index.query(shapeBounds(shape)).filter(v=>v.id===direct||inShape({x:p[0],y:p[1]},v.shape)||
   shape[0].some(([x,y])=>inShape({x,y},v.shape))).sort((a,b)=>Number(b.id===direct)-Number(a.id===direct)||
    surface(a.shape)-surface(b.shape)||byId(a,b))[0]
  if(parent)f.parent=parent.id
 }
 for(const values of [features,roads,masks,pois,entrances,diagnostics])values.sort(byId)
 return layer
}
