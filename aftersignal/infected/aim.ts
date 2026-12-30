import type {Mob} from '../sim.ts'
import type {HitZone} from './body.ts'

export type AimPart={zone:HitZone,x:number,y:number,r:number}
/** Offsets in screen metres relative to the feet of the rendered body. */
export function aimParts(m:Mob,t:number):AimPart[]{
 const width=m.form==='heavy'?1.25:m.form==='crawling'?1.15:1
 const height=m.fallUntil!==undefined?Math.max(.5,Math.min(1,.5+(m.fallUntil-t)/28)):m.form==='crawling'?.5:1
 return ([
  ['head',0,-1.8,.38],['torso',0,-1.15,.42],
  ['leftArm',-.50,-1.05,.23],['rightArm',.50,-1.05,.23],
  ['leftLeg',-.25,-.45,.21],['rightLeg',.25,-.45,.21]
 ] as [HitZone,number,number,number][]).map(([zone,x,y,r])=>({zone,x:x*width,y:y*height,r:r*Math.max(.7,height)}))
}
