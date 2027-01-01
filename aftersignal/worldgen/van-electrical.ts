import {startupDebit,failedCrankDebit,alternatorGain} from './vehicle-energy-spec.ts'
import {vanFeedRead} from './engine-feed.ts'
import type {World} from '../sim.ts'
import type {Thing} from '../inventory/model.ts'
import {consume,rootOf,touch} from '../inventory/ledger.ts'
import {practice,talent} from '../characters/growth.ts'

export type BatteryFailure='charge'|'broken'|'missing'
export function batteryPart(w:World){
 const s=w.store;if(!s)return
 const battery=s.items[s.equipment.auto_01]
 return battery?.definitionId==='auto_01'&&battery.parent==='van/installed'?battery:undefined
}
export const batteryCapacity=(battery:Thing)=>battery.durability<10?0:Math.min(100,40+battery.durability*.6)
export function batteryFailure(w:World):BatteryFailure|undefined{
 if(!w.geo)return
 if(!w.store)return w.vehicleStatus?w.vehicleStatus.batteryFault:w.fixed?undefined:'charge'
 const part=batteryPart(w)
 return !part?'missing':part.durability<10?'broken':part.charge<15?'charge':undefined
}
export function beltCondition(w:World){
 const s=w.store;if(!s)return 0
 const belt=s.items[s.equipment.auto_03]
 return belt?.parent==='van/installed'&&belt.definitionId==='auto_03'?belt.durability:0
}
export function electricalStalled(w:World){
 return !!w.geo&&(w.store?!!w.store.van.electricalLocked:!!w.vehicleStatus?.electricalLocked)
}
export function clearElectricalStall(w:World){
 if(w.store&&!w.driver)delete w.store.van.electricalLocked
}
export function electricalStatus(w:World){
 const failure=batteryFailure(w),s=w.store
 const battery=batteryPart(w),generatorFault=beltCondition(w)<15
 const charging=!!(s&&battery&&battery.charge<batteryCapacity(battery)&&w.driver&&s.van.fuel>0&&!s.van.heatLocked&&!s.van.electricalLocked&&!s.van.oilLocked&&!s.van.feedLocked&&!generatorFault)
 return {...(failure?{batteryFault:failure}:{}),...(electricalStalled(w)?{electricalLocked:true as const}:{}),...(generatorFault?{generatorFault:true as const}:{}),...(charging?{charging:true as const}:{})}
}
/** Successful ignition uses the physical battery; no charge spent on failed
 * checks, passengers, UI opening, or automatic reconnect. Game-scale points. */
export function drawStartup(w:World){
 if(!w.geo)return true
 const s=w.store,b=batteryPart(w)
 if(!s||!b||batteryFailure(w))return false
 b.charge=Math.max(0,b.charge-startupDebit)
 b.durability=Math.max(0,b.durability-.08)
 touch(s,b);return true
}
export function drawVanFailedCrank(w:World){
 const s=w.store,b=batteryPart(w),st=s?.items[s.equipment.auto_04];if(!s||!w.geo||!b||batteryFailure(w)||!st||st.definitionId!=='auto_04'||st.parent!=='van/installed'||st.durability<15||!vanFeedRead(w).feedFault)return false
 b.charge=Math.max(0,b.charge-failedCrankDebit);b.durability=Math.max(0,b.durability-.08);st.durability=Math.max(0,st.durability-.40);touch(s,b,st);return true
}
export const vanCrankGeneration=(w:World)=>w.store?.van.crankGeneration??w.vehicleStatus?.crankGeneration??0
/** Once per engine-second. The native fuel accounting is still authoritative;
 * ignition needs the charge but continued driving uses a working alternator
 * driven by the installed belt. No power while empty, stalled or parked. */
export function advanceVanElectrical(w:World){
 const s=w.store;if(!s||!w.geo)return false
 if(!w.driver){clearElectricalStall(w);return false}
 if(s.van.electricalLocked)return true
 if(s.van.fuel<=0||s.van.heatLocked||s.van.oilLocked||s.van.feedLocked)return false
 const battery=batteryPart(w)
 if(!battery||battery.durability<10){s.van.electricalLocked=true;return true}
 const belt=s.items[s.equipment.auto_03]
 const working=beltCondition(w)>=15,nextCharge=working?alternatorGain*Math.max(.25,belt!.durability/100):-.3
 const previous=Math.floor(battery.charge)
 if(working)battery.charge=Math.max(battery.charge,Math.min(batteryCapacity(battery),battery.charge+nextCharge))
 else battery.charge=Math.max(0,battery.charge+nextCharge)
 const changed:Thing[]=[]
 if(Math.floor(battery.charge)!==previous)changed.push(battery)
 if(belt&&belt.durability>0){
  const prior=Math.floor(belt.durability)
  belt.durability=Math.max(0,belt.durability-.002-Math.abs(w.sites[1].speed??0)*.0005)
  if(Math.floor(belt.durability)!==prior)changed.push(belt)
 }
 if(changed.length)touch(s,...changed)
 if(!working&&battery.charge<=0){s.van.electricalLocked=true;return true}
 return false
}
/** The existing physical two-use pack contributes one recorded use. Empty
 * packs, destroyed batteries and already-full batteries cost nothing. */
export function boostBattery(w:World,id:string,block:Thing){
 const s=w.store!,b=batteryPart(w),p=w.players[id]
 if(rootOf(s,block).owner!==id||block.definitionId!=='garage_12')return 'NO_ACCESS'
 if(block.charge<1||block.durability<=0)return 'NO_CHARGE'
 if(!b||b.durability<10)return 'Замените разрушенную АКБ'
 const cap=batteryCapacity(b)
 if(b.charge>=cap-.01)return 'NO_NEED'
 if(block.charge>1){block.charge--;touch(s,block)}
 else if(!consume(s,block))return 'NO_STOCK'
 b.charge=Math.min(cap,b.charge+(talent(p,'mechanics',6)?36:24));touch(s,b)
 if(!w.fixed&&b.charge>=15){w.fixed=true;practice(w,id,{skill:'mechanics',op:'service',object:b.id,source:'Восстановлен запуск',kind:'expert'})}
 return ''
}
