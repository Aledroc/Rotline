/** Native autorepeat can restore an accepted held movement after a soft UI
 * clear, but is not a new press after transport/focus/visibility loss. Keep
 * physical key + canonical action only; no packet state or authority here. */
export function heldRepeatEpoch(movement:ReadonlySet<string>){
 const freshKeys=new Map<string,string>()
 return {
  fresh(physical:string,action:string){if(movement.has(action))freshKeys.set(physical,action)},
  mayResume(physical:string,action:string){return freshKeys.get(physical)===action&&movement.has(action)},
  release(physical:string){freshKeys.delete(physical)},
  reset(){freshKeys.clear()}
 }
}
