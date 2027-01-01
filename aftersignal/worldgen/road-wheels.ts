import {wheelStage,removedWheel,liftedWheel,wheelVisualStage,wheelHardware,isSpare} from './wheel-hardware-state.ts'
import {tyrePressure,pressureFactor,pressureLook} from './tyre-pressure-state.ts'
import type {World} from '../sim.ts'
import type {Ledger,Thing} from '../inventory/model.ts'
import {addRoot,issue,touch} from '../inventory/ledger.ts'
import {roadVehicleLabel,type RoadVehicle,validRoadKind,type RoadVehicleKind} from './road-vehicle-state.ts'
import {roadWheelSize} from './road-prototypes.ts'
import {wheelSlots,type WheelSlot,type WheelLook,type VanWheelLooks} from './van-wheels.ts'
/** Independent physical road tyres. Native body defines S/M/L and the
 * exact axle positions. Legacy implicit tyres become mounted at 100%; no
 * portable stock, cargo reroll, body or starting movement change. */
export type RoadWheelInstalled={mounted:Record<WheelSlot,string>,generation:Record<WheelSlot,number>,min:number,pressureMin?:number,looks:VanWheelLooks,wear:number}
export const roadWheelKey=(id:string)=>id+'/wheel-installed'
export const roadWheelDef=(kind:RoadVehicleKind)=>'auto_'+(14+['S','M','L'].indexOf(roadWheelSize(kind)))
export function roadWheelPart(s:Ledger,v:Pick<RoadVehicle,'id'|'kind'>,slot:WheelSlot):Thing|undefined{
 const key=s.roadWheels?.[v.id]?.mounted[slot],p=key?s.items[key]:undefined
 return p?.parent===roadWheelKey(v.id)&&(p.definitionId===roadWheelDef(v.kind)||roadWheelDef(v.kind)==='auto_15'&&isSpare(p)&&wheelHardware(s,v.id)?.rims[slot]===p.id)?p:undefined
}
const band=(p:Thing|undefined):0|1|2=>Math.max(pressureLook(p),(p?.durability??0)<=0?2:(p?.durability??0)<35?1:0) as 0|1|2
export function syncRoadWheelCondition(s:Ledger,v:RoadVehicle){
 const r=s.roadWheels?.[v.id];if(!r)return
 const [a,b,c,d]=wheelSlots.map(k=>roadWheelPart(s,v,k)),pressure=Math.min(tyrePressure(a),tyrePressure(b),tyrePressure(c),tyrePressure(d))
 r.min=Math.min(a?.durability??0,b?.durability??0,c?.durability??0,d?.durability??0);r.looks=[wheelVisualStage(s,v.id,'fl',band(a)),wheelVisualStage(s,v.id,'fr',band(b)),wheelVisualStage(s,v.id,'rl',band(c)),wheelVisualStage(s,v.id,'rr',band(d))];if(pressure<100)r.pressureMin=pressure;else delete r.pressureMin
}
export function validRoadWheels(s:Ledger){
 if(s.roadWheels!==undefined&&(!s.roadWheels||typeof s.roadWheels!=='object'||Array.isArray(s.roadWheels)))return false
 const shared=new Set(Object.values(s.equipment))
 for(const [id,r] of Object.entries(s.roadWheels??{})){
  const [prefix,kind,num,...extra]=id.split('/'),root=s.roots[roadWheelKey(id)]
  if(prefix!=='road'||!validRoadKind(kind)||!num||!(/^[1-9][0-9]?$/).test(num)||extra.length||!r||!r.mounted||Object.keys(r.mounted).length!==4||!r.generation||Object.keys(r.generation).length!==4||root?.kind!=='installed'||root.owner||root.where||root.contents.length!==4-(removedWheel(s,id)?1:0)||!Number.isFinite(r.wear)||r.wear<0||r.wear>=.1||!Array.isArray(r.looks)||r.looks.length!==4)return false
  const items=wheelSlots.map(k=>roadWheelPart(s,{id,kind},k))
  if(items.some((part,i)=>{const k=wheelSlots[i],stage=wheelStage(s,id,k);return !Number.isSafeInteger(r.generation[k])||r.generation[k]<0||(stage?!!part||r.mounted[k]!==''||r.looks[i]!==stage:!part||part.count!==1||!root.contents.includes(part.id)||shared.has(part.id)||r.looks[i]!==wheelVisualStage(s,id,k,band(part)))})||new Set(items.filter(Boolean).map(p=>p!.id)).size!==4-(removedWheel(s,id)?1:0)||r.min!==Math.min(...items.map(p=>p?.durability??0))||(r.pressureMin??100)!==Math.min(...items.map(tyrePressure)))return false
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
export function roadWheelFactor(w:World,v:RoadVehicle){const r=w.store?.roadWheels?.[v.id];return Math.min(Math.max(.22,Math.min(1,(r?.min??100)/35)),pressureFactor(r?.pressureMin??100))}
export function roadWheelLooks(w:World,v:RoadVehicle):VanWheelLooks|undefined{
 if(!w.store)return v.wheelLooks
 const r=w.store.roadWheels?.[v.id];return r&&(liftedWheel(w.store,v.id)||r.min<35||(r.pressureMin??100)<45)?r.looks:undefined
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
