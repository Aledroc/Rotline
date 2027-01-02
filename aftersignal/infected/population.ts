import {ridingBicycle} from '../worldgen/bicycle-state.ts'
import type {Input,Mob,World} from '../sim.ts'
import {clear,dist,visible} from '../sim.ts'
import {followStock,populate} from './origin.ts'
import {rankPopulationGroups} from './population-rank.ts'
import {floorOf} from '../interiors/layout.ts'
import {world as worldPoint} from '../interiors/geometry.ts'
import {between,cells,cellId,CELL,grow,interest,stream,type Bounds} from '../worldgen/spatial.ts'
import {distance2} from '../worldgen/shape.ts'
import {planAt,sceneOf,traversable,type Plan,type Position} from '../worldgen/scene.ts'
import {hear,loudness,type Arrival,type SoundStep} from '../sound/propagation.ts'
import type {Cue} from '../sound/events.ts'
import {cancelStair,stairLanding} from './stairs.ts'
import {nextSoundGoal,soundPortal} from './sound-route.ts'
import {inAnyVehicle} from '../worldgen/van-seats.ts'
import {aimViewRange,calmViewRange} from './view-cone.ts'
import {advanceDormantDoors,watchDormantDoor,releaseDormantDoor} from './dormant-door.ts'

export type Density='residential'|'commercial'|'transport'|'sparse'
export type GroupGoal=Position & {until:number,gate?:string,seq?:number,nextLevel?:number,steps?:SoundStep[],finishPortal?:SoundStep}
export type PendingMember=Position & {place:number|'resident'|'shopper',goal?:GroupGoal,entry?:{plan:string,stamp:string}}
export type PopulationGroup={
 id:string,cell:string,kind:Density,budget:number,pending:number[],dormant:Mob[],dead:number[],heading:number,fatigue:number,
 goal?:GroupGoal,pendingMembers?:Record<string,PendingMember>
}
type GroupHearing={pending?:Arrival,members?:Record<string,Arrival>}
type Signal=Position & {seq:number,t:number,radius:number,arrivals?:Record<string,GroupHearing>}
type Loss=Position & {at:number}
type Relief=Position & {until:number}
export type Population={version:1,groups:Record<string,PopulationGroup>,last:number,signals?:Signal[],lastSignal?:number,
 realMs?:number,losses?:Loss[],relief?:Relief[]}
const cursors=new WeakMap<World,number>()
// Runtime index; rebuilt from saved members on first use and never serialized.
const entryIndexes=new WeakMap<Population,Set<PendingMember>>()
function enteredMembers(population:Population){
 let index=entryIndexes.get(population)
 if(!index){
  index=new Set()
  for(const group of Object.values(population.groups))
   for(const member of Object.values(group.pendingMembers??{}))if(member.entry)index.add(member)
  entryIndexes.set(population,index)
 }
 return index
}
const housing=new Set(['house','detached','apartments','terrace','hotel'])
const commerce=new Set(['shop','supermarket','convenience','hardware','restaurant','office','fuel'])
const transport=new Set(['station'])
const factors={first:.65,common:1,silence:1.4} as const
const limits:Record<Density,[number,number]>={residential:[2,6],commercial:[5,12],transport:[8,18],sparse:[0,2]}

function cellBounds(id:string):Bounds{
 const [x,y]=id.split(',').map(Number)
 return {left:x*CELL,bottom:y*CELL,right:(x+1)*CELL,top:(y+1)*CELL}
}
function cellPlans(w:World,id:string){
 const scene=sceneOf(w)!,box=cellBounds(id)
 return scene.index.query(box).filter(p=>p.level===0&&cellId(p.anchor)===id)
}
function kindOf(plans:Plan[]):Density{
 const uses=plans.flatMap(p=>p.uses.map(u=>u.kind))
 if(uses.some(k=>transport.has(k)))return 'transport'
 if(uses.some(k=>commerce.has(k)))return 'commercial'
 if(uses.some(k=>housing.has(k)))return 'residential'
 return plans.length?'residential':'sparse'
}
/** Called only for a newly created server world, after its rules are chosen. */
export function preparePopulation(w:World){
 const scene=sceneOf(w)
 if(!scene||!w.store||w.population)return
 if(w.mobs.some(m=>m.lootRoot))throw Error('Нельзя повторно заселить существующий мир')
 const groups:Record<string,PopulationGroup>={},bounds=scene.map.header.bounds
 for(let x=Math.floor(bounds.left/CELL);x<Math.ceil(bounds.right/CELL);x++){
  for(let y=Math.floor(bounds.bottom/CELL);y<Math.ceil(bounds.top/CELL);y++){
   const id=x+','+y,kind=kindOf(cellPlans(w,id)),random=stream(w.store.seed,'population-budget',id)
   const [min,max]=limits[kind],raw=min+Math.floor(random()*(max-min+1))
   const scaled=raw*factors[w.rules.mode],budget=Math.floor(scaled)+(random()<scaled%1?1:0)
   if(budget)groups[id]={id,cell:id,kind,budget,pending:Array.from({length:budget},(_,i)=>i),dormant:[],dead:[],heading:0,fatigue:0,pendingMembers:{}}
  }
 }
 w.population={version:1,groups,last:w.t}
 // The authored starting encounters are part of the same cell budget.
 w.mobs=w.mobs.filter(m=>{
  const group=groups[cellId(m)],slot=group?.pending.shift()
  if(slot===undefined)return false
  m.populationGroup=group.id;m.populationSlot=slot
  return true
 })
}

type Observer={player:World['players'][string],radius:number}
// Native living infected are never painted beyond their largest current
// foot range, even at maximum zoom or during an aim/rotation transition.
// 64m includes a generous margin over 42m + the 2.7m own display lead.
// This is an activation-only guard; the larger legacy visibility,
// deactivation, abstract travel and touched-room observation remain exact.
const nativeFootActivationRadius=Math.max(64,Math.max(aimViewRange,calmViewRange)+16)
function unseen(w:World,p:Position,observers:Observer[],mobs:Mob[]){
 if(!clear(w,p))return false
 if(mobs.some(m=>(m.level??0)===(p.level??0)&&dist(m,p)<.65))return false
 return observers.every(({player,radius})=>dist(player,p)>=18&&
  (dist(player,p)>radius||!visible(w,player,p)))
}
/** A changed room may only receive a reserved participant that physically
 * entered it after the latest observed state. Exact state, not a hash, avoids
 * treating a later interaction as the earlier arrival. */
function touchedStamp(w:World,plan:Plan){
 const prefix=plan.id+'/'
 const opened=w.sites.some(site=>site.plan===plan.id&&site.open)
 const changes=Object.keys(w.geo!.changes).filter(id=>id.startsWith(prefix)).sort()
 const searched=Object.keys(w.store!.searched).filter(id=>id.startsWith(prefix)).sort()
 if(!opened&&!changes.length&&!searched.length)return
 return JSON.stringify([opened,changes.map(id=>[id,w.geo!.changes[id]]),searched.map(id=>[id,w.store!.searched[id]])])
}
function recordPendingEntry(w:World,member:PendingMember){
 const scene=sceneOf(w)!,plan=planAt(scene,member),stamp=plan&&touchedStamp(w,plan)
 const index=w.population&&entryIndexes.get(w.population)
 if(plan&&stamp&&stamp.length<=100000){member.entry={plan:plan.id,stamp};index?.add(member)}
 else{delete member.entry;index?.delete(member)}
}
function originPlace(plan?:Plan):number|'resident'|'shopper'{
 const kinds=plan?.uses.map(u=>u.kind)??[]
 if(kinds.includes('police'))return 3
 if(kinds.some(k=>['hospital','clinic'].includes(k)))return 4
 if(kinds.some(k=>['car_repair','garage','industrial'].includes(k)))return 2
 return kinds.some(k=>commerce.has(k))?'shopper':'resident'
}
/** Candidate ordering is deterministic for each slot. Visibility is checked
 * only at activation; this iterator itself never creates a body or an item. */
function* birthCandidates(w:World,g:PopulationGroup,slot:number){
 const scene=sceneOf(w)!,box=cellBounds(g.cell),random=stream(w.store!.seed,'population-birth',g.id,slot)
 const plans=cellPlans(w,g.cell)
 for(let i=0;i<32;i++){
  let point:Position,plan:Plan|undefined
  if(plans.length&&random()<.35){
   plan=plans[Math.floor(random()*plans.length)]
   // Never inject a new occupant into a room already touched by players.
   if(w.sites.some(s=>s.plan===plan!.id&&s.open)||Object.keys(w.geo!.changes).some(id=>id.startsWith(plan!.id+'/'))||
     Object.keys(w.store!.searched).some(id=>id.startsWith(plan!.id+'/')))continue
   const floor=floorOf(scene,plan)
   const goal=floor?.goals[Math.floor(random()*(floor?.goals.length??0))]
   if(!floor||!goal)continue
   point=worldPoint(floor.frame,goal.local,floor.level)
  }else{
   point={x:box.left+1+random()*(CELL-2),y:box.bottom+1+random()*(CELL-2),level:0}
   if(planAt(scene,point))continue
  }
  yield {point,place:originPlace(plan)}
 }
}
function birth(w:World,g:PopulationGroup,slot:number,observers:Observer[],mobs:Mob[]){
 for(const candidate of birthCandidates(w,g,slot))
  if(unseen(w,candidate.point,observers,mobs))return candidate
}

/** Reserve positions without creating bodies, stock, or exposure to clients.
 * Old groups without pendingMembers retain their saved v18 behaviour. */
function reservePending(w:World,g:PopulationGroup){
 const members=g.pendingMembers,scene=sceneOf(w)
 if(!members||!scene)return
 const bounds=scene.map.header.bounds
 let changed=false
 for(const slot of g.pending){
  const key=String(slot)
  if(members[key])continue
  for(const candidate of birthCandidates(w,g,slot)){
   const p=candidate.point
   if(p.x<bounds.left||p.x>=bounds.right||p.y<bounds.bottom||p.y>=bounds.top||!clear(w,p))continue
   if([...Object.values(members),...g.dormant,...w.mobs].some(other=>
    (other.level??0)===(p.level??0)&&dist(other,p)<.65))continue
   members[key]={...p,place:candidate.place};changed=true;break
  }
 }
 if(changed)w.settlement.changes++
}

/** A stable representative for the still-abstract part of a cell's population. */
function representative(w:World,g:PopulationGroup):Position|undefined{
 const box=cellBounds(g.cell),scene=sceneOf(w)!
 for(const [x,y] of [[.5,.5],[.25,.25],[.75,.25],[.25,.75],[.75,.75],
  [.5,.25],[.5,.75],[.25,.5],[.75,.5]]){
  const point={x:box.left+x*CELL,y:box.bottom+y*CELL,level:0}
  if(traversable(scene,w,point,point))return point
 }
}
/** Resolve the sound while the doors and weather still match the event. Known
 * bodies are tested at their saved positions; pending members use one stable
 * representative of their cell. A group learns only the audible opening. */
function groupArrivals(w:World,cue:Cue,population:Population){
 const result:Record<string,GroupHearing>={},radius=loudness(cue)
 const bounds=sceneOf(w)!.map.header.bounds
 // A clipped map edge can be audible without being a valid saved destination.
 const usable=(a:Arrival)=>a.x>=bounds.left&&a.x<bounds.right&&a.y>=bounds.bottom&&a.y<bounds.top
 const remembered=(arrival:Arrival):GroupGoal=>({x:arrival.x,y:arrival.y,level:arrival.level??0,
  until:Math.max(w.t+160,population.last+1500),seq:cue.seq,...(arrival.gate?{gate:arrival.gate}:{}),
  ...(arrival.nextLevel===undefined?{}:{nextLevel:arrival.nextLevel}),...(arrival.steps?{steps:arrival.steps}:arrival.finishPortal?{finishPortal:arrival.finishPortal}:{})})
 // Exact positions share the same graph query. The cache lasts only for this
 // event, so a later door or weather change is always evaluated again.
 const cached=new Map<string,Arrival|null>()
 const listen=(point:Position)=>{
  const key=JSON.stringify([point.x,point.y,point.level??0,!!point.track])
  if(cached.has(key))return cached.get(key)??undefined
  const arrival=hear(w,cue,point,true)
  cached.set(key,arrival??null)
  return arrival
 }
 const member=(group:PopulationGroup,mob:Mob,arrival:Arrival)=>{
  if(mob.populationSlot===undefined||!usable(arrival))return
  const entry=result[group.id]??={}
  const members=entry.members??={}
  members[String(mob.populationSlot)]=arrival
  if((mob.remoteGoal?.seq??-1)<cue.seq)mob.remoteGoal=remembered(arrival)
 }
 // Live members already used the same sound graph earlier in this tick.
 // Retain that result if they later leave the active ring.
 for(const mob of w.mobs){
  const group=mob.populationGroup&&population.groups[mob.populationGroup],memory=mob.heard
  if(!group||memory?.seq!==cue.seq)continue
  const arrival:Arrival={x:memory.x,y:memory.y,level:memory.level??0,
   cost:memory.cost??dist(mob,cue),loss:memory.loss??0,...(memory.gate?{gate:memory.gate}:{}),
   ...(memory.nextLevel===undefined?{}:{nextLevel:memory.nextLevel}),...(memory.steps?{steps:memory.steps}:memory.finishPortal?{finishPortal:memory.finishPortal}:{})}
  member(group,mob,arrival)
 }
 for(const group of Object.values(population.groups)){
  for(const mob of group.dormant){
   if(dist(mob,cue)>=radius)continue
   const arrival=listen(mob)
   if(arrival){member(group,mob,arrival);watchDormantDoor(w,population,group,mob)}
  }
  if(group.pendingMembers){
   if(group.pending.length&&distanceToCell(cue,cellBounds(group.cell))<radius)reservePending(w,group)
   for(const slot of group.pending){
    const pending=group.pendingMembers[String(slot)]
    if(!pending||dist(pending,cue)>=radius)continue
    const arrival=listen(pending)
    if(!arrival||!usable(arrival))continue
    const entry=result[group.id]??={}
    ;(entry.members??={})[String(slot)]=arrival
    if((pending.goal?.seq??-1)<cue.seq)pending.goal=remembered(arrival)
   }
  }else if(group.pending.length&&distanceToCell(cue,cellBounds(group.cell))<radius){
   const point=representative(w,group)
   if(point&&dist(point,cue)<radius){
    const arrival=listen(point)
    if(arrival&&usable(arrival)){
     (result[group.id]??={}).pending=arrival
     if((group.goal?.seq??-1)<cue.seq)group.goal=remembered(arrival)
    }
   }
  }
 }
 return result
}
/** Record each loud event once, including events between population ticks. */
function rememberSignals(w:World,population:Population){
 // A room may keep ticking without a living player; expired events must not
 // become fresh memories when an old snapshot is reopened.
 if(population.signals?.some(signal=>w.t-signal.t>500)){
  population.signals=population.signals.filter(signal=>w.t-signal.t<=500)
  w.settlement.changes++
 }
 // Published v14 snapshots can contain unresolved events. Their old geometry
 // cannot be recovered, so resolve them once using the restored world state.
 for(const signal of population.signals??[])if(signal.arrivals===undefined){
  signal.arrivals=groupArrivals(w,{...signal,type:'noise'},population)
  w.settlement.changes++
 }
 for(const cue of w.events){
  if(cue.seq<=(population.lastSignal??0))continue
  population.lastSignal=cue.seq
  const radius=loudness(cue)
  if(radius<32||!Number.isFinite(radius))continue
  const signals=population.signals??=[]
  signals.push({seq:cue.seq,t:cue.t,x:cue.x,y:cue.y,level:cue.level??0,radius,
   arrivals:groupArrivals(w,cue,population)})
  if(signals.length>32)signals.shift()
  w.settlement.changes++
 }
}
function distanceToCell(p:Position,box:Bounds){
 return Math.hypot(Math.max(box.left-p.x,0,p.x-box.right),Math.max(box.bottom-p.y,0,p.y-box.top))
}
/** Time advances only while this room has connected players, independently of
 * accelerated game ticks. The server supplies elapsed monotonic milliseconds. */
export function advancePopulationClock(w:World,elapsed:number){
 if(!w.population||!Number.isFinite(elapsed)||elapsed<0)return
 w.population.realMs=(w.population.realMs??0)+elapsed
}
function underRelief(population:Population,box:Bounds){
 const now=population.realMs??0
 return population.relief?.some(r=>r.until>now&&distanceToCell(r,box)<=96)??false
}

/** Advance off-screen groups by one verified cell per ten game minutes.
 * Known bodies and their stock move only along individually clear paths. */
function advanceGroups(w:World,population:Population,active:Set<string>,nearScreen:(point:Position)=>boolean,
 nearSegment:(a:Position,b:Position)=>boolean){
 if(w.t-population.last<500)return
 const scene=sceneOf(w)!,bounds=scene.map.header.bounds
 const signals=(population.signals??[]).filter(s=>w.t-s.t<=500)
  .sort((a,b)=>b.t-a.t||b.radius-a.radius||b.seq-a.seq)
 const live=new Map<string,Mob[]>()
 for(const mob of w.mobs)if(mob.populationGroup){
  const list=live.get(mob.populationGroup)??[]
  list.push(mob);live.set(mob.populationGroup,list)
 }
 function goalFor(select:(signal:Signal)=>Arrival|undefined):GroupGoal|undefined{
  for(const signal of signals){
   const arrival=select(signal)
   if(arrival)return {x:arrival.x,y:arrival.y,level:arrival.level??0,until:w.t+1000,
    seq:signal.seq,...(arrival.gate?{gate:arrival.gate}:{}),
    ...(arrival.nextLevel===undefined?{}:{nextLevel:arrival.nextLevel}),...(arrival.steps?{steps:arrival.steps}:arrival.finishPortal?{finishPortal:arrival.finishPortal}:{})}
  }
 }
 function steps(origin:Position,goal:Position){
  const box=cellBounds(cellId(origin)),centre={x:box.left+CELL/2,y:box.bottom+CELL/2}
  const dx=goal.x-centre.x,dy=goal.y-centre.y
  return Math.abs(dx)>=Math.abs(dy)?[[Math.sign(dx),0],[0,Math.sign(dy)]]:[[0,Math.sign(dy)],[Math.sign(dx),0]]
 }
 const inBounds=(point:Position)=>point.x>=bounds.left&&point.x<bounds.right&&point.y>=bounds.bottom&&point.y<bounds.top
 // Door state cannot change during this synchronous group update. Reuse only
 // the validated opening geometry; rebuild on the next update or event.
 const portals=new Map<string,ReturnType<typeof soundPortal>|null>()
 const portalFor=(step:SoundStep)=>{
  const key=JSON.stringify([step.gate,step.x,step.y,step.level,step.toward?.x,step.toward?.y])
  if(portals.has(key))return portals.get(key)??undefined
  const result=soundPortal(w,step)
  portals.set(key,result??null)
  return result
 }
 // Retain references so a crossing earlier in this update immediately frees
 // its former spot and reserves its destination for the remaining members.
 const occupied:Position[]=[...w.mobs]
 for(const group of Object.values(population.groups))
  occupied.push(...group.dormant,...Object.values(group.pendingMembers??{}))
 const taken=(point:Position,actor:Position)=>occupied.some(other=>other!==actor&&
  (other.level??0)===(point.level??0)&&(other.track?.deck??0)===(point.track?.deck??0)&&dist(other,point)<.65)
 const safeSegment=(a:Position,b:Position)=>!nearSegment(a,b)&&
  !cells(grow(between(a,b),.001)).some(id=>active.has(id))
 const availableLanding=(actor:Position,target:GroupGoal)=>{
  const landing=stairLanding(w,actor,target)
  if(!landing)return
  const plan=planAt(scene,landing)
  if(!plan)return
  const candidates:Position[]=[landing]
  for(const radius of [.8,1.2])for(let i=0;i<8;i++){
   const angle=Math.PI*i/4
   candidates.push({x:landing.x+Math.cos(angle)*radius,y:landing.y+Math.sin(angle)*radius,level:landing.level??0})
  }
  return candidates.find(point=>inBounds(point)&&!taken(point,actor)&&!active.has(cellId(point))&&
   !nearScreen(point)&&safeSegment(landing,point)&&planAt(scene,point)?.id===plan.id&&
   traversable(scene,w,landing,point))
 }
 let changed=false
 for(const group of Object.values(population.groups)){
  const originCell=group.cell
  const activeMembers=live.get(group.id)??[],all=[...group.dormant,...activeMembers]
  const pendingGoal=goalFor(s=>{
   const heard=s.arrivals?.[group.id]
   if(group.pending.length)return heard?.pending
   return all.filter(m=>cellId(m)===group.cell&&(m.level??0)===0&&m.populationSlot!==undefined)
    .map(m=>heard?.members?.[String(m.populationSlot)]).filter((a):a is Arrival=>!!a)
    .sort((a,b)=>a.cost-b.cost)[0]
  })
  if(pendingGoal){group.goal=pendingGoal;changed=true}
  if(group.goal&&group.goal.until<=w.t){delete group.goal;changed=true}
  let moved=false
  // Legacy groups retain the shared cell representative.
  const goal=group.goal,box=cellBounds(group.cell),centre={x:box.left+CELL/2,y:box.bottom+CELL/2,level:0}
  if(goal&&!group.pendingMembers&&group.pending.length&&!active.has(group.cell)&&(goal.level??0)===0&&cellId(goal)!==group.cell){
   group.heading=Math.atan2(goal.y-centre.y,goal.x-centre.x)
   for(const [sx,sy] of steps(centre,goal)){
    if(!sx&&!sy)continue
    const next={x:centre.x+sx*CELL,y:centre.y+sy*CELL,level:0}
    if(!inBounds(next))continue
    let route=false
    offsets:for(const ox of [-16,0,16])for(const oy of [-16,0,16]){
     const from={x:centre.x+ox,y:centre.y+oy,level:0},to={x:from.x+sx*CELL,y:from.y+sy*CELL,level:0}
     if(traversable(scene,w,from,to)){route=true;break offsets}
    }
    if(route){group.cell=cellId(next);moved=true;break}
   }
  }
  // Reserved members follow only physically verified openings. Their route
  // advances after crossing, and remains private until materialization.
  for(const pending of Object.values(group.pendingMembers??{})){
   if(pending.goal&&pending.goal.until<=w.t){delete pending.goal;changed=true}
   const target=pending.goal
   if(!target||active.has(cellId(pending))||nearScreen(pending))continue
   if((target.steps||target.finishPortal)&&target.nextLevel===undefined){
    const first=target.finishPortal??target.steps?.[0]
    if(!first||first.gate!==target.gate||(first.level??0)!==(pending.level??0)||dist(first,target)>1e-6)continue
    const portal=portalFor(first)
    if(!portal||!inBounds(portal.far)||taken(portal.far,pending)||!safeSegment(pending,portal.far))continue
    const next=nextSoundGoal(target,w.t+1000),finished=target.finishPortal===first&&first.finish===true
    if(!next&&!finished||!traversable(scene,w,pending,portal.far))continue
    Object.assign(pending,portal.far);recordPendingEntry(w,pending)
    if(next)pending.goal=next;else delete pending.goal
    moved=true;continue
   }
   if(target.nextLevel!==undefined){
    if(active.has(cellId(target))||nearScreen(target)||!safeSegment(pending,target))continue
    const landing=availableLanding(pending,target)
    if(!landing)continue
    Object.assign(pending,landing);recordPendingEntry(w,pending)
    const next=nextSoundGoal(target,w.t+1000)
    if(next)pending.goal=next
    else delete pending.goal
    moved=true;continue
   }
   if((pending.level??0)!==0||(target.level??0)!==0||cellId(target)===cellId(pending))continue
   for(const [sx,sy] of steps(pending,target)){
    if(!sx&&!sy)continue
    const next={x:pending.x+sx*CELL,y:pending.y+sy*CELL,level:0}
    if(!inBounds(next)||taken(next,pending)||active.has(cellId(next))||nearScreen(next)||!safeSegment(pending,next)||
     !traversable(scene,w,pending,next))continue
    const priorPlan=planAt(scene,pending)?.id
    pending.x=next.x;pending.y=next.y
    if(planAt(scene,pending)?.id!==priorPlan)recordPendingEntry(w,pending)
    moved=true;break
   }
  }
  // A member's own hearing and exact position remain independent, including
  // after part of its original group has wandered into another cell.
  for(const body of all){
   const slot=body.populationSlot
   const heard=slot===undefined?undefined:goalFor(s=>s.arrivals?.[group.id]?.members?.[String(slot)])
   if(heard&&(heard.seq??0)>(body.remoteConsumed??-1)&&(heard.seq??0)>(body.remoteGoal?.seq??-1)){
    body.remoteGoal=heard;changed=true
   }
   else if(!heard&&!body.remoteGoal&&group.goal?.seq===undefined&&group.goal&&
    cellId(body)===originCell&&(body.level??0)===(group.goal.level??0)){
    // Compatibility with a v14 group goal saved before individual memories.
    body.remoteGoal={...group.goal};changed=true
   }
   if(body.remoteGoal&&body.remoteGoal.until<=w.t){delete body.remoteGoal;changed=true}
   const target=body.remoteGoal
   if(!target||activeMembers.includes(body)||active.has(cellId(body))||nearScreen(body))continue
   if((target.steps||target.finishPortal)&&target.nextLevel===undefined){
    const first=target.finishPortal??target.steps?.[0]
    if(!first||first.gate!==target.gate||(first.level??0)!==(body.level??0)||dist(first,target)>1e-6)continue
    const portal=portalFor(first)
    if(!portal||!inBounds(portal.far)||taken(portal.far,body)||!safeSegment(body,portal.far))continue
    const next=nextSoundGoal(target,w.t+1000),finished=target.finishPortal===first&&first.finish===true
    if(!next&&!finished||!traversable(scene,w,body,portal.far))continue
    Object.assign(body,portal.far);followStock(w,body)
    if(next)body.remoteGoal=next;else{delete body.remoteGoal;if(target.seq!==undefined)body.remoteConsumed=Math.max(body.remoteConsumed??0,target.seq)}
    moved=true;continue
   }
   if(target.nextLevel!==undefined){
    if(active.has(cellId(target))||nearScreen(target)||!safeSegment(body,target))continue
    const landing=availableLanding(body,target)
    if(!landing)continue
    Object.assign(body,landing);followStock(w,body)
    const next=nextSoundGoal(target,w.t+1000)
    if(next)body.remoteGoal=next
    else{
     delete body.remoteGoal
     if(target.seq!==undefined)body.remoteConsumed=Math.max(body.remoteConsumed??0,target.seq)
    }
    moved=true;continue
   }
   if((body.level??0)!==0||(target.level??0)!==0||cellId(target)===cellId(body))continue
   for(const [sx,sy] of steps(body,target)){
    if(!sx&&!sy)continue
    const next={x:body.x+sx*CELL,y:body.y+sy*CELL,level:0}
    if(!inBounds(next)||taken(next,body)||active.has(cellId(next))||nearScreen(next)||!traversable(scene,w,body,next))continue
    body.x=next.x;body.y=next.y;followStock(w,body)
    if(body.sight?.search&&body.sight.search.until<=w.t)delete body.sight.search
    if(body.sight?.last&&body.sight.last.until+1200<w.t)delete body.sight.last
    moved=true;break
   }
  }
  // Keep the summary cell meaningful when all known members move together.
  if(moved&&!group.pending.length&&!activeMembers.length&&group.dormant.length){
   const first=group.dormant[0],cell=cellId(first)
   if((first.level??0)===0&&group.dormant.every(m=>(m.level??0)===0&&cellId(m)===cell)&&cell!==group.cell){
    group.cell=cell;changed=true
   }
  }
  if(moved){group.fatigue=Math.min(100,group.fatigue+2);changed=true}
  // Reuse this pre-existing slow group iteration to refresh actual close
  // dormant barrier candidates after a genuine portal/position change.
  for(const body of group.dormant)watchDormantDoor(w,population,group,body)
 }
 population.last=w.t
 if(population.signals?.length){population.signals=[];changed=true}
 if(changed)w.settlement.changes++
}

/** Give an activating member the group's last audible opening, not the source. */
function applyGroupStimulus(w:World,group:PopulationGroup,mob:Mob,pending=false){
 const goal=mob.remoteGoal??(pending||group.goal?.seq===undefined&&cellId(mob)===group.cell?group.goal:undefined)
 if(!goal||goal.until<=w.t||(goal.level??0)!==(mob.level??0)||
  mob.heard&&mob.heard.until>w.t&&mob.heard.seq>=(goal.seq??0))return
 if(pending&&!mob.remoteGoal)mob.remoteGoal={...goal}
 mob.heard={x:goal.x,y:goal.y,level:goal.level??0,until:Math.min(goal.until,w.t+160),
  seq:goal.seq??0,...(goal.gate?{gate:goal.gate}:{}),
  ...(goal.nextLevel===undefined?{}:{nextLevel:goal.nextLevel}),...(goal.steps?{steps:goal.steps}:goal.finishPortal?{finishPortal:goal.finishPortal}:{})}
}

/** Move bodies between live simulation and persistent groups. A failed placement
 * remains queued. No item or individual is copied during either transition. */
export function populationStep(w:World,inputs?:Map<string,Input>){
 const population=w.population,scene=sceneOf(w)
 if(!population||!scene)return
 rememberSignals(w,population)
 const connected=Object.entries(w.players).filter(([,p])=>p.online&&!p.vital.deceased)
 const observers=connected.map(([id,player])=>({player,radius:inputs?.get(id)?.viewRadius??512}))
 // A player can inspect and leave between two population updates. Revoke
 // entry proof on every game tick, not only when the group is selected.
 let invalidated=false
 if(observers.length){
  const index=enteredMembers(population)
  for(const member of index){
   if(!member.entry){index.delete(member);continue}
   if(observers.some(({player,radius})=>{
    if((player.level??0)!==(member.level??0))return false
    const d=dist(player,member)
    return d<=Math.max(18,radius)&&visible(w,player,member)
   })){
    delete member.entry;index.delete(member);invalidated=true
   }
  }
 }
 if(invalidated)w.settlement.changes++
 if(w.t%5)return
 if(population.relief?.some(r=>r.until<=(population.realMs??0))){
  population.relief=population.relief.filter(r=>r.until>(population.realMs??0))
  w.settlement.changes++
 }
 const players=connected.map(([,p])=>p)
 if(!players.length)return
 const nearScreen=(point:Position)=>observers.some(({player,radius})=>dist(player,point)<=radius+64)
 const nearSegment=(a:Position,b:Position)=>observers.some(({player,radius})=>distance2(player,a,b)<=(radius+64)**2)
 const {active}=interest(players,scene.map.header.bounds,false)
 advanceGroups(w,population,active,nearScreen,nearSegment)
 // The old movement pass does not observe door mutations mid-iteration.
 advanceDormantDoors(w,population,active,nearScreen,nearSegment)
 let changed=false
 const live:Mob[]=[]
 for(const mob of w.mobs){
  const group=mob.populationGroup&&population.groups[mob.populationGroup]
  const onScreen=group&&!active.has(cellId(mob))&&observers.some(({player,radius})=>
   dist(player,mob)<=radius+64&&visible(w,player,mob))
  if(group&&!active.has(cellId(mob))&&!onScreen&&!mob.grasp&&!mob.remains){
   cancelStair(mob)
   group.dormant.push(mob);watchDormantDoor(w,population,group,mob);changed=true
  }else live.push(mob)
 }
 if(changed)w.mobs=live
 let allowance=4
 const groups=rankPopulationGroups(Object.values(population.groups).filter(g=>
  (active.has(g.cell)&&g.pending.length)||Object.values(g.pendingMembers??{}).some(m=>active.has(cellId(m))||nearScreen(m))||
  g.dormant.some(m=>active.has(cellId(m))||nearScreen(m))),players)
 // Calculate only once per actual activation pass. Unknown/cabin/track
 // observers retain their whole original conservative screen radius. The
 // capability is captured from the current socket by the server, never
 // inferred from a client-provided movement or view-radius number.
 const activationObservers=groups.length?observers.map((observer,i)=>{
  const [id,p]=connected[i]
  return inputs?.get(id)?.nativeLivingView===true&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&Number.isSafeInteger(p.level)&&!p.track&&!p.vital.down&&!p.wake&&!inAnyVehicle(w,id)&&!ridingBicycle(w,id)?
   {player:p,radius:nativeFootActivationRadius}:observer
 }):observers
 const start=groups.length?(cursors.get(w)??0)%groups.length:0
 let examined=0
 for(let i=0;i<Math.min(groups.length,8);i++){
  const group=groups[(start+i)%groups.length]
  examined++
  if(!allowance)break
   const index=group.dormant.findIndex(m=>
    (active.has(cellId(m))||nearScreen(m))&&unseen(w,m,activationObservers,w.mobs))
   const dormant=index<0?undefined:group.dormant[index]
   if(dormant){
    releaseDormantDoor(w,population,dormant)
    applyGroupStimulus(w,group,dormant)
    group.dormant.splice(index,1);w.mobs.push(dormant)
   }else{
    if(!group.pending.length)continue
    let index=-1,entry:{point:Position,place:number|'resident'|'shopper'}|undefined,ownGoal:GroupGoal|undefined
    if(group.pendingMembers){
     if(active.has(group.cell))reservePending(w,group)
     for(const [i,slot] of group.pending.entries()){
      const member=group.pendingMembers[String(slot)]
      if(!member||!active.has(cellId(member))||underRelief(population,cellBounds(cellId(member))))continue
      const plan=planAt(scene,member),stamp=plan&&touchedStamp(w,plan)
      // A checked room may contain a participant only after an actual entry,
      // and only while no later interaction or observation invalidates it.
      if(stamp&&(!plan||member.entry?.plan!==plan.id||member.entry.stamp!==stamp))continue
      if(!unseen(w,member,activationObservers,w.mobs))continue
      index=i;entry={point:{x:member.x,y:member.y,level:member.level??0},place:member.place};ownGoal=member.goal;break
     }
    }else{
     if(!active.has(group.cell)||underRelief(population,cellBounds(group.cell)))continue
     index=0;entry=birth(w,group,group.pending[0],activationObservers,w.mobs)
    }
    if(!entry||index<0)continue
    const slot=group.pending[index]
    const mob:Mob={...entry.point,hp:100,cool:0,populationGroup:group.id,populationSlot:slot}
    populate(w,mob,entry.place)
    if(ownGoal)mob.remoteGoal={...ownGoal}
    applyGroupStimulus(w,group,mob,!group.pendingMembers)
    group.pending.splice(index,1)
    if(group.pendingMembers){
     const member=group.pendingMembers[String(slot)]
     if(member)entryIndexes.get(population)?.delete(member)
     delete group.pendingMembers[String(slot)]
    }
    w.mobs.push(mob)
   }
   allowance--;changed=true
 }
 if(groups.length)cursors.set(w,(start+examined)%groups.length)
 if(changed)w.settlement.changes++
}
export function populationDeath(w:World,m:Mob){
 const group=m.populationGroup&&w.population?.groups[m.populationGroup],slot=m.populationSlot
 if(!group||slot===undefined||group.dead.includes(slot))return
 group.dead.push(slot);w.settlement.changes++
 const population=w.population!,now=population.realMs??0
 const recent=(population.losses??[]).filter(loss=>now-loss.at<=30000)
 recent.push({x:m.x,y:m.y,level:m.level??0,at:now})
 population.losses=recent.slice(-64)
 const nearby=recent.filter(loss=>(loss.level??0)===(m.level??0)&&dist(loss,m)<=40)
 if(nearby.length<5||population.relief?.some(r=>r.until>now&&(r.level??0)===(m.level??0)&&dist(r,m)<=96))return
 const random=stream(w.store?.seed??w.region,'infected-relief',group.id,Math.floor(now))
 const relief=population.relief??=[]
 relief.push({x:m.x,y:m.y,level:m.level??0,until:now+180000+Math.floor(random()*180001)})
 if(relief.length>16)relief.shift()
 population.losses=recent.filter(loss=>!nearby.includes(loss))
}

/** Fail closed on duplicated group members or a missing carried stock. */
export function validatePopulation(w:World){
 const population=w.population
 if(!population)return
 const scene=sceneOf(w)
 if(population.version!==1||!population.groups||!w.store||!scene||
  !Number.isSafeInteger(population.last)||population.last<0||population.last>w.t)throw Error('Повреждён резерв населения')
 const validSteps=(value:SoundStep[]|undefined,first:Position & {gate?:string})=>{
  if(value===undefined)return true
  if(!Array.isArray(value)||value.length<2||value.length>16)return false
  let level=first.level??0
  return value.every((step,i)=>{
   if(!step||!Number.isFinite(step.x)||!Number.isFinite(step.y)||!Number.isSafeInteger(step.level)||
    step.level!==level||typeof step.gate!=='string'||!step.gate||step.gate.length>1000)return false
   if(i===0&&(step.gate!==first.gate||dist(step,first)>1e-6||step.nextLevel!==(first as {nextLevel?:number}).nextLevel))return false
   if(step.finish!==undefined&&(step.finish!==true||i!==value.length-1||step.nextLevel!==undefined||value.some(s=>s.nextLevel!==undefined)))return false
   if(step.nextLevel!==undefined){
    if(step.toward!==undefined||!Number.isSafeInteger(step.nextLevel)||Math.abs(step.nextLevel-level)!==1)return false
    level=step.nextLevel;return true
   }
   return !!step.toward&&Number.isFinite(step.toward.x)&&Number.isFinite(step.toward.y)&&
    Math.abs(Math.hypot(step.toward.x,step.toward.y)-1)<1e-6
  })
 }
 const validFinish=(goal:Position&{gate?:string,nextLevel?:number,steps?:SoundStep[],finishPortal?:SoundStep})=>{
  const step=goal.finishPortal
  return step===undefined||!!step&&goal.steps===undefined&&goal.nextLevel===undefined&&step.finish===true&&step.nextLevel===undefined&&
   Number.isFinite(step.x)&&Number.isFinite(step.y)&&Number.isSafeInteger(step.level)&&step.level===(goal.level??0)&&
   typeof step.gate==='string'&&step.gate.length>0&&step.gate.length<=1000&&step.gate===goal.gate&&dist(step,goal)<=1e-6&&
   !!step.toward&&Number.isFinite(step.toward.x)&&Number.isFinite(step.toward.y)&&Math.abs(Math.hypot(step.toward.x,step.toward.y)-1)<1e-6
 }
 const validArrival=(a:Arrival)=>!!a&&Number.isFinite(a.x)&&Number.isFinite(a.y)&&
  Number.isFinite(a.cost)&&a.cost>=0&&Number.isFinite(a.loss)&&a.loss>=0&&
  (a.level===undefined||Number.isSafeInteger(a.level))&&
  (a.nextLevel===undefined||Number.isSafeInteger(a.nextLevel)&&Math.abs(a.nextLevel-(a.level??0))===1&&typeof a.gate==='string')&&
  (a.gate===undefined||typeof a.gate==='string'&&a.gate.length<=1000)&&validSteps(a.steps,a)&&validFinish(a)
 if(population.lastSignal!==undefined&&(!Number.isSafeInteger(population.lastSignal)||population.lastSignal<0||population.lastSignal>w.eventSerial)||
  population.signals!==undefined&&(!Array.isArray(population.signals)||population.signals.length>32||population.signals.some(s=>
   !Number.isSafeInteger(s.seq)||s.seq<1||s.seq>(population.lastSignal??0)||!Number.isSafeInteger(s.t)||s.t<0||s.t>w.t||
   !Number.isFinite(s.x)||!Number.isFinite(s.y)||s.level!==undefined&&!Number.isSafeInteger(s.level)||
   !Number.isFinite(s.radius)||s.radius<32||
   s.arrivals!==undefined&&(!s.arrivals||typeof s.arrivals!=='object'||Array.isArray(s.arrivals)||
    Object.entries(s.arrivals).some(([id,h])=>!Object.hasOwn(population.groups,id)||!h||
     typeof h!=='object'||Array.isArray(h)||h.pending!==undefined&&!validArrival(h.pending)||
     h.members!==undefined&&(!h.members||typeof h.members!=='object'||Array.isArray(h.members)||
      Object.entries(h.members).some(([slot,a])=>!/^\d+$/.test(slot)||String(Number(slot))!==slot||
       !Number.isSafeInteger(Number(slot))||Number(slot)>=population.groups[id].budget||!validArrival(a))))))))
  throw Error('Повреждены сигналы населения')
 if(population.realMs!==undefined&&(!Number.isFinite(population.realMs)||population.realMs<0)||
  population.losses!==undefined&&(!Array.isArray(population.losses)||population.losses.length>64||population.losses.some(loss=>
   !Number.isFinite(loss.x)||!Number.isFinite(loss.y)||!Number.isFinite(loss.at)||loss.at<0||loss.at>(population.realMs??0)))||
  population.relief!==undefined&&(!Array.isArray(population.relief)||population.relief.length>16||population.relief.some(r=>
   !Number.isFinite(r.x)||!Number.isFinite(r.y)||!Number.isFinite(r.until)||r.until<0)))throw Error('Повреждено давление населения')
 const bounds=scene.map.header.bounds
 const validCell=(cell:string)=>{
  if(!/^\d+,\d+$/.test(cell))return false
  const [x,y]=cell.split(',').map(Number)
  return Number.isSafeInteger(x)&&Number.isSafeInteger(y)&&x*CELL>=bounds.left&&y*CELL>=bounds.bottom&&
   x*CELL<bounds.right&&y*CELL<bounds.top
 }
 const validGoal=(goal:GroupGoal)=>Number.isFinite(goal.x)&&Number.isFinite(goal.y)&&Number.isSafeInteger(goal.until)&&
  goal.until>=0&&validCell(cellId(goal))&&(goal.level===undefined||Number.isSafeInteger(goal.level))&&
  (goal.nextLevel===undefined||Number.isSafeInteger(goal.nextLevel)&&Math.abs(goal.nextLevel-(goal.level??0))===1&&typeof goal.gate==='string')&&
  (goal.seq===undefined||Number.isSafeInteger(goal.seq)&&goal.seq>=0&&goal.seq<=w.eventSerial)&&
  (goal.gate===undefined||typeof goal.gate==='string'&&goal.gate.length<=1000)&&validSteps(goal.steps,goal)&&validFinish(goal)
 const active=new Map<string,Mob[]>()
 for(const mob of w.mobs)if(mob.populationGroup){
  if(!population.groups[mob.populationGroup])throw Error('Потеряна группа заражённого')
  const list=active.get(mob.populationGroup)??[]
  list.push(mob);active.set(mob.populationGroup,list)
 }
 const ids=new Set<string>()
 for(const [id,g] of Object.entries(population.groups)){
  if(g.id!==id||!validCell(id)||!validCell(g.cell)||!Object.hasOwn(limits,g.kind)||
   !Number.isSafeInteger(g.budget)||g.budget<1||g.budget>30||!Array.isArray(g.pending)||
   !Array.isArray(g.dormant)||!Array.isArray(g.dead)||!Number.isFinite(g.heading)||
   !Number.isFinite(g.fatigue)||g.fatigue<0||g.fatigue>100)throw Error('Повреждена группа заражённых')
  if(g.goal&&!validGoal(g.goal))throw Error('Повреждён маршрут группы')
  if(g.pendingMembers!==undefined&&(!g.pendingMembers||typeof g.pendingMembers!=='object'||Array.isArray(g.pendingMembers)||
   Object.entries(g.pendingMembers).some(([slot,member])=>!/^\d+$/.test(slot)||String(Number(slot))!==slot||
    !g.pending.includes(Number(slot))||!member||!Number.isFinite(member.x)||!Number.isFinite(member.y)||
    !validCell(cellId(member))||member.x<bounds.left||member.x>=bounds.right||
    member.y<bounds.bottom||member.y>=bounds.top||!Number.isSafeInteger(member.level??0)||
    (member.level??0)!==0&&!planAt(scene,member)||
    ![2,3,4,'resident','shopper'].includes(member.place)||member.goal&&!validGoal(member.goal)||
    member.entry!==undefined&&(!member.entry||typeof member.entry.plan!=='string'||
     typeof member.entry.stamp!=='string'||member.entry.stamp.length>100000||
     planAt(scene,member)?.id!==member.entry.plan))))
   throw Error('Повреждены позиции резерва')
  const bodies=[...g.dormant,...(active.get(id)??[])]
  const slots=[...g.pending,...g.dead,...bodies.map(m=>m.populationSlot)]
  if(slots.length!==g.budget||new Set(slots).size!==g.budget||
   slots.some(n=>typeof n!=='number'||!Number.isSafeInteger(n)||n<0||n>=g.budget))throw Error('Повтор заражённого в группе')
  for(const mob of bodies){
   const root=mob.lootRoot?w.store.roots[mob.lootRoot]:undefined
   if(mob.populationGroup!==id||!mob.uid||ids.has(mob.uid)||!Number.isFinite(mob.hp)||mob.hp<=0||
    !Number.isFinite(mob.x+mob.y)||!root?.unavailable||root.kind!=='remains'||!root.where||
    root.where.x!==mob.x||root.where.y!==mob.y||(root.where.level??0)!==(mob.level??0)||
    mob.remoteGoal&&!validGoal(mob.remoteGoal)||mob.remoteConsumed!==undefined&&
     (!Number.isSafeInteger(mob.remoteConsumed)||mob.remoteConsumed<0||mob.remoteConsumed>w.eventSerial))throw Error('Потеряны вещи заражённого')
   ids.add(mob.uid)
  }
 }
}


