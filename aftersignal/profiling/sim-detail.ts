/** Optional stage timing (ms); explicit ledger*RevAdds are integer revision counts, never milliseconds. Inclusive players/mobs totals contain their
 * sub-stages; do not add percentiles. No clocks are read when detail absent. */
export const simStages=['prepare','inventoryDecay','campaign','players','playerGrip','playerBleed','playerMove','metabolism','mobs','stock','mobHearing','mobGrasp','mobPerception','mobPassage','mobThreat','mobMove','population','lifecycle','ledgerPrepareRevAdds','ledgerVehicleServiceRevAdds','ledgerPlayersRevAdds','ledgerVehicleMoveRevAdds','ledgerMobsRevAdds','ledgerPopulationRevAdds','ledgerLifecycleRevAdds'] as const
export type SimStage=typeof simStages[number]
export type SimDetail=Record<SimStage,number>
export const makeSimDetail=()=>Object.fromEntries(simStages.map(name=>[name,0])) as SimDetail

