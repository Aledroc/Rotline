import type {World} from '../sim.ts'
import {nearRoadVehicle} from '../worldgen/road-control.ts'
import {roadElectricalReach} from './road-electrical-service.ts'
import {roadCoolingTemperature} from '../worldgen/road-cooling.ts'
import {frontServicePrice} from '../worldgen/van-body.ts'
import {owned,wear,refresh} from './actors.ts'
import {rootOf,consume} from './ledger.ts'
import {practice} from '../characters/growth.ts'
import {contextId} from '../interiors/context.ts'
import type {RoadVehicle} from '../worldgen/road-vehicle-state.ts'
import type {Thing} from './model.ts'
export type RoadBodyServiceView={condition:number,hot:boolean,option:string}
/** Exact body state token prevents replay even without a new vehicle revision
 * for a parked repair. A collision increments the existing revision. */
export function roadBodyServiceView(w:World,id:string,v:RoadVehicle):RoadBodyServiceView|undefined{
 if(!w.store||nearRoadVehicle(w,id)!==v||!v.serviceOpen||!roadElectricalReach(w,id,v))return
 return {condition:v.condition,hot:roadCoolingTemperature(w,v)>=95,option:contextId('road-body',v.id,v.revision,v.condition)}
}
export const roadBodyOption=(v:unknown)=>typeof v==='string'&&v.startsWith('["road-body",')
function parse(raw:unknown){
 if(!roadBodyOption(raw)||typeof raw!=='string'||raw.length>200)return
 try{const a=JSON.parse(raw);if(!Array.isArray(a)||a.length!==4||a[0]!=='road-body'||typeof a[1]!=='string'||!Number.isSafeInteger(a[2])||!Number.isSafeInteger(a[3]))return;return {id:a[1] as string,revision:a[2] as number,condition:a[3] as number}}catch{return}
}
const validMaterial=(v:Thing,n:number)=>v.durability>0&&v.count>=n&&!v.contents.length&&!v.magRounds&&!v.bound&&!v.keyOwner
export function serviceRoadBody(w:World,id:string,metal:Thing,raw:unknown){
 const s=w.store,p=w.players[id],ref=parse(raw),price=frontServicePrice;if(!s||!p||!ref)return 'NO_ACCESS'
 const v=nearRoadVehicle(w,id);if(!v||v.id!==ref.id||v.revision!==ref.revision||v.condition!==ref.condition)return 'STALE_CONTAINER'
 if(!v.serviceOpen||!roadElectricalReach(w,id,v)||s.items[metal.id]!==metal||rootOf(s,metal).owner!==id||metal.definitionId!=='salvage_11'||!validMaterial(metal,price.metal))return 'NO_ACCESS'
 if(p.carry.hands>=2)return 'NEED_HANDS'
 if(roadCoolingTemperature(w,v)>=95)return 'Мотор горячий · дайте ему остыть'
 if(v.condition>=price.cap)return 'NO_NEED'
 const fastener=owned(s,id,'salvage_12').find(x=>validMaterial(x,price.fastener)),hammer=owned(s,id,'tools_01').find(x=>x.durability>0),wrench=owned(s,id,'tools_04').find(x=>x.durability>0)
 if(!fastener||!hammer||!wrench||s.items[fastener.id]!==fastener||rootOf(s,fastener).owner!==id)return 'Нужны крепёж, молоток и гаечный ключ'
 if(!consume(s,metal,price.metal)||!consume(s,fastener,price.fastener))return 'NO_STOCK'
 v.condition=Math.min(price.cap,v.condition+price.restore);wear(s,hammer,.8);wear(s,wrench,.4)
 practice(w,id,{skill:'mechanics',op:'service',object:v.id+'/body',source:'Восстановлен кузов автомобиля',kind:'expert'});refresh(w,id);return ''
}
