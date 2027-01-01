import type {HitZone} from './body.ts'
import type {XY} from '../worldgen/spatial.ts'
export type HitPart={zone:HitZone,x:number,y:number,r:number}
export type HitChoice={x:number,y:number,zone:HitZone,dx:number,dy:number,r:number,viewX:number,viewY:number}
export type PickStats={mobs:number,partQueries:number,broadRejected:number,zoneChecks:number,hitZone?:HitZone}
/** Guaranteed conservative native anatomical bounds in screen metres,
 * including the hit-circle radii. All discrete native rigs are checked by
 * the focused bound proof; unknown scale/geometry falls back to original. */
export const nativePickBounds={left:-1.4,right:1.4,top:-2.65,bottom:.5} as const
export function pickHitZones<T extends XY>(mobs:readonly T[],player:XY,mouse:XY,W:number,H:number,k:number,
 project:(m:T)=>{screen:XY,pose:XY},parts:(m:T)=>readonly HitPart[],visible:(m:T)=>boolean,broad=true,stats?:PickStats):HitChoice|undefined{
 let best=Infinity,match:HitChoice|undefined
 const canReject=broad&&Number.isFinite(mouse.x+mouse.y+W+H+k)&&k>0
 for(const m of mobs){
  const x=m.x-player.x,y=m.y-player.y,{screen,pose}=project(m)
  if(stats)stats.mobs++
  const dx=mouse.x-W/2-screen.x,dy=mouse.y-H/2-screen.y
  if(canReject&&Number.isFinite(dx+dy)&&(dx<nativePickBounds.left*k||dx>nativePickBounds.right*k||dy<nativePickBounds.top*k||dy>nativePickBounds.bottom*k)){
   if(stats)stats.broadRejected++;continue
  }
  if(stats)stats.partQueries++
  for(const part of parts(m)){
   if(stats)stats.zoneChecks++
   // Same normalized distance, native order, strict ties and authorized
   // visibility as the original narrow phase. No approximation to a hit.
   const delta=Math.hypot(dx-part.x*k,dy-part.y*k)/(part.r*k)
   if(delta<best&&delta<1&&visible(m)){
    best=delta;match={x,y,zone:part.zone,dx:part.x,dy:part.y,r:part.r,viewX:pose.x,viewY:pose.y}
   }
  }
 }
 if(stats)stats.hitZone=match?.zone
 return match
}
