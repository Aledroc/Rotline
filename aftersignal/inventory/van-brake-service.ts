import type {World} from '../sim.ts'
import type {Thing} from './model.ts'
import {brakePart,brakeCondition,vanBrakeMount,setVanBrakeMount,flushBrakeWear} from '../worldgen/van-brakes.ts'
import {axleOf,brakeAxleLabel,type BrakeAxle} from '../worldgen/brake-axle.ts'
import {vanShockReach} from './shock-service.ts'
import {seatRevision} from '../worldgen/van-seats.ts'
import {lockGeneration} from './van-lock.ts'
import {vanHoodGeneration} from './van-hood.ts'
import {contextId} from '../interiors/context.ts'
import {rootOf} from './ledger.ts'
import {owned,wear,ground,refresh,rollDrops} from './actors.ts'
import {practice} from '../characters/growth.ts'
import {exchangeFixedGlass} from './road-front-glass-service.ts'
import type {WheelSlot} from '../worldgen/van-wheels.ts'
export type VanBrakeView={slot:WheelSlot,axle:BrakeAxle,label:string,value:number,option:string}
const token=(w:World,slot:WheelSlot,g:number)=>contextId('van-brakes',seatRevision(w),lockGeneration(w),vanHoodGeneration(w),slot,g)
export const vanBrakeOption=(v:unknown)=>typeof v==='string'&&v.startsWith('["van-brakes",')
export function vanBrakeView(w:World,id:string):VanBrakeView|undefined{
 const s=w.store,slot=vanShockReach(w,id);if(!s||!slot)return
 const axle=axleOf(slot),r=vanBrakeMount(s,axle),condition=brakeCondition(s,axle);if(!r||condition===undefined)return
 return {slot,axle,label:brakeAxleLabel[axle],value:Math.floor(condition),option:token(w,slot,r.generation)}
}
/** An actual outside wheel on the intended axle. Legacy bonnet/generic
 * tokens are no longer sufficient to replace a real brake kit. */
export function brakeService(w:World,id:string,v:Thing,option?:string){
 const s=w.store,p=w.players[id],slot=vanShockReach(w,id);if(!s||!p||!slot||!vanBrakeOption(option))return 'NO_ACCESS'
 const axle=axleOf(slot),r=vanBrakeMount(s,axle);if(!r||token(w,slot,r.generation)!==option)return 'STALE_CONTAINER'
 if(s.items[v.id]!==v||rootOf(s,v).owner!==id||v.bound||v.keyOwner||p.carry.hands>=2&&rootOf(s,v).kind!=='hands')return 'NO_ACCESS'
 if(v.definitionId!=='auto_11'||v.count!==1||v.durability<=0)return 'INCOMPATIBLE'
 const current=brakePart(s,axle),dest=s.roots['van/installed'];if(!current||!dest||current===v)return 'NO_TARGET'
 const items=owned(s,id),jack=items.find(x=>x.definitionId==='garage_01'&&x.durability>0),key=items.find(x=>['tools_04','garage_02'].includes(x.definitionId)&&x.durability>0)
 if(!jack||!key)return 'Нужны домкрат и гаечный/баллонный ключ'
 flushBrakeWear(s,axle);if(v.durability<=current.durability)return 'NO_NEED'
 const result=exchangeFixedGlass(s,v,current,dest,ground(s,p));if(result)return result
 setVanBrakeMount(s,axle,{part:v.id,generation:r.generation+1,wear:0});wear(s,jack,.4);wear(s,key,.4)
 practice(w,id,{skill:'mechanics',op:'service',object:'van/brakes/'+axle,source:brakeAxleLabel[axle],kind:'expert'})
 refresh(w,id);rollDrops(w);return ''
}
