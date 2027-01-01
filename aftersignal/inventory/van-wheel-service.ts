import {liftedWheel,isSpare} from '../worldgen/wheel-hardware-state.ts'
import type {World} from '../sim.ts'
import type {Thing} from './model.ts'
import {flushWheelWear,syncWheelCondition,wheelAt,wheelDef,wheelLabel,type WheelSlot} from '../worldgen/van-wheels.ts'
import {vanShockReach} from './shock-service.ts'
import {seatRevision} from '../worldgen/van-seats.ts'
import {lockGeneration} from './van-lock.ts'
import {vanHoodGeneration} from './van-hood.ts'
import {contextId} from '../interiors/context.ts'
import {pressureRead,type TyrePressureRead} from './tyre-pressure-service.ts'
import {owned,wear,ground,refresh,rollDrops} from './actors.ts'
import {consume,rootOf,touch} from './ledger.ts'
import {practice} from '../characters/growth.ts'
import {exchangeFixedGlass} from './road-front-glass-service.ts'
const token=(w:World,k:WheelSlot,g:number)=>contextId('van-wheel-physical',seatRevision(w),lockGeneration(w),vanHoodGeneration(w),k,g)
export const vanWheelOption=(v:unknown)=>typeof v==='string'&&v.startsWith('["van-wheel-physical",')
export type VanWheelView={slot:WheelSlot,label:string,size:'S'|'M'|'L',definitionId:string,value:number,repairable:boolean,assembly?:true,option:string,pressure:TyrePressureRead}
export function vanWheelView(w:World,id:string):VanWheelView|undefined{
 const s=w.store,k=vanShockReach(w,id);if(!s||!k||liftedWheel(s,'van'))return
 const part=wheelAt(s,k),g=s.van.wheelGeneration?.[k];if(!part||g===undefined)return
 return {slot:k,label:wheelLabel[k],size:s.van.tyre,definitionId:wheelDef(s),...(isSpare(part)?{assembly:true as const}:{}),value:Math.floor(part.durability),repairable:part.durability>0&&(!!part.tyrePunctured||part.durability<Math.min(85,part.maxDurability??100)),option:token(w,k,g),pressure:pressureRead(w,undefined,k,part,g)}
}
/** Actual native corner, not the former arbitrary bonnet or weakest slot. */
export function wheelService(w:World,id:string,v:Thing,option?:string){
 const s=w.store,p=w.players[id],k=vanShockReach(w,id);if(!s||!p||!k||!vanWheelOption(option)||!s.van.wheelGeneration)return 'NO_ACCESS'
 if(liftedWheel(s,'van'))return 'Фургон на домкрате · завершите работу через V'
 if(token(w,k,s.van.wheelGeneration[k])!==option)return 'STALE_CONTAINER'
 if(s.items[v.id]!==v||rootOf(s,v).owner!==id||v.bound||v.keyOwner||v.durability<=0||p.carry.hands>=2&&rootOf(s,v).kind!=='hands')return 'NO_ACCESS'
 const patch=v.definitionId==='garage_06';if(!patch&&v.definitionId!==wheelDef(s))return 'Нужна шина '+s.van.tyre
 flushWheelWear(s);const current=wheelAt(s,k),dest=s.roots['van/installed'];if(!current||!dest||v===current)return 'NO_TARGET'
 if(!patch&&isSpare(current))return 'Снимите запаску целиком на домкрате'
 const tools=owned(s,id),jack=tools.find(v=>v.definitionId==='garage_01'&&v.durability>0),key=tools.find(v=>['garage_02','tools_04'].includes(v.definitionId)&&v.durability>0)
 if(!jack||!key)return 'Нужны домкрат и гаечный/баллонный ключ'
 if(patch){
  if(current.durability<=0)return 'Шина разрушена · нужна замена';const max=Math.min(85,current.maxDurability??100)
  if(!current.tyrePunctured&&current.durability>=max)return 'NO_NEED';if(!consume(s,v))return 'NO_STOCK'
  if(current.durability<max)current.durability=Math.min(max,current.durability+20);delete current.tyrePunctured;delete current.tyreStress;touch(s,current) // patch seals, never inflates
 }else{const result=exchangeFixedGlass(s,v,current,dest,ground(s,p));if(result)return result;s.van.wheels![k]=v.id}
 s.van.wheelGeneration[k]++;syncWheelCondition(s);wear(s,jack,.4);wear(s,key,.2);practice(w,id,{skill:'mechanics',op:'service',object:'van/wheel/'+k,source:wheelLabel[k]+' колесо',kind:'expert'});refresh(w,id);rollDrops(w);return ''
}
