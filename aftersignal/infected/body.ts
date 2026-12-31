import type {Mob,World} from '../sim.ts'
import {clearGrasp} from './grapple.ts'
import {emit} from '../sound/events.ts'
import {identifyMob} from '../characters/defence.ts'
import {appearanceOf,isAppearanceForm} from './appearance.ts'

export const hitZones=['head','torso','leftArm','rightArm','leftLeg','rightLeg'] as const
export type HitZone=typeof hitZones[number]
export const isHitZone=(value:unknown):value is HitZone=>typeof value==='string'&&hitZones.includes(value as HitZone)

/** Structure accumulates independently of the body's total hit points. */
export function hitBody(w:World,m:Mob,damage:number,zone:HitZone){
 if(!Number.isFinite(damage)||damage<=0||m.hp<=0)return
 const arm=zone==='leftArm'?0:zone==='rightArm'?1:-1
 const leg=zone==='leftLeg'?0:zone==='rightLeg'?1:-1
 const multiplier=zone==='head'?1.6:arm>=0?.45:leg>=0?.55:1
 m.hp-=damage*multiplier
 if(arm===0||arm===1){
  const limbs=m.arms??=[0,0]
  limbs[arm]=Math.min(45,limbs[arm]+damage)
  if(limbs[arm]>=45&&(m.grasp?.arm===arm||limbs.every(v=>v>=45)))clearGrasp(w,m)
  if(limbs.every(v=>v>=45))delete m.strike
 }
 if(leg===0||leg===1){
  const limbs=m.legs??=[0,0],before=limbs[leg]
  limbs[leg]=Math.min(45,before+damage)
  if(before<45&&limbs[leg]>=45&&m.hp>0&&m.form!=='crawling'&&!m.fallUntil){
   m.fallUntil=w.t+14
   delete m.strike
   clearGrasp(w,m)
   emit(w,{x:m.x,y:m.y,level:m.level,t:w.t,type:'fall',radius:8,emitter:identifyMob(w,m)})
  }
 }
}
export function falling(w:World,m:Mob){
 if(m.fallUntil===undefined)return false
 if(w.t<m.fallUntil)return true
 delete m.fallUntil
 // Posture/AI changes, not the person's body/clothing identity. Legacy
 // crawlers already in this form retain their existing look without repair.
 if(m.form!=='crawling'&&!isAppearanceForm(m.appearanceForm))m.appearanceForm=appearanceOf(m)
 m.form='crawling'
 return false
}
