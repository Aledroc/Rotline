import type {World} from '../sim.ts'
import type {Thing} from './model.ts'
import {brakePart,brakeOption,flushBrakeWear} from '../worldgen/van-brakes.ts'
import {rootOf,move} from './ledger.ts'
import {owned,wear,ground,refresh,rollDrops} from './actors.ts'
import {practice} from '../characters/growth.ts'

/** Existing geographic garage/UseItem path does reach, visibility, parking
 * and queue authority. Replace a physical installed kit, not a service stat. */
export function brakeService(w:World,id:string,v:Thing,option?:string){
 const s=w.store!,p=w.players[id],current=brakePart(s)
 if(!p?.online||p.hp<=0||w.driver||Math.abs(w.sites[1].speed??0)>.05||p.carry.hands>=2||rootOf(s,v).owner!==id)return 'NO_ACCESS'
 if(v.definitionId!=='auto_11'||v.count!==1||v.durability<=0)return 'INCOMPATIBLE'
 if(option!==undefined&&option!==brakeOption(s))return 'STALE_CONTAINER'
 if(!current||current===v)return 'NO_TARGET'
 const items=owned(s,id),jack=items.find(x=>x.definitionId==='garage_01'&&x.durability>0),key=items.find(x=>['tools_04','garage_02'].includes(x.definitionId)&&x.durability>0)
 if(!jack||!key)return 'Нужны домкрат и гаечный/баллонный ключ'
 flushBrakeWear(s)
 const dest=s.roots['van/installed'],where=ground(s,p)
 const into=move(s,v,dest,1,{preview:true}).code,out=move(s,current,where,1,{preview:true}).code
 if(into||out)return into||out
 if(move(s,current,where).code)return 'NO_VOLUME'
 const result=move(s,v,dest)
 if(result.code){move(s,current,dest,1,{internal:true});return result.code}
 s.equipment.auto_11=v.id;s.van.brakeGeneration=(s.van.brakeGeneration??0)+1;s.van.brakeWear=0
 wear(s,jack,.4);wear(s,key,.4)
 practice(w,id,{skill:'mechanics',op:'service',object:'van/brakes',source:'Заменены тормозные колодки',kind:'expert'})
 refresh(w,id);rollDrops(w);return ''
}
