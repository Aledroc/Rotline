import {airDef,airDeficit} from './engine-air-spec.ts'
import {wearIntake} from './engine-air.ts'
import {startupDebit,failedCrankDebit,alternatorGain} from './vehicle-energy-spec.ts'
import {feedSlots,feedDef,feedRead,feedReason,feedFactor,type FeedRead,type FeedSlot} from './engine-feed-spec.ts'
import {wearFeed} from './engine-feed.ts'
/** Independent physical ignition/electrical system for each actual road
 * vehicle. Reuses the existing items and van component thresholds, never
 * swaps the global campaign van state. Legacy cars remain start-ready. */
import type {World} from '../sim.ts'
import type {Ledger,Thing} from '../inventory/model.ts'
import {addRoot,issue,touch} from '../inventory/ledger.ts'
import {batteryCapacity,type BatteryFailure} from './van-electrical.ts'
import {roadVehicleLabel,type RoadVehicle,validRoadKind} from './road-vehicle-state.ts'
export const roadElectricalSlots=['battery','starter','belt'] as const
export const roadCombustionSlots=[...roadElectricalSlots,...feedSlots] as const
export const roadServiceSlots=[...roadCombustionSlots,'airFilter'] as const
export type RoadElectricalSlot=typeof roadServiceSlots[number]
export type RoadElectricalInstalled=Record<typeof roadElectricalSlots[number],string>&Partial<Record<FeedSlot|'airFilter',string>>&{generation:number}
export const roadElectricalDef:Record<RoadElectricalSlot,string>={battery:'auto_01',starter:'auto_04',belt:'auto_03',...feedDef,airFilter:airDef.airFilter}
export const roadElectricalKey=(id:string)=>id+'/electrical-installed'
export type RoadElectricalRead=FeedRead&{airWeak?:true,batteryFault?:BatteryFailure,starterFault?:true,generatorFault?:true}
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
  if(!validId(id)||!mounted||!Number.isSafeInteger(mounted.generation)||mounted.generation<0||root?.kind!=='installed'||root.owner||root.where)return false
  const slots=mounted.airFilter!==undefined?roadServiceSlots:mounted.plugs===undefined&&mounted.pump===undefined?roadElectricalSlots:roadCombustionSlots
  if(root.contents.length!==slots.length)return false
  const items=slots.map(k=>{const key=mounted[k];return key===undefined?undefined:s.items[key]})
  if(items.some((part,i)=>!part||part.definitionId!==roadElectricalDef[slots[i]]||part.parent!==root.id||part.count!==1||!root.contents.includes(part.id)||sharedEquipment.has(part.id))||new Set(items.map(p=>p?.id)).size!==slots.length)return false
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
// Add after every previously established physical root; existing item IDs,
 // cargo stock, old battery/starter/belt charge/condition and revs retained.
export function initializeRoadFeed(w:World){
 const s=w.store;if(!s||!w.roadVehicles?.length)return
 for(const v of w.roadVehicles){const r=s.roadElectrical?.[v.id],root=s.roots[roadElectricalKey(v.id)];if(!r||!root)throw Error('Нет пусковых узлов '+v.id)
  if(r.plugs!==undefined||r.pump!==undefined){if(!roadElectricalPart(s,v,'plugs')||!roadElectricalPart(s,v,'pump'))throw Error('Потеряны узлы подачи '+v.id);continue}
  r.plugs=issue(s,root,feedDef.plugs).id;r.pump=issue(s,root,feedDef.pump).id
 }
}
export function initializeRoadIntake(w:World){
 const s=w.store;if(!s||!w.roadVehicles?.length)return
 for(const v of w.roadVehicles){const r=s.roadElectrical?.[v.id],root=s.roots[roadElectricalKey(v.id)];if(!r||!root)throw Error('Нет узлов впуска '+v.id)
  if(r.airFilter!==undefined){if(!roadElectricalPart(s,v,'airFilter'))throw Error('Потерян фильтр '+v.id);continue}r.airFilter=issue(s,root,airDef.airFilter).id
 }
}
export function roadIntakeDeficit(w:World,v:RoadVehicle){const s=w.store;return s?airDeficit(roadElectricalPart(s,v,'airFilter')?.durability??100):0}
export function roadFeedRead(w:World,v:RoadVehicle):FeedRead{
 const s=w.store;return s?feedRead(roadElectricalPart(s,v,'plugs'),roadElectricalPart(s,v,'pump')):v.electrical??{}
}
export function roadFeedFactor(w:World,v:RoadVehicle){const s=w.store;return s?feedFactor(roadElectricalPart(s,v,'plugs'),roadElectricalPart(s,v,'pump')):1}
export function advanceRoadFeed(w:World,v:RoadVehicle){
 const s=w.store;if(!s||!v.driver||!v.fuelMl||!v.condition||v.heatLocked||v.oilLocked||v.electricalLocked)return false
 if(v.feedLocked)return true
 if(wearFeed(s,roadElectricalPart(s,v,'plugs'),roadElectricalPart(s,v,'pump'),v.speed)){v.feedLocked=true;return true}wearIntake(s,roadElectricalPart(s,v,'airFilter'),v.speed);return false
}
export function roadElectricalRead(w:World,v:RoadVehicle):RoadElectricalRead|undefined{
 const s=w.store;if(!s)return v.electrical
 const b=roadElectricalPart(s,v,'battery'),st=roadElectricalPart(s,v,'starter'),belt=roadElectricalPart(s,v,'belt')
 const batteryFault:BatteryFailure|undefined=!b?'missing':b.durability<10?'broken':b.charge<15?'charge':undefined,starterFault=!st||st.durability<15,generatorFault=!belt||belt.durability<15
 const feed=roadFeedRead(w,v),airWeak=roadIntakeDeficit(w,v)>0;if(!airWeak&&!batteryFault&&!starterFault&&!generatorFault&&!feed.feedFault&&!feed.feedWeak)return
 return {...feed,...(airWeak?{airWeak:true as const}:{}),...(batteryFault?{batteryFault}:{}),...(starterFault?{starterFault:true as const}:{}),...(generatorFault?{generatorFault:true as const}:{})}
}
export function roadStartupReason(w:World,v:RoadVehicle){
 const f=roadElectricalRead(w,v);if(f?.batteryFault)return f.batteryFault==='charge'?'Разряжена АКБ':f.batteryFault==='broken'?'АКБ разрушена':'Нет АКБ'
 if(f?.starterFault)return 'Двигатель не схватывает · стартер'
 if(f?.feedFault)return feedReason(f.feedFault)
 return ''
}
export function drawRoadStartup(w:World,v:RoadVehicle){
 const s=w.store;if(!s||roadStartupReason(w,v))return false
 const b=roadElectricalPart(s,v,'battery'),st=roadElectricalPart(s,v,'starter');if(!b||!st)return false
 b.charge=Math.max(0,b.charge-startupDebit);b.durability=Math.max(0,b.durability-.08);st.durability=Math.max(0,st.durability-.40);touch(s,b,st);return true
}
// Called only by the explicit, exact driver-door retry ticket. No charge
// spent on a blocked E action, reading diagnostics or failed access.
export function drawRoadFailedCrank(w:World,v:RoadVehicle){
 const s=w.store;if(!s||!roadFeedRead(w,v).feedFault)return false
 const read=roadElectricalRead(w,v),b=roadElectricalPart(s,v,'battery'),st=roadElectricalPart(s,v,'starter')
 if(!b||!st||read?.batteryFault||read?.starterFault)return false
 b.charge=Math.max(0,b.charge-failedCrankDebit);b.durability=Math.max(0,b.durability-.08);st.durability=Math.max(0,st.durability-.40);touch(s,b,st)
 return true
}
/** Once per engine-second, independent actual belt and battery. No whole
 * ledger scan; starter condition matters only at ignition. */
export function advanceRoadElectrical(w:World,v:RoadVehicle){
 const s=w.store;if(!s||!v.driver||!v.fuelMl||!v.condition||v.heatLocked||v.oilLocked||v.feedLocked)return false
 if(v.electricalLocked)return true
 const b=roadElectricalPart(s,v,'battery'),belt=roadElectricalPart(s,v,'belt')
 if(!b||b.durability<10){v.electricalLocked=true;return true}
 const working=!!belt&&belt.durability>=15,prior=Math.floor(b.charge),beforeBelt=Math.floor(belt?.durability??0)
 if(working)b.charge=Math.max(b.charge,Math.min(batteryCapacity(b),b.charge+alternatorGain*Math.max(.25,belt!.durability/100)))
 else b.charge=Math.max(0,b.charge-.3)
 if(belt&&belt.durability>0)belt.durability=Math.max(0,belt.durability-.002-Math.abs(v.speed)*.0005)
 if(Math.floor(b.charge)!==prior){if(belt&&Math.floor(belt.durability)!==beforeBelt)touch(s,b,belt);else touch(s,b)}
 else if(belt&&Math.floor(belt.durability)!==beforeBelt)touch(s,belt)
 if(!working&&b.charge<=0){v.electricalLocked=true;return true}
 return false
}
