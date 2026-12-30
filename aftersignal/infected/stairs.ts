import type {Mob,World} from '../sim.ts'
import {floorOf} from '../interiors/layout.ts'
import {planAt,sceneOf,traversable,type Position} from '../worldgen/scene.ts'
import {distance} from '../worldgen/spatial.ts'
import {followStock} from './origin.ts'
import {nextSoundGoal} from './sound-route.ts'

type StairGoal=Position & {gate?:string,nextLevel?:number}

/** Resolve the last audible stair against the current floor plans. This is a
 * physical transition, not knowledge of the sound's hidden source. */
export function stairLanding(w:World,body:Position,goal:StairGoal):Position|undefined{
 if(goal.nextLevel===undefined||Math.abs(goal.nextLevel-(body.level??0))!==1||
  (goal.level??0)!==(body.level??0))return
 const scene=sceneOf(w),plan=scene&&planAt(scene,goal)
 if(!scene||!plan)return
 const stair=floorOf(scene,plan)?.fixtures.find(v=>v.link&&distance(v.stand,goal)<.01)
 if(!stair||w.geo?.changes[stair.id]?.broken||!traversable(scene,w,body,stair.stand))return
 for(const id of stair.link??[]){
  const other=scene.plans.get(id)
  if(!other||other.level!==goal.nextLevel)continue
  const exit=floorOf(scene,other)?.fixtures.find(v=>v.link?.includes(plan.id)&&distance(v.stand,stair.stand)<.01)
  if(exit&&exit.id===goal.gate&&!w.geo?.changes[exit.id]?.broken&&
   traversable(scene,w,exit.stand,exit.stand))return exit.stand
 }
}

// Transient progress restarts after reload; the private heard opening persists.
// Interruptions and changes to either stair cancel the transition immediately.
const using=new WeakMap<Mob,{seq:number,until:number}>()
export function cancelStair(body:Mob){using.delete(body)}
export function advanceStair(w:World,body:Mob){
 const goal=body.heard
 if(!goal||goal.until<=w.t||goal.nextLevel===undefined||distance(body,goal)>.85){cancelStair(body);return false}
 const landing=stairLanding(w,body,goal)
 if(!landing){cancelStair(body);return false}
 let progress=using.get(body)
 if(!progress||progress.seq!==goal.seq){
  progress={seq:goal.seq,until:w.t+24};using.set(body,progress)
 }
 if(w.t<progress.until)return true
 Object.assign(body,landing);followStock(w,body)
 const next=nextSoundGoal(goal,w.t+160)
 const remote=body.remoteGoal?.seq===goal.seq?nextSoundGoal(body.remoteGoal,w.t+500):undefined
 if(next)body.heard=next
 else delete body.heard
 if(body.remoteGoal?.seq===goal.seq){
  if(remote)body.remoteGoal=remote
  else delete body.remoteGoal
 }
 if(!next&&body.populationGroup)body.remoteConsumed=Math.max(body.remoteConsumed??0,goal.seq)
 cancelStair(body)
 w.settlement.changes++
 return true
}
