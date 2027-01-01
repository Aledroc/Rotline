/** GDD §14: one actual optional survivor, independent of the campaign.
 * Follow the real leader's bounded accepted footsteps, not hidden objectives;
 * native capsule/door rules, persistent position, actual bed or real neighbor. */
import type {World} from '../sim.ts'
import {sceneOf,planAt,traversable,isOpen,setOpen,localWalls,pointOf,type Position,type Scene,type Plan} from '../worldgen/scene.ts'
import {distance,byId,around,clamp} from '../worldgen/spatial.ts'
import {distance2,offset} from '../worldgen/shape.ts'
import {floorOf,zoneAt} from '../interiors/layout.ts'
import {interiorPath} from '../interiors/navigation.ts'
import {eligibleBeds,bedroom,inspectBasePosition,exits} from '../inventory/base-claim.ts'
import {findBoardPlacementAt} from '../inventory/storage.ts'
import {world as project} from '../interiors/geometry.ts'
import {waterSupply} from '../survival/conditions.ts'
import {inAnyVehicle} from '../worldgen/van-seats.ts'
import {residentAt} from './resident.ts'
import {isBedBase} from '../inventory/bedding-shape.ts'
import {movementHz} from '../worldgen/locomotion.ts'
import {activateHistory} from '../interiors/supplies.ts'
import {emit} from '../sound/events.ts'

export const fourthBedKey='community/fourth-bed',fourthBedName='Искра',rescueSpeed=1.65,relationReward=6
export type RescuePhase='waiting'|'escorting'|'to-bed'|'settled'|'neighbor'
type Motion={yaw:number,step:number,pace:number,crouch:number}
type BedTarget={board:string,plan:string,bed:string,stand:Position,path:Position[],next:number}
export type Rescue=Position&{level:0,origin:string,rev:number,created:number,found?:number,phase:RescuePhase,motion:Motion,leader?:string,trail:Position[],target?:BedTarget,blockedSince?:number,helpAt?:number,retryAt:number,accepted?:number,completed?:number,rewarded?:true}
export type RescuePublic=Position&{level:0,rev:number,phase:RescuePhase,motion:Motion,waiting:boolean,found:boolean,ownEscort:boolean,bedWhy?:string,neighbor?:boolean,canPause:boolean,bed?:string}
export const rescueAt=(w:World)=>w.campaign.fourthBed
export function rescuePublic(w:World,id:string,r:Rescue):RescuePublic{const ownEscort=r.phase==='escorting'&&r.leader===id,near=ownEscort&&nearFourthBed(w,id);return {x:r.x,y:r.y,level:0,rev:r.rev,phase:r.phase,motion:r.motion,waiting:r.blockedSince!==undefined,found:r.found!==undefined,ownEscort,canPause:ownEscort||r.phase==='to-bed'&&w.store?.baseClaims?.[r.target!.board]?.owner===id,...(near?{bedWhy:bedReason(w,id,r),neighbor:neighborChoice(w,id,r)}:{}),...(r.target?{bed:r.target.bed}:{})}}
const onGround=(q:Position)=>!q.level&&!q.track
const position=(q:Position):Position=>({x:q.x,y:q.y,level:0})
const live=(w:World,id:string)=>{const p=w.players[id];return p?.online&&p.hp>0&&!p.vital.down&&!p.vital.deceased&&!inAnyVehicle(w,id)?p:undefined}
function change(r:Rescue,phase:RescuePhase){r.phase=phase;r.rev++;delete r.blockedSince;delete r.helpAt;r.retryAt=0;r.motion.pace=0}
function stop(r:Rescue){delete r.leader;r.trail=[];change(r,'waiting')}
const text=(v:unknown)=>typeof v==='string'&&v.length>0&&v.length<260
const finitePoint=(v:Position)=>!!v&&Number.isFinite(v.x)&&Number.isFinite(v.y)&&onGround(v)
function durable(r:Rescue,s:Scene){
 return finitePoint(r)&&r.level===0&&text(r.origin)&&s.plans.has(r.origin)&&Number.isSafeInteger(r.rev)&&r.rev>=1&&Number.isSafeInteger(r.created)&&r.created>=0&&
  ['waiting','escorting','to-bed','settled','neighbor'].includes(r.phase)&&r.motion&&[r.motion.yaw,r.motion.step,r.motion.pace,r.motion.crouch].every(Number.isFinite)&&Array.isArray(r.trail)&&r.trail.length<=28&&r.trail.every(finitePoint)&&
  (!r.target||text(r.target.board)&&text(r.target.plan)&&text(r.target.bed)&&finitePoint(r.target.stand)&&Array.isArray(r.target.path)&&r.target.path.length>=2&&r.target.path.length<=128&&r.target.path.every(finitePoint)&&Number.isSafeInteger(r.target.next)&&r.target.next>=1&&r.target.next<=r.target.path.length)&&
  (r.phase==='settled'||r.phase==='to-bed'?!!r.target:!r.target)&&(!r.rewarded||r.phase==='neighbor')
}
/** Same exact existing base/board checks before offering this story. This
 * read-only geometric preflight uses position arguments, never a fake player
 * or temporary world mutation. Only a bounded nearby set is considered. */
export function rescueCandidateClaim(w:World,s:Scene,plan:Plan){const f=floorOf(s,plan);if(!f||f.legacyFallback)return
 const beds=eligibleBeds(w,s,f,plan);if(beds.length<2||beds.filter(b=>exits(w,s,f,plan,b.stand).length).length<2)return
 const samples=[...f.goals.map(g=>project(f.frame,g.local,f.level)),...f.fixtures.filter(v=>v.kind!=='cot').map(v=>v.stand)]
 if(plan.access)samples.unshift(position(plan.access))
 // Actual solid wall faces provide better candidate mounting approaches
 // than an arbitrary dense grid. All go through the existing validator.
 for(const e of [...f.walls,...(f.facade??plan.walls)])if(['inside','wall'].includes(e.kind)&&distance(e.a,e.b)>=1.3){const dx=e.b.x-e.a.x,dy=e.b.y-e.a.y,l=Math.hypot(dx,dy),mid=pointOf(e);for(const n of [-1,1])samples.push({x:mid.x-dy/l*.84*n,y:mid.y+dx/l*.84*n,level:0})}
 for(let y=f.outline.bounds.bottom+.75;y<f.outline.bounds.top-.5;y+=.75)for(let x=f.outline.bounds.left+.75;x<f.outline.bounds.right-.5;x+=.75){if(samples.length>=160)break;samples.push(project(f.frame,{x,y},0))}
 for(const q of samples.slice(0,160)){if(planAt(s,q)?.id!==plan.id||!traversable(s,w,q,q,'walk')||!findBoardPlacementAt(w,q)?.wall)continue;const fit=inspectBasePosition(w,s,plan,q);if(!('error' in fit)&&fit.beds>=2)return {at:q,fit}}
}
/** Deterministic once, only actual imported map districts; never generate a
 * replacement NPC or relocate an existing save. A previous escort pauses on
 * restart, awaiting another real conversation. */
export function prepareFourthBed(w:World){
 const s=sceneOf(w);if(!s||!w.geo?.interiors||s.map.header.kind!=='osm'||s.map.header.terrain==='training')return
 const old=rescueAt(w)
 if(old){if(!durable(old,s))throw Error('Повреждена история «Четвёртая кровать»');old.motion.pace=0;if(old.phase==='escorting')stop(old);return}
 const start=w.sites[0].outside??w.sites[0],protectedBuildings=new Set([...w.sites.flatMap(v=>v.plan?[s.plans.get(v.plan)?.building]:[]),...s.map.spawn.map(v=>planAt(s,v)?.building)])
 const candidates=s.map.plans.filter(p=>p.level===0&&['house','detached','terrace','residential','apartments'].includes(p.kind)&&p.area>=85&&p.area<=500&&!protectedBuildings.has(p.building)).sort((a,b)=>distance(a.anchor,start)-distance(b.anchor,start)||byId(a,b))
 for(const plan of candidates.slice(0,48)){const candidate=rescueCandidateClaim(w,s,plan);if(!candidate)continue
  const exit=candidate.fit.ways[0],horizontal={x:exit.outside.x-exit.inside.x,y:exit.outside.y-exit.inside.y},length=Math.hypot(horizontal.x,horizontal.y)||1
  const far={x:exit.outside.x+horizontal.x/length*.65,y:exit.outside.y+horizontal.y/length*.65,level:0},q=(!planAt(s,far)&&traversable(s,w,far,exit.outside,'walk'))?far:position(exit.outside)
  if(distance(start,q)<4||planAt(s,q)||!traversable(s,w,q,q,'walk')||w.mobs.some(z=>z.hp>0&&distance(z,q)<8))continue
  w.campaign.fourthBed={...q,level:0,origin:plan.id,rev:1,created:w.t,phase:'waiting',motion:{yaw:Math.atan2(plan.anchor.y-q.y,plan.anchor.x-q.x),step:0,pace:0,crouch:0},trail:[],retryAt:0};return
 }
}
export function nearFourthBed(w:World,id:string){const r=rescueAt(w)??w.fourthBed,p=live(w,id),s=sceneOf(w);return !!r&&!!p&&!!s&&onGround(p)&&distance(p,r)<=1.4&&traversable(s,w,p,r,'hand')}
export function rescueActivity(r:Rescue|RescuePublic){return r.phase==='neighbor'?'у соседей':r.phase==='settled'?'дежурный убежища':r.phase==='to-bed'?(('waiting' in r?r.waiting:r.blockedSince!==undefined)?'ждёт у преграды':'идёт к койке'):r.phase==='escorting'?('waiting' in r?r.waiting:r.blockedSince!==undefined)?'ждёт помощи':'сопровождение':'ищет ночлег'}
export function rescueBedReserved(w:World,bed:string){const r=rescueAt(w);return !!r?.target&&r.target.bed===bed&&(r.phase==='to-bed'||r.phase==='settled')||w.fourthBed?.bed===bed&&(w.fourthBed.phase==='to-bed'||w.fourthBed.phase==='settled')}
function targetBed(w:World,r:Rescue){const s=sceneOf(w),t=r.target,claim=t&&w.store?.baseClaims?.[t.board],p=t&&s?.plans.get(t.plan),f=p&&s?floorOf(s,p):undefined
 if(!s||!t||!claim||claim.plan!==t.plan||!p||!f)return
 if(t.bed===claim.bed)return
 const fixture=f.fixtures.find(v=>v.id===t.bed&&v.kind==='cot'&&!w.geo?.changes[v.id]?.broken&&bedroom(f,w,v.room));if(fixture&&distance(fixture.stand,t.stand)<.05)return true
 const root=w.store!.roots[t.bed],v=root&&w.store!.items[root.contents[0]];return !!root&&root.bedYaw!==undefined&&!!root.where&&onGround(root.where)&&planAt(s,root.where)?.id===p.id&&!!v&&v.durability>0&&isBedBase(v.definitionId)&&bedroom(f,w,zoneAt(f,root.where).id)&&distance(root.where,t.stand)<.05
}
function notify(w:World,id:string,msg:string){const p=w.players[id];if(p)p.notice={text:msg,until:w.t+8*movementHz}}
export function fourthBedSpeech(w:World,id:string){const r=rescueAt(w);if(!r||!nearFourthBed(w,id))return ''
 if(r.found===undefined){r.found=w.t;r.rev++}
 if(r.phase==='neighbor')return 'Искра: Лев принял меня. Теперь здесь есть человек, которому можно доверять.'
 if(r.phase==='settled'&&r.target){const c=w.store!.baseClaims?.[r.target.board],s=sceneOf(w),plan=c&&s?.plans.get(c.plan),f=plan&&s?floorOf(s,plan):undefined,edge=f&&(f.facade??plan!.walls).find(e=>e.id===c!.exit);if(!c||!plan||!edge)return 'Искра: Убежище больше не закреплено.';const outside=edge.normal?{...offset(pointOf(edge),edge.normal,-.8),level:0}:undefined;const water=waterSupply(w,{home:{...plan.anchor,plan:plan.id,level:0,outside},owner:c.owner});return 'Искра: Принял дежурство. Выход '+(w.geo?.changes[edge.id]?.broken?'повреждён':isOpen(w,edge,s)?'открыт':'закрыт')+' · местный запас питьевой воды '+(water.ml/1000).toFixed(2)+' л.'}
 if(r.phase==='to-bed')return r.blockedSince!==undefined?'Искра: Проход к койке закрыт. Помогите открыть дверь.':'Искра: Койка закреплена. Иду туда по доступному проходу.'
 if(r.phase==='escorting')return r.leader===id?'Искра: Иду за вами. Не отрывайтесь дальше трёх метров. Можно привести к свободной койке или к Льву в мастерскую.':'Искра: Сейчас меня сопровождает другой человек.'
 return 'Искра: Ночлега нет. Нужна свободная койка в убежище или знакомство со Львом в мастерской. Пойдём пешком?'
}
export function followFourthBed(w:World,id:string,rev:number){const r=rescueAt(w);if(!r||r.rev!==rev||r.phase!=='waiting'||r.found===undefined||!nearFourthBed(w,id))return 'Недоступно · сначала поговорите с Искрой'
 r.leader=id;r.trail=[position(w.players[id])];r.accepted??=w.t;change(r,'escorting');return ''
}
export function pauseFourthBed(w:World,id:string,rev:number){const r=rescueAt(w);if(!r||r.rev!==rev||!nearFourthBed(w,id)||!(r.phase==='escorting'&&r.leader===id||r.phase==='to-bed'&&w.store?.baseClaims?.[r.target!.board]?.owner===id))return 'Недоступно'
 delete r.target;stop(r);return ''
}
function bedReason(w:World,id:string,r:Rescue){const s=sceneOf(w),p=live(w,id),claim=Object.values(w.store?.baseClaims??{}).find(c=>c.role==='main'&&c.owner===id);if(!s||!p||!claim)return 'Нужна ваша зарегистрированная главная база';if(planAt(s,p)?.id!==claim.plan||planAt(s,r)?.id!==claim.plan)return 'Приведите Искру внутрь своей базы';return ''}
function bedChoice(w:World,id:string,r:Rescue){const why=bedReason(w,id,r);if(why)return {why}
 const s=sceneOf(w)!,claim=Object.values(w.store!.baseClaims!).find(c=>c.role==='main'&&c.owner===id)!,plan=s.plans.get(claim.plan)!,f=floorOf(s,plan);if(!f)return {why:'План убежища недоступен'}
 const beds=eligibleBeds(w,s,f,plan).filter(b=>b.id!==claim.bed&&(!w.store!.roots[b.id]||w.store!.items[w.store!.roots[b.id].contents[0]]?.durability>0)&&!Object.values(w.players).some(a=>a.online&&a.wake>0&&distance(a,b.stand)<1.4)).sort((a,b)=>distance(r,a.stand)-distance(r,b.stand)||a.id.localeCompare(b.id))
 for(const b of beds){const path=interiorPath(f,r,b.stand);if(path&&path.length>=2&&path.length<=128&&path.every((q,i)=>!i||traversable(s,w,path[i-1],q,'unlocked')))return {target:{board:claim.board,plan:plan.id,bed:b.id,stand:position(b.stand),path:path.map(position),next:1} satisfies BedTarget,why:''}}
 return {why:'Нужна другая свободная койка в закрываемой комнате и доступный проход'}
}
function neighborChoice(w:World,id:string,r:Rescue){const p=live(w,id),other=residentAt(w),s=sceneOf(w);return !!p&&!!other&&!!s&&distance(r,other)<=2.65&&distance(p,other)<=1.4&&traversable(s,w,r,other,'hand')&&traversable(s,w,p,other,'hand')}
export function rescueOptions(w:World,id:string){const r=rescueAt(w);if(!r||r.phase!=='escorting'||r.leader!==id||!nearFourthBed(w,id))return undefined;return {bedWhy:bedReason(w,id,r),neighbor:neighborChoice(w,id,r)}}
export function assignFourthBed(w:World,id:string,rev:number){const r=rescueAt(w),option=r&&rescueOptions(w,id);if(!r||r.rev!==rev||!option)return 'Недоступно'
 const bed=bedChoice(w,id,r);if(!bed.target)return bed.why
 r.target=bed.target;delete r.leader;r.trail=[];change(r,'to-bed');return ''
}
export function introduceFourthBed(w:World,id:string,rev:number){const r=rescueAt(w),option=r&&rescueOptions(w,id);if(!r||r.rev!==rev||!option?.neighbor||r.rewarded||!w.store?.market)return 'Приведите Искру к настоящему Льву'
 const m=w.store.market;m.relation=clamp(m.relation+relationReward,-100,100);w.store.rev++;r.rewarded=true;r.completed=w.t;delete r.leader;r.trail=[];change(r,'neighbor');return ''
}
function blocked(w:World,r:Rescue,why:string){r.motion.pace=0;r.blockedSince??=w.t
 const helper=r.leader??(r.target?w.store?.baseClaims?.[r.target.board]?.owner:undefined)
 if(w.t-r.blockedSince>=5*movementHz&&helper&&(r.helpAt===undefined||w.t-r.helpAt>=5*movementHz)){r.helpAt=w.t;notify(w,helper,'Искра: '+why+' · вернитесь, помогите пройти')}
}
function advanceTo(w:World,s:Scene,r:Rescue,end:Position){
 const d=distance(r,end);if(d<.015)return true
 if(w.t<r.retryAt){r.motion.pace=0;return false}
 const n=Math.min(d,rescueSpeed/movementHz),yaw=Math.atan2(end.y-r.y,end.x-r.x),next={x:r.x+n*Math.cos(yaw),y:r.y+n*Math.sin(yaw),level:0}
 if(!traversable(s,w,r,next,'walk')){
  const gate=localWalls(w,r,1.05).find(e=>e.kind==='door'&&!isOpen(w,e,s)&&(!e.key||w.geo?.changes[e.id]?.unlocked)&&distance2(r,e.a,e.b)<.85**2&&traversable(s,w,r,next,'walk',e.id))
  if(gate){setOpen(w,gate,true);if(!gate.interior)activateHistory(w,gate.owner);emit(w,{...position(pointOf(gate)),type:'door',t:w.t});r.retryAt=w.t+8;r.motion.pace=0}
  else{blocked(w,r,'Проход закрыт');r.retryAt=w.t+20}
  return false
 }
 Object.assign(r,next);r.motion.yaw=yaw;r.motion.step=(r.motion.step+n/.92)%1;r.motion.pace=n*movementHz;delete r.blockedSince;delete r.helpAt
 return d<=n+1e-8
}
export function advanceFourthBed(w:World){const r=rescueAt(w),s=sceneOf(w);if(!r||!s)return
 if(r.phase==='settled'||r.phase==='to-bed'){
  // Recheck local factual bed/board only once each second, not every AI tick.
  if(w.t%20===0&&!targetBed(w,r)){delete r.target;stop(r);return}
  if(r.phase==='settled')return
  const t=r.target!,point=t.path[t.next];if(!point){r.completed=w.t;change(r,'settled');return}
  if(advanceTo(w,s,r,point)&&++t.next>=t.path.length){r.completed=w.t;change(r,'settled')}
  return
 }
 if(r.phase!=='escorting')return
 const p=r.leader&&live(w,r.leader);if(!p){if(r.leader&&w.players[r.leader]?.online)notify(w,r.leader,'Искра: Я останусь здесь · продолжим пешком');stop(r);return}
 if(!onGround(p)){blocked(w,r,'Я не могу идти по другому этажу или в машине');return}
 const d=distance(p,r);if(d>4.5){blocked(w,r,'Вы слишком далеко');return}
 const last=r.trail.at(-1),q=position(p)
 if((!last||distance(last,q)>=.45)&&(!last||traversable(s,w,last,q,'unlocked'))){if(r.trail.length<28)r.trail.push(q)}
 while(r.trail.length&&distance(r,r.trail[0])<.13)r.trail.shift()
 if(d<=1.55){r.motion.pace=0;delete r.blockedSince;delete r.helpAt;return}
 if(traversable(s,w,r,q,'walk')){r.trail=[q];advanceTo(w,s,r,q);return}
 // Follow the earliest accepted player footprint. Shortcut only if an exact
 // native route is already traversable; never invent hidden destination.
 let end=r.trail[0];for(let i=Math.min(3,r.trail.length-1);i>0;i--)if(traversable(s,w,r,r.trail[i],'walk')){r.trail.splice(0,i);end=r.trail[0];break}
 if(!end){if(traversable(s,w,r,q,'walk'))end=q;else{blocked(w,r,'Проход закрыт');return}}
 if(advanceTo(w,s,r,end)&&end===r.trail[0])r.trail.shift()
}
