/** Local presentation rule for living infected only; never used to change
 * damage, AI, replication, player/item access or authoritative sight rays. */
import type {Position} from '../worldgen/scene.ts'
export const calmViewRange=32,aimViewRange=42,nearViewRange=1.5
const epsilon=1e-8,calmCos=Math.cos(75*Math.PI/180),aimCos=Math.cos(45*Math.PI/180)
export type LivingViewCone={x:number,y:number,level:number,deck:number,yaw:number,aiming:boolean,dirX:number,dirY:number,range2:number,cos:number}
export function livingViewCone(p:Position,yaw:number,aiming:boolean):LivingViewCone{
 return {x:p.x,y:p.y,level:p.level??0,deck:p.track?.deck??0,yaw,aiming,dirX:Math.cos(yaw),dirY:Math.sin(yaw),range2:(aiming?aimViewRange:calmViewRange)**2,cos:aiming?aimCos:calmCos}
}
/** True only for actual same-floor/deck position, near circle or forward
 * sector. All callers still require the native confirmed LOS; a near body
 * behind a solid wall is not visible. The optional projected x/y guard
 * prevents an older interpolation pose from drawing beyond the sector. */
export function inLivingView(c:LivingViewCone,q:Position,x=q.x,y=q.y){
 if((q.level??0)!==c.level||(q.track?.deck??0)!==c.deck)return false
 const dx=x-c.x,dy=y-c.y,d2=dx*dx+dy*dy
 if(!Number.isFinite(d2))return false
 if(d2<=nearViewRange**2+epsilon)return true
 if(d2>c.range2+epsilon||!Number.isFinite(c.yaw))return false
 return dx*c.dirX+dy*c.dirY+epsilon>=Math.sqrt(d2)*c.cos
}
