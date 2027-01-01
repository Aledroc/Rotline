import {closeRoadDoors} from './road-door.ts'
import type {World} from '../sim.ts'
import {visible} from '../sim.ts'
import type {Position} from '../worldgen/scene.ts'
import {roadDoorCandidates,roadDoorPoint,nearRoadVehicle} from '../worldgen/road-control.ts'
import {roadCount,roadPrototype,roadVehicleLabel,sameDeck,validRoadKind,type RoadVehicle} from '../worldgen/road-vehicle-state.ts'
import {nearRoadWindow,roadWindowPoint,roadWindowRead,type RoadWindowSlot} from '../worldgen/road-windows.ts'
import {inAnyVehicle} from '../worldgen/van-seats.ts'
import {roadCargoKey,roadCargoPoint,closeRoadCargo} from './road-cargo.ts'
import {closeRoadServicePanel} from './road-service-panel.ts'
import type {Ledger,Thing} from './model.ts'
import {addRoot,issue,line,touch} from './ledger.ts'
import {owned,notify} from './actors.ts'
import {setLid} from './climate.ts'
import {emit} from '../sound/events.ts'
import {contextId,type PrimaryTicket} from '../interiors/context.ts'
import type {LockMode} from './van-lock.ts'

export const roadGloveKey=(v:Pick<RoadVehicle,'id'>)=>v.id+'/glove'
export const roadGloveVehicle=(w:World,key:string)=>(w.roadVehicles??[]).find(v=>roadGloveKey(v)===key)
const shape={capacityMl:5000,lengthMm:320,maxLoadG:4000,searchMs:600,tableVersion:2,profile:'glove'} as const
export function roadKeyLabel(id:string|undefined){
 if(!id)return
 const [prefix,kind,num,...extra]=id.split('/')
 if(prefix==='road'&&validRoadKind(kind)&&/^[1-9][0-9]?$/.test(num??'')&&!extra.length)return roadPrototype(kind).label+' '+num.padStart(2,'0')
}
/** An immutable physical key identity belongs to each real road car. A lost
 * key stays lost; legacy absent roots receive just this one new key, never a
 * random stock reroll, free personal loot or any change to the original van. */
export function validRoadLocks(s:Ledger){
 const records=s.roadLocks
 if(records!==undefined&&(!records||typeof records!=='object'||Array.isArray(records)))return false
 const ids=new Set<string>()
 for(const [id,key] of Object.entries(records??{})){
  const b=s.roots[roadGloveKey({id})],v=s.items[key]
  if(!roadKeyLabel(id)||typeof key!=='string'||!/^i[0-9a-z]+$/.test(key)||parseInt(key.slice(1),36)>s.serial||ids.has(key)||!b||b.kind!=='vehicle'||b.owner||b.where||Object.entries(shape).some(([k,value])=>b[k as keyof typeof shape]!==value)||typeof b.open!=='boolean'||typeof b.opened!=='boolean'||b.open&&!b.opened)return false
  if(v&&(v.definitionId!=='pocket_02'||v.keyOwner!==id||v.count!==1||v.bound))return false
  ids.add(key)
 }
 for(const b of Object.values(s.roots))if(b.id.startsWith('road/')&&b.id.endsWith('/glove')&&!Object.hasOwn(records??{},b.id.slice(0,-6)))return false
 for(const item of Object.values(s.items))if(item.keyOwner?.startsWith('road/')&&records?.[item.keyOwner]!==item.id)return false
 return true
}
export function initializeRoadLocks(w:World){
 const s=w.store;if(!s||!w.roadVehicles?.length)return
 const records=s.roadLocks??={}
 for(const v of w.roadVehicles){const key=roadGloveKey(v),b=s.roots[key]
  if(Object.hasOwn(records,v.id)){
   if(!b||!!b.open!==!!v.gloveOpen||v.locked&&(b.open||v.serviceOpen||v.cargoOpen&&roadPrototype(v.kind).cargo.bedEnd===undefined))throw Error('Повреждён доступ автомобиля '+v.id)
   continue
  }
  if(b||v.locked||v.gloveOpen)throw Error('Потерян ключ / бардачок '+v.id)
  const root=addRoot(s,key,'vehicle',roadVehicleLabel(v)+' · Бардачок',{...shape,opened:false,open:false})
  const k=issue(s,root,'pocket_02',1,w.t);k.keyOwner=v.id;records[v.id]=k.id;touch(s,k)
 }
}
const parked=(w:World,id:string,v:RoadVehicle)=>{const p=w.players[id];return !!(p?.online&&p.hp>0&&!p.vital.down&&!p.vital.deceased&&!p.carry.cart&&!inAnyVehicle(w,id)&&!roadCount(v)&&Math.abs(v.speed)<=.05&&sameDeck(v,p)&&visible(w,p,v,false))}
/** Glove access from an actual front side entrance, not rear windows, a
 * different car or a UI-selected root; this matches the existing van UX. */
export function roadGlovePoint(w:World,id:string,v:RoadVehicle):Position|undefined{
 if(!parked(w,id,v))return
 const p=w.players[id],seat=roadDoorCandidates(v,p).find(n=>n<2)
 if(seat===undefined)return
 const q=roadDoorPoint(v,seat);return visible(w,p,q,false)?q:undefined
}
export function openRoadGlove(w:World,v:RoadVehicle){
 if(v.gloveOpen)return
 v.gloveOpen=true;v.revision++;emit(w,{x:v.x,y:v.y,level:v.level,track:v.track,t:w.t,type:'use',action:'open',radius:2})
}
export function closeRoadGlove(w:World,v:RoadVehicle){
 const b=w.store?.roots[roadGloveKey(v)];if(!b?.open)return
 setLid(w,b,false);delete v.gloveOpen;v.revision++;emit(w,{x:v.x,y:v.y,level:v.level,track:v.track,t:w.t,type:'use',action:'close',radius:2})
}
export function roadLockReach(w:World,id:string,v:RoadVehicle):{point:Position,handle:boolean,pane?:RoadWindowSlot}|undefined{
 if(!parked(w,id,v))return
 const p=w.players[id],seat=roadDoorCandidates(v,p)[0],door=seat===undefined?undefined:roadDoorPoint(v,seat),rear=roadPrototype(v.kind).cargo.bedEnd===undefined?roadCargoPoint(w,id,v):undefined,pane=nearRoadWindow(v,p),window=pane?roadWindowPoint(v,pane):undefined
 const handle=door&&visible(w,p,door,false)?door:rear,glass=window&&visible(w,p,window,false)?window:undefined
 const point=handle??glass;return point?{point,handle:!!handle,pane:glass?pane:undefined}:undefined
}
export const projectedRoadKey=(w:World,id:string,v:RoadVehicle)=>!!w.players[id]?.accessKeys?.includes(v.id)
export function physicalRoadKey(s:Ledger,id:string,v:Thing,vehicle=v.keyOwner){
 if(!vehicle||!roadKeyLabel(vehicle)||s.roadLocks?.[vehicle]!==v.id||s.items[v.id]!==v||v.definitionId!=='pocket_02'||v.keyOwner!==vehicle||v.count!==1||v.durability<=0||v.bound)return false
 const path=line(s,v),root=path.at(-1)!
 return 'kind'in root&&root.owner===id&&root.kind!=='loaded'&&!root.unavailable&&path.every(b=>!('sealed'in b&&b.sealed))
}
/** Exact existing revision protects all interactions; no new protocol or
 * per-tick scan. Unenclosed beds remain accessible when the cab is locked. */
export function setRoadLock(w:World,id:string,v:RoadVehicle,mode:LockMode,expected:number,key?:Thing){
 const s=w.store,reach=roadLockReach(w,id,v)
 if(!s||!w.roadVehicles?.includes(v)||!s.roadLocks?.[v.id]||!reach)return 'Подойдите к двери остановленного пустого автомобиля'
 if(v.revision!==expected)return 'STALE_CONTAINER'
 if(mode==='breach'){
  if(!v.locked||!reach.pane||!roadWindowRead(w,v,reach.pane).open)return 'Нужно открытое или разбитое пассажирское стекло'
 }else if(!reach.handle||!(key?physicalRoadKey(s,id,key,v.id):owned(s,id,'pocket_02').some(k=>physicalRoadKey(s,id,k,v.id))))return 'Нужен ключ именно этого автомобиля и доступная дверь'
 const locked=mode==='lock';if(!!v.locked===locked)return ''
 if(locked&&!closeRoadDoors(w,v,id))return 'Сначала освободите боковые двери'
 if(locked){closeRoadCargo(w,v);closeRoadGlove(w,v);closeRoadServicePanel(w,v);v.locked=true}else delete v.locked
 v.revision++;const roots=[roadCargoKey(v),roadGloveKey(v)].flatMap(k=>s.roots[k]?[s.roots[k]]:[]);if(roots.length)touch(s,...roots)
 emit(w,{...reach.point,t:w.t,type:'use',action:'unlock',radius:3});const bed=roadPrototype(v.kind).cargo.bedEnd!==undefined
 notify(w,id,roadVehicleLabel(v)+(locked?' · заперт'+(bed?' · открытый кузов доступен':''):mode==='breach'?' · открыт, стекло не восстановлено':' · открыт ключом'),5);return ''
}
export function roadLockedPrompt(w:World,id:string,v:RoadVehicle):(PrimaryTicket&{run:()=>unknown})|undefined{
 if(!v.locked||nearRoadVehicle(w,id)!==v)return
 const reach=roadLockReach(w,id,v),has=projectedRoadKey(w,id,v),rev=v.revision
 const reason=!reach?.handle?'Автомобиль заперт · подойдите к двери':!has?'Нужен ключ этого автомобиля · V: варианты':undefined
 return {context:contextId('road-lock',v.id,rev,reach?.handle,has),label:reason?'Автомобиль заперт':'Отпереть автомобиль ключом',reason,run:()=>setRoadLock(w,id,v,'unlock',rev)}
}
