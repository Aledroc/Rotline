import type {Root} from './model.ts'
import {roadCargoDimensions,validRoadKind} from '../worldgen/road-prototypes.ts'
/** GDD specifies blocked cargo volume and retention of existing contents,
 * not a numeric curve. Rotline's conservative arcade tuning: at most 50%
 * blocked; reuse the van's established (speed-2.5) severity scale for a
 * true rear hard impact, with a deformation/volume multiplier of two. */
export const cargoBlockLimit=50
export function cargoRearDamage(speed:number){return Number.isFinite(speed)&&speed<=-3?Math.max(1,Math.round((Math.abs(speed)-2.5)*6.4)):0}
export function cargoBlockedVolume(root:Pick<Root,'capacityMl'|'cargoBlocked'>){return Math.floor(root.capacityMl*(root.cargoBlocked??0)/100)}
export function cargoUsableVolume(root:Pick<Root,'capacityMl'|'cargoBlocked'>){return root.capacityMl-cargoBlockedVolume(root)}
export const cargoDentBand=(blocked?:number):0|1|2=>!blocked?0:blocked<20?1:2
/** Keep pristine base capacity as the existing verified physical invariant.
 * Only actual campaign trunk or exact native per-ID road cargo may be
 * deformed. Gloveboxes, installed, furniture and user roots never gain it. */
export function validCargoBlock(root:Root){
 const n=root.cargoBlocked;if(n===undefined)return true
 if(!Number.isSafeInteger(n)||n<=0||n>cargoBlockLimit||root.kind!=='vehicle'||root.owner||root.where)return false
 if(root.id==='van/trunk')return root.capacityMl===540000
 const match=/^road\/([^/]+)\/([1-9][0-9]?)\/cargo$/.exec(root.id)
 return !!match&&validRoadKind(match[1])&&(root.capacityMl===roadCargoDimensions(match[1]).capacityMl||match[1]==='wagon'&&root.capacityMl===roadCargoDimensions('wagon',true).capacityMl)
}
