import type {Mob,World} from '../sim.ts'
import {axis,intersects,leftNormal,offset} from '../worldgen/shape.ts'
import {distance} from '../worldgen/spatial.ts'
import {change,localWalls,pointOf,sceneOf,traversable,windowBoardHealth,type Piece,type Position} from '../worldgen/scene.ts'
import {emit} from '../sound/events.ts'
import {identifyMob} from '../characters/defence.ts'
import {followStock} from './origin.ts'
import {nextSoundGoal} from './sound-route.ts'

type Progress={id:string;mid:Position;side:number;phase:'glass'|'climb';until:number}
const work=new WeakMap<Mob,Progress>()
export function cancelWindow(m:Mob){
 const progress=work.get(m)
 if(progress&&m.doorAttack?.id===progress.id)delete m.doorAttack
 work.delete(m)
}
const crossTime=29 // same ground-floor traversal duration as the player's action
const glassTime=20
function candidate(w:World,m:Mob,target?:Position):{piece:Piece;mid:Position;far:Position;side:number}|undefined{
 const scene=sceneOf(w),heard=m.heard
 if(!scene||!w.geo||m.track||(m.level??0)!==0||m.form==='crawling'||m.legs?.some(d=>d>=45)||m.arms?.every(d=>d>=45))return
 const heardGate=!target&&heard&&heard.until>w.t&&heard.gate&&!heard.nextLevel?heard.gate:undefined
 if(!target&&!heardGate)return
 if(target&&((target.level??0)!==0||target.track||distance(m,target)>8))return
 // A seen target must genuinely lie across this aperture. For concealed
 // sources the only candidate is the already-heard portal, never the player.
 const walls=localWalls(w,heardGate?heard!:m,1.6)
 for(const piece of walls){
  if(piece.kind!=='window'||piece.interior||windowBoardHealth(w,piece)>0||distance(piece.a,piece.b)<.82)continue
  if(heardGate&&piece.id!==heardGate||target&&!intersects(m,target,piece.a,piece.b))continue
  const at=pointOf(piece),mid={...at,level:0},n=leftNormal(axis(piece.a,piece.b))
  if(distance(m,mid)>1.35)continue
  const signed=(m.x-at.x)*n.x+(m.y-at.y)*n.y
  if(Math.abs(signed)<.32)continue
  const side=Math.sign(signed)
  if(target&&((target.x-at.x)*n.x+(target.y-at.y)*n.y)*side>=0)continue
  const step=heard?.finishPortal??heard?.steps?.[0]
  if(heardGate&&step?.toward&&step.gate===piece.id&&(step.toward.x*n.x+step.toward.y*n.y)*side>=0)continue
  const far={...offset(mid,n,-side*.75),level:0}
  // The raw pane ID is ignored only for this crossing. Effective opaque
  // jambs, furnishings, other walls and the actual landing must still clear.
  if(!traversable(scene,w,m,mid,'hand',piece.id)||!traversable(scene,w,m,far,'walk',piece.id)||!traversable(scene,w,far,far))continue
  return {piece,mid,far,side}
 }
}
export function advanceWindow(w:World,m:Mob,target?:Position){
 const c=candidate(w,m,target)
 if(!c){cancelWindow(m);return false}
 const {piece,mid,far,side}=c,state=w.geo!.changes[piece.id]??{},phase=state.open||state.broken?'climb':'glass'
 let job=work.get(m)
 if(!job||job.id!==piece.id||distance(job.mid,mid)>.01||job.side!==side||job.phase!==phase){
  job={id:piece.id,mid,side,phase,until:w.t+(phase==='glass'?glassTime:crossTime)}
  work.set(m,job)
 }
 // Reuse the native public reach pose. All progress is transient and
 // restart-safe: the saved actor stands on the original side until commit.
 m.doorAttack={id:piece.id,hitAt:job.until}
 if(m.heard?.gate===piece.id&&m.heard.until-w.t<40)m.heard.until=w.t+80
 if(w.t<job.until)return true
 if(phase==='glass'){
  change(w,piece.id,{open:true,broken:true,cleaned:false})
  emit(w,{...mid,t:w.t,type:'glass',radius:32,emitter:identifyMob(w,m)})
  cancelWindow(m);w.settlement.changes++;return true
 }
 Object.assign(m,far);followStock(w,m)
 emit(w,{...far,t:w.t,type:'scrape',radius:5,emitter:identifyMob(w,m)})
 const heard=m.heard
 if(heard?.gate===piece.id){
  const next=nextSoundGoal(heard,w.t+160)
  if(next)m.heard=next;else delete m.heard
  if(m.remoteGoal?.seq===heard.seq){
   const remote=nextSoundGoal(m.remoteGoal,w.t+500)
   if(remote)m.remoteGoal=remote;else delete m.remoteGoal
  }
  if(!next&&m.populationGroup)m.remoteConsumed=Math.max(m.remoteConsumed??0,heard.seq)
 }
 cancelWindow(m);w.settlement.changes++;return true
}
