import type {World,Mob} from '../sim.ts'
import type {Population,PopulationGroup} from './population.ts'
import {bashHeardDoor} from './barrier.ts'
import {between,cells,cellId,distance,grow} from '../worldgen/spatial.ts'
import {isOpen,localWalls,pointOf,sceneOf,traversable,type Position} from '../worldgen/scene.ts'

type Work={group:PopulationGroup,last?:number,gate?:string,seq?:number,x?:number,y?:number,rev?:number}
const limit=64
const workByPopulation=new WeakMap<Population,Map<Mob,Work>>()
/** Only an actual already-created dormant member's own audible receipt.
 * Pending/legacy shared representative goals never own a physical attack. */
function goalFor(w:World,m:Mob,g:PopulationGroup){
 const goal=m.remoteGoal,root=m.lootRoot&&w.store?.roots[m.lootRoot],seq=goal?.seq
 if(!goal?.gate||goal.nextLevel!==undefined||goal.track||m.track||(m.level??0)!==0||(goal.level??0)!==0||
  !Number.isSafeInteger(seq)||(seq??0)<=0||(seq??0)>w.eventSerial||(m.remoteConsumed??-1)>=(seq??0)||
  goal.until<=w.t||distance(goal,m)>1.5||m.hp<=0||m.populationGroup!==g.id||m.populationSlot===undefined||
  !root||!root.unavailable||!root.where||(root.where.level??0)!==0||distance(root.where,m)>.001)return
 return goal
}
function pause(m:Mob,state:Work,tick:number,keepFuture:boolean){
 // The ordinary native timer may already be a genuinely scheduled future
 // hit. Preserve it for an immediate native handover, never a due/past
 // hit that could count despite an unobserved interruption.
 if(state.gate&&m.doorAttack?.id===state.gate&&(!keepFuture||
  !Number.isSafeInteger(m.doorAttack.hitAt)||m.doorAttack.hitAt<=tick||m.doorAttack.hitAt>tick+30))delete m.doorAttack
 delete state.last
}
/** Called only when the existing acoustic/dormancy/group pass already
 * visits this real body; no every-tick whole population discovery. */
export function watchDormantDoor(w:World,population:Population,group:PopulationGroup,m:Mob){
 const rows=workByPopulation.get(population);if(!rows)return
 const old=rows.get(m)
 if(!goalFor(w,m,group)){
  if(old){pause(m,old,w.t,false);rows.delete(m)}
 }else if(!old&&rows.size<limit)rows.set(m,{group})
}
export function releaseDormantDoor(w:World,population:Population,m:Mob){
 const rows=workByPopulation.get(population),state=rows?.get(m)
 if(!state)return
 pause(m,state,w.t,true);rows!.delete(m)
}
function index(w:World,population:Population){
 let rows=workByPopulation.get(population)
 if(!rows){
  rows=new Map();workByPopulation.set(population,rows)
  // One bounded index rebuild after restore. A larger eligible set is
  // deliberately ordinary-only until a later pre-existing group pass.
  scan:for(const group of Object.values(population.groups))for(const m of group.dormant){
   if(goalFor(w,m,group))rows.set(m,{group})
   if(rows.size>=limit)break scan
  }
 }
 return rows
}
/** Called in the existing five-tick population pass AFTER the old
 * immutable per-group portal/movement pass. Reuse the native actual impact
 * routine; one invocation can do at most one ordinary hit, never catch up.
 * No pending creature created, no abstract group damage, no movement. */
export function advanceDormantDoors(w:World,population:Population,active:ReadonlySet<string>,nearScreen:(p:Position)=>boolean,
 nearSegment:(a:Position,b:Position)=>boolean){
 const rows=index(w,population),scene=sceneOf(w);if(!scene||!w.geo)return
 for(const [m,state] of rows){
  const g=state.group,goal=goalFor(w,m,g)
  if(!goal||population.groups[g.id]!==g||!g.dormant.includes(m)){
   pause(m,state,w.t,false);rows.delete(m);continue
  }
  if(active.has(cellId(m))||nearScreen(m)){
   pause(m,state,w.t,true);continue
  }
  // Existing native decisions own wounds, falling, grapples and strike
  // animation. Unknown/ongoing states do not start remote barrier work.
  if(m.fallUntil||m.stagger&&m.stagger>w.t||m.strike||m.grasp||m.remains||m.arms?.every(d=>d>=45)){
   pause(m,state,w.t,true);continue
  }
  // This first practical block is strictly ordinary unkeyed GROUND
  // INTERIOR doors. Heavy, base exterior, locked or boarded/glass cases
  // retain their old unsupported dormant behavior. Live kernel unchanged.
  const door=localWalls(w,m,1.6).find(e=>e.id===goal.gate&&e.level===0&&e.kind==='door'&&e.interior&&!e.heavy&&!e.key&&!isOpen(w,e))
  if(!door){pause(m,state,w.t,false);rows.delete(m);continue}
  const q={...pointOf(door),level:0}
  if(distance(m,q)>1.35||!traversable(scene,w,m,q,'hand',door.id)){
   pause(m,state,w.t,false);rows.delete(m);continue
  }
  if(nearScreen(q)||nearSegment(m,q)||cells(grow(between(m,q),.001)).some(k=>active.has(k))){
   pause(m,state,w.t,true);continue
  }
  // Work from this genuine still-valid durable INDIVIDUAL group receipt.
  // Never publish/overwrite native local heard memory while dormant: the
  // existing real activation must still create its fresh local receipt.
  // A newer local receipt or same sequence already advanced to another
  // gate refuses this older barrier, even if the group route is valid.
  if(m.heard&&(m.heard.seq>goal.seq!||m.heard.seq===goal.seq&&m.heard.gate!==door.id)){
   pause(m,state,w.t,false);rows.delete(m);continue
  }
  const memory={...goal,seq:goal.seq!}
  const rev=w.geo.changes[door.id]?.rev??0
  const continuous=state.last===w.t-5&&state.gate===door.id&&state.seq===goal.seq&&state.x===m.x&&state.y===m.y&&state.rev===rev
  const oldHit=m.doorAttack?.id===door.id&&Number.isSafeInteger(m.doorAttack.hitAt)&&m.doorAttack.hitAt>w.t&&m.doorAttack.hitAt<=w.t+30?m.doorAttack.hitAt:undefined
  if(!continuous&&m.doorAttack?.id===door.id)delete m.doorAttack
  if(!bashHeardDoor(w,m,memory)){pause(m,state,w.t,false);rows.delete(m);continue}
  // A reconnect/revision/position/observer gap starts a fresh native windup.
  // Never bring a legitimate already-scheduled future hit earlier.
  if(!continuous&&oldHit!==undefined&&m.doorAttack?.id===door.id)
   m.doorAttack.hitAt=Math.max(m.doorAttack.hitAt,oldHit)
  Object.assign(state,{last:w.t,gate:door.id,seq:goal.seq,x:m.x,y:m.y,rev:w.geo.changes[door.id]?.rev??0})
  if(isOpen(w,door)){pause(m,state,w.t,false);rows.delete(m)}
 }
}
