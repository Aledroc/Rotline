/** Turn along the shortest arc, including across the ±π boundary. */
export function turnToward(current:number,target:number,maxStep:number){
 const delta=Math.atan2(Math.sin(target-current),Math.cos(target-current))
 if(Math.abs(delta)<=maxStep)return target
 const next=current+Math.sign(delta)*maxStep
 return Math.atan2(Math.sin(next),Math.cos(next))
}

/** Provisional 360 degrees/second at the server's 20 Hz simulation rate. */
export const weaponTurnStep=Math.PI/10
