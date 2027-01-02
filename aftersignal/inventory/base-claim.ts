import {visible,type World} from '../sim.ts'
import {sceneOf,planAt,pointOf,traversable,type Plan,type Scene,type Position,type Landmark} from '../worldgen/scene.ts'
import {floorOf,zoneAt} from '../interiors/layout.ts'
import {interiorPath} from '../interiors/navigation.ts'
import {world} from '../interiors/geometry.ts'
import {offset,nearest} from '../worldgen/shape.ts'
import {distance} from '../worldgen/spatial.ts'
import type {Interior} from '../interiors/model.ts'
import {addRoot,move,rootOf,touch,line} from './ledger.ts'
import {owned,refresh,rollDrops,wear} from './actors.ts'
import {freeHands} from '../survival/model.ts'
import {waterSupply} from '../survival/conditions.ts'
import {findStoragePlacement,validStoragePlacement} from './storage.ts'
import {isBedBase} from './bedding-shape.ts'
import {campKit,campBound,type CampPlan} from './camp-claim-shape.ts'
import {prepareCamp,validCampPlan,campReport,validSavedCamp} from './camp-claim.ts'
import {baseBoardRoot,baseRoleLabel,type BaseClaim,type BaseClaimOption,type BaseRole} from './base-claim-state.ts'
import type {Thing} from './model.ts'

const sameGround=(p:Position)=>!p.track&&(p.level??0)===0
const protectedBuilding=(w:World,s:Scene,p:Plan)=>w.sites.some(v=>v.plan&&s.plans.get(v.plan)?.building===p.building)||s.map.spawn.some(v=>planAt(s,v)?.building===p.building)
function slots(w:World,id:string,role:BaseRole,p?:Plan){
 const rows=Object.values(w.store!.baseClaims??{}),main=rows.find(c=>c.role==='main')
 if(p&&rows.some(c=>c.building===p.building))return 'Этот дом уже относится к постоянному убежищу'
 if(role==='main'&&main)return 'Главная база уже назначена'
 if(role==='post'&&main?.owner!==id)return 'Сначала назначьте свою главную базу'
 if(role==='post'&&rows.filter(c=>c.role==='post').length>=2)return 'Уже назначены два поста'
 return ''
}
function reachable(w:World,s:Scene,f:Interior,a:Position,b:Position){
 const path=interiorPath(f,a,b)
 return !!path&&path.every((q,i)=>!i||traversable(s,w,path[i-1],q,'unlocked'))
}
type BedPoint={id:string,room:string,stand:Position}
export function bedroom(f:Interior,w:World,room:string){
 const z=f.zones.find(v=>v.id===room),door=z?.door&&f.walls.find(v=>v.id===z.door)
 return !!z&&!z.open&&!!door&&door.kind==='door'&&!w.geo?.changes[door.id]?.broken
}
export function eligibleBeds(w:World,s:Scene,f:Interior,p:Plan):BedPoint[]{
 const result:BedPoint[]=f.fixtures.filter(v=>v.kind==='cot'&&!w.geo?.changes[v.id]?.broken&&bedroom(f,w,v.room)).map(v=>({id:v.id,room:v.room,stand:v.stand}))
 // A real portable bed qualifies too, without fabricating a rare authored
 // furniture fixture. Scanned only when a player explicitly claims/inspects.
 for(const r of Object.values(w.store!.roots)){const q=r.where,v=w.store!.items[r.contents[0]]
  if(r.bedYaw===undefined||!q||!sameGround(q)||planAt(s,q)?.id!==p.id||!v||!isBedBase(v.definitionId))continue
  // Use native room membership, not arbitrary bounds from the player.
  const room=zoneAt(f,q).id
  if(room&&bedroom(f,w,room))result.push({id:r.id,room,stand:q})
 }
 return result
}
export function exits(w:World,s:Scene,f:Interior,p:Plan,from:Position){
 const result:{id:string,inside:Position,outside:Position}[]=[]
 for(const g of f.goals.filter(g=>g.type==='entry')){
  const e=(f.facade??p.walls).find(v=>v.id===g.id&&(v.kind==='door'||v.kind==='arch'))
  if(!e?.normal)continue
  const inside=world(f.frame,g.local,f.level),outside={...offset(pointOf(e),e.normal,-.8),level:0}
  if(planAt(s,outside)||!reachable(w,s,f,from,inside)||!traversable(s,w,inside,outside,'unlocked'))continue
  result.push({id:e.id,inside,outside})
 }
 return result
}
export function inspectBaseFloor(w:World,id:string,s:Scene,p:Plan){return inspectBasePosition(w,s,p,w.players[id])}
export function inspectBasePosition(w:World,s:Scene,p:Plan,actor:Position){
 const f=floorOf(s,p)
 if(!f||f.legacyFallback||!sameGround(actor)||p.level!==0||planAt(s,actor)?.id!==p.id)return {error:'Нужен доступный первый этаж внутри дома'} as const
 const possible=eligibleBeds(w,s,f,p).filter(b=>reachable(w,s,f,actor,b.stand))
 if(!possible.length)return {error:'Нужно доступное спальное место в закрываемой комнате'} as const
 for(const bed of possible){const ways=exits(w,s,f,p,bed.stand);if(ways.length)return {f,bed,ways,beds:possible.length}}
 return {error:'Нет доступного выхода · отоприте реальный проход наружу'} as const
}
const hammer=(w:World,id:string)=>owned(w.store!,id,'tools_01').find(v=>v.durability>0&&!v.bound&&!line(w.store!,v).some(b=>'sealed' in b&&b.sealed))
export function registerBase(w:World,id:string,v:Thing,role:BaseRole){
 const s=w.store!,actor=w.players[id],scene=sceneOf(w)
 if(!scene||!w.geo||scene.map.header.terrain==='training'||v.definitionId!=='home_11'||v.bound||v.storage||v.durability<=0||rootOf(s,v).owner!==id)return {code:'Нужна своя исправная доска объявлений в реальном доме'}
 if(!sameGround(actor)||freeHands(actor)<1)return {code:'Нужен первый этаж и свободная рука'}
 const plan=planAt(scene,actor);if(!plan)return {code:'Войдите в настоящий дом'}
 if(protectedBuilding(w,scene,plan))return {code:'Общий выход, место появления или сюжетное здание не присваиваются'}
 const limit=slots(w,id,role,plan);if(limit)return {code:limit}
 const tool=hammer(w,id);if(!tool)return {code:'Нужен обычный молоток в личных вещах'}
 const fit=inspectBaseFloor(w,id,scene,plan);if('error' in fit)return {code:fit.error!}
 const placement=findStoragePlacement(w,id,'board');if(!placement?.wall||!validStoragePlacement(w,id,placement)||planAt(scene,placement.where)?.id!==plan.id)return {code:'Подойдите к свободной глухой стене этой комнаты'}
 const edge=[...fit.f.walls,...(fit.f.facade??plan.walls)].find(e=>e.id===placement.wall);if(!edge)return {code:'Опорная стена больше недоступна'}
 const at=nearest(placement.where,edge),side=(placement.where.x-at.x)*-Math.sin(placement.yaw)+(placement.where.y-at.y)*Math.cos(placement.yaw)>=0?1:-1
 const root=addRoot(s,'g/'+(++s.serial).toString(36),'ground','Доска объявлений · '+baseRoleLabel(role),{where:placement.where,object:baseBoardRoot}),moved=move(s,v,root)
 if(moved.code){delete s.roots[root.id];return {code:moved.code}}
 v.storage={kind:'board',yaw:placement.yaw,wall:placement.wall,side};v.bound='mounted-base-board'
 const claim:BaseClaim={board:v.id,owner:id,role,plan:plan.id,building:plan.building,room:fit.bed.room,bed:fit.bed.id,exit:fit.ways[0].id,rev:1}
 ;(s.baseClaims??={})[v.id]=claim;touch(s,v);wear(s,tool,1);refresh(w,id);rollDrops(w)
 return {code:'',message:baseRoleLabel(role)+(role==='main'?' назначена':' назначен')+' · настоящая доска закреплена, место и выход проверены'}
}
function registerCamp(w:World,id:string,v:Thing,role:BaseRole,expected?:CampPlan){
 const s=w.store!,actor=w.players[id],scene=sceneOf(w)
 if(!scene||!w.geo||scene.map.header.terrain==='training'||v.definitionId!==campKit||v.bound||v.storage||v.durability<=0||v.count!==1||rootOf(s,v).owner!==id)return {code:'Нужен свой исправный комплект колышков'}
 if(!sameGround(actor)||freeHands(actor)<1)return {code:'Нужна открытая площадка и свободная рука'}
 const limit=slots(w,id,role);if(limit)return {code:limit}
 const tool=hammer(w,id);if(!tool)return {code:'Нужен обычный молоток в личных вещах'}
 const prepared=expected?{code:'',plan:expected}:prepareCamp(w,id),plan=prepared.plan
 if(!plan)return {code:prepared.code}
 if(!validCampPlan(w,id,plan))return {code:'Положение палатки, ящика или участка изменилось · проверьте условия'}
 const root=addRoot(s,'g/'+(++s.serial).toString(36),'ground','Колышки лагеря · '+baseRoleLabel(role),{where:plan.anchor,object:baseBoardRoot}),moved=move(s,v,root)
 if(moved.code){delete s.roots[root.id];return {code:moved.code}}
 v.bound=campBound
 const claim:BaseClaim={board:v.id,owner:id,role,rev:1,camp:plan.camp}
 ;(s.baseClaims??={})[v.id]=claim;touch(s,v);wear(s,tool,1);refresh(w,id);rollDrops(w)
 return {code:'',message:baseRoleLabel(role)+(role==='main'?' назначена':' назначен')+' · четыре настоящих колышка, палатка, ящик и проход проверены'}
}
function ownedBoard(w:World,id:string,v:Thing){
 const s=w.store!,actor=w.players[id],c=s.baseClaims?.[v.id],r=rootOf(s,v)
 if(!c||c.owner!==id||r.object!==baseBoardRoot||!r.where||(c.camp?v.definitionId!==campKit||v.bound!==campBound:v.storage?.kind!=='board')||!sameGround(actor)||distance(actor,r.where)>1.4||!visible(w,actor,r.where,false))return
 return {c,r}
}
function report(w:World,id:string,v:Thing){
 const found=ownedBoard(w,id,v),s=sceneOf(w);if(!found||!s)return {code:v.definitionId===campKit?'Только владелец колышков может осматривать это убежище':'Только владелец доски может осматривать это убежище'}
 if(found.c.camp){const status=campReport(w,found.c.camp),text=baseRoleLabel(found.c.role)+' · '+(status.ready?'Лагерь готов':'Лагерь неполный')+' · '+status.text;const actor=w.players[id];actor.notes=[...(actor.notes??[]),text].slice(-30);return {code:'',message:text}}
 const p=s.plans.get(found.c.plan);if(!p)return {code:'План убежища недоступен'}
 const fit=inspectBaseFloor(w,id,s,p),label=baseRoleLabel(found.c.role)
 const e=(floorOf(s,p)?.facade??p.walls).find(e=>e.id===found.c.exit),outside=e?.normal?{...offset(pointOf(e),e.normal,-.8),level:0}:undefined
 const home:Landmark={...p.anchor,plan:p.id,level:0,outside},water=waterSupply(w,{home,owner:id}),lit=(water.ml/1000).toFixed(2)
 const text=label+' · '+('error' in fit?fit.error:'спальных мест '+fit.beds+' · доступных выходов '+fit.ways.length)+' · местный запас питьевой воды '+lit+' л · '+water.hours+' ч (ваш расход)'
 const actor=w.players[id];actor.notes=[...(actor.notes??[]),text].slice(-30);return {code:'',message:text}
}
function release(w:World,id:string,v:Thing){
 const s=w.store!,actor=w.players[id],found=ownedBoard(w,id,v)
 if(!found)return {code:v.definitionId===campKit?'Только владелец может снять колышки убежища':'Только владелец может снять доску убежища'}
 if(found.c.role==='main'&&Object.values(s.baseClaims??{}).some(c=>c.role==='post'))return {code:found.c.camp?'Сначала снимите метки обслуживаемых постов':'Сначала снимите доски обслуживаемых постов'}
 const tool=hammer(w,id);if(!tool||freeHands(actor)<1)return {code:'Нужен молоток и свободная рука'}
 delete s.baseClaims![v.id];if(!Object.keys(s.baseClaims!).length)delete s.baseClaims
 delete v.storage;delete v.bound;delete found.r.object;found.r.label=found.c.camp?'Снятые колышки · на земле':'Снятая доска объявлений · на земле';touch(s,v);wear(s,tool,1);refresh(w,id);rollDrops(w)
 return {code:'',message:found.c.camp?'Убежище снято с учёта · тот же комплект колышков, палатка и ящик не изменены':'Убежище снято с учёта · та же физическая доска и все вещи сохранены'}
}
export function baseBoardAction(w:World,id:string,v:Thing,option:BaseClaimOption,expected?:CampPlan){
 if(option==='base-main'||option==='base-post')return v.definitionId===campKit?registerCamp(w,id,v,option==='base-main'?'main':'post',expected):registerBase(w,id,v,option==='base-main'?'main':'post')
 return option==='base-inspect'?report(w,id,v):release(w,id,v)
}
/** Validate durable ownership against immutable same-version OSM geometry;
 * damaged furniture or blocked exits never make a valid save unreadable. */
export function validateBaseClaimWorld(w:World,s?:Scene){
 for(const c of Object.values(w.store?.baseClaims??{})){
  if(c.camp){if(!s||!validSavedCamp(s,c.camp))throw Error('Повреждён участок лагеря');continue}
  const p=s?.plans.get(c.plan),f=p&&s?floorOf(s,p):undefined,v=w.store!.items[c.board],r=v&&w.store!.roots[v.parent]
  if(!s||!p||!f||p.building!==c.building||p.level!==0||!r?.where||planAt(s,r.where)?.id!==p.id||!f.zones.some(z=>z.id===c.room)||!(f.facade??p.walls).some(e=>e.id===c.exit&&(e.kind==='door'||e.kind==='arch'))||![...f.walls,...(f.facade??p.walls)].some(e=>e.id===v.storage?.wall&&['inside','wall'].includes(e.kind)))throw Error('Повреждён участок убежища')
 }
}
