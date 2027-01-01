import type {Ledger} from '../inventory/model.ts'
import type {World} from '../sim.ts'
import {issue,touch} from '../inventory/ledger.ts'
import {brakeAxles,brakeWeight,mountCondition,twoAxleForce,validBrakeMount,type BrakeMount,type BrakeAxle} from './brake-axle.ts'
/** Preserve the prior aggregate front key and generation; add only missing
 * installed rear part with the same exact historical physical condition. */
export function vanBrakeMount(s:Ledger,axle:BrakeAxle='front'):BrakeMount|undefined{
 return axle==='rear'?s.van.rearBrake:s.equipment.auto_11?{part:s.equipment.auto_11,generation:s.van.brakeGeneration??0,wear:s.van.brakeWear??0}:undefined
}
export const brakePart=(s:Ledger,axle:BrakeAxle='front')=>{
 const v=s.items[vanBrakeMount(s,axle)?.part??''];return v?.definitionId==='auto_11'&&v.parent==='van/installed'?v:undefined
}
export function brakeCondition(s:Ledger,axle:BrakeAxle='front'){return mountCondition(brakePart(s,axle),vanBrakeMount(s,axle))}
export function brakeFactor(w:World){if(!w.geo)return 1;const s=w.store;return s?twoAxleForce(brakeCondition(s,'front'),brakeCondition(s,'rear')):twoAxleForce(w.vehicleStatus?.brakeCondition,w.vehicleStatus?.brakeRearCondition)}
export function brakeStatus(w:World){
 const s=w.store;if(!s)return {};const front=brakeCondition(s,'front'),rear=brakeCondition(s,'rear');return {...(front===undefined?{}:{brakeCondition:Math.floor(front)}),...(rear===undefined?{}:{brakeRearCondition:Math.floor(rear)})}
}
export function validBrakeState(s:Ledger){
 const v=s.van,front=brakePart(s,'front'),rear=brakePart(s,'rear'),m=vanBrakeMount(s,'front'),root=s.roots['van/installed'];if(s.equipment.auto_11!==undefined&&!validBrakeMount(m,front))return false
 if(v.brakeGeneration!==undefined&&(!Number.isSafeInteger(v.brakeGeneration)||v.brakeGeneration<0)||v.brakeWear!==undefined&&(!Number.isFinite(v.brakeWear)||v.brakeWear<0||v.brakeWear>=.1||v.brakeWear>0&&!front))return false
 if(v.rearBrake!==undefined&&(!front||!rear||rear.id===front.id||!root?.contents.includes(rear.id)||!validBrakeMount(v.rearBrake,rear)))return false
 return true
}
export function initializeVanBrakes(w:World){
 const s=w.store;if(!w.geo||!s||s.van.rearBrake)return
 const old=brakePart(s,'front'),root=s.roots['van/installed'];if(!old||!root)throw Error('Потеряны прежние тормоза фургона')
 const rear=issue(s,root,'auto_11');rear.durability=old.durability;rear.maxDurability=old.maxDurability;s.van.rearBrake={part:rear.id,generation:0,wear:s.van.brakeWear??0}
}
export function setVanBrakeMount(s:Ledger,axle:BrakeAxle,mount:BrakeMount){
 if(axle==='rear')s.van.rearBrake=mount;else{s.equipment.auto_11=mount.part;s.van.brakeGeneration=mount.generation;s.van.brakeWear=mount.wear}
}
export function wearBrakes(s:Ledger,energy:number){
 if(!Number.isFinite(energy)||energy<=0)return
 for(const axle of brakeAxles){const p=brakePart(s,axle),r=vanBrakeMount(s,axle);if(!p||!r||p.durability<=0)continue;r.wear+=energy*.004*(s.van.rearBrake?brakeWeight[axle]:1);setVanBrakeMount(s,axle,r);if(r.wear>=.1||r.wear>=p.durability)flushBrakeWear(s,axle)}
}
export function flushBrakeWear(s:Ledger,only?:BrakeAxle){
 for(const axle of only?[only]:brakeAxles){const p=brakePart(s,axle),r=vanBrakeMount(s,axle);if(!p||!r||!r.wear)continue;const amount=r.wear;r.wear=0;setVanBrakeMount(s,axle,r);const shown=Math.floor(p.durability);p.durability=Math.max(0,p.durability-amount);if(Math.floor(p.durability)!==shown)touch(s,p)}
}
