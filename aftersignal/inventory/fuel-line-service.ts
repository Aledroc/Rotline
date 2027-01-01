import type {World} from '../sim.ts'
import type {Thing} from './model.ts'
import type {RoadVehicle} from '../worldgen/road-vehicle-state.ts'
import {fuelLineCondition,fuelLineLeakRate,fuelLinePrice} from '../worldgen/fuel-line.ts'
import {roadCoolingTemperature} from '../worldgen/road-cooling.ts'
import {coolingTemperature} from '../worldgen/van-cooling.ts'
import {seatRevision,vanCount} from '../worldgen/van-seats.ts'
import {nearRoadVehicle} from '../worldgen/road-control.ts'
import {roadElectricalReach} from './road-electrical-service.ts'
import {vanHoodOpen,vanHoodGeneration,vanHoodReach} from './van-hood.ts'
import {lockGeneration} from './van-lock.ts'
import {contextId} from '../interiors/context.ts'
import {consume,rootOf,touch} from './ledger.ts'
import {owned,wear,refresh} from './actors.ts'
import {practice} from '../characters/growth.ts'

export type FuelLineServiceView={condition:number,rate:number,hot:boolean,option:string}
export const fuelLineOption=(raw:unknown)=>typeof raw==='string'&&(raw.startsWith('["road-fuel-line",')||raw.startsWith('["van-fuel-line",'))
export const vanFuelLineToken=(w:World)=>contextId('van-fuel-line',seatRevision(w),lockGeneration(w),vanHoodGeneration(w),fuelLineCondition(w.store?.van.fuelLine))
const roadToken=(v:RoadVehicle)=>contextId('road-fuel-line',v.id,v.revision,fuelLineCondition(v.fuelLine))
export function roadFuelLineServiceView(w:World,id:string,v:RoadVehicle):FuelLineServiceView|undefined{
 if(!w.store||nearRoadVehicle(w,id)!==v||!v.serviceOpen||!roadElectricalReach(w,id,v))return
 return {condition:fuelLineCondition(v.fuelLine),rate:fuelLineLeakRate(v.fuelLine),hot:roadCoolingTemperature(w,v)>=95,option:roadToken(v)}
}
const material=(v:Thing,def:string,n:number)=>v.definitionId===def&&v.durability>0&&v.count>=n&&!v.contents.length&&!v.magRounds&&!v.bound&&!v.keyOwner
/** Finite repair of this circuit only; no item or fuel refund, and no
 * unauthorized action through a stale service panel, moved or locked car. */
export function serviceFuelLine(w:World,id:string,tube:Thing,raw:unknown){
 const s=w.store,p=w.players[id],price=fuelLinePrice;if(!s||!p||!fuelLineOption(raw))return 'NO_ACCESS'
 const isVan=(raw as string).startsWith('["van-fuel-line",'),v=isVan?undefined:nearRoadVehicle(w,id)
 if(isVan?vanFuelLineToken(w)!==raw:!v||roadToken(v)!==raw)return 'STALE_CONTAINER'
 if(isVan?(!vanHoodOpen(w)||!vanHoodReach(w,id)||!!vanCount(w)):(!v!.serviceOpen||!roadElectricalReach(w,id,v!)))return 'NO_ACCESS'
 if((isVan?coolingTemperature(w):roadCoolingTemperature(w,v!))>=95)return 'Мотор горячий · дайте ему остыть'
 if(s.items[tube.id]!==tube||rootOf(s,tube).owner!==id||!material(tube,'salvage_13',price.tube))return 'INCOMPATIBLE'
 if(p.carry.hands>=2)return 'NEED_HANDS'
 if(fuelLineCondition(isVan?s.van.fuelLine:v!.fuelLine)>=price.condition)return 'NO_NEED'
 const fastener=owned(s,id,'salvage_12').find(x=>material(x,'salvage_12',price.fastener)),wrench=owned(s,id,'tools_04').find(x=>x.durability>0)
 if(!fastener||!wrench||s.items[fastener.id]!==fastener||rootOf(s,fastener).owner!==id)return 'Нужны трубка, крепёж и гаечный ключ'
 if(!consume(s,tube,price.tube)||!consume(s,fastener,price.fastener))return 'NO_STOCK'
 if(isVan){s.van.fuelLine=price.condition;const root=s.roots['van/installed'];if(root)touch(s,root)}else v!.fuelLine=price.condition
 wear(s,wrench,.4);practice(w,id,{skill:'mechanics',op:'service',object:isVan?'van/fuel-line':v!.id+'/fuel-line',source:'Ремонт топливной линии',kind:'expert'});refresh(w,id);return ''
}
