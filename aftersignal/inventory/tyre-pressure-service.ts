import {liftedWheel} from '../worldgen/wheel-hardware-state.ts'
import type {World} from '../sim.ts'
import type {Thing} from './model.ts'
import type {RoadVehicle} from '../worldgen/road-vehicle-state.ts'
import {nearRoadVehicle} from '../worldgen/road-control.ts'
import {roadWheelReach} from './road-wheel-service.ts'
import {roadWheelPart,syncRoadWheelCondition} from '../worldgen/road-wheels.ts'
import {wheelAt,syncWheelCondition,wheelLabel,type WheelSlot} from '../worldgen/van-wheels.ts'
import {vanShockReach,vanShockPoint} from './shock-service.ts'
import {seatRevision} from '../worldgen/van-seats.ts'
import {lockGeneration} from './van-lock.ts'
import {vanHoodGeneration} from './van-hood.ts'
import {tyrePressure,tyrePressureBand,setTyrePressure} from '../worldgen/tyre-pressure-state.ts'
import {contextId} from '../interiors/context.ts'
import {rootOf,touch} from './ledger.ts'
import {notify,refresh,wear} from './actors.ts'
import {practice} from '../characters/growth.ts'
export type TyrePressureRead={band:string,punctured:boolean,canPump:boolean,destroyed:boolean,measure:string,pump:string}
type Mode='measure'|'pump'
const roadToken=(v:RoadVehicle,k:WheelSlot,g:number,mode:Mode)=>contextId('road-tyre-pressure',v.id,v.revision,k,g,mode)
const vanToken=(w:World,k:WheelSlot,g:number,mode:Mode)=>contextId('van-tyre-pressure',seatRevision(w),lockGeneration(w),vanHoodGeneration(w),k,g,mode)
export const tyrePressureOption=(v:unknown)=>typeof v==='string'&&(v.startsWith('["road-tyre-pressure",')||v.startsWith('["van-tyre-pressure",'))
export function pressureRead(w:World,v:RoadVehicle|undefined,k:WheelSlot,p:Thing,g:number):TyrePressureRead{
 const n=tyrePressure(p),destroyed=p.durability<=0,token=(mode:Mode)=>v?roadToken(v,k,g,mode):vanToken(w,k,g,mode)
 return {band:destroyed?'Разрушена':tyrePressureBand(n),punctured:!!p.tyrePunctured,canPump:!destroyed&&!p.tyrePunctured&&n<100,destroyed,measure:token('measure'),pump:token('pump')}
}
/** Timed existing inventory UseItem authority; no measurement before the
 * physical tool action, actual reached wheel and generation on completion. */
export function serviceTyrePressure(w:World,id:string,tool:Thing,raw:unknown):{code:string,message?:string}{
 const s=w.store,p=w.players[id],mode:Mode|undefined=tool.definitionId==='garage_05'?'measure':tool.definitionId==='garage_03'?'pump':undefined
 if(!s||!p||!mode||!tyrePressureOption(raw))return {code:'NO_ACCESS'}
 const isVan=(raw as string).startsWith('["van-tyre-pressure",'),v=isVan?undefined:nearRoadVehicle(w,id),k=isVan?vanShockReach(w,id):v&&roadWheelReach(w,id,v);if(!k)return {code:'NO_ACCESS'}
 if(liftedWheel(s,v?.id??'van'))return {code:'Машина на домкрате · завершите работу через V'}
 const part=isVan?wheelAt(s,k):roadWheelPart(s,v!,k),gen=isVan?s.van.wheelGeneration:s.roadWheels?.[v!.id]?.generation;if(!part||!gen)return {code:'NO_TARGET'}
 if((isVan?vanToken(w,k,gen[k],mode):roadToken(v!,k,gen[k],mode))!==raw)return {code:'STALE_CONTAINER'}
 if(s.items[tool.id]!==tool||rootOf(s,tool).owner!==id||tool.bound||tool.keyOwner||tool.count!==1||tool.durability<=0||p.carry.hands>=2&&rootOf(s,tool).kind!=='hands')return {code:'NO_ACCESS'}
 if(part.durability<=0)return {code:'Шина разрушена · замените её'}
 const old=tyrePressure(part),label=wheelLabel[k]
 if(mode==='measure'){
  const message='Манометр · '+label.toLocaleLowerCase('ru')+': '+old+'% нормы'+(part.tyrePunctured?' · прокол, давление падает':' · герметична');notify(w,id,message,8)
  const prefix='Манометр: '+(isVan?'Фургон':v!.id)+' · '+label;p.notes=[...(p.notes??[]).filter(n=>!n.startsWith(prefix)),prefix+' · '+old+'%'+(part.tyrePunctured?' · прокол':'')].slice(-30)
  return {code:'',message}
 }
 if(part.tyrePunctured)return {code:'Сначала залатайте прокол'}
 if(old>=100)return {code:'NO_NEED'}
 setTyrePressure(part,old+30);gen[k]++;touch(s,part);wear(s,tool,.15);if(isVan)syncWheelCondition(s);else syncRoadWheelCondition(s,v!);refresh(w,id)
 practice(w,id,{skill:'mechanics',op:'service',object:(isVan?'van':v!.id)+'/tyre-pressure/'+k,source:'Накачана шина',kind:'expert'})
 return {code:'',message:label+' · давление '+tyrePressure(part)+'% нормы'}
}
