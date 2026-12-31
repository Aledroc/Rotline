import type {Mob,World} from '../sim.ts'
import type {SoundStep} from '../sound/propagation.ts'
import {isOpen,localWalls,pointOf,sceneOf,traversable,windowBoardHealth,type Position} from '../worldgen/scene.ts'
import {distance} from '../worldgen/spatial.ts'

type RouteMemory=Position & {until:number,gate?:string,nextLevel?:number,steps?:SoundStep[],finishPortal?:SoundStep}

/** Resolve a stored portal against current geometry, without trusting the
 * saved direction or allowing a crossing through a closed door. */
export function soundPortal(w:World,step:SoundStep){
 const scene=sceneOf(w),unit=step?.toward
 if(!scene||!unit||!Number.isFinite(step.x+step.y)||!Number.isSafeInteger(step.level)||
  typeof step.gate!=='string'||!Number.isFinite(unit.x+unit.y)||
  Math.abs(Math.hypot(unit.x,unit.y)-1)>1e-6)return
 const gate=localWalls(w,step,1.8).find(e=>e.id===step.gate&&e.level===(step.level??0))
 if(!gate||!['door','arch','window','glass'].includes(gate.kind))return
 if(gate.kind==='door'&&!isOpen(w,gate)||windowBoardHealth(w,gate)>0)return
 const mid=pointOf(gate),dx=gate.b.x-gate.a.x,dy=gate.b.y-gate.a.y,length=Math.hypot(dx,dy)
 const offset=(mid.x-step.x)*unit.x+(mid.y-step.y)*unit.y
 if(!length||distance(mid,step)>.01||offset<.001||offset>.003||
  Math.abs((dx*unit.x+dy*unit.y)/length)>.01)return
 const far={x:mid.x+unit.x*.7,y:mid.y+unit.y*.7,level:step.level??0}
 if(!traversable(scene,w,far,far))return
 return {mid,far}
}

/** Advance only to a validated next portal, discarding the consumed one. */
export function nextSoundGoal<T extends RouteMemory>(memory:T,until:number):T|undefined{
 const steps=memory.steps
 if(!Array.isArray(steps)||steps.length<2||steps.length>16)return
 const remaining=steps.slice(1),next=remaining[0]
 if(!next||!Number.isFinite(next.x+next.y)||!Number.isSafeInteger(next.level)||
  (next.level??0)!==(memory.nextLevel??memory.level??0)||typeof next.gate!=='string'||!next.gate||next.gate.length>1000)return
 if(next.nextLevel!==undefined){
  if(!Number.isSafeInteger(next.nextLevel)||Math.abs(next.nextLevel-(next.level??0))!==1||next.toward!==undefined)return
 }else if(!next.toward||!Number.isFinite(next.toward.x+next.toward.y)||
  Math.abs(Math.hypot(next.toward.x,next.toward.y)-1)>1e-6)return
 if(next.finish!==undefined&&(next.finish!==true||remaining.length!==1||next.nextLevel!==undefined))return
 const {steps:_steps,nextLevel:_level,finishPortal:_finish,...prior}=memory
 return {...prior,x:next.x,y:next.y,level:next.level,gate:next.gate,until:Math.max(memory.until,until),
  ...(next.nextLevel===undefined?{}:{nextLevel:next.nextLevel}),...(remaining.length>1?{steps:remaining}:next.finish===true?{finishPortal:next}:{})} as T
}

/** Only the current audible opening guides motion. The next one becomes a
 * target after a verified physical crossing of the current portal. */
export function soundRoute(w:World,m:Mob):{point?:Position,advanced?:boolean}|undefined{
 const memory=m.heard,steps=memory?.steps,terminal=memory?.finishPortal
 if(!memory||memory.until<=w.t||terminal&&steps!==undefined||!terminal&&(!Array.isArray(steps)||steps.length<2||steps.length>16))return
 const step=terminal??steps?.[0]
 if(!step||terminal&&step.finish!==true||!terminal&&step.finish!==undefined||terminal&&step.nextLevel!==undefined)return
 const unit=step.toward
 if(!unit||step.gate!==memory.gate||(step.level??0)!==(m.level??0)||
  distance(step,memory)>1e-6||distance(m,step)>1.4||
  !Number.isFinite(unit.x+unit.y)||Math.abs(Math.hypot(unit.x,unit.y)-1)>1e-6)return
 const portal=soundPortal(w,step)
 if(!portal)return
 const {mid,far}=portal
 const crossed=(m.x-mid.x)*unit.x+(m.y-mid.y)*unit.y>=.4
 if(!crossed)return {point:far}
 const next=nextSoundGoal(memory,w.t+160),finished=terminal?.finish===true
 if(!next&&!finished)return
 if(next)m.heard=next
 else delete m.heard
 if(m.remoteGoal?.seq===memory.seq){
  if(finished)delete m.remoteGoal
  else{const remote=nextSoundGoal(m.remoteGoal,w.t+500);if(remote)m.remoteGoal=remote}
 }
 if(finished&&m.populationGroup)m.remoteConsumed=Math.max(m.remoteConsumed??0,memory.seq)
 w.settlement.changes++
 return {advanced:true}
}

