import type {Root,Thing} from './model.ts'
export const tankId='camp_15'
export function freeRainTank(v:Thing,r:Root){return v.definitionId===tankId&&v.durability>0&&!v.sealed&&!v.bound&&!v.rainFrame&&!v.fluid&&r.kind==='ground'&&!r.owner&&!r.rain&&!!r.where&&v.parent===r.id}
