/** GDD chapter 10: damage, reach in metres, wind-up and recovery in seconds, stamina. */
export const meleeSpecs=[
 [31,1.35,.32,.48,13],[27,1.5,.31,.42,12],[20,1.1,.19,.32,8],[32,1.05,.28,.4,12],
 [50,1.5,.5,.66,22],[17,.75,.16,.28,6],[22,.85,.17,.3,7],[35,1.3,.29,.44,13],
 [25,1.3,.35,.5,14],[64,1.6,.72,.88,30],[18,1.95,.26,.38,10],[24,1.1,.3,.43,10]
].map(([damage,reach,windup,recovery,energy],index)=>({
 damage,reach,windup,recovery,energy,wide:[1,4,7,9].includes(index)
}))
