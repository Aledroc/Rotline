import {inflatePlan,packPlan,type PackedPlan} from './plan-codec.ts'
import {shapeBounds,type Shape} from './shape.ts'
import {byId} from './spatial.ts'
import {overview} from './generate.ts'
import {verifyMap} from './generate.ts'
import {createScene,type DistrictMap,type Scene} from './scene.ts'
import type {Road} from './roads.ts'
import type {Mask} from './osm.ts'

type PackedMap=Pick<DistrictMap,'header'|'places'|'missing'|'fuelStations'|'cot'|'case'|'spawn'|'routes'> & {plans:PackedPlan[]}
type PackedRoad=[string,number,number,string,number,number,string,number,number,string,string,number,number,number]
type PackedMask=[string,Mask['kind'],string,Shape]
export type Archive={roads:PackedRoad[],masks:PackedMask[],base:PackedMap,fill:PackedMap,remove:string[]}
function packRoad(r:Road):PackedRoad{
 return [r.id,r.a.x,r.a.y,r.a.node,r.b.x,r.b.y,r.b.node,r.width,r.level,r.kind,r.surface,
  Number(r.bridge)+Number(r.tunnel)*2+Number(r.link)*4+Number(r.foot)*8+Number(r.vehicle)*16,r.oneway,r.clearance]
}
function inflateRoad([id,x,y,a,u,v,b,width,level,kind,surface,flags,oneway,clearance]:PackedRoad):Road{
 return {id,way:id.slice(0,id.lastIndexOf('/')),a:{x,y,node:a},b:{x:u,y:v,node:b},width,level,kind,surface,
  bridge:!!(flags&1),tunnel:!!(flags&2),link:!!(flags&4),foot:!!(flags&8),vehicle:!!(flags&16),oneway,clearance}
}
function packMap(m:DistrictMap):PackedMap{
 const {header,places,missing,fuelStations,cot,case:store,spawn,routes}=m
 return {header,places,missing,fuelStations,cot,case:store,spawn,routes,plans:m.plans.map(packPlan)}
}
export function archive(base:DistrictMap,fill:DistrictMap):Archive{
 const primary=packMap(base),extra=packMap(fill)
 const stored=new Map(primary.plans.map(p=>[p.id,JSON.stringify(p)]))
 const ids=new Set(extra.plans.map(p=>p.id))
 const remove=primary.plans.map(p=>p.id).filter(k=>!ids.has(k))
 extra.plans=extra.plans.filter(p=>stored.get(p.id)!==JSON.stringify(p))
 return {roads:base.roads.map(packRoad),masks:base.masks.map(m=>[m.id,m.kind,m.usage,m.shape]),
  base:primary,fill:extra,remove}
}
export function unpack(data:Archive,mode:'fill'|'map',verify=false):Scene{
 const packed=mode==='map'?data.base:data.fill
 const plans=new Map(data.base.plans.map(p=>[p.id,p]))
 if(mode==='fill'){
  for(const id of data.remove)plans.delete(id)
  for(const p of data.fill.plans)plans.set(p.id,p)
 }
 const map:DistrictMap={...packed,plans:[...plans.values()].sort(byId).map(inflatePlan),
  roads:data.roads.map(inflateRoad),
  masks:data.masks.map(([id,kind,usage,shape])=>({id,kind,usage,shape,bounds:shapeBounds(shape)})),
  overview:{header:packed.header,paths:[],footprints:[],water:[],green:[]}}
 map.overview=overview(map)
 const scene=createScene(map)
 if(verify)verifyMap(scene)
 return scene
}
