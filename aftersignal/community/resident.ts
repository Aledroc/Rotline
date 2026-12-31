/** The workshop resident is a real, saved actor with a small daily timetable.
 * Static interior routes are built once when a scene opens, never from a tick.
 * No generated supplies, mission completion, unsafe door unlocking or combat AI. */
import type {World} from '../sim.ts'
import {distance} from '../worldgen/spatial.ts'
import {sceneOf,planAt,traversable,isOpen,setOpen,pointOf,type Position,type Scene} from '../worldgen/scene.ts'
import {interiorPath,pass} from '../interiors/navigation.ts'
import {floorOf,zoneAt} from '../interiors/layout.ts'
import {local} from '../interiors/geometry.ts'
import type {Fixture,Interior} from '../interiors/model.ts'
import {distance2} from '../worldgen/shape.ts'
import {movementHz} from '../worldgen/locomotion.ts'

export const residentKey='community/workshop/lev',residentName='Лев'
export const residentSpeed=1.35
export const routineKeys=['parts','work','office'] as const
export type Routine=typeof routineKeys[number]
export type ResidentPhase='working'|'walking'|'opening'|'blocked'|'idle'
type Leg={from:Routine,to:Routine,next:number}
type Motion={yaw:number,step:number,pace:number,crouch:number}
export type Resident=Position&{
 level:number,home:string,station:Routine,leg?:Leg,phase:ResidentPhase,motion:Motion,
 retryAt:number,talkUntil:number,firstTalkAt?:number,unavailable?:true
}
type Station={kind:Routine,fixture:Fixture,point:Position,yaw:number}
type RouteSet={floor:Interior,stations:Record<Routine,Station>,paths:Map<string,Position[]>}
const routeKey=(a:Routine,b:Routine)=>a+'/'+b
const layouts=new WeakMap<Scene,RouteSet|null>()
const runtime=new WeakMap<World,RouteSet>()
export function routineAt(t:number):Routine{
 const minute=((1100+Math.floor(t/50))%1440+1440)%1440
 return minute>=8*60&&minute<17*60?'work':minute>=6*60&&minute<21*60?'parts':'office'
}
const stage:Record<Routine,string>={parts:'сверяет запасы',work:'у верстака',office:'дежурство'}
const names:Record<Routine,string>={parts:'складу',work:'ремонтному посту',office:'столу'}
export const residentActivity=(r:Resident)=>r.phase==='working'?stage[r.station]:
 r.phase==='walking'?'идёт по мастерской':r.phase==='opening'?'открывает дверь':
 r.phase==='blocked'?'проход закрыт':'ожидает'
export const residentWork=(r:Resident,t:number)=>r.phase==='working'&&r.talkUntil<=t?r.station:undefined

/** Stand at the actual fixture's working face. Prefer a lateral offset so
 * players can still use the same prop. Static selection does not depend on
 * broken/door patches: reconstructing the same saved route is deterministic. */
function station(f:Interior,kind:Routine,types:Fixture['kind'][]):Station|undefined{
 for(const type of types)for(const v of f.fixtures){
  if(v.kind!==type||v.binding||v.key||v.link)continue
  for(const n of [.55,-.55,0]){
   const point={x:v.stand.x-v.front.y*n,y:v.stand.y+v.front.x*n,level:f.level}
   const q=local(f.frame,point)
   if(zoneAt(f,point).id!==v.room||!pass(f,q,q)||!pass(f,local(f.frame,v.stand),q)||distance(point,v.face)>1.4)continue
   return {kind,fixture:v,point,yaw:Math.atan2(v.centre.y-point.y,v.centre.x-point.x)}
  }
 }
}
function layout(w:World,scene:Scene){
 const old=layouts.get(scene)
 if(old!==undefined)return old
 const plan=scene.plans.get(w.sites[2]?.plan??'')
 const f=plan?.level===0?floorOf(scene,plan):undefined
 let result:RouteSet|null=null
 if(f){
  const parts=station(f,'parts',['parts','shelf','basket'])
  const work=station(f,'work',['workbench','maintenance'])
  const office=station(f,'office',['desk','log','chair'])
  if(parts&&work&&office){
   const stations={parts,work,office},paths=new Map<string,Position[]>()
   // Only three undirected routes, reverse their exact waypoints. The native
   // validated interior path never leaves the building, even at open doors.
   for(let i=0;i<routineKeys.length;i++)for(let j=i+1;j<routineKeys.length;j++){
    const a=routineKeys[i],b=routineKeys[j],p=interiorPath(f,stations[a].point,stations[b].point)
    if(p&&p.length>=2&&distance(stations[a].point,stations[b].point)>.6){
     paths.set(routeKey(a,b),p);paths.set(routeKey(b,a),p.slice().reverse())
    }
   }
   if(paths.size===6)result={floor:f,stations,paths}
  }
 }
 layouts.set(scene,result)
 return result
}
function usable(w:World,s:Station){return !w.geo?.changes[s.fixture.id]?.broken}
function pick(w:World,l:RouteSet,t:number,prefer:Routine=routineAt(t)){
 return usable(w,l.stations[prefer])?prefer:routineKeys.find(k=>usable(w,l.stations[k]))
}
function actualPosition(p:Position){return {x:p.x,y:p.y,level:p.level??0}}
function legMatches(r:Resident,l:RouteSet){
 if(!r.leg)return distance(r,l.stations[r.station].point)<.015
 const path=l.paths.get(routeKey(r.leg.from,r.leg.to)),n=r.leg.next
 return !!path&&Number.isInteger(n)&&n>=1&&n<path.length&&distance2(r,path[n-1],path[n])<.015**2
}
/** Called at district creation/restore (before clients tick), not in frame or
 * sim loops. Paths and cast data are derived; only the station, waypoint index,
 * position, yaw/stride and pauses are saved and sent. Older saves opt in once. */
export function prepareResident(w:World){
 if(!w.geo?.interiors)return
 const scene=sceneOf(w)
 if(!scene)return
 const l=layout(w,scene),r=w.campaign.resident
 if(!l){if(r)r.unavailable=true;return}
 if(r){
  if(!r.motion||r.home!==l.floor.id||!routineKeys.includes(r.station)||r.level!==l.floor.level||
    !Number.isFinite(r.x)||!Number.isFinite(r.y)||planAt(scene,r)?.id!==l.floor.id||!legMatches(r,l)){
   // A bad/changed map is not permission to teleport an existing person.
   // Keep saved record but do not simulate or render on an unknown route.
   r.phase='blocked';if(r.motion)r.motion.pace=0;r.unavailable=true
   return
  }
  r.unavailable=undefined
  r.motion.pace=0
  runtime.set(w,l)
  return
 }
 const kind=pick(w,l,w.t)
 if(!kind)return
 const s=l.stations[kind]
 if(!traversable(scene,w,s.point,s.point))return
 w.campaign.resident={...actualPosition(s.point),home:l.floor.id,station:kind,
  phase:'working',motion:{yaw:s.yaw,step:0,pace:0,crouch:0},retryAt:0,talkUntil:0}
 runtime.set(w,l)
}
export function residentStations(w:World){return runtime.get(w)?.stations}
export function residentAt(w:World){const r=w.campaign.resident;return r&&!r.unavailable?r:undefined}
function pause(r:Resident,phase:ResidentPhase,until:number){r.phase=phase;r.retryAt=until;r.motion.pace=0}
export function advanceResident(w:World){
 const r=residentAt(w),l=runtime.get(w)
 if(!r||!l)return
 const scene=sceneOf(w)!
 if(r.talkUntil>w.t){r.motion.pace=0;return}
 // No geometry/perception work while occupied at a real station. A closed
 // route retries every 4 s at most, but a scheduled return may reverse it.
 const desired=pick(w,l,w.t)
 if(!desired){pause(r,'idle',0);return}
 let leg=r.leg
 if(leg&&r.phase==='blocked'&&desired===leg.from&&desired!==leg.to){
  const old=l.paths.get(routeKey(leg.from,leg.to))!
  r.leg=leg={from:leg.to,to:leg.from,next:old.length-leg.next};r.retryAt=0
 }
 if(!leg){
  if(r.station===desired){r.phase='working';r.motion.pace=0;r.motion.yaw=l.stations[desired].yaw;return}
  r.leg=leg={from:r.station,to:desired,next:1};r.retryAt=0
 }
 if(w.t<r.retryAt)return
 const path=l.paths.get(routeKey(leg.from,leg.to))!,end=path[leg.next],d=distance(r,end)
 const n=Math.min(d,residentSpeed/movementHz),yaw=Math.atan2(end.y-r.y,end.x-r.x)
 const next={x:r.x+n*Math.cos(yaw),y:r.y+n*Math.sin(yaw),level:r.level}
 if(!traversable(scene,w,r,next,'walk')){
  // The blocked micro-step must become valid by ignoring exactly this one
  // nearby, unlocked interior door. Never bypass locks or exterior doors.
  const gate=l.floor.walls.find(e=>e.kind==='door'&&!isOpen(w,e,scene)&&
   (!e.key||w.geo!.changes[e.id]?.unlocked)&&distance2(r,e.a,e.b)<.85**2&&
   traversable(scene,w,r,next,'walk',e.id))
  if(gate){
   setOpen(w,gate,true);const q=pointOf(gate)
   r.motion.yaw=Math.atan2(q.y-r.y,q.x-r.x)
   pause(r,'opening',w.t+8)
  }else pause(r,'blocked',w.t+4*movementHz)
  return
 }
 // No axis fallback or overshoot: each step passes the same capsule test as
 // players. Endpoints are real validated fixture approaches.
 Object.assign(r,next);r.motion.yaw=yaw
 r.motion.step=(r.motion.step+n/.92)%1
 r.motion.pace=n*movementHz
 r.phase='walking'
 if(d<=n+1e-7){
  Object.assign(r,actualPosition(end))
  leg.next++
  if(leg.next>=path.length){
   r.station=leg.to;delete r.leg;r.motion.pace=0
   r.motion.yaw=l.stations[r.station].yaw
   r.phase=usable(w,l.stations[r.station])?'working':'idle'
  }
 }
}
export function nearResident(w:World,id:string){
 const p=w.players[id],r=residentAt(w),scene=sceneOf(w)
 return !!(scene&&r&&p?.online&&p.hp>0&&!p.track&&!p.vital.down&&
  distance(p,r)<=1.4&&traversable(scene,w,p,r,'hand'))
}
export function residentSpeech(w:World){
 const r=residentAt(w);if(!r)return ''
 let context=''
 if(r.phase==='blocked')context='Проход закрыт. Подожду, пока его освободят. '
 else if(r.phase==='opening')context='Пропущу вас, дверь уже открываю. '
 else if(r.phase==='walking'&&r.leg)context='Иду к '+names[r.leg.to]+'. '
 else if(r.phase==='working')context=r.station==='parts'?'Сверяю запчасти. ':r.station==='work'?'Проверяю рабочее место. ':'Записываю дежурство. '
 else context='Сейчас не могу продолжить работу. '
 const progress=w.campaign.won?'Первый груз доставлен.':
 w.sent?w.campaign.supplies>=3?'Вода, еда и бинты для рейса уже собраны.':
 'Для общего рейса пока сдано '+w.campaign.supplies+' из 3. Следующее: '+['вода','галеты','бинт'][w.campaign.supplies]+'.':
 w.fixed?'Фургон в порядке.':w.sites[2]?.empty?'Батарею уже забрали; её нужно установить в фургон.':
 'На складе деталей ещё может быть батарея для фургона.'
 return 'Лев: '+context+progress
}
export function talkResident(w:World,id:string){
 if(!nearResident(w,id))return ''
 const p=w.players[id],r=residentAt(w)!
 r.firstTalkAt??=w.t
 r.talkUntil=w.t+4*movementHz
 r.motion.pace=0;r.motion.yaw=Math.atan2(p.y-r.y,p.x-r.x)
 return residentSpeech(w)
}

