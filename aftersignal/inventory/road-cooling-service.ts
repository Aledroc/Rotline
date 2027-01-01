import type {World} from '../sim.ts'
import {nearRoadVehicle} from '../worldgen/road-control.ts'
import {roadElectricalReach} from './road-electrical-service.ts'
import {roadCoolingKey,roadRadiator,roadCoolantCapacity,roadCoolingTemperature} from '../worldgen/road-cooling.ts'
import {owned,wear,ground,refresh,rollDrops} from './actors.ts'
import {rootOf,move} from './ledger.ts'
import {drain} from './care.ts'
import {practice} from '../characters/growth.ts'
import {contextId} from '../interiors/context.ts'
import type {RoadVehicle} from '../worldgen/road-vehicle-state.ts'
import type {Thing} from './model.ts'
export type RoadCoolingServiceView={radiator:number,tempC:number,coolantMl:number,capacityMl:number,hot:boolean,replace:string,pour:string}
export function roadCoolingServiceView(w:World,id:string,v:RoadVehicle):RoadCoolingServiceView|undefined{
 const s=w.store,r=s?.roadCooling?.[v.id],p=s&&roadRadiator(s,v);if(!s||!r||!p||!v.serviceOpen||nearRoadVehicle(w,id)!==v||!roadElectricalReach(w,id,v))return
 const ticket=(kind:'replace'|'pour')=>contextId('road-cooling',v.id,v.revision,r.generation,kind)
 return {radiator:Math.floor(p.durability),tempC:Math.round(r.temp),coolantMl:r.coolant,capacityMl:roadCoolantCapacity(v.kind),hot:r.temp>=95,replace:ticket('replace'),pour:ticket('pour')}
}
export const roadCoolingOption=(v:unknown)=>typeof v==='string'&&v.startsWith('["road-cooling",')
function parse(raw:unknown){
 if(!roadCoolingOption(raw)||typeof raw!=='string'||raw.length>200)return
 try{const a=JSON.parse(raw);if(!Array.isArray(a)||a.length!==5||a[0]!=='road-cooling'||typeof a[1]!=='string'||!Number.isSafeInteger(a[2])||!Number.isSafeInteger(a[3])||!['replace','pour'].includes(a[4]))return;return {id:a[1] as string,revision:a[2] as number,generation:a[3] as number,kind:a[4] as 'replace'|'pour'}}catch{return}
}
/** Exact existing V and inventory reservation. Actual radiator donor/old
 * item and actual coolant container are different physical transactions. */
export function serviceRoadCooling(w:World,id:string,item:Thing,raw:unknown){
 const s=w.store,p=w.players[id],ref=parse(raw);if(!s||!p||!ref)return 'NO_ACCESS'
 const v=nearRoadVehicle(w,id),r=v&&s.roadCooling?.[v.id];if(!v||v.id!==ref.id||!r||v.revision!==ref.revision||r.generation!==ref.generation)return 'STALE_CONTAINER'
 if(!v.serviceOpen||!roadElectricalReach(w,id,v)||s.items[item.id]!==item||rootOf(s,item).owner!==id||item.bound||item.keyOwner||item.durability<=0||p.carry.hands>=2&&rootOf(s,item).kind!=='hands')return 'NO_ACCESS'
 if(roadCoolingTemperature(w,v)>=95)return 'Мотор горячий · дайте ему остыть'
 if(ref.kind==='pour'){
  const f=item.fluid;if(!f||f.type!=='garage_11'||f.ml<=0||item.ration)return 'Нужна охлаждающая жидкость'
  const amount=Math.min(f.ml,1000,Math.max(0,roadCoolantCapacity(v.kind)-r.coolant));if(!amount||!drain(s,item,amount))return 'NO_VOLUME'
  r.coolant+=amount;r.generation++;refresh(w,id);return ''
 }
 const old=roadRadiator(s,v),target=s.roots[roadCoolingKey(v.id)];if(!old||!target||old===item||item.definitionId!=='auto_05'||item.count!==1)return 'INCOMPATIBLE'
 const tool=owned(s,id,'tools_04').find(x=>x.durability>0);if(!tool)return 'Нужен гаечный ключ'
 const floor=ground(s,p),into=move(s,item,target,1,{preview:true}).code,out=move(s,old,floor,1,{preview:true}).code;if(into||out)return into||out
 if(move(s,old,floor).code)return 'NO_VOLUME'
 const result=move(s,item,target);if(result.code){move(s,old,target,1,{internal:true});return result.code}
 r.part=item.id;r.generation++;wear(s,tool,.4)
 practice(w,id,{skill:'mechanics',op:'service',object:v.id+'/radiator',source:'Замена радиатора',kind:'expert'})
 refresh(w,id);rollDrops(w);return ''
}
