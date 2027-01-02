/** Turn along the shortest arc, including across the ±π boundary. */
export function turnToward(current:number,target:number,maxStep:number){
 const delta=Math.atan2(Math.sin(target-current),Math.cos(target-current))
 if(Math.abs(delta)<=maxStep)return target
 const next=current+Math.sign(delta)*maxStep
 return Math.atan2(Math.sin(next),Math.cos(next))
}

/** Provisional 360 degrees/second at the server's 20 Hz simulation rate. */
export const weaponTurnStep=Math.PI/10

/** GDD08: alertness below 25 slows only the existing fictional aiming pose
 * turn. This is gameplay tuning, not input latency or a weapon parameter. */
export const aimTurnStep=(alertness:number)=>Number.isFinite(alertness)&&alertness<25?weaponTurnStep*.7:weaponTurnStep
