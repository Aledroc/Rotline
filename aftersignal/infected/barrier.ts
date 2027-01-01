import type {Mob,World} from '../sim.ts'
import {identifyMob} from '../characters/defence.ts'
import {notify} from '../inventory/actors.ts'
import {destroyWindowStock} from '../interiors/window-stock.ts'
import {emit} from '../sound/events.ts'
import {distance} from '../worldgen/spatial.ts'
import {change,isOpen,localWalls,pointOf,sceneOf,setOpen,traversable,windowBoardHealth} from '../worldgen/scene.ts'

/** A heard doorway is a physical object. Damage is shared through the world
 * patch and survives restart. Values are provisional until base balancing. */
export function bashHeardDoor(w:World,m:Mob){
 const memory=m.heard,scene=sceneOf(w)
 if(!scene||!memory?.gate||memory.until<=w.t){delete m.doorAttack;return false}
 const door=localWalls(w,m,1.6).find(e=>e.id===memory.gate&&(e.kind==='door'||windowBoardHealth(w,e)>0))
 if(!door||!windowBoardHealth(w,door)&&isOpen(w,door)){delete m.doorAttack;return false}
 const window=windowBoardHealth(w,door)>0
 const at={...pointOf(door),level:door.level}
 if(distance(m,at)>1.35||!traversable(scene,w,m,at,'hand',door.id)){
  delete m.doorAttack;return false
 }
 // Continue investigating this one heard route while physically working on
 // its blocked door, including doors whose destruction takes over eight seconds.
 if((window||memory.steps||memory.finishPortal)&&memory.until-w.t<40){
  memory.until=w.t+80
  if(m.remoteGoal?.seq===memory.seq)m.remoteGoal.until=Math.max(m.remoteGoal.until,memory.until)
  w.settlement.changes++
 }
 if(!m.doorAttack||m.doorAttack.id!==door.id){
  m.doorAttack={id:door.id,hitAt:w.t+20}
  return true
 }
 if(w.t<m.doorAttack.hitAt)return true
 m.doorAttack.hitAt=w.t+30
 const state=w.geo!.changes[door.id]??{}
 if(window){
  const hp=Math.max(0,windowBoardHealth(w,door)-10)
  if(!hp&&state.windowMounted)destroyWindowStock(w,door.id)
  change(w,door.id,{windowBoards:hp,...(hp?{}:{open:true,broken:true,cleaned:false,...(state.windowMounted?{windowMounted:false}:{})})})
  emit(w,{...at,t:w.t,type:'bash',radius:14,emitter:identifyMob(w,m)})
  if(!hp){delete m.doorAttack;for(const [id,p] of Object.entries(w.players))if(p.online&&distance(p,at)<20)notify(w,id,'Укрепление окна разрушено',20)}
  w.settlement.changes++
  return true
 }
 const reinforcement=state.strength??0
 const absorbed=Math.min(10,reinforcement)
 const damage=(state.doorDamage??0)+(10-absorbed)/10
 const strength=state.strength===undefined?undefined:Math.max(0,reinforcement-10)
 const base=door.owner===w.sites[0].plan&&!door.interior
 let warning=base?w.geo!.changes[door.owner]?.doorWarning:undefined
 if(base&&warning===undefined){
  warning=w.t
  change(w,door.owner,{doorWarning:warning})
  for(const [id,p] of Object.entries(w.players))if(p.online)notify(w,id,'Заражённые бьют дверь убежища',20)
 }
 emit(w,{...at,t:w.t,type:'bash',radius:14,emitter:identifyMob(w,m)})
 const limit=door.heavy?8:4
 const last=base&&scene.plans.get(door.owner)!.walls.filter(e=>e.kind==='door'&&!w.geo!.changes[e.id]?.broken).length<=1
 if(damage>=limit&&(!last||w.t-(warning??w.t)>=400)){
  setOpen(w,door,true)
  change(w,door.id,{doorDamage:damage,...(strength===undefined?{}:{strength}),broken:true})
  delete m.doorAttack
 }else change(w,door.id,{doorDamage:damage,...(strength===undefined?{}:{strength})})
 // Server persists settlement changes before broadcasting the tick.
 w.settlement.changes++
 return true
}

