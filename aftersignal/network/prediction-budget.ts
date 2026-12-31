/** Optional presentation budget, never an authoritative simulation limit.
 * A congested room continues its exact normal snapshots and input; only
 * the speculative ordinary-walk preview is withheld until there is headroom. */
export const predictionBudget={openMs:24,deadlineMs:28,backoffThresholdMs:40,backoffMs:200} as const
export function predictionDeadline(start:number,at:number,backoffUntil:number){
 return at<backoffUntil||at-start>=predictionBudget.openMs?undefined:start+predictionBudget.deadlineMs
}
export function predictionBackoff(start:number,end:number,previous:number){
 return end-start>=predictionBudget.backoffThresholdMs?Math.max(previous,end+predictionBudget.backoffMs):previous
}
