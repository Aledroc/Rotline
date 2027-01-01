import {layoutMap} from '../interiors/layout.ts'
import {validInteriorVersion,type InteriorVersion} from '../interiors/model.ts'
import {inflatePlan,packPlan,type PackedPlan} from './plan-codec.ts'
import {createScene,type DistrictMap,type Scene,type Plan} from './scene.ts'
import {interest,cells,around,byId,cellId,type Traveller,type Bounds,type XY} from './spatial.ts'
import type {Mask} from './osm.ts'
import type {Road} from './roads.ts'

export type Tiles={
 key:string,serial:number,interiorVersion?:InteriorVersion,warm:string[],plans:Plan[],masks:Mask[],roads:Road[],
 header?:Omit<DistrictMap,'plans'|'masks'|'roads'>
}
export type PackedTiles=Omit<Tiles,'plans'> & {plans:PackedPlan[]}
export function encodeTiles(data:Tiles):PackedTiles{
 return {...data,plans:data.plans.map(packPlan)}
}
export function decodeTiles(data:PackedTiles):Tiles{
 return {...data,plans:data.plans.map(inflatePlan)}
}
export type RegionStream={warm:Set<string>,ready:Set<string>,serial:number,anchor:string,warning:boolean,prefetch?:boolean}
export function streamState():RegionStream{
 return {warm:new Set(),ready:new Set(),serial:0,anchor:'',warning:false}
}
function limits(warm:Set<string>):Bounds{
 let left=Infinity,bottom=Infinity,right=-Infinity,top=-Infinity
 for(const id of warm){
  const [x,y]=id.split(',').map(Number)
  left=Math.min(left,x*64);right=Math.max(right,(x+1)*64)
  bottom=Math.min(bottom,y*64);top=Math.max(top,(y+1)*64)
 }
 return {left,bottom,right,top}
}
function hits(bounds:Bounds,set:Set<string>){
 return cells(bounds).some(key=>set.has(key))
}
export function nextTiles(scene:Scene,state:RegionStream,p:Traveller,full=false):Tiles|undefined{
 return collectTiles(scene,state,p,full,false)
}
function collectTiles(scene:Scene,state:RegionStream,p:Traveller,full:boolean,nearOnly:boolean):Tiles|undefined{
 const anchor=cellId(p)+(p.driving?'@'+Math.round(Math.atan2(p.vy||0,p.vx||0)*4/Math.PI):'')
 if(!full&&anchor===state.anchor)return
 const area=interest([p],scene.map.header.bounds,!nearOnly)
 const warm=nearOnly?area.active:area.warm
 const prior=full?new Set<string>():state.warm
 const bounds=limits(warm)
 const {plans,masks,roads,...summary}=scene.map
 const include=(item:{bounds:Bounds})=>hits(item.bounds,warm)&&!hits(item.bounds,prior)
 const {groups}=layoutMap(scene)
 // Stair landings rely on every section of a building, including floors with setbacks.
 const requested=new Set(scene.index.query(bounds).filter(p=>hits(p.bounds,warm)).map(p=>p.building))
 const load=[...requested].flatMap(id=>{
  const stack=groups.get(id)!
  return stack.some(p=>hits(p.bounds,prior))?[]:stack
 })
 const packet:Tiles={
  key:scene.map.header.id,serial:++state.serial,interiorVersion:scene.interiorVersion,warm:[...warm],
  plans:load.sort(byId),
  masks:scene.obstacles.query(bounds).filter(include).sort(byId),
  roads:scene.roads.query(bounds).filter(include).sort(byId)
 }
 if(!prior.size)packet.header=summary
 state.anchor=anchor;state.warm=warm
 return packet
}

export type InitialView={key:string,cell:string,warm:string[],payload:string}
const firstViews=new WeakMap<Scene,InitialView>()
export function firstView(scene:Scene){
 const p=scene.map.spawn[0],view=nextTiles(scene,streamState(),p)!
 return {key:view.key,cell:cellId(p),warm:view.warm,payload:JSON.stringify({tiles:encodeTiles(view)})}
}
export function attachView(scene:Scene,view:InitialView){
 if(scene.map.header.id!==view.key)throw Error('Пакет старта другого района')
 firstViews.set(scene,view)
}
export function tilesMessage(scene:Scene,state:RegionStream,p:Traveller){
 if(!state.serial&&!p.driving){
  const view=firstViews.get(scene)
  if(view&&view.cell===cellId(p)){
   state.anchor=view.cell;state.warm=new Set(view.warm);state.serial=1
   return view.payload
  }
  // Off-centre pedestrians need the active neighbourhood before distant
  // prefetch. Keep whole building stacks and expand on the first MapReady.
  if(cellId(p)!==cellId(scene.map.spawn[0])){
   const first=collectTiles(scene,state,p,false,true)!
   state.prefetch=true
   return JSON.stringify({tiles:encodeTiles(first)})
  }
 }
 const data=nextTiles(scene,state,p)
 return data?JSON.stringify({tiles:encodeTiles(data)}):undefined
}

export function confirmTiles(state:RegionStream,serial:number){
 if(serial!==state.serial)return false
 if(state.prefetch){delete state.prefetch;if(serial===1)state.anchor=''}
 state.ready=new Set(state.warm);state.warning=false
 return true
}
export function canAdvance(state:RegionStream,q:XY,r:number){
 state.warning=!cells(around(q,r)).every(k=>state.ready.has(k))
 return !state.warning
}
export function receiveTiles(previous:Scene|undefined,packet:Tiles){
 const warm=new Set(packet.warm)
 const base=packet.header??previous?.map
 if(!base||base.header.id!==packet.key)throw Error('Ожидался полный пакет геометрии')
 const old=packet.header?undefined:previous
 const bounds=limits(warm)
 function merge<T extends {id:string}>(keep:T[],more:T[]){
  const entries=new Map(keep.map(x=>[x.id,x]))
  for(const entry of more)entries.set(entry.id,entry)
  return [...entries.values()].sort(byId)
 }
 const keep=(v:{bounds:Bounds})=>hits(v.bounds,warm)
 const kept=old?[...layoutMap(old).groups.values()].filter(stack=>stack.some(keep)).flat():[]
 if(packet.interiorVersion!==undefined&&!validInteriorVersion(packet.interiorVersion))throw Error('Неизвестная версия интерьера в пакете карты')
 const version=packet.interiorVersion??(previous?.map.header.id===packet.key?previous.interiorVersion:undefined)
 const current=createScene({...base,
  plans:merge(kept,packet.plans),
  masks:merge(old?.obstacles.query(bounds).filter(keep)??[],packet.masks),
  roads:merge<Road>(old?.roads.query(bounds).filter(keep)??[],packet.roads)
 },warm,version)
 if(old&&old.interiorVersion===current.interiorVersion){
  const before=layoutMap(old),after=layoutMap(current)
  for(const p of kept){
   const prior=before.results.get(p.id)
   if(prior)after.results.set(p.id,prior)
  }
 }
 return current
}
