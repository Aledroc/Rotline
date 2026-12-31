import type {Root,Thing} from './model.ts'
/** Fictional cart condition; existing cargo volume, 70 kg load and .9 m width
 * remain unchanged. No extra wheel simulation or wear per frame. */
export const cartId='carry_12',cartWheel='cartpart_01'
export const cartFloor=(v:Thing,b:Root)=>v.definitionId===cartId&&v.parent===b.id&&b.kind==='ground'&&!b.owner&&!!b.where&&!b.unavailable&&!v.bound&&!v.keyOwner&&!v.sealed&&!v.ration&&!v.fluid&&!v.magRounds
export const cartDonor=(v:Thing)=>v.durability>=25&&!v.contents.length
export const cartRepairable=(v:Thing)=>v.durability<(v.maxDurability??100)
export const cartRestored=(v:Thing,wheel:Thing)=>Math.min(v.maxDurability??100,wheel.durability)
export const cartWheelImproves=(v:Thing,wheel:Thing)=>wheel.definitionId===cartWheel&&wheel.durability>=25&&cartRestored(v,wheel)>v.durability
export const cartSpeedFactor=(condition=100)=>.55+.45*Math.max(0,Math.min(100,condition))/100
