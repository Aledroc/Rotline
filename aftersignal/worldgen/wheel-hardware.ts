import type {World} from '../sim.ts'
import type {Ledger,Thing,Root} from '../inventory/model.ts'
import {addRoot,issue,touch} from '../inventory/ledger.ts'
import {roadVehicleLabel,validRoadKind,type RoadVehicle} from './road-vehicle-state.ts'
import {roadWheelSize} from './road-prototypes.ts'
import {wheelSlots,wheelAt,type WheelSlot} from './van-wheels.ts'
import {roadWheelPart,roadWheelKey} from './road-wheels.ts'
import {hardwareRoot,rimDefinition,wheelHardware,isSpare,rimCondition,setRimCondition,type WheelHardware} from './wheel-hardware-state.ts'
import {tyrePressure} from './tyre-pressure-state.ts'
export function hubPart(s:Ledger,id:string,k:WheelSlot):Thing|undefined{
 const p=s.items[wheelHardware(s,id)?.hubs[k]??''];return p?.definitionId==='auto_13'&&p.parent===hardwareRoot(id)&&p.count===1?p:undefined
}
export function rimPart(s:Ledger,id:string,k:WheelSlot,size:'S'|'M'|'L'):Thing|undefined{
 const r=wheelHardware(s,id),p=s.items[r?.rims[k]??''];if(!p||p.count!==1)return
 if(isSpare(p)){const tyre=id==='van'?s.van.wheels?.[k]:s.roadWheels?.[id]?.mounted[k];return size==='M'&&tyre===p.id&&p.parent===(id==='van'?'van/installed':roadWheelKey(id))?p:undefined}
 return p.parent===hardwareRoot(id)&&(p.definitionId===rimDefinition(size)||(id==='van'&&r?.legacyRim===k&&r.legacyRimId===p.id&&p.definitionId==='auto_17'))?p:undefined
}
export function syncHardware(s:Ledger,id:string,size:'S'|'M'|'L'){
 const r=wheelHardware(s,id);if(!r)return
 r.hubMin=Math.min(...wheelSlots.map(k=>hubPart(s,id,k)?.durability??0));r.rimMin=Math.min(...wheelSlots.map(k=>rimCondition(rimPart(s,id,k,size))??(r.removed?.slot===k&&!r.removed.phase?100:0)))
}
function valid(s:Ledger,id:string,size:'S'|'M'|'L',r:WheelHardware,whole:boolean){
 const root=s.roots[hardwareRoot(id)];if(!r||!root||root.kind!=='installed'||root.owner||root.where||!r.hubs||!r.rims||!r.generation||Object.keys(r.hubs).length!==4||Object.keys(r.rims).length!==4||Object.keys(r.generation).length!==4)return false
 const removed=r.removed,missing=removed&&!removed.phase?removed.slot:undefined
 if(removed&&(!wheelSlots.includes(removed.slot)||typeof removed.jack!=='string'||removed.phase!==undefined&&!['prepared','fitted'].includes(removed.phase)||removed.operator!==undefined&&(typeof removed.operator!=='string'||!removed.operator||removed.operator.length>200)))return false
 if(r.legacyRim!==undefined&&(id!=='van'||r.legacyRim!=='fl'||size==='M'||typeof r.legacyRimId!=='string'||r.rims.fl&&r.rims.fl!==r.legacyRimId||!r.rims.fl&&missing!=='fl'))return false
 if(r.legacyRim===undefined&&r.legacyRimId!==undefined)return false
 const tyreMount=id==='van'?s.van.wheels:s.roadWheels?.[id]?.mounted;if(!tyreMount)return false
 const ids:string[]=[],rootIds:string[]=[]
 for(const k of wheelSlots){const h=hubPart(s,id,k),rim=rimPart(s,id,k,size),empty=missing===k,tyre=s.items[tyreMount[k]]
  if(!h||!Number.isSafeInteger(r.generation[k])||r.generation[k]<0||!root.contents.includes(h.id)||(!rim&&(!empty||r.rims[k]!==''))||rim&&!isSpare(rim)&&!root.contents.includes(rim.id)||empty&&tyreMount[k]!==''||!empty&&!tyreMount[k]||isSpare(tyre)&&(!rim||rim!==tyre||size!=='M')||isSpare(rim)&&rim!==tyre)return false
  ids.push(h.id);rootIds.push(h.id);if(rim){ids.push(rim.id);if(rim.parent===root.id)rootIds.push(rim.id)}
 }
 if(removed){const jack=s.items[removed.jack];if(!jack||jack.definitionId!=='garage_01'||jack.parent!==root.id||jack.count!==1||!root.contents.includes(jack.id))return false;ids.push(jack.id);rootIds.push(jack.id)}
 if(new Set(ids).size!==ids.length||whole&&root.contents.length!==rootIds.length||r.hubMin!==Math.min(...wheelSlots.map(k=>hubPart(s,id,k)?.durability??0))||r.rimMin!==Math.min(...wheelSlots.map(k=>rimCondition(rimPart(s,id,k,size))??(missing===k?100:0))))return false
 return !ids.some(id=>Object.values(s.equipment).includes(id))
}
export function validVanHardware(s:Ledger){const r=s.van.hardware;if(!r)return true;return valid(s,'van',s.van.tyre,r,false)}
export function validRoadHardware(s:Ledger){
 const r=s.roadHardware;if(r!==undefined&&(!r||typeof r!=='object'||Array.isArray(r)))return false
 for(const [id,m] of Object.entries(r??{})){const [prefix,kind,num,...extra]=id.split('/');if(prefix!=='road'||!validRoadKind(kind)||!num||!(/^[1-9][0-9]?$/).test(num)||extra.length||!valid(s,id,roadWheelSize(kind),m,true))return false}
 for(const root of Object.values(s.roots))if(root.id.endsWith('/hardware-installed')&&!Object.hasOwn(r??{},root.id.slice(0,-'/hardware-installed'.length)))return false
 return true
}
function initialize(s:Ledger,root:Root,size:'S'|'M'|'L',oldHub?:Thing,oldRim?:Thing):WheelHardware{
 const hubs={} as Record<WheelSlot,string>,rims={} as Record<WheelSlot,string>;for(const k of wheelSlots){hubs[k]=k==='fl'&&oldHub?oldHub.id:issue(s,root,'auto_13').id;rims[k]=k==='fl'&&oldRim?oldRim.id:issue(s,root,rimDefinition(size)).id}
 return {hubs,rims,generation:{fl:0,fr:0,rl:0,rr:0},hubMin:100,rimMin:100,...(oldRim&&size!=='M'?{legacyRim:'fl' as const,legacyRimId:oldRim.id}:{})}
}
export function initializeVanHardware(w:World){
 const s=w.store;if(!w.geo||!s)return
 if(s.van.hardware){if(!validVanHardware(s))throw Error('Повреждены узлы колёс фургона');return}
 const root=s.roots['van/installed'];if(!root)throw Error('Нет узлов фургона');const oldHub=s.items[s.equipment.auto_13],oldRim=s.items[s.equipment.auto_17];if(oldHub&&(oldHub.definitionId!=='auto_13'||oldHub.parent!==root.id)||oldRim&&(oldRim.definitionId!=='auto_17'||oldRim.parent!==root.id))throw Error('Повреждён прежний узел колеса')
 s.van.hardware=initialize(s,root,s.van.tyre,oldHub,oldRim);delete s.equipment.auto_13;delete s.equipment.auto_17;syncHardware(s,'van',s.van.tyre)
}
export function initializeRoadHardware(w:World){
 const s=w.store;if(!s||!w.geo)return
 const m=s.roadHardware??={},fleet=w.roadVehicles??[],ids=new Set(fleet.map(v=>v.id));if(Object.keys(m).some(id=>!ids.has(id)))throw Error('Узел неизвестной машины')
 for(const v of fleet){if(m[v.id])continue;const key=hardwareRoot(v.id);if(s.roots[key])throw Error('Потерян узел '+v.id);m[v.id]=initialize(s,addRoot(s,key,'installed',roadVehicleLabel(v)+' · ступицы и диски'),roadWheelSize(v.kind))}
 if(fleet.length||s.roadHardware)s.roadHardware=m
}
/** Already verified actual local solid tyre contact, not every body impact. */
export function damageWheelHardware(w:World,v:RoadVehicle|undefined,k:WheelSlot,speed:number){
 const s=w.store,id=v?.id??'van',size=v?roadWheelSize(v.kind):s?.van.tyre;if(!s||!size||!wheelHardware(s,id)||Math.abs(speed)<4)return
 const hub=hubPart(s,id,k),rim=rimPart(s,id,k,size);if(!hub||!rim)return;const d=Math.abs(speed),was=rimCondition(rim)!;setRimCondition(rim,Math.max(0,was-Math.round(d*2)));if(was!==rimCondition(rim))touch(s,rim)
 const old=hub.durability;if(was<65||d>8)hub.durability=Math.max(0,hub.durability-Math.round(d*.7));if(old!==hub.durability)touch(s,hub);syncHardware(s,id,size)
}
/** Rim running against ground on an actual flat tyre. Only low-pressure or
 * ruined vehicles incur work; bounded one-metre accumulation and direct
 * four slot checks, no normal per-tick part scan. */
const travel=new WeakMap<object,number>()
export function wearFlatHardware(w:World,pose:object,metres:number,v?:RoadVehicle){
 const s=w.store,id=v?.id??'van',r=s&&wheelHardware(s,id);if(!s||!r||r.removed)return
 const pressure=v?s.roadWheels?.[v.id]?.pressureMin??100:s.van.wheelPressureMin??100,min=v?s.roadWheels?.[v.id]?.min??100:s.van.wheelMin??100
 if(pressure>=25&&min>0){travel.delete(pose);return}if(metres<=0||!Number.isFinite(metres))return
 const d=(travel.get(pose)??0)+metres;if(d<1){travel.set(pose,d);return}travel.delete(pose)
 const size=v?roadWheelSize(v.kind):s.van.tyre;let changed=false
 for(const k of wheelSlots){const p=v?roadWheelPart(s,v,k):wheelAt(s,k);if(!p||p.durability>0&&tyrePressure(p)>=25)continue;const rim=rimPart(s,id,k,size),h=hubPart(s,id,k);if(!rim||!h)continue
  const old=rimCondition(rim)!;setRimCondition(rim,Math.max(0,old-d*.08));if(Math.floor(old)!==Math.floor(rimCondition(rim)!))touch(s,rim);if(old!==rimCondition(rim))changed=true
  if(rimCondition(rim)!<40){const before=h.durability;h.durability=Math.max(0,before-d*.03);if(Math.floor(before)!==Math.floor(h.durability))touch(s,h);if(before!==h.durability)changed=true}
 }if(changed)syncHardware(s,id,size)
}
