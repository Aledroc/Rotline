import type {Thing} from '../inventory/model.ts'
import type {WheelSlot} from './van-wheels.ts'
export type BrakeAxle='front'|'rear'
export type BrakeMount={part:string,generation:number,wear:number}
export const brakeAxles=['front','rear'] as const
export const brakeAxleLabel:Record<BrakeAxle,string>={front:'Передние тормоза',rear:'Задние тормоза'}
export const axleOf=(slot:WheelSlot):BrakeAxle=>slot.startsWith('f')?'front':'rear'
/** Native gameplay allocation, not an engineering specification; no extra
 * physics bodies. Preserve the old resistance exactly when both agree. */
export const brakeWeight:Record<BrakeAxle,number>={front:.62,rear:.38}
export const mountCondition=(p:Thing|undefined,r:BrakeMount|undefined)=>p?Math.max(0,p.durability-(r?.wear??0)):undefined
export function validBrakeMount(r:BrakeMount|undefined,p:Thing|undefined){return !!r&&!!p&&p.count===1&&Number.isSafeInteger(r.generation)&&r.generation>=0&&Number.isFinite(r.wear)&&r.wear>=0&&r.wear<.1&&!(r.wear>0&&r.wear>=p.durability)}
export const brakeForce=(n:number|undefined)=>n===undefined?1:.28+.72*Math.min(1,n/65)
export function twoAxleForce(front:number|undefined,rear:number|undefined){const f=brakeForce(front),r=brakeForce(rear??front);return f===r?f:f*brakeWeight.front+r*brakeWeight.rear}
