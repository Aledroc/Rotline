import type {World} from '../sim.ts'
import {vanLocked} from './van-lock.ts'
import {visible} from '../sim.ts'
import {nearVanHull} from '../worldgen/van-resources.ts'
import {engineHealth,oilFilter,engineServicePrice} from '../worldgen/van-oil.ts'
import {coolingTemperature} from '../worldgen/van-cooling.ts'
import type {Thing} from './model.ts'
import {consume,rootOf,touch} from './ledger.ts'
import {owned,refresh,wear} from './actors.ts'
import {practice} from '../characters/growth.ts'

/** Existing UseItem queue checks revisions and actual ownership. This action
 * adds a local operation on a specific parked machine, with no free healing. */
export function serviceVanEngine(w:World,id:string,gasket:Thing){
 const s=w.store,p=w.players[id],van=w.sites[1],price=engineServicePrice
 if(!s||!w.geo||vanLocked(w)||!p?.online||p.hp<=0||w.driver||!nearVanHull(w,p)||!visible(w,p,van,false))return 'NO_ACCESS'
 if(gasket.definitionId!=='salvage_14'||rootOf(s,gasket).owner!==id||gasket.durability<=0)return 'INCOMPATIBLE'
 if(p.carry.hands>=2)return 'NEED_HANDS'
 if(coolingTemperature(w)>=95)return 'Мотор горячий · дайте ему остыть'
 if(engineHealth(w)>=price.cap)return 'NO_NEED'
 if((oilFilter(w)?.durability??0)<35)return 'Сначала замените масляный фильтр'
 if(s.van.oil<1200+price.oilMl)return 'Нужно не менее 1,45 л масла'
 const resources=owned(s,id)
 const lubricant=resources.find(v=>v.definitionId==='salvage_16'&&v.durability>0&&v.count>=price.lubricant&&!v.contents.length&&!v.magRounds)
 const wrench=resources.find(v=>v.definitionId==='tools_04'&&v.durability>0)
 if(!lubricant||!wrench)return 'Нужны смазка и гаечный ключ'
 if(gasket.count<price.gasket||gasket.contents.length||gasket.magRounds||s.items[gasket.id]!==gasket||s.items[lubricant.id]!==lubricant)return 'NO_STOCK'
 // Both owned stacks are distinct, valid and reserved in the synchronous
 // inventory completion. No simulated resource or generic service counter.
 if(!consume(s,gasket,price.gasket)||!consume(s,lubricant,price.lubricant))return 'NO_STOCK'
 s.van.oil-=price.oilMl
 s.van.engineCondition=Math.min(price.cap,engineHealth(w)+price.restore)
 const root=s.roots['van/installed'];if(root)touch(s,root)
 wear(s,wrench,.8);practice(w,id,{skill:'mechanics',op:'service',object:'van/engine',source:'Восстановлен ресурс двигателя',kind:'expert'})
 refresh(w,id);return ''
}
