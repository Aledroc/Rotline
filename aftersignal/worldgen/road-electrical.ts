/** Independent physical ignition/electrical system for each actual road
 * vehicle. Reuses the existing items and van component thresholds, never
 * swaps the global campaign van state. Legacy cars remain start-ready. */
import type {World} from '../sim.ts'
import type {Ledger,Thing} from '../inventory/model.ts'
import {addRoot,issue,touch} from '../inventory/ledger.ts'
import {batteryCapacity,type BatteryFailure} from './van-electrical.ts'
import {roadVehicleLabel,type RoadVehicle,validRoadKind} from './road-vehicle-state.ts'
export const roadElectricalSlots=['battery','starter','belt'] as const
export type RoadElectricalSlot=typeof roadElectricalSlots[number]
export type RoadElectricalInstalled=Record<RoadElectricalSlot,string>&{generation:number}
export const roadElectricalDef:Record<RoadElectricalSlot,string>={battery:'auto_01',starter:'auto_04',belt:'auto_03'}
export const roadElectricalKey=(id:string)=>id+'/electrical-installed'
export type RoadElectricalRead={batteryFault?:BatteryFailure,starterFault?:true,generatorFault?:true}
export function roadElectricalPart(s:Ledger,v:RoadVehicle,k:RoadElectricalSlot):Thing|undefined{
 const key=s.roadElectrical?.[v.id]?.[k],p=key?s.items[key]:undefined
 return p?.definitionId===roadElectricalDef[k]&&p.parent===roadElectricalKey(v.id)?p:undefined
}
function validId(id:string){const parts=id.split('/');return parts.length===3&&parts[0]==='road'&&validRoadKind(parts[1])&&/^[1-9][0-9]?$/.test(parts[2])}
export function validRoadElectrical(s:Ledger){
 if(s.roadElectrical!==undefined&&(!s.roadElectrical||typeof s.roadElectrical!=='object'||Array.isArray(s.roadElectrical)))return false
 const sharedEquipment=new Set(Object.values(s.equipment))
 for(const [id,mounted] of Object.entries(s.roadElectrical??{})){
  const root=s.roots[roadElectricalKey(id)]
  if(!validId(id)||!mounted||!Number.isSafeInteger(mounted.generation)||mounted.generation<0||root?.kind!=='installed'||root.owner||root.where||root.contents.length!==3)return false
  const items=roadElectricalSlots.map(k=>s.items[mounted[k]])
  if(items.some((part,i)=>!part||part.definitionId!==roadElectricalDef[roadElectricalSlots[i]]||part.parent!==root.id||part.count!==1||!root.contents.includes(part.id)||sharedEquipment.has(part.id))||new Set(items.map(p=>p?.id)).size!==3)return false
 }
 for(const root of Object.values(s.roots))if(root.id.endsWith('/electrical-installed')&&!Object.hasOwn(s.roadElectrical??{},root.id.slice(0,-'/electrical-installed'.length)))return false
 return true
}
/** Called only on creation/migration/new physical roster, never on a tick.
 * Actual mounted items, not portable stock; no cargo reroll or original van
 * item change. Prior drive-ready behaviour preserved even on worn bodies. */
export function initializeRoadElectrical(w:World){
 const s=w.store;if(!s||!w.roadVehicles?.length)return
 const installed=s.roadElectrical??={}
 for(const v of w.roadVehicles){
  const key=roadElectricalKey(v.id)
  if(installed[v.id]){if(!s.roots[key])throw Error('Потеряны узлы '+v.id);continue}
  if(s.roots[key])throw Error('Потеряна привязка узлов '+v.id)
  const root=addRoot(s,key,'installed',roadVehicleLabel(v)+' · установленные пусковые узлы')
  const battery=issue(s,root,'auto_01'),starter=issue(s,root,'auto_04'),belt=issue(s,root,'auto_03'),condition=Math.max(40,Math.min(100,v.condition))
  battery.durability=condition;battery.charge=Math.min(80,batteryCapacity(battery));starter.durability=condition;belt.durability=condition
  installed[v.id]={battery:battery.id,starter:starter.id,belt:belt.id,generation:0};touch(s,battery,starter,belt)
 }
}
export function roadElectricalRead(w:World,v:RoadVehicle):RoadElectricalRead|undefined{
 const s=w.store;if(!s)return v.electrical
 const b=roadElectricalPart(s,v,'battery'),st=roadElectricalPart(s,v,'starter'),belt=roadElectricalPart(s,v,'belt')
 const batteryFault:BatteryFailure|undefined=!b?'missing':b.durability<10?'broken':b.charge<15?'charge':undefined,starterFault=!st||st.durability<15,generatorFault=!belt||belt.durability<15
 if(!batteryFault&&!starterFault&&!generatorFault)return
 return {...(batteryFault?{batteryFault}:{}),...(starterFault?{starterFault:true as const}:{}),...(generatorFault?{generatorFault:true as const}:{})}
}
export function roadStartupReason(w:World,v:RoadVehicle){
 const f=roadElectricalRead(w,v);if(f?.batteryFault)return f.batteryFault==='charge'?'Разряжена АКБ':f.batteryFault==='broken'?'АКБ разрушена':'Нет АКБ'
 if(f?.starterFault)return 'Двигатель не схватывает · стартер'
 return ''
}
export function drawRoadStartup(w:World,v:RoadVehicle){
 const s=w.store;if(!s||roadStartupReason(w,v))return false
 const b=roadElectricalPart(s,v,'battery'),st=roadElectricalPart(s,v,'starter');if(!b||!st)return false
 b.charge=Math.max(0,b.charge-3);b.durability=Math.max(0,b.durability-.08);st.durability=Math.max(0,st.durability-.40);touch(s,b,st);return true
}
/** Once per engine-second, independent actual belt and battery. No whole
 * ledger scan; starter condition matters only at ignition. */
export function advanceRoadElectrical(w:World,v:RoadVehicle){
 const s=w.store;if(!s||!v.driver||!v.fuelMl||!v.condition||v.heatLocked||v.oilLocked)return false
 if(v.electricalLocked)return true
 const b=roadElectricalPart(s,v,'battery'),belt=roadElectricalPart(s,v,'belt')
 if(!b||b.durability<10){v.electricalLocked=true;return true}
 const working=!!belt&&belt.durability>=15,prior=Math.floor(b.charge),beforeBelt=Math.floor(belt?.durability??0)
 if(working)b.charge=Math.max(b.charge,Math.min(batteryCapacity(b),b.charge+.28*Math.max(.25,belt!.durability/100)))
 else b.charge=Math.max(0,b.charge-.3)
 if(belt&&belt.durability>0)belt.durability=Math.max(0,belt.durability-.002-Math.abs(v.speed)*.0005)
 if(Math.floor(b.charge)!==prior){if(belt&&Math.floor(belt.durability)!==beforeBelt)touch(s,b,belt);else touch(s,b)}
 else if(belt&&Math.floor(belt.durability)!==beforeBelt)touch(s,belt)
 if(!working&&b.charge<=0){v.electricalLocked=true;return true}
 return false
}
