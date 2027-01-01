import {wheelStage,removedWheel,wheelVisualStage,wheelHardware,isSpare} from './wheel-hardware-state.ts'
import {tyrePressure,pressureLook} from './tyre-pressure-state.ts'
import type {Ledger,Thing} from '../inventory/model.ts'
import {issue,touch} from '../inventory/ledger.ts'

/** Rotline van local +X is front. Wheel slots are separate physical mounted
 * items, not visual-only hitpoints. A slot generation changes on manual work,
 * independently of the condition and revisions of any other part. */
export const vanWheelAxles=[-1.47,1.43] as const
export const wheelSlots=['fl','fr','rl','rr'] as const
export type WheelSlot=typeof wheelSlots[number]
export type WheelLook=0|1|2|3|4|5|6|7 // normal/worn/flat, stripped hub/bare rim on jack, actual supported mounted wheel
export type VanWheelLooks=readonly [WheelLook,WheelLook,WheelLook,WheelLook] // FL, FR, RL, RR
export const wheelLabel:Record<WheelSlot,string>={fl:'Переднее левое',fr:'Переднее правое',rl:'Заднее левое',rr:'Заднее правое'}
export const wheelDef=(s:Ledger)=>'auto_'+(14+['S','M','L'].indexOf(s.van.tyre))
export const wheelAt=(s:Ledger,k:WheelSlot):Thing|undefined=>s.van.wheels?s.items[s.van.wheels[k]]:undefined
/** Four direct mounted-part lookups; no item ID, precise condition, root,
 * or whole-ledger scan in the public cosmetic band. Unknown legacy stays
 * unknown, rather than inventing individual damage from a weakest scalar. */
export function vanWheelLooks(s:Ledger):VanWheelLooks|undefined{
 if(!s.van.wheels)return
 const band=(k:WheelSlot):WheelLook|undefined=>{const stage=wheelStage(s,'van',k);if(stage)return stage;const n=wheelAt(s,k)?.durability;return typeof n==='number'&&Number.isFinite(n)?wheelVisualStage(s,'van',k,Math.max(pressureLook(wheelAt(s,k)),n<=0?2:n<35?1:0) as 0|1|2):undefined}
 const fl=band('fl'),fr=band('fr'),rl=band('rl'),rr=band('rr')
 if(fl!==undefined&&fr!==undefined&&rl!==undefined&&rr!==undefined)return [fl,fr,rl,rr]
}
export function validInstalledWheels(s:Ledger){
 const v=s.van
 if(!v.wheels)return true // older saves are migrated exactly once
 const entries=wheelSlots.map(k=>wheelAt(s,k))
 return entries.every((p,i)=>{const k=wheelSlots[i];return Number.isSafeInteger(v.wheelGeneration?.[k])&&v.wheelGeneration![k]>=0&&(wheelStage(s,'van',k)?!p&&v.wheels![k]==='':p?.parent==='van/installed'&&(p.definitionId===wheelDef(s)||v.tyre==='M'&&isSpare(p)&&wheelHardware(s,'van')?.rims[k]===p.id)&&p.count===1)})&&
  new Set(entries.filter(Boolean).map(p=>p!.id)).size===4-(removedWheel(s,'van')?1:0)&&Object.keys(v.wheels).length===4&&(v.wheelPressureMin??100)===Math.min(...entries.map(tyrePressure))&&
  (v.wheelWear===undefined||Number.isFinite(v.wheelWear)&&v.wheelWear>=0&&v.wheelWear<.1)
}
export function syncWheelCondition(s:Ledger){
 if(s.van.wheels){const parts=wheelSlots.map(k=>wheelAt(s,k)),pressure=Math.min(...parts.map(tyrePressure));s.van.wheelMin=Math.min(...parts.map(p=>p?.durability??0));if(pressure<100)s.van.wheelPressureMin=pressure;else delete s.van.wheelPressureMin}
}
/** The old aggregate item represented the four wheels on the car. Keep its
 * exact ID as the front-left element and duplicate its condition to the
 * three previously implicit mounted tyres. No new portable stock. */
export function initializeWheels(s:Ledger){
 const v=s.van
 if(v.wheels){if(!validInstalledWheels(s))throw Error('Некорректные установленные колёса');syncWheelCondition(s);return}
 const def=wheelDef(s),root=s.roots['van/installed'];if(!root)return
 const mapped=s.items[s.equipment[def]]
 const aggregate=mapped?.parent===root.id&&mapped.definitionId===def?mapped:undefined
 const mounted={} as Record<WheelSlot,string>
 for(const slot of wheelSlots){
  if(slot==='fl'&&aggregate){mounted[slot]=aggregate.id;continue}
  const part=issue(s,root,def)
  if(aggregate){
   part.durability=aggregate.durability;part.dirt=aggregate.dirt;part.wet=aggregate.wet
   if(aggregate.maxDurability!==undefined)part.maxDurability=aggregate.maxDurability
   if(aggregate.severeRepair!==undefined)part.severeRepair=aggregate.severeRepair
  }
  mounted[slot]=part.id
 }
 delete s.equipment[def]
 v.wheels=mounted;v.wheelGeneration={fl:0,fr:0,rl:0,rr:0};v.wheelWear=0;syncWheelCondition(s)
}
/** Hot path is one scalar lookup, no new array or item scan per tick. */
export const weakestWheelPressure=(s:Ledger)=>s.van.wheelPressureMin??100
export function weakestWheelCondition(s:Ledger){
 if(s.van.wheels)return s.van.wheelMin??0
 return s.items[s.equipment[wheelDef(s)]]?.durability
}
export function accumulateWheelWear(s:Ledger,wear:number){
 if(!s.van.wheels){
  const tyre=s.items[s.equipment[wheelDef(s)]]
  if(tyre)tyre.durability=Math.max(0,tyre.durability-wear)
  return
 }
 s.van.wheelWear=(s.van.wheelWear??0)+Math.max(0,wear)
 if(s.van.wheelWear>=.1)flushWheelWear(s)
}
export function flushWheelWear(s:Ledger){
 const wear=s.van.wheelWear??0
 if(!Number.isFinite(wear)||wear<=0||!s.van.wheels)return
 s.van.wheelWear=0
 const changed:Thing[]=[]
 for(const slot of wheelSlots){
  const part=wheelAt(s,slot);if(!part)continue
  const bucket=Math.floor(part.durability)
  part.durability=Math.max(0,part.durability-wear*(slot.startsWith('f')?1.15:.85))
  if(Math.floor(part.durability)!==bucket)changed.push(part)
 }
 if(changed.length)touch(s,...changed)
 syncWheelCondition(s)
}
export function wheelOption(slot:WheelSlot,generation:number){return 'wheel:'+slot+':'+generation}
export function chooseWheel(s:Ledger,option?:string):WheelSlot|undefined{
 if(!s.van.wheels)return
 if(option!==undefined){
  const m=/^wheel:(fl|fr|rl|rr):(\d+)$/.exec(option);if(!m)return
  const chosen=m[1] as WheelSlot,generation=Number(m[2])
  return s.van.wheelGeneration?.[chosen]===generation?chosen:undefined
 }
 let worst:WheelSlot='fl'
 for(const slot of wheelSlots)if((wheelAt(s,slot)?.durability??0)<(wheelAt(s,worst)?.durability??0))worst=slot
 return worst
}
