import {bicycleBlocksPath} from '../worldgen/bicycle-state.ts'
/** GDD §14: one actual optional survivor, independent of the campaign.
 * Follow the real leader's bounded accepted footsteps, not hidden objectives;
 * native capsule/door rules, persistent position, actual bed or real neighbor. */
import type {World} from '../sim.ts'
import {sceneOf,planAt,traversable,isOpen,setOpen,localWalls,pointOf,type Position,type Scene,type Plan} from '../worldgen/scene.ts'
import {distance,byId,around} from '../worldgen/spatial.ts'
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
import {calendarAt,scenarioCalendarStart} from '../worldgen/solar.ts'
import {definition,waterTypes} from '../inventory/catalog.ts'
import {freshness} from '../inventory/climate.ts'
import {inside,line} from '../inventory/ledger.ts'
import {personal,refresh} from '../inventory/actors.ts'
import {drain} from '../inventory/care.ts'
import type {Ledger,Root} from '../inventory/model.ts'
import {freeHands} from '../survival/model.ts'
import {baseBoardRoot} from '../inventory/base-claim-state.ts'
import {roadDoorCandidates,roadDoorPoint,rescueRearExitPoint} from '../worldgen/road-control.ts'
import {roadSeatTaken,roadSeatOccupant,roadHullContains,roadBounds,type RoadVehicle} from '../worldgen/road-vehicle-state.ts'
import {roadDoorBlocksMove,panelHitsHull} from '../worldgen/road-door-geometry.ts'
import {towFollower,towLeader} from '../worldgen/tow-state.ts'
import {liftedVehicle} from '../worldgen/wheel-hardware-state.ts'
import {usesGddVehicleClasses} from '../worldgen/road-prototypes.ts'

export const fourthBedKey='community/fourth-bed',fourthBedName='Искра',rescueSpeed=1.65
export type RescuePhase='waiting'|'escorting'|'to-bed'|'settled'|'riding'
export type RescueRide={vehicle:string,seat:number}
export type RescueTransportOffer={kind:'board'|'exit',subject:string,vehicle:string,seat:number,point:Position,reason?:string}
type Motion={yaw:number,step:number,pace:number,crouch:number}
type BedTarget={board:string,plan:string,bed:string,stand:Position,path:Position[],next:number}
// Bounded latest real gift memory, shared NPC personal trust (not
// settlement/market relation), never a renewable inventory source.
type WaterMemory={at:number,by:string,trust:number}
export const rescueWaterMl=500,rescueWaterTrust=2
export type RescueWaterOffer={subject:string,needMl:number,trust:number,tool?:string,reason?:string}
export type Rescue=Position&{level:0,origin:string,rev:number,created:number,found?:number,phase:RescuePhase,motion:Motion,leader?:string,trail:Position[],target?:BedTarget,blockedSince?:number,helpAt?:number,retryAt:number,accepted?:number,completed?:number,water?:WaterMemory,ride?:RescueRide}
export type RescuePublic=Position&{level:0,rev:number,phase:RescuePhase,motion:Motion,waiting:boolean,found:boolean,ownEscort:boolean,bedWhy?:string,neighbor?:boolean,neighborWhy?:string,canPause:boolean,bed?:string,water?:RescueWaterOffer,ride?:RescueRide,transport?:RescueTransportOffer}
export const rescueAt=(w:World)=>w.campaign.fourthBed
export function rescuePublic(w:World,id:string,r:Rescue):RescuePublic{const ownEscort=r.phase==='escorting'&&r.leader===id,near=ownEscort&&nearFourthBed(w,id),transport=rescueTransportOffer(w,id,r);return {x:r.x,y:r.y,level:0,rev:r.rev,phase:r.phase,motion:r.motion,waiting:r.blockedSince!==undefined,found:r.found!==undefined,ownEscort,canPause:ownEscort||r.phase==='to-bed'&&w.store?.baseClaims?.[r.target!.board]?.owner===id,...(near?{bedWhy:bedReason(w,id,r),neighbor:false,neighborWhy:neighborReason(w)}:{}),...(r.target?{bed:r.target.bed}:{}),...(r.phase==='settled'?{water:rescueWaterOffer(w,id,r)}:{}),...(r.phase==='riding'&&r.ride?{ride:r.ride,...(r.track?{track:r.track}:{})}:{}),...(transport?{transport}:{})}}
const onGround=(q:Position)=>!q.level&&!q.track
const position=(q:Position):Position=>({x:q.x,y:q.y,level:0})
const live=(w:World,id:string)=>{const p=w.players[id];return p?.online&&p.hp>0&&!p.vital.down&&!p.vital.deceased&&!inAnyVehicle(w,id)?p:undefined}
function change(r:Rescue,phase:RescuePhase){r.phase=phase;r.rev++;delete r.blockedSince;delete r.helpAt;r.retryAt=0;r.motion.pace=0}
function stop(r:Rescue){delete r.leader;r.trail=[];change(r,'waiting')}
const text=(v:unknown)=>typeof v==='string'&&v.length>0&&v.length<260
const finitePoint=(v:Position)=>!!v&&Number.isFinite(v.x)&&Number.isFinite(v.y)&&onGround(v)
function durable(r:Rescue,s:Scene){
 return (r.phase==='riding'?Number.isFinite(r.x)&&Number.isFinite(r.y):finitePoint(r))&&r.level===0&&text(r.origin)&&s.plans.has(r.origin)&&Number.isSafeInteger(r.rev)&&r.rev>=1&&Number.isSafeInteger(r.created)&&r.created>=0&&
  ['waiting','escorting','to-bed','settled','riding'].includes(r.phase)&&r.motion&&[r.motion.yaw,r.motion.step,r.motion.pace,r.motion.crouch].every(Number.isFinite)&&Array.isArray(r.trail)&&r.trail.length<=28&&r.trail.every(finitePoint)&&
  (!r.target||text(r.target.board)&&text(r.target.plan)&&text(r.target.bed)&&finitePoint(r.target.stand)&&Array.isArray(r.target.path)&&r.target.path.length>=2&&r.target.path.length<=128&&r.target.path.every(finitePoint)&&Number.isSafeInteger(r.target.next)&&r.target.next>=1&&r.target.next<=r.target.path.length)&&
  (r.phase==='settled'||r.phase==='to-bed'?!!r.target:!r.target)&&(r.phase==='riding'?!!r.ride:!r.ride)&&
  (r.water===undefined||!!r.water&&Number.isSafeInteger(r.water.at)&&r.water.at>=r.created&&text(r.water.by)&&Number.isSafeInteger(r.water.trust)&&r.water.trust>=0&&r.water.trust<=100)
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
 if(old){if(!durable(old,s)||old.water&&old.water.at>w.t)throw Error('Повреждена история «Четвёртая кровать»');old.motion.pace=0;if(old.phase==='escorting')stop(old);return}
 const start=w.sites[0].outside??w.sites[0],protectedBuildings=new Set([...w.sites.flatMap(v=>v.plan?[s.plans.get(v.plan)?.building]:[]),...s.map.spawn.map(v=>planAt(s,v)?.building)])
 const candidates=s.map.plans.filter(p=>p.level===0&&['house','detached','terrace','residential','apartments'].includes(p.kind)&&p.area>=85&&p.area<=500&&!protectedBuildings.has(p.building)).sort((a,b)=>distance(a.anchor,start)-distance(b.anchor,start)||byId(a,b))
 for(const plan of candidates.slice(0,48)){const candidate=rescueCandidateClaim(w,s,plan);if(!candidate)continue
  const exit=candidate.fit.ways[0],horizontal={x:exit.outside.x-exit.inside.x,y:exit.outside.y-exit.inside.y},length=Math.hypot(horizontal.x,horizontal.y)||1
  const far={x:exit.outside.x+horizontal.x/length*.65,y:exit.outside.y+horizontal.y/length*.65,level:0},q=(!planAt(s,far)&&traversable(s,w,far,exit.outside,'walk'))?far:position(exit.outside)
  if(distance(start,q)<4||planAt(s,q)||!traversable(s,w,q,q,'walk')||w.mobs.some(z=>z.hp>0&&distance(z,q)<8))continue
  w.campaign.fourthBed={...q,level:0,origin:plan.id,rev:1,created:w.t,phase:'waiting',motion:{yaw:Math.atan2(plan.anchor.y-q.y,plan.anchor.x-q.x),step:0,pace:0,crouch:0},trail:[],retryAt:0};return
 }
}
export function nearFourthBed(w:World,id:string){const r=rescueAt(w)??w.fourthBed,p=live(w,id),s=sceneOf(w);return !!r&&r.phase!=='riding'&&!!p&&!!s&&onGround(p)&&distance(p,r)<=1.4&&traversable(s,w,p,r,'hand')}
export function rescueActivity(r:Rescue|RescuePublic){return r.phase==='riding'?'едет в микроавтобусе':r.phase==='settled'?'дежурный убежища':r.phase==='to-bed'?(('waiting' in r?r.waiting:r.blockedSince!==undefined)?'ждёт у преграды':'идёт к койке'):r.phase==='escorting'?('waiting' in r?r.waiting:r.blockedSince!==undefined)?'ждёт помощи':'сопровождение':'ищет ночлег'}
export function rescueBedReserved(w:World,bed:string){const r=rescueAt(w);return !!r?.target&&r.target.bed===bed&&(r.phase==='to-bed'||r.phase==='settled')||w.fourthBed?.bed===bed&&(w.fourthBed.phase==='to-bed'||w.fourthBed.phase==='settled')}
function targetBed(w:World,r:Rescue){const s=sceneOf(w),t=r.target,claim=t&&w.store?.baseClaims?.[t.board],p=t&&s?.plans.get(t.plan),f=p&&s?floorOf(s,p):undefined
 if(!s||!t||!claim||claim.camp||claim.plan!==t.plan||!p||!f)return
 if(t.bed===claim.bed)return
 const fixture=f.fixtures.find(v=>v.id===t.bed&&v.kind==='cot'&&!w.geo?.changes[v.id]?.broken&&bedroom(f,w,v.room));if(fixture&&distance(fixture.stand,t.stand)<.05)return true
 const root=w.store!.roots[t.bed],v=root&&w.store!.items[root.contents[0]];return !!root&&root.bedYaw!==undefined&&!!root.where&&onGround(root.where)&&planAt(s,root.where)?.id===p.id&&!!v&&v.durability>0&&isBedBase(v.definitionId)&&bedroom(f,w,zoneAt(f,root.where).id)&&distance(root.where,t.stand)<.05
}
/** Use the actual saved area's local clock dayOffset, not a calendar
 * year number that wraps or the real computer clock. Legacy worlds use the
 * same existing game clock offset without asserting a real calendar date. */
export function rescueWaterDay(w:World,t=w.t){
 return calendarAt(t,w.geo?.calendarStart??scenarioCalendarStart).dayOffset
}
function needWater(w:World,r:Rescue){return !r.water||rescueWaterDay(w,r.water.at)<rescueWaterDay(w)}
function settledWaterHome(w:World,r:Rescue){
 const s=w.store,t=r.target,c=t&&s?.baseClaims?.[t.board],v=c&&s?.items[c.board],root=v&&s?.roots[v.parent],scene=sceneOf(w)
 return r.phase==='settled'&&!!s&&!!t&&!!c&&!c.camp&&c.role==='main'&&c.plan===t.plan&&!!v&&v.definitionId==='home_11'&&v.durability>0&&
  v.bound==='mounted-base-board'&&v.storage?.kind==='board'&&!!v.storage.wall&&!w.geo?.changes[v.storage.wall]?.broken&&
  !!root&&!root.unavailable&&!root.owner&&root.object===baseBoardRoot&&root.contents.length===1&&root.contents[0]===v.id&&!!root.where&&
  !!scene&&planAt(scene,root.where)?.id===c.plan&&!!targetBed(w,r)
}
type SourceCache={store:Ledger,roots:{root:Root,rev:number}[],ids:string[]}
const waterSources=new WeakMap<World['players'][string],SourceCache>()
const personalWaterRoots=['pocket','belt','body','hands','sling','overflow'] as const
function waterSource(w:World,id:string){
 const s=w.store,p=w.players[id];if(!s||!p)return
 const roots=personalWaterRoots.flatMap(kind=>{const root=personal(s,id,kind);return root?.owner===id&&!root.unavailable?[{root,rev:root.rev}]:[]})
 let cached=waterSources.get(p)
 if(!cached||cached.store!==s||cached.roots.length!==roots.length||cached.roots.some((v,i)=>v.root!==roots[i].root||v.rev!==roots[i].rev)){
  // Bounded personal containers already mounted on this actor only. No
  // scan of district roots or other profiles on a proximity frame.
  cached={store:s,roots,ids:roots.flatMap(({root})=>inside(s,root).filter(v=>definition(v.definitionId).liquidMl>0).map(v=>v.id))}
  waterSources.set(p,cached)
 }
 for(const key of cached.ids){
  const v=s.items[key];if(!v||v.count!==1||v.durability<=0||v.bound||v.ration||v.keyOwner||!v.fluid||!waterTypes.includes(v.fluid.type)||v.fluid.ml<rescueWaterMl||v.fluid.quality<80||freshness(v)==='spoiled')continue
  const path=line(s,v),root=path.at(-1) as Root
  if(root.owner===id&&!root.unavailable&&roots.some(o=>o.root===root)&&!path.some(n=>'sealed' in n&&n.sealed))return {v,root}
 }
}
/** Only the nearby recipient's own actual source is in the existing private
 * fourthBed suffix. Exact day + NPC + source + ancestor rev form the native
 * E action subject; no all-player inventory or raw memory in common state. */
function waterOffer(w:World,id:string,r:Rescue){
 if(r.phase!=='settled'||!nearFourthBed(w,id))return
 const p=w.players[id],trust=r.water?.trust??0,need=needWater(w,r),base=fourthBedKey+'/water/'+r.rev+'/'+rescueWaterDay(w),home=settledWaterHome(w,r),source=need&&home?waterSource(w,id):undefined
 const reason=!home?'Убежище или койка больше не доступны':!need?'Сегодня питьевая вода уже принята':!freeHands(p)?'Освободите руку':!text(p.profile.call)?'Позывной недоступен':!source?'Нужно 500 мл чистой питьевой воды в личной ёмкости':undefined
 const subject=base+(source?'/'+source.v.id+'/'+source.v.rev+'/'+source.root.id+'/'+source.root.rev:'/none')
 const tool=source?definition(source.v.definitionId).name+' · '+source.v.fluid!.ml+' мл · доверие '+trust+'/100':'Доверие Искры к группе '+trust+'/100'+(!need&&r.water?' · воду передал '+r.water.by:'')
 return {view:{subject,needMl:need?rescueWaterMl:0,trust,tool,...(reason?{reason}:{})} satisfies RescueWaterOffer,source}
}
export const rescueWaterOffer=(w:World,id:string,r:Rescue)=>waterOffer(w,id,r)?.view
export function giveRescueWater(w:World,id:string,subject:string){
 const r=rescueAt(w),offer=r&&waterOffer(w,id,r)
 if(!r||!offer||offer.view.subject!==subject)return 'Предложение изменилось · выберите снова'
 if(offer.view.reason||!offer.source)return offer.view.reason??'Нужна питьевая вода'
 const p=w.players[id],oldTrust=r.water?.trust??0,trust=Math.min(100,oldTrust+rescueWaterTrust)
 if(!drain(w.store!,offer.source.v,rescueWaterMl))return 'Предложение изменилось · выберите снова'
 r.water={at:w.t,by:p.profile.call,trust};r.rev++;refresh(w,id)
 return 'Искра: Спасибо за воду · 500 мл · доверие '+trust+'/100'+(trust>oldTrust?' (+'+(trust-oldTrust)+')':'')
}
function notify(w:World,id:string,msg:string){const p=w.players[id];if(p)p.notice={text:msg,until:w.t+8*movementHz}}
export function fourthBedSpeech(w:World,id:string){const r=rescueAt(w);if(!r||!nearFourthBed(w,id))return ''
 if(r.found===undefined){r.found=w.t;r.rev++}
 if(r.phase==='settled'&&r.target){if(!settledWaterHome(w,r))return 'Искра: Убежище или койка больше не доступны.';const c=w.store!.baseClaims?.[r.target.board],s=sceneOf(w),plan=c&&!c.camp?s?.plans.get(c.plan):undefined,f=plan&&s?floorOf(s,plan):undefined,edge=f&&(f.facade??plan!.walls).find(e=>e.id===c!.exit);if(!c||!plan||!edge)return 'Искра: Убежище больше не закреплено.';const outside=edge.normal?{...offset(pointOf(edge),edge.normal,-.8),level:0}:undefined;const water=waterSupply(w,{home:{...plan.anchor,plan:plan.id,level:0,outside},owner:c.owner});return 'Искра: Принял дежурство. Выход '+(w.geo?.changes[edge.id]?.broken?'повреждён':isOpen(w,edge,s)?'открыт':'закрыт')+' · местный запас питьевой воды '+(water.ml/1000).toFixed(2)+' л · '+(needWater(w,r)?'нужны 500 мл воды сегодня':'воду сегодня передал '+r.water!.by)+' · доверие '+(r.water?.trust??0)+'/100.'}
 if(r.phase==='to-bed')return r.blockedSince!==undefined?'Искра: Проход к койке закрыт. Помогите открыть дверь.':'Искра: Койка закреплена. Иду туда по доступному проходу.'
 if(r.phase==='escorting')return r.leader===id?'Искра: Иду за вами. Не отрывайтесь дальше трёх метров. Можно привести к свободной койке в убежище.':'Искра: Сейчас меня сопровождает другой человек.'
 return 'Искра: Ночлега нет. Нужна свободная койка в убежище. Пойдём пешком?'
}
export function followFourthBed(w:World,id:string,rev:number){const r=rescueAt(w);if(!r||r.rev!==rev||r.phase!=='waiting'||r.found===undefined||!nearFourthBed(w,id))return 'Недоступно · сначала поговорите с Искрой'
 r.leader=id;r.trail=[position(w.players[id])];r.accepted??=w.t;change(r,'escorting');return ''
}
export function pauseFourthBed(w:World,id:string,rev:number){const r=rescueAt(w);if(!r||r.rev!==rev||!nearFourthBed(w,id)||!(r.phase==='escorting'&&r.leader===id||r.phase==='to-bed'&&w.store?.baseClaims?.[r.target!.board]?.owner===id))return 'Недоступно'
 delete r.target;stop(r);return ''
}
function bedReason(w:World,id:string,r:Rescue){const s=sceneOf(w),p=live(w,id),claim=Object.values(w.store?.baseClaims??{}).find(c=>c.role==='main'&&c.owner===id);if(!s||!p||!claim)return 'Нужна ваша зарегистрированная главная база';if(claim.camp)return 'Нужна свободная койка в закрываемом доме, не палатка';if(planAt(s,p)?.id!==claim.plan||planAt(s,r)?.id!==claim.plan)return 'Приведите Искру внутрь своей базы';return ''}
function bedChoice(w:World,id:string,r:Rescue){const why=bedReason(w,id,r);if(why)return {why}
 const s=sceneOf(w)!,claim=Object.values(w.store!.baseClaims!).find(c=>c.role==='main'&&c.owner===id);if(!claim||claim.camp)return {why:'Нужна свободная койка в закрываемом доме'};const plan=s.plans.get(claim.plan)!,f=floorOf(s,plan);if(!f)return {why:'План убежища недоступен'}
 const beds=eligibleBeds(w,s,f,plan).filter(b=>b.id!==claim.bed&&(!w.store!.roots[b.id]||w.store!.items[w.store!.roots[b.id].contents[0]]?.durability>0)&&!Object.values(w.players).some(a=>a.online&&a.wake>0&&distance(a,b.stand)<1.4)).sort((a,b)=>distance(r,a.stand)-distance(r,b.stand)||a.id.localeCompare(b.id))
 for(const b of beds){const path=interiorPath(f,r,b.stand);if(path&&path.length>=2&&path.length<=128&&path.every((q,i)=>!i||traversable(s,w,path[i-1],q,'unlocked')))return {target:{board:claim.board,plan:plan.id,bed:b.id,stand:position(b.stand),path:path.map(position),next:1} satisfies BedTarget,why:''}}
 return {why:'Нужна другая свободная койка в закрываемой комнате и доступный проход'}
}
// Positive alternate delivery remains unverified; expose neither a fake
// recipient nor a working reward until its genuine physical route exists.
function neighborReason(w:World){return !residentAt(w)?'В этом районе пока нет доступного соседа':'Передача к соседям пока недоступна'}
export function rescueOptions(w:World,id:string){const r=rescueAt(w);if(!r||r.phase!=='escorting'||r.leader!==id||!nearFourthBed(w,id))return undefined;return {bedWhy:bedReason(w,id,r),neighbor:false,neighborWhy:neighborReason(w)}}
export function assignFourthBed(w:World,id:string,rev:number){const r=rescueAt(w),option=r&&rescueOptions(w,id);if(!r||r.rev!==rev||!option)return 'Недоступно'
 const bed=bedChoice(w,id,r);if(!bed.target)return bed.why
 r.target=bed.target;delete r.leader;r.trail=[];change(r,'to-bed');return ''
}
export function introduceFourthBed(w:World,id:string,rev:number){const r=rescueAt(w);return r&&r.rev===rev&&nearFourthBed(w,id)?neighborReason(w):'Недоступно'}
function blocked(w:World,r:Rescue,why:string){r.motion.pace=0;r.blockedSince??=w.t
 const helper=r.leader??(r.target?w.store?.baseClaims?.[r.target.board]?.owner:undefined)
 if(w.t-r.blockedSince>=5*movementHz&&helper&&(r.helpAt===undefined||w.t-r.helpAt>=5*movementHz)){r.helpAt=w.t;notify(w,helper,'Искра: '+why+' · вернитесь, помогите пройти')}
}
/** Existing real escort shortcuts must also miss the same actual parked
 * road hulls/door leaves as the native one-step walker. Without an intersected
 * body the previous geometry/path order is exact; no new search. */
export function rescueWalkClear(w:World,s:Scene,a:Position,b:Position,kind:'walk'|'unlocked'='walk'){
 if(!traversable(s,w,a,b,kind)||bicycleBlocksPath(w,a,b))return false
 return !(w.roadVehicles??[]).some(v=>roadDoorBlocksMove(v,a,b,.32)||panelHitsHull({a,b},v,roadBounds(v),.32)&&(!roadHullContains(v,a,.32)||distance(b,v)<=distance(a,v)))
}
function advanceTo(w:World,s:Scene,r:Rescue,end:Position){
 const d=distance(r,end);if(d<.015)return true
 if(w.t<r.retryAt){r.motion.pace=0;return false}
 const n=Math.min(d,rescueSpeed/movementHz),yaw=Math.atan2(end.y-r.y,end.x-r.x),next={x:r.x+n*Math.cos(yaw),y:r.y+n*Math.sin(yaw),level:0}
 // An escort on foot must reach the real outside door, not cut through a
 // parked road hull or its open native leaf. Same existing player guard.
 const vehicle=(w.roadVehicles??[]).some(v=>roadHullContains(v,next,.32)&&(!roadHullContains(v,r,.32)||distance(next,v)<=distance(r,v))||roadDoorBlocksMove(v,r,next,.32))
 if(vehicle){blocked(w,r,'Проход закрыт автомобилем');r.retryAt=w.t+20;return false}
 if(!traversable(s,w,r,next,'walk')){
  const gate=localWalls(w,r,1.05).find(e=>e.kind==='door'&&!isOpen(w,e,s)&&(!e.key||w.geo?.changes[e.id]?.unlocked)&&distance2(r,e.a,e.b)<.85**2&&traversable(s,w,r,next,'walk',e.id))
  if(gate){setOpen(w,gate,true);if(!gate.interior)activateHistory(w,gate.owner);emit(w,{...position(pointOf(gate)),type:'door',t:w.t});r.retryAt=w.t+8;r.motion.pace=0}
  else{blocked(w,r,'Проход закрыт');r.retryAt=w.t+20}
  return false
 }
 Object.assign(r,next);r.motion.yaw=yaw;r.motion.step=(r.motion.step+n/.92)%1;r.motion.pace=n*movementHz;delete r.blockedSince;delete r.helpAt
 return d<=n+1e-8
}
/** Exactly one existing survivor can voluntarily occupy one real rear
 * seat of a mapped minibus. Nothing in player seat IDs or NPC supply/health
 * is invented. Public common slot is merely occupied; this story link is
 * recipient-local under the existing fourthBed visibility filter. */
const rearSeats=[3,2,5,4,7,6] as const
const rearContact=(v:RoadVehicle,q:Position)=>roadDoorCandidates(v,q).some(n=>n>=2)
const escortAvailable=(w:World,id:string|undefined)=>{const a=id?w.players[id]:undefined;return !!a?.online&&a.hp>0&&!a.vital.down&&!a.vital.deceased}
function transportReason(w:World,v:RoadVehicle){
 if(v.kind!=='minibus'||v.level!==0||v.track)return 'Нужна остановка на обычной дороге'
 if(v.locked)return 'Микроавтобус заперт'
 if(!Number.isFinite(v.speed)||Math.abs(v.speed)>.05)return 'Дождитесь полной остановки'
 if(towFollower(w,v.id)||towLeader(w,v.id)||liftedVehicle(w,v))return 'Сначала отсоедините буксир или завершите ремонт'
 if(v.openDoors?.length||v.cargoOpen||v.gloveOpen||v.serviceOpen)return 'Закройте открытые двери и отсеки'
 return ''
}
function rideLink(w:World,r:Rescue){return r.ride&&w.roadVehicles?.find(v=>v.id===r.ride!.vehicle&&v.rescueSeat===r.ride!.seat)}
export function followRescueTransport(w:World,v:RoadVehicle){
 const r=rescueAt(w);if(r?.phase!=='riding'||r.ride?.vehicle!==v.id||r.ride.seat!==v.rescueSeat)return
 Object.assign(r,{x:v.x,y:v.y,level:0,track:v.track?{...v.track}:undefined});r.motion.yaw=v.yaw;r.motion.pace=0
}
export function validateRescueTransport(w:World){
 const r=rescueAt(w),reserved=(w.roadVehicles??[]).filter(v=>v.rescueSeat!==undefined)
 if(!reserved.length&&r?.ride===undefined&&r?.phase!=='riding')return
 const v=reserved[0],ride=r?.ride
 if(!usesGddVehicleClasses(w)||sceneOf(w)?.map.header.kind!=='osm'||!w.geo?.interiors||reserved.length!==1||!r||r.phase!=='riding'||!ride||Object.keys(ride).length!==2||!Object.hasOwn(ride,'vehicle')||!Object.hasOwn(ride,'seat')||!v||v.kind!=='minibus'||!Number.isInteger(ride.seat)||!rearSeats.includes(ride.seat as typeof rearSeats[number])||ride.vehicle!==v.id||v.rescueSeat!==ride.seat||roadSeatOccupant(v,ride.seat)||v.openDoors?.length||v.cargoOpen&&!!v.driver||v.serviceOpen||v.gloveOpen||!text(r.leader)||!Object.hasOwn(w.players,r.leader!)||!Number.isSafeInteger(r.found)||r.found!<r.created||r.found!>w.t||!Array.isArray(r.trail)||r.trail.length||r.target||r.x!==v.x||r.y!==v.y||r.level!==0||r.track?.lane!==v.track?.lane||r.track?.deck!==v.track?.deck||r.motion?.pace!==0)throw Error('Повреждена эвакуация Искры')
}
export function rescueTransportOffer(w:World,id:string,r:Rescue):RescueTransportOffer|undefined{
 const p=live(w,id),s=sceneOf(w);if(!p||!s||!onGround(p)||!usesGddVehicleClasses(w))return
 if(r.phase==='escorting'&&r.leader===id&&r.found!==undefined&&nearFourthBed(w,id)){
  const v=(w.roadVehicles??[]).filter(v=>v.kind==='minibus'&&distance(v,r)<=4&&distance(v,p)<=4).sort((a,b)=>distance(a,r)-distance(b,r)||byId(a,b))[0];if(!v)return
  const seat=rearSeats.find(n=>!roadSeatTaken(v,n)),point=roadDoorPoint(v,seat??2)
  const reason=transportReason(w,v)||(v.rescueSeat!==undefined||seat===undefined?'Задние места заняты':!rearContact(v,r)||roadHullContains(v,r,.32)||distance(r,point)>.85||distance(p,point)>1.65||!traversable(s,w,r,point,'walk')||!traversable(s,w,p,point,'hand')?'Подведите Искру к правой раздвижной двери':undefined)
  return {kind:'board',subject:fourthBedKey+'/ride/board/'+r.rev+'/'+v.id+'/'+v.revision+'/'+(seat??-1),vehicle:v.id,seat:seat??-1,point,...(reason?{reason}:{})}
 }
 if(r.phase!=='riding'||!r.ride)return
 const v=rideLink(w,r);if(!v||distance(v,p)>4)return
 const point=roadDoorPoint(v,r.ride.seat)
 if(!rearContact(v,p)||!traversable(s,w,p,point,'hand'))return
 const reason=escortAvailable(w,r.leader)&&r.leader!==id?'Искру сопровождает другой человек':transportReason(w,v)||(!rescueRearExitPoint(w,v,r.ride.seat)?'Нет свободного выхода через правую дверь':undefined)
 return {kind:'exit',subject:fourthBedKey+'/ride/exit/'+r.rev+'/'+v.id+'/'+v.revision+'/'+r.ride.seat,vehicle:v.id,seat:r.ride.seat,point,...(reason?{reason}:{})}
}
export function useRescueTransport(w:World,id:string,subject:string){
 const r=rescueAt(w),option=r&&rescueTransportOffer(w,id,r),p=live(w,id)
 if(!r||!option||!p||option.subject!==subject)return 'Предложение изменилось · выберите снова'
 if(option.reason)return option.reason
 const v=w.roadVehicles?.find(v=>v.id===option.vehicle);if(!v)return 'Микроавтобус недоступен'
 if(option.kind==='board'){
  if(roadSeatTaken(v,option.seat)||v.rescueSeat!==undefined)return 'Заднее место занято'
  v.rescueSeat=option.seat;v.revision++;r.ride={vehicle:v.id,seat:option.seat};r.trail=[];change(r,'riding');followRescueTransport(w,v)
  return 'Искра: Сел на заднее место. Поехали.'
 }
 const q=rescueRearExitPoint(w,v,option.seat);if(!q||v.rescueSeat!==option.seat)return 'Нет свободного выхода'
 delete v.rescueSeat;v.revision++;delete r.ride;Object.assign(r,position(q));delete r.track
 if(r.leader===id){r.trail=[position(p)];change(r,'escorting');return 'Искра: Вышел. Продолжим пешком.'}
 stop(r);return 'Искра: Спасибо, подожду здесь.'
}
export function advanceFourthBed(w:World){const r=rescueAt(w),s=sceneOf(w);if(!r||!s)return
 if(r.phase==='riding')return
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
 if((!last||distance(last,q)>=.45)&&(!last||rescueWalkClear(w,s,last,q,'unlocked'))){if(r.trail.length<28)r.trail.push(q)}
 while(r.trail.length&&distance(r,r.trail[0])<.13)r.trail.shift()
 if(d<=1.55){r.motion.pace=0;delete r.blockedSince;delete r.helpAt;return}
 if(rescueWalkClear(w,s,r,q)){r.trail=[q];advanceTo(w,s,r,q);return}
 // Follow the earliest accepted player footprint. Shortcut only if an exact
 // native route is already traversable; never invent hidden destination.
 let end=r.trail[0];for(let i=Math.min(3,r.trail.length-1);i>0;i--)if(rescueWalkClear(w,s,r,r.trail[i])){r.trail.splice(0,i);end=r.trail[0];break}
 if(!end){if(rescueWalkClear(w,s,r,q))end=q;else{blocked(w,r,'Проход закрыт');return}}
 if(advanceTo(w,s,r,end)&&end===r.trail[0])r.trail.shift()
}
