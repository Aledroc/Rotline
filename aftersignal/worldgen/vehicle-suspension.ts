import type {World} from '../sim.ts'
import type {Ledger,Root,Thing} from '../inventory/model.ts'
import {addRoot,issue,touch,mass} from '../inventory/ledger.ts'
import {roadVehicleLabel,validRoadKind,type RoadVehicle} from './road-vehicle-state.ts'
import {wheelSlots,type WheelSlot} from './van-wheels.ts'
import {roadGroundSurface,isSoftRoad} from './vehicle-tread-surface.ts'
import {streetsOf} from './transport.ts'
import type {Scene,Position} from './scene.ts'
import type {VehicleHandling} from './van-dynamics.ts'
import {emit} from '../sound/events.ts'
import {level} from '../characters/growth.ts'

export type ShockMount={mounted:Record<WheelSlot,string>,generation:Record<WheelSlot,number>,min:number,wear:number}
export const shockKey=(id:string)=>id+'/suspension-installed'
const kind='auto_12'
function part(s:Ledger,r:ShockMount|undefined,key:string,slot:WheelSlot):Thing|undefined{
 const p=r&&s.items[r.mounted[slot]];return p?.definitionId===kind&&p.parent===key&&p.count===1?p:undefined
}
export const roadShock=(s:Ledger,v:Pick<RoadVehicle,'id'>,slot:WheelSlot)=>part(s,s.roadShocks?.[v.id],shockKey(v.id),slot)
export const vanShock=(s:Ledger,slot:WheelSlot)=>part(s,s.van.shocks,'van/installed',slot)
export function syncShockMin(s:Ledger,r:ShockMount,key:string){
 r.min=Math.min(part(s,r,key,'fl')?.durability??0,part(s,r,key,'fr')?.durability??0,part(s,r,key,'rl')?.durability??0,part(s,r,key,'rr')?.durability??0)
}
function valid(s:Ledger,r:ShockMount,key:string,whole=false){
 const root=s.roots[key];if(!r||!root||root.kind!=='installed'||root.owner||root.where||!r.mounted||!r.generation||Object.keys(r.mounted).length!==4||Object.keys(r.generation).length!==4||!Number.isFinite(r.min)||r.min<0||r.min>100||!Number.isFinite(r.wear)||r.wear<0||r.wear>=.1)return false
 const p=wheelSlots.map(slot=>part(s,r,key,slot))
 return p.every((v,i)=>!!v&&root.contents.includes(v.id)&&Number.isSafeInteger(r.generation[wheelSlots[i]])&&r.generation[wheelSlots[i]]>=0)&&new Set(p.map(v=>v?.id)).size===4&&(!whole||root.contents.length===4)
}
export function validVanShocks(s:Ledger){
 if(!s.van.shocks){const id=s.equipment.auto_12,p=id?s.items[id]:undefined;return !id||p?.definitionId===kind&&p.parent==='van/installed'&&p.count===1}
 return !s.equipment.auto_12&&valid(s,s.van.shocks,'van/installed')
}
export function validRoadShocks(s:Ledger){
 const m=s.roadShocks,roots=Object.values(s.roots).filter(r=>r.id.endsWith('/suspension-installed'))
 if(m===undefined)return !roots.length
 if(!m||typeof m!=='object'||Array.isArray(m)||Object.keys(m).length!==roots.length)return false
 return roots.every(r=>{const id=r.id.slice(0,-'/suspension-installed'.length),kind=id.split('/')[1];return validRoadKind(kind)&&new RegExp('^road/'+kind+'/[1-9][0-9]?$').test(id)&&valid(s,m[id],r.id,true)})
}
function initialize(s:Ledger,root:Root,legacy?:Thing):ShockMount{
 const mounted={} as Record<WheelSlot,string>;for(const slot of wheelSlots)mounted[slot]=slot==='fl'&&legacy?legacy.id:issue(s,root,kind).id
 const r={mounted,generation:{fl:0,fr:0,rl:0,rr:0},min:100,wear:0};syncShockMin(s,r,root.id);return r
}
export function initializeVanShocks(w:World){
 const s=w.store;if(!w.geo||!s)return
 if(s.van.shocks){if(!validVanShocks(s))throw Error('Повреждена подвеска фургона');syncShockMin(s,s.van.shocks,'van/installed');return}
 if(!validVanShocks(s))throw Error('Некорректный прежний амортизатор')
 const root=s.roots['van/installed'];if(!root)throw Error('Нет узлов фургона')
 const old=s.items[s.equipment.auto_12]??root.contents.map(k=>s.items[k]).find(x=>x?.definitionId===kind&&x.count===1)
 s.van.shocks=initialize(s,root,old);delete s.equipment.auto_12
}
export function initializeRoadShocks(w:World){
 const s=w.store;if(!w.geo||!s)return
 if(!validRoadShocks(s))throw Error('Повреждена подвеска дорожных машин')
 const m=s.roadShocks??={},fleet=w.roadVehicles??[],ids=new Set(fleet.map(v=>v.id));if(Object.keys(m).some(id=>!ids.has(id)))throw Error('Подвеска неизвестной машины')
 for(const v of fleet){const key=shockKey(v.id);if(m[v.id]){syncShockMin(s,m[v.id],key);continue}m[v.id]=initialize(s,addRoot(s,key,'installed',roadVehicleLabel(v)+' · подвеска'))}
 if(fleet.length||s.roadShocks)s.roadShocks=m
}
/** Exact physical cargo mass from the existing ledger, recalculated only
 * when that actual root revision changes. Per-root WeakMap dies on restore.
 * Player/passenger body weight is deliberately not invented. */
const payloads=new WeakMap<Root,{rev:number,ratio:number}>()
export function payloadRatio(s:Ledger|undefined,key:string){
 const root=s?.roots[key];if(!s||!root||!root.contents.length||root.maxLoadG<=0)return 0
 const old=payloads.get(root);if(old?.rev===root.rev)return old.ratio
 const ratio=Math.max(0,Math.min(1,mass(s,root)/root.maxLoadG));payloads.set(root,{rev:root.rev,ratio});return ratio
}
export const roadPayload=(w:World,v:RoadVehicle)=>w.store?payloadRatio(w.store,v.id+'/cargo'):(v.payloadPct??0)/100
export const vanPayload=(w:World)=>w.store?payloadRatio(w.store,'van/trunk'):(w.vehicleStatus?.payloadPct??0)/100
export const payloadFuel=(ratio:number)=>1+.25*ratio
const deficit=(n:number)=>Math.max(0,Math.min(1,(65-n)/65))
export const roadShockWeak=(w:World,v:RoadVehicle)=>w.store?((w.store.roadShocks?.[v.id]?.min??100)<65):!!v.shockWeak
export const vanShockWeak=(w:World)=>w.store?((w.store.van.shocks?.min??100)<65):!!w.vehicleStatus?.shockWeak
/** Avoid an expensive terrain scan on every physics substep. Position moves
 * at most half a metre before a new indexed OSM road material query. Deck
 * or scene transition invalidates immediately. Water/walls are handled by
 * the original swept physical guard, not this handling layer. */
const surfaces=new WeakMap<object,{scene:Scene,x:number,y:number,deck:number,surface:string|undefined}>()
export function vehicleGroundSurface(scene:Scene,v:Position):string|undefined{
 if(v.track){surfaces.delete(v);return streetsOf(scene).byLane.get(v.track.lane)?.surface??''}
 const old=surfaces.get(v);if(old?.scene===scene&&old.deck===(v.level??0)&&(v.x-old.x)**2+(v.y-old.y)**2<=.25)return old.surface
 const surface=roadGroundSurface(scene,v)
 surfaces.set(v,{scene,x:v.x,y:v.y,deck:v.level??0,surface});return surface
}
export function roughVehicleSurface(scene:Scene,v:Position){
 if(v.track){surfaces.delete(v);return false}
 const surface=vehicleGroundSurface(scene,v);return surface===undefined||isSoftRoad(surface)
}
/** Load reduces acceleration/braking; worn shock absorption lowers target
 * speed and steering response, especially over actual rough surfaces and
 * with a loaded trunk. The shared swept kernel still owns actual position. */
export function suspensionHandling(load:number,condition:number,rough:boolean):VehicleHandling|undefined{
 const d=deficit(condition);if(!load&&!d)return
 return {accel:1/(1+.50*load)*(1-(rough?.20:.06)*d),brake:1/(1+.35*load)*(1-(rough?.25:.05)*d),
  targetSpeed:1-(rough?.40:.12)*d*(.7+.3*load),steer:1-(rough?.32:.08)*d*(.8+.2*load)}
}
export function flushShockWear(s:Ledger,r:ShockMount|undefined,key:string){
 if(!r||!r.wear)return
 const wear=r.wear;r.wear=0;let changed:Thing[]|undefined
 for(const slot of wheelSlots){const p=part(s,r,key,slot);if(!p)continue;const before=Math.floor(p.durability);p.durability=Math.max(0,p.durability-wear*(slot.startsWith('f')?1.1:.9));if(Math.floor(p.durability)!==before)(changed??=[]).push(p)}
 if(changed)touch(s,...changed);syncShockMin(s,r,key)
}
const clunks=new WeakMap<object,{distance:number,last:number}>()
export function accumulateShockTravel(w:World,v:Position&{speed?:number},r:ShockMount|undefined,key:string,metres:number,rough:boolean,load:number,driver?:string){
 const s=w.store;if(!s||!r||!Number.isFinite(metres)||metres<=0)return
 // Direct drive callers already checked actual driver identity. A trained
 // driver reduces only the cargo surcharge. A towed body has no driver
 // argument, and base terrain wear/impacts/handling always stay identical.
 const extra=load&&driver&&w.players[driver]&&level(w.players[driver],'driving')>=7?load*.25:load
 r.wear+=metres*(rough?.005:.001)*(1+extra);if(r.wear>=.1)flushShockWear(s,r,key)
 if(!rough||r.min>=65||Math.abs(v.speed??0)<1.5){clunks.delete(v);return}
 let t=clunks.get(v);if(!t)clunks.set(v,t={distance:0,last:-Infinity});t.distance+=metres
 if(t.distance>=4&&w.t-t.last>=20){t.distance=0;t.last=w.t;emit(w,{x:v.x,y:v.y,level:v.level,track:v.track,t:w.t,type:'suspension',radius:8})}
}
export function impactShocks(w:World,r:ShockMount|undefined,key:string,speed:number,front:boolean,rear:boolean){
 const s=w.store;if(!s||!r||Math.abs(speed)<=6||!front&&!rear)return
 flushShockWear(s,r,key);const damage=Math.round(Math.abs(speed)*1.6),changed:Thing[]=[]
 for(const k of (front?['fl','fr']:['rl','rr']) as WheelSlot[]){const p=part(s,r,key,k);if(p&&p.durability>0){p.durability=Math.max(0,p.durability-damage);changed.push(p)}}
 if(changed.length)touch(s,...changed);syncShockMin(s,r,key)
}
