/** Profiling-only exclusive bitmask. Every existing synchronous checkpoint
 * keeps its previous timing/ordering/durability; these bits are observations,
 * not a new dirty policy. Multiple reasons intentionally share one sample. */
export const checkpointBits={preexisting:1,parked:2,projectiles:4,life:8,completedWork:16,ledgerRevision:32} as const
export type CheckpointCauses=Record<keyof typeof checkpointBits,boolean>
export function checkpointMask(c:CheckpointCauses){
 let mask=0
 for(const name of Object.keys(checkpointBits) as (keyof typeof checkpointBits)[])if(c[name])mask|=checkpointBits[name]
 return mask
}
