import type {Root} from './model.ts'
import {roadCargoDimensions,validRoadKind,vanHistoricalCargo,vanGddCargo} from '../worldgen/road-prototypes.ts'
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
 if(root.id==='van/trunk')return root.capacityMl===vanHistoricalCargo.capacityMl||root.capacityMl===vanGddCargo.capacityMl
 const match=/^road\/([^/]+)\/([1-9][0-9]?)\/cargo$/.exec(root.id)
 if(!match||!validRoadKind(match[1]))return false
 const kind=match[1];return [false,true].some(old=>root.capacityMl===roadCargoDimensions(kind,false,old).capacityMl||kind==='wagon'&&root.capacityMl===roadCargoDimensions('wagon',true,old).capacityMl)
}

export type CargoDimensions=Pick<Root,'capacityMl'|'lengthMm'|'maxLoadG'>
export const exactCargoDimensions=(a:CargoDimensions,b:CargoDimensions)=>a.capacityMl===b.capacityMl&&a.lengthMm===b.lengthMm&&a.maxLoadG===b.maxLoadG
/** A positive migration flag never contains client-supplied dimensions.
 * Only a real known shrinking old vehicle cargo root may retain exactly
 * its former physical envelope for existing goods; gameplay limits stay new. */
export function legacyCargoEnvelope(root:Root):CargoDimensions|undefined{
 if(root.kind!=='vehicle'||root.owner||root.where)return
 const match=/^road\/([^/]+)\/([1-9][0-9]?)\/cargo$/.exec(root.id)
 if(!match||!validRoadKind(match[1]))return
 const kind=match[1],now=roadCargoDimensions(kind),old=roadCargoDimensions(kind,false,true)
 if(!exactCargoDimensions(root,now)||old.capacityMl<=now.capacityMl&&old.maxLoadG<=now.maxLoadG&&old.lengthMm<=now.lengthMm)return
 return old
}

/** Exact current mapped pickup bed, not a generic string prefix or a new
 * capacity. Private UI and durable validation share the same identity/size. */
export const mappedPickupCargo=(root:Root)=>root.kind==='vehicle'&&!root.owner&&!root.where&&/^road\/pickup\/[1-9][0-9]?\/cargo$/.test(root.id)&&exactCargoDimensions(root,roadCargoDimensions('pickup'))
