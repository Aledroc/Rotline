import {visible,type World} from '../sim.ts'
import {touch} from '../inventory/ledger.ts'
import {roadCargoKey,roadCargoPoint} from '../inventory/road-cargo.ts'
import {onFoot,notify} from '../inventory/actors.ts'
import type {Root} from '../inventory/model.ts'
import {freeHands,type Remains} from './model.ts'
import {roadBounds,roadHullContains,localVehiclePoint,hasStretcherPatient,roadSeat,roadStretcher,stretcherActor,stretcherX,sameDeck,type RoadVehicle,type StretcherLink} from '../worldgen/road-vehicle-state.ts'
import {inVan,inAnyVehicle} from '../worldgen/van-seats.ts'
import {towFor} from '../worldgen/tow-state.ts'
import {liftedVehicle} from '../worldgen/wheel-hardware-state.ts'
import {nearVanHull} from '../worldgen/van-resources.ts'
import {sceneOf,onMap,traversable,type Position} from '../worldgen/scene.ts'
import {distance2} from '../worldgen/shape.ts'
import {distance} from '../worldgen/spatial.ts'
import {roadDoorNear} from '../worldgen/road-door-geometry.ts'
/** Native medical rear bay: x=-2.72..-.26m, a 1.9m fixed berth
 * centred at -1.60, not a fourth controllable seat/inventory container. */
const at=(v:RoadVehicle,x:number,y:number):Position=>({x:v.x+x*Math.cos(v.yaw)-y*Math.sin(v.yaw),y:v.y+x*Math.sin(v.yaw)+y*Math.cos(v.yaw),level:v.level??0,track:v.track})
export const stretcherPoint=(v:RoadVehicle)=>at(v,stretcherX,0)
const samePosition=(a:Position,b:Position)=>sameDeck(a,b)&&a.track?.lane===b.track?.lane&&distance(a,b)<=.015
const rearOpen=(w:World,v:RoadVehicle)=>v.kind==='ambulance'&&v.cargoOpen&&!v.locked&&!v.driver&&!v.openDoors?.length&&!v.serviceOpen&&!v.gloveOpen&&v.level===0&&!v.track&&Math.abs(v.speed)<=.05&&!towFor(w,v.id)&&!liftedVehicle(w,v)&&(!w.store||!!w.store.roots[roadCargoKey(v)]?.open)
const nearRearPatient=(w:World,v:RoadVehicle,p:Position)=>{if(!sameDeck(v,p))return false;const L=roadBounds(v).halfLength,l=localVehiclePoint(v,p);return l.x<=-L-.35&&l.x>=-L-1.10&&Math.abs(l.y)<=.58&&visible(w,p,at(v,-L-.02,0),false)}
/** Intentional loading moves a real downed body through the open back
 * aperture only. Existing scene capsule plus actual other hulls/leaves and
 * exterior people/hostiles, never a remote/blocked endpoint shortcut. */
function rearSweep(w:World,v:RoadVehicle,from:Position,to:Position,ignore:readonly string[],checkActors=true){
 const scene=sceneOf(w);if(!scene||!onMap(scene,to,.32)||!traversable(scene,w,from,to,'walk'))return false
 const n=Math.max(1,Math.ceil(distance(from,to)/.12))
 for(let i=0;i<=n;i++){const t=i/n,q={x:from.x+(to.x-from.x)*t,y:from.y+(to.y-from.y)*t,level:0};if(nearVanHull(w,q,.32)||(w.roadVehicles??[]).some(a=>a!==v&&(roadHullContains(a,q,.32)||roadDoorNear(a,q,.385))))return false}
 if(!checkActors)return true
 if(Object.entries(w.players).some(([id,p])=>!ignore.includes(id)&&p.online&&!p.vital.deceased&&!inAnyVehicle(w,id)&&sameDeck(v,p)&&distance2(p,from,to)<.65*.65))return false
 return !w.mobs.some(z=>z.hp>0&&sameDeck(v,z)&&distance2(z,from,to)<.65*.65)
}
function exitPoint(w:World,v:RoadVehicle,patient?:string){
 const L=roadBounds(v).halfLength,from=stretcherPoint(v)
 for(const extra of [.56,.89,1.10])for(const y of [0,.48,-.48]){const to=at(v,-L-extra,y);if(!roadHullContains(v,to,.32)&&rearSweep(w,v,from,to,patient?[patient]:[]))return to}
}
function downBody(w:World,id:string){
 const p=w.players[id],d=p?.vital.down,s=w.store;if(!p||!d||!s||p.hp!==0||p.vital.deceased||p.vital.syndrome||w.t>=d.until)return
 const body=w.dead.find(b=>b.root===d.root&&b.down===id),root=s.roots[d.root];if(!body||!root||root.kind!=='remains'||!root.unavailable||!root.where||!samePosition(p,body)||!samePosition(body,root.where)||body.carrier||body.converted)return
 return {p,d,body,root}
}
type Consent={actor:string,vehicle:string,life:number,downAt:number,root:string,rootRev:number,cargoRev:number,revision:number,x:number,y:number,until:number,serial:number,bodyRef:Remains,rootRef:Root}
const permissions=new WeakMap<World,{serial:number,active:Map<string,Consent>}>()
function consentState(w:World){let s=permissions.get(w);if(!s){s={serial:0,active:new Map()};permissions.set(w,s)}return s}
function currentPermission(w:World,v:RoadVehicle){
 const state=permissions.get(w),c=state?.active.get(v.id);if(!c)return
 const p=w.players[c.actor],d=p?.vital.down,root=w.store?.roots[roadCargoKey(v)],body=c.bodyRef,physical=c.rootRef
 if(!p?.online||!d||p.hp!==0||p.vital.deceased||p.vital.syndrome||w.t>=d.until||p.vital.job&&p.vital.job.op!=='stretcher-permission'||inAnyVehicle(w,c.actor)||hasStretcherPatient(v)||!rearOpen(w,v)||!nearRearPatient(w,v,p)||p.vital.life!==c.life||d.at!==c.downAt||d.root!==c.root||w.store?.roots[c.root]!==physical||physical.rev!==c.rootRev||!physical.unavailable||!physical.where||body.root!==c.root||body.down!==c.actor||body.carrier||body.converted||body.stretcher||!samePosition(body,p)||!samePosition(body,physical.where)||root?.rev!==c.cargoRev||v.revision!==c.revision||Math.hypot(p.x-c.x,p.y-c.y)>.015||w.t>=c.until){state!.active.delete(v.id);return}
 return c
}
function availableBayForPatient(w:World,id:string){
 const d=downBody(w,id);if(!d?.p.online||d.body.stretcher||inAnyVehicle(w,id))return
 const v=w.roadVehicles?.find(v=>rearOpen(w,v)&&!hasStretcherPatient(v)&&nearRearPatient(w,v,d.p)&&rearSweep(w,v,d.p,stretcherPoint(v),[id],false))
 if(!v)return;return {v,...d}
}
export function stretcherPermissionChoice(w:World,id:string){
 const bay=availableBayForPatient(w,id);if(!bay)return
 const {v,p,d,root}=bay,c=currentPermission(w,v),cargo=w.store!.roots[roadCargoKey(v)]
 const revoke=c?.actor===id,subject=JSON.stringify(['stretcher-permission',v.id,v.revision,cargo.rev,p.vital.life,d.at,root.rev,p.x,p.y,revoke?c.serial:0])
 return {subject,revoke,label:revoke?'Отозвать разрешение на носилки':'Разрешить погрузку на носилки · 15 с'}
}
export function setStretcherPermission(w:World,id:string,subject:string){
 const choice=stretcherPermissionChoice(w,id),bay=availableBayForPatient(w,id);if(!choice||choice.subject!==subject||!bay)return false
 const {v,p,d,root}=bay,state=consentState(w),cargo=w.store!.roots[roadCargoKey(v)]
 if(choice.revoke){revokeStretcherPermission(w,id);return true}
 state.active.set(v.id,{actor:id,vehicle:v.id,life:p.vital.life,downAt:d.at,root:root.id,rootRev:root.rev,cargoRev:cargo.rev,revision:v.revision,x:p.x,y:p.y,until:w.t+300,serial:++state.serial,bodyRef:bay.body,rootRef:root});return true
}
/** Revoke only the actual patient's permission and current corresponding
 * job; not a public request or a different actor's action. */
export function revokeStretcherPermission(w:World,id:string,cancel=true){
 const state=permissions.get(w);let revoked=false
 for(const [v,c] of state?.active??[])if(c.actor===id){state!.active.delete(v);revoked=true}
 if(cancel&&revoked)for(const [helper,p] of Object.entries(w.players))if(p.vital.job?.op==='stretcher-load'&&p.vital.job.who===id){delete p.vital.job;p.vital.revision++;w.settlement.changes++;notify(w,helper,'Помощь прервана')}
}
const loadSubject=(v:RoadVehicle,cargo:Root,patient:string,downAt:number,rootRev:number,serial:number)=>JSON.stringify(['stretcher-load',v.id,v.revision,cargo.rev,patient,downAt,rootRev,serial])
/** During the actual timed operation, check only the current bounded
 * permission/revision/reach. Full physical sweep remains at commit. */
export function stretcherLoadActive(w:World,helper:string,patient:string,subject:string){
 for(const c of permissions.get(w)?.active.values()??[]){if(c.actor!==patient)continue;const v=w.roadVehicles?.find(a=>a.id===c.vehicle),p=w.players[helper];if(!v||!p||!currentPermission(w,v)||!roadCargoPoint(w,helper,v)||distance(p,w.players[patient])>1.4||loadSubject(v,w.store!.roots[roadCargoKey(v)],patient,c.downAt,c.rootRev,c.serial)!==subject)return false;return true}return false
}
export function stretcherLoadChoice(w:World,helper:string,patient:string){
 if(helper===patient)return;const bay=availableBayForPatient(w,patient),p=w.players[helper];if(!bay||!p||!roadCargoPoint(w,helper,bay.v)||distance(p,bay.p)>1.4||!visible(w,p,bay.p,false))return
 const {v,root}=bay,c=currentPermission(w,v),cargo=w.store!.roots[roadCargoKey(v)]
 const subject=loadSubject(v,cargo,patient,bay.d.at,root.rev,c?.serial??0)
 const reason=c?.actor!==patient?'Пациент должен разрешить погрузку через H':freeHands(p)<2?'Освободите обе руки':!rearSweep(w,v,bay.p,stretcherPoint(v),[patient,helper])?'Освободите проход к носилкам':undefined
 return {subject,reason,v,bay,c}
}
const mountedRefs=new WeakMap<RoadVehicle,{body:Remains,root:Root}>()
function refs(w:World,v:RoadVehicle){
 const link=v.stretcher,s=w.store;if(!link||!s)return
 let r=mountedRefs.get(v);if(!r){const body=w.dead.find(b=>b.root===link.root),root=s.roots[link.root];if(!body||!root)return;r={body,root};mountedRefs.set(v,r)}
 if(r.body.root!==link.root||r.body.stretcher!==v.id||r.root!==s.roots[link.root]||!r.root.unavailable)return
 return r
}
function exactMounted(w:World,v:RoadVehicle){
 const link=v.stretcher,r=refs(w,v);if(!link||!r)return
 const p=w.players[link.actor]
 if(link.dead){if(r.body.down||r.body.converted||r.body.record!==link.actor+'/'+link.life)return;return {link,...r,patient:undefined}}
 if(!p||p.hp!==0||p.vital.life!==link.life||p.vital.down?.at!==link.downAt||p.vital.down.root!==link.root||p.vital.syndrome||r.body.down!==link.actor)return
 return {link,...r,patient:p}
}
function placeMounted(v:RoadVehicle,body:Remains,root:Root,patient?:World['players'][string]){
 const pos=onFoot(stretcherPoint(v));if(patient){Object.assign(patient,{track:undefined},pos);patient.motion.pace=0;patient.aiming=false}
 Object.assign(body,{track:undefined},pos);root.where=pos
}
export function loadStretcher(w:World,helper:string,patient:string,subject:string){
 const c=stretcherLoadChoice(w,helper,patient);if(!c||c.reason||c.subject!==subject||!c.c)return false
 const {v,bay}=c,{p,d,body,root}=bay;v.stretcher={actor:patient,life:p.vital.life,downAt:d.at,root:root.id};body.stretcher=v.id;mountedRefs.set(v,{body,root});placeMounted(v,body,root,p);touch(w.store!,root);v.revision++;consentState(w).active.delete(v.id);notify(w,patient,'Вы на носилках · время спасения не остановлено');return true
}
export const stretcherReady=(w:World,v:RoadVehicle)=>!v.stretcher||!!exactMounted(w,v)&&(!v.driver||!v.cargoOpen&&!v.openDoors?.length&&!v.serviceOpen&&!v.gloveOpen)
/** Driver only calls this for its known loaded ambulance after the exact
 * swept vehicle integrator. Cached actual body/root refs, no per-tick scan. */
export function followStretcher(w:World,v:RoadVehicle){const r=exactMounted(w,v);if(r)placeMounted(v,r.body,r.root,r.patient)}
export function stretcherRearAccess(w:World,helper:string,patient:string){
 const v=roadStretcher(w,patient);if(!v||helper===patient||!rearOpen(w,v)||!roadCargoPoint(w,helper,v))return
 const r=exactMounted(w,v);if(r?.patient)return {v,...r}
}
export function stretcherAidAccess(w:World,helper:string,patient:string){
 const r=stretcherRearAccess(w,helper,patient);if(!r)return;const {v}=r
 const exit=exitPoint(w,v,patient),subject=JSON.stringify(['stretcher-mounted',v.id,v.revision,w.store!.roots[roadCargoKey(v)].rev,patient,r.link.life,r.link.downAt,r.root.rev])
 return {...r,subject,exit,reason:!exit?'Освободите безопасный выход сзади':undefined}
}
function removeMounted(w:World,v:RoadVehicle,body:Remains,root:Root,to:Position,patient?:World['players'][string]){
 const pos=onFoot(to);if(patient){Object.assign(patient,{track:undefined},pos);patient.motion.pace=0;patient.aiming=false}Object.assign(body,{track:undefined},pos);root.where=pos;delete body.stretcher;delete v.stretcher;root.unavailable=!!body.down;touch(w.store!,root);mountedRefs.delete(v);v.revision++
}
export function unloadStretcher(w:World,helper:string,patient:string,subject:string){
 const a=stretcherAidAccess(w,helper,patient);if(!a||a.reason||a.subject!==subject||!a.exit||freeHands(w.players[helper])<2)return false
 removeMounted(w,a.v,a.body,a.root,a.exit,a.patient);return true
}
export function stretcherCorpseChoice(w:World,helper:string,v:RoadVehicle){
 if(!hasStretcherPatient(v)||stretcherActor(v)!==undefined||!rearOpen(w,v)||!roadCargoPoint(w,helper,v))return
 const r=w.store?exactMounted(w,v):undefined;if(w.store&&!r?.link.dead)return
 const exit=exitPoint(w,v),p=w.players[helper];return {subject:JSON.stringify(['stretcher-remains',v.id,v.revision]),reason:freeHands(p)<2?'Освободите обе руки':!exit?'Освободите безопасный выход сзади':undefined,exit,r}
}
export function unloadStretcherCorpse(w:World,helper:string,v:RoadVehicle,subject:string){const a=stretcherCorpseChoice(w,helper,v);if(!a||a.reason||!a.r||!a.exit||a.subject!==subject)return false;removeMounted(w,v,a.r.body,a.r.root,a.exit);return true}
/** Downed timer is unchanged. Death retains the single physical remains and
 * root on the berth; a new life of the same profile never follows it. A
 * turning patient cannot be loaded by this scope; if future native rules
 * cause it anyway, do not suppress the existing conversion. */
export function expireStretcher(w:World,id:string,body:Remains,turn:boolean){
 const v=roadStretcher(w,id),link=v?.stretcher;if(!v||!link||!body.root||body.stretcher!==v.id||link.root!==body.root)return
 if(turn){delete body.stretcher;delete v.stretcher;mountedRefs.delete(v)}else link.dead=true
 v.revision++
}
/** Strict authoritative restore before any seat claim is released. The
 * derived public marker is never authoritative saved data. */
export function validateStretchers(w:World){
 const roots=new Set<string>(),bodies=new Set<string>()
 for(const v of w.roadVehicles??[]){
  if(v.stretcherOccupied!==undefined||v.stretcherPatient!==undefined)throw Error('Повреждены сведения о носилках')
  if(v.stretcher===undefined)continue
  const l=v.stretcher,keys=l&&Object.keys(l),r=l&&exactMounted(w,v),expected=stretcherPoint(v)
  if(v.kind!=='ambulance'||!l||!keys||keys.some(k=>!['actor','life','downAt','root','dead'].includes(k))||typeof l.actor!=='string'||!l.actor||typeof l.root!=='string'||!Number.isSafeInteger(l.life)||l.life<1||!Number.isSafeInteger(l.downAt)||l.downAt<0||l.downAt>w.t||l.dead!==undefined&&l.dead!==true||!r||roots.has(l.root)||r.body.carrier||r.body.converted||l.dead&&!w.settlement.records.some(m=>m.key===r.body.record&&m.owner===l.actor&&!m.turn)||r.root.kind!=='remains'||!r.root.where||!samePosition(r.body,expected)||!samePosition(r.root.where,expected)||!r.link.dead&&(!r.patient||!samePosition(r.patient,expected)||roadSeat(w,l.actor)||inVan(w,l.actor)||bodies.has(l.actor))||v.locked||v.openDoors?.length||v.driver&&v.cargoOpen||v.serviceOpen||v.gloveOpen||towFor(w,v.id)||liftedVehicle(w,v))throw Error('Повреждена физическая привязка носилок '+v.id)
  roots.add(l.root);if(!l.dead)bodies.add(l.actor)
 }
 for(const body of w.dead)if(body.stretcher!==undefined&&(!body.root||!roots.has(body.root)||!w.roadVehicles?.some(v=>v.id===body.stretcher&&v.stretcher?.root===body.root)))throw Error('Повреждена привязка тела к носилкам')
}
