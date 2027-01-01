import type {World} from '../sim.ts'
import type {Thing} from './model.ts'
import {airDef,airLabels,type AirSlot} from '../worldgen/engine-air-spec.ts'
import {vanAirPart} from '../worldgen/engine-air.ts'
import {seatRevision,vanCount} from '../worldgen/van-seats.ts'
import {vanHoodOpen,vanHoodGeneration,vanHoodReach} from './van-hood.ts'
import {lockGeneration} from './van-lock.ts'
import {coolingTemperature} from '../worldgen/van-cooling.ts'
import {rootOf,touch} from './ledger.ts'
import {owned,wear,ground,refresh,rollDrops} from './actors.ts'
import {contextId} from '../interiors/context.ts'
import {practice} from '../characters/growth.ts'
import {exchangeFixedGlass} from './road-front-glass-service.ts'
export const vanAirOption=(raw:unknown)=>typeof raw==='string'&&raw.startsWith('["van-air",')
export function vanAirToken(w:World,slot:AirSlot){return contextId('van-air',slot,seatRevision(w),lockGeneration(w),vanHoodGeneration(w),w.store?.van.airGeneration??0)}
export function serviceVanAir(w:World,id:string,item:Thing,raw:unknown){
 const s=w.store,p=w.players[id],slot:AirSlot|undefined=item.definitionId===airDef.fan?'fan':item.definitionId===airDef.airFilter?'airFilter':undefined
 if(!s||!p||!slot||!vanAirOption(raw))return 'NO_ACCESS'
 if(vanAirToken(w,slot)!==raw)return 'STALE_CONTAINER'
 if(!vanHoodOpen(w)||!vanHoodReach(w,id)||vanCount(w))return 'Откройте капот остановленного фургона'
 if(coolingTemperature(w)>=95)return 'Мотор горячий · дайте остыть'
 if(s.items[item.id]!==item||rootOf(s,item).owner!==id||item.bound||item.keyOwner||p.carry.hands>=2&&rootOf(s,item).kind!=='hands'||item.count!==1||item.durability<=0)return 'INCOMPATIBLE'
 const old=vanAirPart(s,slot),target=s.roots['van/installed'],tool=owned(s,id,'tools_04').find(x=>x.durability>0)
 if(!old||!target||old===item||item.durability<=old.durability)return 'INCOMPATIBLE'
 if(!tool)return 'Нужен гаечный ключ'
 const result=exchangeFixedGlass(s,item,old,target,ground(s,p));if(result)return result
 s.equipment[airDef[slot]]=item.id;s.van.airGeneration=(s.van.airGeneration??0)+1;wear(s,tool,.4);touch(s,target)
 practice(w,id,{skill:'mechanics',op:'service',object:'van/'+slot,source:airLabels[slot],kind:'expert'});refresh(w,id);rollDrops(w);return ''
}
