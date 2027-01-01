import type {World} from '../sim.ts'
import {nearRoadVehicle} from '../worldgen/road-control.ts'
import {roadElectricalReach} from './road-electrical-service.ts'
import {roadOilKey,roadOilFilter,roadOilCapacity,roadOilHealthy,roadOilPressure} from '../worldgen/road-oil.ts'
import {roadCoolingTemperature} from '../worldgen/road-cooling.ts'
import {engineServicePrice} from '../worldgen/van-oil.ts'
import {owned,wear,ground,refresh,rollDrops} from './actors.ts'
import {rootOf,move,consume} from './ledger.ts'
import {drain} from './care.ts'
import {practice} from '../characters/growth.ts'
import {contextId} from '../interiors/context.ts'
import type {RoadVehicle} from '../worldgen/road-vehicle-state.ts'
import type {Thing} from './model.ts'
export type RoadOilServiceView={filter:number,engine:number,pressure:number,oilMl:number,capacityMl:number,healthyMl:number,hot:boolean,replace:string,pour:string,repair:string}
export function roadOilServiceView(w:World,id:string,v:RoadVehicle):RoadOilServiceView|undefined{
 const s=w.store,r=s?.roadOil?.[v.id],p=s&&roadOilFilter(s,v);if(!s||!r||!p||!v.serviceOpen||nearRoadVehicle(w,id)!==v||!roadElectricalReach(w,id,v))return
 const ticket=(kind:'replace'|'pour'|'repair')=>contextId('road-oil',v.id,v.revision,r.generation,kind)
 return {filter:Math.floor(p.durability),engine:Math.floor(r.engine),pressure:Math.floor(roadOilPressure(w,v)*100),oilMl:r.oil,capacityMl:roadOilCapacity(v.kind),healthyMl:roadOilHealthy(v.kind),hot:roadCoolingTemperature(w,v)>=95,replace:ticket('replace'),pour:ticket('pour'),repair:ticket('repair')}
}
export const roadOilOption=(v:unknown)=>typeof v==='string'&&v.startsWith('["road-oil",')
function parse(raw:unknown){
 if(!roadOilOption(raw)||typeof raw!=='string'||raw.length>200)return
 try{const a=JSON.parse(raw);if(!Array.isArray(a)||a.length!==5||a[0]!=='road-oil'||typeof a[1]!=='string'||!Number.isSafeInteger(a[2])||!Number.isSafeInteger(a[3])||!['replace','pour','repair'].includes(a[4]))return;return {id:a[1] as string,revision:a[2] as number,generation:a[3] as number,kind:a[4] as 'replace'|'pour'|'repair'}}catch{return}
}
/** Distinct real service operations: actual donor exchange, finite fluid,
 * or existing native material-based limited engine service. */
export function serviceRoadOil(w:World,id:string,item:Thing,raw:unknown){
 const s=w.store,p=w.players[id],ref=parse(raw);if(!s||!p||!ref)return 'NO_ACCESS'
 const v=nearRoadVehicle(w,id),r=v&&s.roadOil?.[v.id];if(!v||v.id!==ref.id||!r||v.revision!==ref.revision||r.generation!==ref.generation)return 'STALE_CONTAINER'
 if(!v.serviceOpen||!roadElectricalReach(w,id,v)||s.items[item.id]!==item||rootOf(s,item).owner!==id||item.bound||item.keyOwner||item.durability<=0||p.carry.hands>=2&&rootOf(s,item).kind!=='hands')return 'NO_ACCESS'
 if(roadCoolingTemperature(w,v)>=95)return 'Мотор горячий · дайте ему остыть'
 if(ref.kind==='pour'){
  const f=item.fluid;if(!f||f.type!=='garage_10'||f.ml<=0||item.ration)return 'Нужно моторное масло'
  const amount=Math.min(f.ml,1000,Math.max(0,roadOilCapacity(v.kind)-r.oil));if(!amount||!drain(s,item,amount))return 'NO_VOLUME'
  r.oil+=amount;r.generation++;refresh(w,id);return ''
 }
 const tool=owned(s,id,'tools_04').find(x=>x.durability>0);if(!tool)return 'Нужен гаечный ключ'
 const old=roadOilFilter(s,v),target=s.roots[roadOilKey(v.id)]
 if(ref.kind==='repair'){
  const price=engineServicePrice
  if(item.definitionId!=='salvage_14'||item.count<price.gasket||item.contents.length||item.magRounds)return 'INCOMPATIBLE'
  if(p.carry.hands>=2)return 'NEED_HANDS'
  if(r.engine>=price.cap)return 'NO_NEED'
  if((old?.durability??0)<35)return 'Сначала замените масляный фильтр'
  if(r.oil<roadOilHealthy(v.kind)+price.oilMl)return 'Недостаточно моторного масла'
  const lube=owned(s,id,'salvage_16').find(x=>x.durability>0&&x.count>=price.lubricant&&!x.contents.length&&!x.magRounds&&!x.bound&&!x.keyOwner)
  if(!lube||s.items[lube.id]!==lube||rootOf(s,lube).owner!==id)return 'Нужна смазка'
  if(!consume(s,item,price.gasket)||!consume(s,lube,price.lubricant))return 'NO_STOCK'
  r.oil-=price.oilMl;r.engine=Math.min(price.cap,r.engine+price.restore);r.generation++;wear(s,tool,.8)
  practice(w,id,{skill:'mechanics',op:'service',object:v.id+'/engine',source:'Восстановлен ресурс двигателя',kind:'expert'});refresh(w,id);return ''
 }
 if(!old||!target||old===item||item.definitionId!=='auto_08'||item.count!==1)return 'INCOMPATIBLE'
 const floor=ground(s,p),into=move(s,item,target,1,{preview:true}).code,out=move(s,old,floor,1,{preview:true}).code;if(into||out)return into||out
 if(move(s,old,floor).code)return 'NO_VOLUME'
 const result=move(s,item,target);if(result.code){move(s,old,target,1,{internal:true});return result.code}
 r.part=item.id;r.generation++;wear(s,tool,.4);practice(w,id,{skill:'mechanics',op:'service',object:v.id+'/oil-filter',source:'Замена масляного фильтра',kind:'expert'});refresh(w,id);rollDrops(w);return ''
}
