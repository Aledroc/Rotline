import type {World} from '../sim.ts'
import type {Thing} from './model.ts'
import {feedDef,feedLabel,feedMin,vanFeedPart,type FeedSlot} from '../worldgen/engine-feed.ts'
import {seatRevision,vanCount} from '../worldgen/van-seats.ts'
import {vanHoodOpen,vanHoodGeneration,vanHoodReach} from './van-hood.ts'
import {lockGeneration} from './van-lock.ts'
import {coolingTemperature} from '../worldgen/van-cooling.ts'
import {rootOf,touch} from './ledger.ts'
import {owned,wear,ground,refresh,rollDrops} from './actors.ts'
import {contextId} from '../interiors/context.ts'
import {practice} from '../characters/growth.ts'
import {exchangeFixedGlass} from './road-front-glass-service.ts'
export const vanFeedOption=(raw:unknown)=>typeof raw==='string'&&raw.startsWith('["van-feed",')
export function vanFeedToken(w:World,slot:FeedSlot){return contextId('van-feed',slot,seatRevision(w),lockGeneration(w),vanHoodGeneration(w),w.store?.van.feedGeneration??0)}
export function serviceVanFeed(w:World,id:string,item:Thing,raw:unknown){
 const s=w.store,p=w.players[id],slot:FeedSlot|undefined=item.definitionId===feedDef.plugs?'plugs':item.definitionId===feedDef.pump?'pump':undefined
 if(!s||!p||!slot||!vanFeedOption(raw))return 'NO_ACCESS'
 if(vanFeedToken(w,slot)!==raw)return 'STALE_CONTAINER'
 if(!vanHoodOpen(w)||!vanHoodReach(w,id)||vanCount(w))return 'Откройте капот остановленного фургона'
 if(coolingTemperature(w)>=95)return 'Мотор горячий · дайте остыть'
 if(s.items[item.id]!==item||rootOf(s,item).owner!==id||item.bound||item.keyOwner||p.carry.hands>=2&&rootOf(s,item).kind!=='hands'||item.count!==1||item.durability<feedMin)return 'INCOMPATIBLE'
 const old=vanFeedPart(s,slot),target=s.roots['van/installed'],tool=owned(s,id,'tools_04').find(x=>x.durability>0)
 if(!old||!target||old===item||item.durability<=old.durability)return 'INCOMPATIBLE'
 if(!tool)return 'Нужен гаечный ключ'
 const result=exchangeFixedGlass(s,item,old,target,ground(s,p));if(result)return result
 s.equipment[feedDef[slot]]=item.id;s.van.feedGeneration=(s.van.feedGeneration??0)+1;wear(s,tool,.4);touch(s,target)
 practice(w,id,{skill:'mechanics',op:'service',object:'van/'+slot,source:feedLabel[slot],kind:'expert'});refresh(w,id);rollDrops(w);return ''
}
