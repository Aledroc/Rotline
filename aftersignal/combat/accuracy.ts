import {level} from '../characters/growth.ts'
import type {World} from '../sim.ts'

/** GDD chapter 10 half-angle in degrees; recoil is accumulated separately. */
export function accuracy(p:World['players'][string],base:number){
 const pose=p.aiming?(p.motion.crouch>.5?.76:1):2.2
 const movement=p.motion.pace>.05?1.6:1
 const panic=Math.max(0,Math.min(100,p.panic??0))
 return Math.max(.15,base*pose*movement*(1+panic/150)*(1-.04*level(p,'shooting'))+(p.recoil??0))
}

/** Provisional recoil coefficients; the GDD does not specify their magnitudes. */
export const recoilAfterShot=(current:number,base:number)=>Math.min(8,current+base*.4)
export const recoverRecoil=(current:number)=>Math.max(0,current-.05)
