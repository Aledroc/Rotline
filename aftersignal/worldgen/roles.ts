import {byId,distance,around,between,SpatialIndex,type XY} from './spatial.ts'
import {edges,inShape,intersects,nearest,distance2,type Shape} from './shape.ts'
import {crossesRoad,roadBox} from './roads.ts'
import {type Diagnostic,type Solid} from './solids.ts'
import type {Interest,Entrance,Layer} from './osm.ts'

export const labels:Record<string,string>={
 hospital:'Больница',police:'Полицейский участок',laundry:'Прачечная',garage:'Гараж',car_repair:'Мастерская',clinic:'Клиника',
 pharmacy:'Аптека',fire_station:'Пожарная часть',house:'Дом',detached:'Дом',apartments:'Жилой дом',terrace:'Ряд домов',
 hotel:'Отель',supermarket:'Супермаркет',convenience:'Продукты',fuel:'АЗС',warehouse:'Склад',industrial:'Цех',
 school:'Школа',library:'Библиотека',restaurant:'Кафе',office:'Офис',station:'Станция',farm:'Ферма',barn:'Сарай',
 place_of_worship:'Храм',sports_centre:'Спортзал',hardware:'Инструменты',post_office:'Почта',shop:'Магазин',
 unknown:'Здание',abandoned:'Заброшено',diagnostics:'Диагностика',ward:'Палаты',camp:'Лагерь',pier:'Причал'
}
export type Use={kind:string,source:string,confidence:number,ref:string,entrance?:string,frontage?:string,campus?:string}
export type Campus={id:string,kind:string,main:string,buildings:string[],sources:string[]}
export type FunctionPlan={uses:Record<string,Use[]>,campuses:Campus[],unplaced:Diagnostic[]}
export const roleName=(kind:string)=>labels[kind]??labels.unknown

function cuts(a:XY,b:XY,shape:Shape){
 return edges(shape).some(e=>intersects(a,b,e.a,e.b))
}
export function attachFunctions(solids:Solid[],layer:Pick<Layer,'roads'|'masks'|'entrances'|'pois'>):FunctionPlan{
 const uses:Record<string,Use[]>={},campuses:Campus[]=[],unplaced:Diagnostic[]=[]
 const buildings=new SpatialIndex(solids,32)
 const sorted=[...solids].sort(byId)
 const entrances=layer.entrances.slice().sort(byId)
 const roads=new SpatialIndex(layer.roads.filter(r=>r.level===0&&r.vehicle).map(r=>({...r,bounds:roadBox(r)})),32)
 const masks=new SpatialIndex(layer.masks.filter(m=>['water','parcel','buildingZone'].includes(m.kind)),64)
 const points=[...layer.pois].sort(byId)
 const doorMap=new Map<string,Entrance[]>()
 for(const s of sorted){
  uses[s.id]=[]
  doorMap.set(s.id,entrances.filter(p=>p.level===s.level&&edges(s.shape).some(e=>distance2(p,e.a,e.b)<.3**2)))
 }
 function entranceFor(s:Solid,near:XY){
  return doorMap.get(s.id)!.slice().sort((a,b)=>distance(a,near)-distance(b,near)||byId(a,b))[0]
 }
 const linked=new Map<string,Campus>()
 const bound=new Set<string>()
 // A real institution can be mapped as a campus boundary, its main building
 // and a POI node. Respect the whole tagged grounds, not the nearest house.
 const campusKinds=new Set(['hospital','police','fire_station','school'])
 const institutions=points.filter(p=>p.active&&campusKinds.has(p.kind)&&p.area)
  .sort((a,b)=>Number(!!a.building)-Number(!!b.building)||byId(a,b))
 for(const campus of institutions){
  const area=campus.area!
  const candidates=sorted.filter(s=>s.usable&&s.level===campus.level&&s.kind!=='abandoned'&&
   (s.building===campus.building||inShape(s.anchor,area))&&(!linked.has(s.building)||linked.get(s.building)?.kind===campus.kind))
  if(!candidates.length)continue
  const existing=candidates.map(s=>linked.get(s.building)).find(Boolean)
  const score=(s:Solid)=>Number(s.kind===campus.kind)*1e6+Number(!!doorMap.get(s.id)!.length)*1e5+s.area
  candidates.sort((a,b)=>score(b)-score(a)||byId(a,b))
  const main=candidates[0]
  const group:Campus=existing??{id:'campus/'+campus.id,kind:campus.kind,main:main.id,buildings:[],sources:[]}
  if(!existing)campuses.push(group)
  for(const s of candidates){
   if(!group.buildings.includes(s.building))group.buildings.push(s.building)
   linked.set(s.building,group)
  }
  for(const q of points)if(q.kind===campus.kind&&q.active&&(q.id===campus.id||inShape(q,area)||q.building&&group.buildings.includes(q.building))){
   if(!group.sources.includes(q.id))group.sources.push(q.id)
   bound.add(q.id)
  }
 }
 for(const s of sorted){
  const group=linked.get(s.building)
  if(!group||!s.usable||s.kind==='abandoned')continue
  const i=group.buildings.filter(id=>sorted.some(t=>t.building===id&&t.level===0&&t.kind!=='garage'&&t.area>=60)).indexOf(s.building)
  const kind=s.id===group.main?group.kind:group.kind==='hospital'?
   (s.level>0?'ward':s.kind==='garage'?'garage':s.area<60?'warehouse':['diagnostics','laundry','warehouse','garage'][Math.max(i-1,0)%4]):
   (['garage','warehouse','sports_centre','office','library','restaurant'].includes(s.kind)?s.kind:
    s.area<60?'warehouse':group.kind==='school'?'school':'office')
  // Campus membership and main designation are source-derived. Auxiliary
  // role allocation is an authored gameplay interpretation.
  uses[s.id].push({kind,campus:group.id,ref:group.id,source:'campus',confidence:s.id===group.main||group.kind==='hospital'?1:.7,entrance:entranceFor(s,s.anchor)?.id})
 }

 function exterior(p:Interest,s:Solid){
  const q=entranceFor(s,p)??edges([s.shape[0]]).map(e=>nearest(p,e)).sort((a,b)=>distance(a,p)-distance(b,p))[0]
  const d=distance(p,q)
  if(d>25)return
  const bounds=between(p,q)
  if(roads.query(bounds).some(r=>crossesRoad(p,q,r)))return
  if(masks.query(bounds).some(m=>m.kind==='water'?inShape(p,m.shape)||cuts(p,q,m.shape):
    inShape(p,m.shape)!==inShape(s.anchor,m.shape)))return
  if(buildings.query(bounds).some(b=>b!==s&&b.level===p.level&&cuts(p,q,b.shape)))return
  return d
 }
 for(const p of points){
  if(bound.has(p.id))continue
  if(!p.active){unplaced.push({id:p.id,cause:'Учреждение не действует'});continue}
  const candidates=buildings.query(around(p,25)).filter(s=>s.level===p.level&&s.usable&&s.kind!=='abandoned')
  const ranked=candidates.flatMap(s=>{
   const door=entranceFor(s,p)
   const exact=s.sourceRefs.includes(p.building||p.id)||inShape(p,s.shape)
   const d=exact?0:exterior(p,s)
   if(d===undefined)return []
   return [{s,d,door,confidence:exact?1:.85-.01*d}]
  }).sort((a,b)=>b.confidence-a.confidence||distance(p,a.door??a.s.anchor)-distance(p,b.door??b.s.anchor)||byId(a.s,b.s))
  const best=ranked[0]
  if(!best||best.confidence<.60){unplaced.push({id:p.id,cause:'Нет доступного входа на том же уровне в пределах 25 м'});continue}
  const {s,door,confidence}=best,list=uses[s.id]
  if(list.some(use=>use.kind===p.kind&&
   (p.kind==='hospital'||p.kind==='police'||use.ref===p.id||p.building===s.building&&use.entrance===door?.id)))continue
  if(s.area<(list.length+1)*9){unplaced.push({id:p.id,cause:'Функция известна, помещение не размещено'});continue}
  list.push({kind:p.kind,ref:p.id,source:p.source,confidence,entrance:door?.id})
 }
 for(const s of sorted){
  if(uses[s.id].length||!s.usable)continue
  let kind=s.kind
  if(s.level>0&&['police','shop','supermarket','convenience','car_repair','pharmacy','restaurant'].includes(kind))kind='apartments'
  // A hospital-shaped building without an active amenity is not a second institution.
  if(kind==='hospital'&&(s.level>0||!s.id.startsWith('game/')))kind='ward'
  uses[s.id].push({kind,ref:s.building,source:'building',confidence:kind==='unknown'?.1:.5,entrance:entranceFor(s,s.anchor)?.id})
 }
 return {uses,campuses,unplaced:unplaced.sort(byId)}
}
