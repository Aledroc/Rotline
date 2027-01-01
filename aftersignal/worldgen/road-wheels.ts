import type {World} from '../sim.ts'
import type {Ledger,Thing} from '../inventory/model.ts'
import {addRoot,issue,touch} from '../inventory/ledger.ts'
import {roadVehicleLabel,type RoadVehicle,validRoadKind,type RoadVehicleKind} from './road-vehicle-state.ts'
import {roadWheelSize} from './road-prototypes.ts'
import {wheelSlots,type WheelSlot,type WheelLook,type VanWheelLooks} from './van-wheels.ts'
/** Independent physical road tyres. Native body defines S/M/L and the
 * exact axle positions. Legacy implicit tyres become mounted at 100%; no
 * portable stock, cargo reroll, body or starting movement change. */
export type RoadWheelInstalled={mounted:Record<WheelSlot,string>,generation:Record<WheelSlot,number>,min:number,looks:VanWheelLooks,wear:number}
export const roadWheelKey=(id:string)=>id+'/wheel-installed'
export const roadWheelDef=(kind:RoadVehicleKind)=>'auto_'+(14+['S','M','L'].indexOf(roadWheelSize(kind)))
export function roadWheelPart(s:Ledger,v:Pick<RoadVehicle,'id'|'kind'>,slot:WheelSlot):Thing|undefined{
 const key=s.roadWheels?.[v.id]?.mounted[slot],p=key?s.items[key]:undefined
 return p?.parent===roadWheelKey(v.id)&&p.definitionId===roadWheelDef(v.kind)?p:undefined
}
const band=(v:number):WheelLook=>v<=0?2:v<35?1:0
export function syncRoadWheelCondition(s:Ledger,v:RoadVehicle){
 const r=s.roadWheels?.[v.id];if(!r)return
 const [a,b,c,d]=wheelSlots.map(k=>roadWheelPart(s,v,k)?.durability??0)
 r.min=Math.min(a,b,c,d);r.looks=[band(a),band(b),band(c),band(d)]
}
export function validRoadWheels(s:Ledger){
 if(s.roadWheels!==undefined&&(!s.roadWheels||typeof s.roadWheels!=='object'||Array.isArray(s.roadWheels)))return false
 const shared=new Set(Object.values(s.equipment))
 for(const [id,r] of Object.entries(s.roadWheels??{})){
  const [prefix,kind,num,...extra]=id.split('/'),root=s.roots[roadWheelKey(id)]
  if(prefix!=='road'||!validRoadKind(kind)||!num||!(/^[1-9][0-9]?$/).test(num)||extra.length||!r||!r.mounted||Object.keys(r.mounted).length!==4||!r.generation||Object.keys(r.generation).length!==4||root?.kind!=='installed'||root.owner||root.where||root.contents.length!==4||!Number.isFinite(r.wear)||r.wear<0||r.wear>=.1||!Array.isArray(r.looks)||r.looks.length!==4)return false
  const items=wheelSlots.map(k=>roadWheelPart(s,{id,kind},k))
  if(items.some((part,i)=>!part||part.count!==1||!root.contents.includes(part.id)||shared.has(part.id)||!Number.isSafeInteger(r.generation[wheelSlots[i]])||r.generation[wheelSlots[i]]<0||r.looks[i]!==band(part.durability))||new Set(items.map(p=>p?.id)).size!==4||r.min!==Math.min(...items.map(p=>p?.durability??0)))return false
 }
 for(const root of Object.values(s.roots))if(root.id.endsWith('/wheel-installed')&&!Object.hasOwn(s.roadWheels??{},root.id.slice(0,-'/wheel-installed'.length)))return false
 return true
}
export function initializeRoadWheels(w:World){
 const s=w.store;if(!s||!w.roadVehicles?.length)return
 const wheels=s.roadWheels??={}
 for(const v of w.roadVehicles){
  const key=roadWheelKey(v.id)
  if(wheels[v.id]){if(!s.roots[key])throw Error('Потеряны колёса '+v.id);continue}
  if(s.roots[key])throw Error('Потеряна привязка колёс '+v.id)
  const root=addRoot(s,key,'installed',roadVehicleLabel(v)+' · установленные шины'),mounted={} as Record<WheelSlot,string>
  for(const slot of wheelSlots)mounted[slot]=issue(s,root,roadWheelDef(v.kind)).id
  wheels[v.id]={mounted,generation:{fl:0,fr:0,rl:0,rr:0},min:100,looks:[0,0,0,0],wear:0}
 }
}
/** Constant lookup in simulation and public frame, never scan ledger/parts
 * at 20Hz. Existing healthy public packets keep their exact previous shape. */
export function roadWheelFactor(w:World,v:RoadVehicle){return Math.max(.22,Math.min(1,(w.store?.roadWheels?.[v.id]?.min??100)/35))}
export function roadWheelLooks(w:World,v:RoadVehicle):VanWheelLooks|undefined{
 if(!w.store)return v.wheelLooks
 const r=w.store.roadWheels?.[v.id];return r&&r.min<35?r.looks:undefined
}
export function accumulateRoadWheelWear(w:World,v:RoadVehicle,meters:number){
 const r=w.store?.roadWheels?.[v.id];if(!r||!Number.isFinite(meters)||meters<=0)return
 r.wear+=meters/1000 // same native van distance rate; road models have no van tow/service state
 if(r.wear>=.1)flushRoadWheelWear(w,v)
}
export function flushRoadWheelWear(w:World,v:RoadVehicle){
 const s=w.store,r=s?.roadWheels?.[v.id];if(!s||!r||r.wear<=0)return
 const wear=r.wear;r.wear=0;const changed:Thing[]=[]
 for(const k of wheelSlots){const part=roadWheelPart(s,v,k);if(!part)continue;const before=Math.floor(part.durability);part.durability=Math.max(0,part.durability-wear*(k.startsWith('f')?1.15:.85));if(Math.floor(part.durability)!==before)changed.push(part)}
 if(changed.length)touch(s,...changed)
 syncRoadWheelCondition(s,v)
}
