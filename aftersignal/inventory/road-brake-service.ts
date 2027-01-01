import type {World} from '../sim.ts'
import {nearRoadVehicle} from '../worldgen/road-control.ts'
import {roadWheelReach} from './road-wheel-service.ts'
import {roadBrakePart,roadBrakeKey,flushRoadBrakeWear} from '../worldgen/road-brakes.ts'
import {wheelSlots,type WheelSlot} from '../worldgen/van-wheels.ts'
import {owned,wear,ground,refresh,rollDrops} from './actors.ts'
import {rootOf,move} from './ledger.ts'
import {practice} from '../characters/growth.ts'
import type {Thing} from './model.ts'
export const roadBrakeOption=(v:unknown)=>typeof v==='string'&&v.startsWith('["road-brakes",')
function parse(raw:unknown){
 if(!roadBrakeOption(raw)||typeof raw!=='string'||raw.length>200)return
 try{const a=JSON.parse(raw);if(!Array.isArray(a)||a.length!==5||a[0]!=='road-brakes'||typeof a[1]!=='string'||!Number.isSafeInteger(a[2])||!wheelSlots.includes(a[3])||!Number.isSafeInteger(a[4]))return;return {id:a[1] as string,revision:a[2] as number,slot:a[3] as WheelSlot,generation:a[4] as number}}catch{return}
}
/** Brake kit is physically replaced at an actual accessible wheel. As with
 * the original van, one kit stands for the system; no imaginary per-wheel
 * braking components. Exact existing item reservation, target and revisions. */
export function serviceRoadBrake(w:World,id:string,item:Thing,raw:unknown){
 const s=w.store,p=w.players[id],ref=parse(raw);if(!s||!p||!ref)return 'NO_ACCESS'
 const v=nearRoadVehicle(w,id),r=v&&s.roadBrakes?.[v.id];if(!v||v.id!==ref.id||!r||v.revision!==ref.revision||r.generation!==ref.generation)return 'STALE_CONTAINER'
 if(roadWheelReach(w,id,v)!==ref.slot||s.items[item.id]!==item||rootOf(s,item).owner!==id||item.bound||item.keyOwner||p.carry.hands>=2&&rootOf(s,item).kind!=='hands')return 'NO_ACCESS'
 if(item.definitionId!=='auto_11'||item.count!==1||item.durability<=0)return 'INCOMPATIBLE'
 const old=roadBrakePart(s,v),target=s.roots[roadBrakeKey(v.id)];if(!old||!target||old===item)return 'NO_TARGET'
 const items=owned(s,id),jack=items.find(v=>v.definitionId==='garage_01'&&v.durability>0),key=items.find(v=>['garage_02','tools_04'].includes(v.definitionId)&&v.durability>0)
 if(!jack||!key)return 'Нужны домкрат и гаечный/баллонный ключ'
 flushRoadBrakeWear(w,v)
 const floor=ground(s,p),into=move(s,item,target,1,{preview:true}).code,out=move(s,old,floor,1,{preview:true}).code;if(into||out)return into||out
 if(move(s,old,floor).code)return 'NO_VOLUME'
 const result=move(s,item,target);if(result.code){move(s,old,target,1,{internal:true});return result.code}
 r.part=item.id;r.generation++;r.wear=0;wear(s,jack,.4);wear(s,key,.4)
 practice(w,id,{skill:'mechanics',op:'service',object:v.id+'/brakes',source:'Заменены тормозные колодки',kind:'expert'})
 refresh(w,id);rollDrops(w);return ''
}
