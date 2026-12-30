import type {Input,Mob,World} from '../sim.ts'
import {clear,dist,visible} from '../sim.ts'
import {followStock,populate} from './origin.ts'
import {floorOf} from '../interiors/layout.ts'
import {world as worldPoint} from '../interiors/geometry.ts'
import {cellId,CELL,interest,stream,type Bounds} from '../worldgen/spatial.ts'
import {planAt,sceneOf,traversable,type Plan,type Position} from '../worldgen/scene.ts'
import {loudness} from '../sound/propagation.ts'

export type Density='residential'|'commercial'|'transport'|'sparse'
export type PopulationGroup={
 id:string,cell:string,kind:Density,budget:number,pending:number[],dormant:Mob[],dead:number[],heading:number,fatigue:number,
 goal?:Position & {until:number}
}
type Signal=Position & {seq:number,t:number,radius:number}
type Loss=Position & {at:number}
type Relief=Position & {until:number}
export type Population={version:1,groups:Record<string,PopulationGroup>,last:number,signals?:Signal[],lastSignal?:number,
 realMs?:number,losses?:Loss[],relief?:Relief[]}
const cursors=new WeakMap<World,number>()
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
   if(budget)groups[id]={id,cell:id,kind,budget,pending:Array.from({length:budget},(_,i)=>i),dormant:[],dead:[],heading:0,fatigue:0}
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
function unseen(w:World,p:Position,observers:Observer[],mobs:Mob[]){
 if(!clear(w,p))return false
 if(mobs.some(m=>(m.level??0)===(p.level??0)&&dist(m,p)<.65))return false
 return observers.every(({player,radius})=>dist(player,p)>=18&&
  (dist(player,p)>radius||!visible(w,player,p)))
}
function originPlace(plan?:Plan):number|'resident'|'shopper'{
 const kinds=plan?.uses.map(u=>u.kind)??[]
 if(kinds.includes('police'))return 3
 if(kinds.some(k=>['hospital','clinic'].includes(k)))return 4
 if(kinds.some(k=>['car_repair','garage','industrial'].includes(k)))return 2
 return kinds.some(k=>commerce.has(k))?'shopper':'resident'
}
function birth(w:World,g:PopulationGroup,slot:number,observers:Observer[],mobs:Mob[]){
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
  if(unseen(w,point,observers,mobs))return {point,place:originPlace(plan)}
 }
}

/** Record each loud event once, including events between population ticks. */
function rememberSignals(w:World,population:Population){
 for(const cue of w.events){
  if(cue.seq<=(population.lastSignal??0))continue
  population.lastSignal=cue.seq
  const radius=loudness(cue)
  if(radius<32||!Number.isFinite(radius))continue
  const signals=population.signals??=[]
  signals.push({seq:cue.seq,t:cue.t,x:cue.x,y:cue.y,level:cue.level??0,radius})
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
function advanceGroups(w:World,population:Population,active:Set<string>,nearScreen:(point:Position)=>boolean){
 if(w.t-population.last<500)return
 const scene=sceneOf(w)!,bounds=scene.map.header.bounds
 const signals=(population.signals??[]).filter(s=>w.t-s.t<=500)
 const live=new Set(w.mobs.map(m=>m.populationGroup).filter((id):id is string=>!!id))
 let changed=false
 for(const group of Object.values(population.groups)){
  if(active.has(group.cell)||live.has(group.id))continue
  const box=cellBounds(group.cell)
  const signal=signals.filter(s=>(s.level??0)===0&&distanceToCell(s,box)<=s.radius)
   .sort((a,b)=>b.t-a.t||b.radius-a.radius||b.seq-a.seq)[0]
  if(signal){group.goal={x:signal.x,y:signal.y,level:0,until:w.t+1000};changed=true}
  const goal=group.goal
  if(!goal)continue
  if(goal.until<=w.t||cellId(goal)===group.cell){delete group.goal;changed=true;continue}
  const centre={x:box.left+CELL/2,y:box.bottom+CELL/2}
  group.heading=Math.atan2(goal.y-centre.y,goal.x-centre.x)
  if(!group.dormant.length&&!group.pending.length)continue
  // A group can contain individuals that previously walked into other cells.
  // Do not drag them together or move bodies on a different floor.
  if(group.dormant.some(m=>cellId(m)!==group.cell||(m.level??0)!==0||nearScreen(m)))continue
  const dx=goal.x-centre.x,dy=goal.y-centre.y
  const steps=Math.abs(dx)>=Math.abs(dy)?[[Math.sign(dx),0],[0,Math.sign(dy)]]:[[0,Math.sign(dy)],[Math.sign(dx),0]]
  for(const [sx,sy] of steps){
   if(!sx&&!sy)continue
   const next={x:centre.x+sx*CELL,y:centre.y+sy*CELL}
   if(next.x<bounds.left||next.x>=bounds.right||next.y<bounds.bottom||next.y>=bounds.top)continue
   if(group.dormant.length&&active.has(cellId(next)))continue
   // Find a genuine traversable segment across the two cells, rather than
   // moving an abstract group through a building or water mask.
   let route=false
   offsets:for(const ox of [-16,0,16])for(const oy of [-16,0,16]){
    const from={x:centre.x+ox,y:centre.y+oy,level:0},to={x:from.x+sx*CELL,y:from.y+sy*CELL,level:0}
    if(traversable(scene,w,from,to)){route=true;break offsets}
   }
   if(!route)continue
   if(group.dormant.some(m=>nearScreen({x:m.x+sx*CELL,y:m.y+sy*CELL,level:m.level??0})))continue
   if(group.dormant.some(m=>!traversable(scene,w,m,{x:m.x+sx*CELL,y:m.y+sy*CELL,level:m.level??0})))continue
   for(const body of group.dormant){
    body.x+=sx*CELL;body.y+=sy*CELL
    followStock(w,body)
    if(body.sight?.search&&body.sight.search.until<=w.t)delete body.sight.search
    if(body.sight?.last&&body.sight.last.until+1200<w.t)delete body.sight.last
   }
   group.cell=cellId(next);group.fatigue=Math.min(100,group.fatigue+2);changed=true
   break
  }
 }
 population.last=w.t
 if(population.signals?.length){population.signals=[];changed=true}
 if(changed)w.settlement.changes++
}

/** Move bodies between live simulation and persistent groups. A failed placement
 * remains queued. No item or individual is copied during either transition. */
export function populationStep(w:World,inputs?:Map<string,Input>){
 const population=w.population,scene=sceneOf(w)
 if(!population||!scene)return
 rememberSignals(w,population)
 if(w.t%5)return
 if(population.relief?.some(r=>r.until<=(population.realMs??0))){
  population.relief=population.relief.filter(r=>r.until>(population.realMs??0))
  w.settlement.changes++
 }
 const connected=Object.entries(w.players).filter(([,p])=>p.online&&!p.vital.deceased)
 const players=connected.map(([,p])=>p)
 if(!players.length)return
 const observers=connected.map(([id,player])=>({player,radius:inputs?.get(id)?.viewRadius??512}))
 const nearScreen=(point:Position)=>observers.some(({player,radius})=>dist(player,point)<=radius+64)
 const {active}=interest(players,scene.map.header.bounds)
 advanceGroups(w,population,active,nearScreen)
 let changed=false
 const live:Mob[]=[]
 for(const mob of w.mobs){
  const group=mob.populationGroup&&population.groups[mob.populationGroup]
  const onScreen=group&&!active.has(cellId(mob))&&observers.some(({player,radius})=>
   dist(player,mob)<=radius+64&&visible(w,player,mob))
  if(group&&!active.has(cellId(mob))&&!onScreen&&!mob.grasp&&!mob.remains){
   group.dormant.push(mob);changed=true
  }else live.push(mob)
 }
 if(changed)w.mobs=live
 let allowance=4
 const groups=Object.values(population.groups).filter(g=>
  (active.has(g.cell)&&g.pending.length)||g.dormant.some(m=>active.has(cellId(m))||nearScreen(m)))
  .sort((a,b)=>{
   const center=(g:PopulationGroup)=>{const box=cellBounds(g.cell);return {x:box.left+32,y:box.bottom+32}}
   const nearest=(g:PopulationGroup)=>Math.min(...players.map(p=>dist(p,center(g))))
   return nearest(a)-nearest(b)||a.id.localeCompare(b.id)
  })
 const start=groups.length?(cursors.get(w)??0)%groups.length:0
 let examined=0
 for(let i=0;i<Math.min(groups.length,8);i++){
  const group=groups[(start+i)%groups.length]
  examined++
  if(!allowance)break
   const index=group.dormant.findIndex(m=>
    (active.has(cellId(m))||nearScreen(m))&&unseen(w,m,observers,w.mobs))
   const dormant=index<0?undefined:group.dormant[index]
   if(dormant){
    group.dormant.splice(index,1);w.mobs.push(dormant)
   }else{
    if(!active.has(group.cell)||!group.pending.length)continue
    // Relief delays new arrivals; it never removes active pursuers or known bodies.
    if(underRelief(population,cellBounds(group.cell)))continue
    const slot=group.pending[0],entry=birth(w,group,slot,observers,w.mobs)
    if(!entry)continue
    const mob:Mob={...entry.point,hp:100,cool:0,populationGroup:group.id,populationSlot:slot}
    populate(w,mob,entry.place)
    group.pending.shift();w.mobs.push(mob)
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
 if(population.lastSignal!==undefined&&(!Number.isSafeInteger(population.lastSignal)||population.lastSignal<0||population.lastSignal>w.eventSerial)||
  population.signals!==undefined&&(!Array.isArray(population.signals)||population.signals.length>32||population.signals.some(s=>
   !Number.isSafeInteger(s.seq)||s.seq<1||s.seq>(population.lastSignal??0)||!Number.isSafeInteger(s.t)||s.t<0||s.t>w.t||
   !Number.isFinite(s.x)||!Number.isFinite(s.y)||!Number.isFinite(s.radius)||s.radius<32)))throw Error('Повреждены сигналы населения')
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
  if(g.goal&&(!Number.isFinite(g.goal.x)||!Number.isFinite(g.goal.y)||!Number.isSafeInteger(g.goal.until)||
   g.goal.until<0||!validCell(cellId(g.goal))))throw Error('Повреждён маршрут группы')
  const bodies=[...g.dormant,...(active.get(id)??[])]
  const slots=[...g.pending,...g.dead,...bodies.map(m=>m.populationSlot)]
  if(slots.length!==g.budget||new Set(slots).size!==g.budget||
   slots.some(n=>typeof n!=='number'||!Number.isSafeInteger(n)||n<0||n>=g.budget))throw Error('Повтор заражённого в группе')
  for(const mob of bodies){
   const root=mob.lootRoot?w.store.roots[mob.lootRoot]:undefined
   if(mob.populationGroup!==id||!mob.uid||ids.has(mob.uid)||!Number.isFinite(mob.hp)||mob.hp<=0||
    !Number.isFinite(mob.x+mob.y)||!root?.unavailable||root.kind!=='remains'||!root.where||
    root.where.x!==mob.x||root.where.y!==mob.y||(root.where.level??0)!==(mob.level??0))throw Error('Потеряны вещи заражённого')
   ids.add(mob.uid)
  }
 }
}
