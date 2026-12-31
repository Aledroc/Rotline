/** Optional stage timing. Inclusive players/mobs totals contain their
 * sub-stages; do not add percentiles. No clocks are read when detail absent. */
export const simStages=['prepare','inventoryDecay','campaign','players','playerGrip','playerBleed','playerMove','metabolism','mobs','stock','mobHearing','mobGrasp','mobPerception','mobPassage','mobThreat','mobMove','population','lifecycle'] as const
export type SimStage=typeof simStages[number]
export type SimDetail=Record<SimStage,number>
export const makeSimDetail=()=>Object.fromEntries(simStages.map(name=>[name,0])) as SimDetail

