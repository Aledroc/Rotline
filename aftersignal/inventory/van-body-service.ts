import type {World} from '../sim.ts'
import {vanLocked} from './van-lock.ts'
import {visible} from '../sim.ts'
import {nearVanHood} from '../worldgen/van-resources.ts'
import {frontBody,frontServicePrice} from '../worldgen/van-body.ts'
import {coolingTemperature} from '../worldgen/van-cooling.ts'
import type {Thing} from './model.ts'
import {consume,rootOf,touch} from './ledger.ts'
import {owned,refresh,wear} from './actors.ts'
import {practice} from '../characters/growth.ts'

/** Only the front shell is restored; no radiator, engine or free material. */
export function serviceVanFront(w:World,id:string,metal:Thing){
 const s=w.store,p=w.players[id],van=w.sites[1],price=frontServicePrice
 if(!s||!w.geo||vanLocked(w)||!p?.online||p.hp<=0||p.vital.down||p.vital.deceased||w.driver||Math.abs(van.speed??0)>.05||!nearVanHood(w,p)||!visible(w,p,van,false))return 'NO_ACCESS'
 if(metal.definitionId!=='salvage_11'||rootOf(s,metal).owner!==id||metal.durability<=0)return 'INCOMPATIBLE'
 if(p.carry.hands>=2)return 'NEED_HANDS'
 if(coolingTemperature(w)>=95)return 'Мотор горячий · дайте ему остыть'
 if(frontBody(w)>=price.cap)return 'NO_NEED'
 const resources=owned(s,id),fastener=resources.find(v=>v.definitionId==='salvage_12'&&v.durability>0&&v.count>=price.fastener&&!v.contents.length&&!v.magRounds)
 const hammer=resources.find(v=>v.definitionId==='tools_01'&&v.durability>0),wrench=resources.find(v=>v.definitionId==='tools_04'&&v.durability>0)
 if(!fastener||!hammer||!wrench)return 'Нужны крепёж, молоток и гаечный ключ'
 if(metal.count<price.metal||metal.contents.length||metal.magRounds||s.items[metal.id]!==metal||s.items[fastener.id]!==fastener)return 'NO_STOCK'
 if(!consume(s,metal,price.metal)||!consume(s,fastener,price.fastener))return 'NO_STOCK'
 s.van.frontBody=Math.min(price.cap,frontBody(w)+price.restore)
 const root=s.roots['van/installed'];if(root)touch(s,root)
 wear(s,hammer,.8);wear(s,wrench,.4)
 practice(w,id,{skill:'mechanics',op:'service',object:'van/front-body',source:'Восстановлена передняя часть кузова',kind:'expert'})
 refresh(w,id);return ''
}
