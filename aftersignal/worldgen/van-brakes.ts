import type {Ledger} from '../inventory/model.ts'
import type {World} from '../sim.ts'
import {touch} from '../inventory/ledger.ts'

/** One existing auto_11 kit represents the van's brake system. No new wheel
 * physics objects. This is game balance, not an engineering service model. */
export const brakePart=(s:Ledger)=>{
 const v=s.items[s.equipment.auto_11]
 return v?.definitionId==='auto_11'&&v.parent==='van/installed'?v:undefined
}
export function brakeCondition(s:Ledger){
 const p=brakePart(s)
 return p?Math.max(0,p.durability-(s.van.brakeWear??0)):undefined
}
export function brakeFactor(w:World){
 if(!w.geo)return 1
 const condition=w.store?brakeCondition(w.store):w.vehicleStatus?.brakeCondition
 // Even a ruined kit retains passive resistance; safety stops are separate.
 return condition===undefined?1:.28+.72*Math.min(1,condition/65)
}
export function brakeStatus(w:World){
 const condition=w.store?brakeCondition(w.store):undefined
 return condition===undefined?{}:{brakeCondition:Math.floor(condition)}
}
export function validBrakeState(s:Ledger){
 const v=s.van
 return (s.equipment.auto_11===undefined||!!brakePart(s)&&brakePart(s)!.count===1)&&
  (v.brakeGeneration===undefined||Number.isSafeInteger(v.brakeGeneration)&&v.brakeGeneration>=0)&&
  (v.brakeWear===undefined||Number.isFinite(v.brakeWear)&&v.brakeWear>=0&&v.brakeWear<.1&&(v.brakeWear===0||!!brakePart(s)))
}
/** Work is proportional to the actually dissipated squared speed, not time
 * spent driving. One scalar per van, no per-frame lists or new timers. */
export function wearBrakes(s:Ledger,energy:number){
 const p=brakePart(s);if(!p||p.durability<=0||!Number.isFinite(energy)||energy<=0)return
 s.van.brakeWear=(s.van.brakeWear??0)+energy*.004
 if(s.van.brakeWear>=.1||s.van.brakeWear>=p.durability)flushBrakeWear(s)
}
export function flushBrakeWear(s:Ledger){
 const amount=s.van.brakeWear??0,p=brakePart(s)
 if(!amount)return
 s.van.brakeWear=0
 if(!p)return
 const shown=Math.floor(p.durability)
 p.durability=Math.max(0,p.durability-amount)
 if(Math.floor(p.durability)!==shown)touch(s,p)
}
export const brakeOption=(s:Ledger)=>'brake:'+(s.van.brakeGeneration??0)
