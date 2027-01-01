import {liftedWheel,isSpare} from '../worldgen/wheel-hardware-state.ts'
import {pressureRead,type TyrePressureRead} from './tyre-pressure-service.ts'
import {axleOf,brakeAxleLabel,type BrakeAxle} from '../worldgen/brake-axle.ts'
import {roadBrakeCondition,roadBrakeMount} from '../worldgen/road-brakes.ts'
import {visible,type World} from '../sim.ts'
import {nearRoadVehicle} from '../worldgen/road-control.ts'
import {roadBounds,roadCount,localVehiclePoint,sameDeck,type RoadVehicle} from '../worldgen/road-vehicle-state.ts'
import {roadWheelAxles,roadWheelSize} from '../worldgen/road-prototypes.ts'
import {roadWheelDef,roadWheelPart,roadWheelKey,flushRoadWheelWear,syncRoadWheelCondition} from '../worldgen/road-wheels.ts'
import {wheelSlots,wheelLabel,type WheelSlot} from '../worldgen/van-wheels.ts'
import {inAnyVehicle} from '../worldgen/van-seats.ts'
import type {Position} from '../worldgen/scene.ts'
import {owned,wear,ground,refresh,rollDrops} from './actors.ts'
import {consume,move,rootOf,touch} from './ledger.ts'
import {practice} from '../characters/growth.ts'
import {contextId} from '../interiors/context.ts'
import type {Thing} from './model.ts'
export function roadWheelPoint(v:RoadVehicle,k:WheelSlot,outside=.48):Position{
 const x=roadWheelAxles(v.kind)[k.startsWith('f')?1:0],y=(k.endsWith('l')?1:-1)*(roadBounds(v).halfWidth+outside),c=Math.cos(v.yaw),s=Math.sin(v.yaw)
 return {x:v.x+x*c-y*s,y:v.y+x*s+y*c,level:v.level,track:v.track}
}
/** Only the real nearest axle on the approached side. No magical service
 * through the opposite body, from the bonnet, cabin or different deck. */
export function roadWheelReach(w:World,id:string,v:RoadVehicle):WheelSlot|undefined{
 const p=w.players[id],b=roadBounds(v)
 if(!w.geo||!p?.online||p.hp<=0||p.vital.down||p.vital.deceased||p.carry.cart||inAnyVehicle(w,id)||roadCount(v)||v.serviceOpen||Math.abs(v.speed)>.05||!sameDeck(v,p))return
 const q=localVehiclePoint(v,p);if(Math.abs(q.y)<b.halfWidth*.83||Math.abs(q.y)>b.halfWidth+.95)return
 const [rear,front]=roadWheelAxles(v.kind),f=Math.abs(q.x-front)<Math.abs(q.x-rear),dx=Math.abs(q.x-(f?front:rear));if(dx>.68)return
 const k=(f?'f':'r')+(q.y>0?'l':'r') as WheelSlot
 if(visible(w,p,roadWheelPoint(v,k,.015),false))return k
}
export type RoadWheelServiceView={vehicle:string,slot:WheelSlot,label:string,size:'S'|'M'|'L',definitionId:string,value:number,repairable:boolean,assembly?:true,option:string,pressure:TyrePressureRead,brake?:{axle:BrakeAxle,label:string,value:number,option:string}}
export function roadWheelServiceView(w:World,id:string):RoadWheelServiceView|undefined{
 const s=w.store,v=nearRoadVehicle(w,id);if(!s||!v||liftedWheel(s,v.id))return
 const k=roadWheelReach(w,id,v);if(!k)return
 const r=s.roadWheels?.[v.id],part=roadWheelPart(s,v,k);if(!r||!part)return
 const value=Math.floor(part.durability),axle=axleOf(k),brake=roadBrakeCondition(s,v,axle),brakeGen=roadBrakeMount(s,v.id,axle)?.generation
 return {vehicle:v.id,slot:k,label:wheelLabel[k],size:roadWheelSize(v.kind),definitionId:roadWheelDef(v.kind),...(isSpare(part)?{assembly:true as const}:{}),value,repairable:part.durability>0&&(!!part.tyrePunctured||part.durability<Math.min(85,part.maxDurability??100)),pressure:pressureRead(w,v,k,part,r.generation[k]),option:contextId('road-wheel',v.id,v.revision,k,r.generation[k]),...(brake!==undefined&&brakeGen!==undefined?{brake:{axle,label:brakeAxleLabel[axle],value:Math.floor(brake),option:contextId('road-brakes-axle',v.id,v.revision,k,brakeGen)}}:{})}
}
export const roadWheelOption=(v:unknown)=>typeof v==='string'&&v.startsWith('["road-wheel",')
function parse(raw:unknown){
 if(!roadWheelOption(raw)||typeof raw!=='string'||raw.length>200)return
 try{const a=JSON.parse(raw);if(!Array.isArray(a)||a.length!==5||a[0]!=='road-wheel'||typeof a[1]!=='string'||!Number.isSafeInteger(a[2])||!wheelSlots.includes(a[3])||!Number.isSafeInteger(a[4]))return;return {id:a[1] as string,revision:a[2] as number,slot:a[3] as WheelSlot,generation:a[4] as number}}catch{return}
}
/** Existing inventory transaction owns item, tools and revision tokens.
 * Actual replacement uses live physical donor and drops the original tyre,
 * kit consumed only on a committed repair; neither changes other mount IDs. */
export function serviceRoadWheel(w:World,id:string,item:Thing,raw:unknown){
 const s=w.store,p=w.players[id],ref=parse(raw);if(!s||!p||!ref)return 'NO_ACCESS'
 const v=nearRoadVehicle(w,id),r=v&&s.roadWheels?.[v.id];if(!v||v.id!==ref.id||!r||v.revision!==ref.revision||r.generation[ref.slot]!==ref.generation)return 'STALE_CONTAINER'
 if(liftedWheel(s,v.id))return 'Машина на домкрате · завершите работу через V'
 if(roadWheelReach(w,id,v)!==ref.slot||s.items[item.id]!==item||rootOf(s,item).owner!==id||item.bound||item.keyOwner||item.durability<=0||p.carry.hands>=2&&rootOf(s,item).kind!=='hands')return 'NO_ACCESS'
 const patch=item.definitionId==='garage_06';if(!patch&&item.definitionId!==roadWheelDef(v.kind))return 'Нужна шина '+roadWheelSize(v.kind)
 flushRoadWheelWear(w,v)
 const part=roadWheelPart(s,v,ref.slot),target=s.roots[roadWheelKey(v.id)];if(!part||!target||part===item)return 'NO_TARGET'
 if(!patch&&isSpare(part))return 'Снимите запаску целиком на домкрате'
 const items=owned(s,id),jack=items.find(v=>v.definitionId==='garage_01'&&v.durability>0),key=items.find(v=>['garage_02','tools_04'].includes(v.definitionId)&&v.durability>0)
 if(!jack||!key)return 'Нужны домкрат и гаечный/баллонный ключ'
 if(patch){
  if(part.durability<=0)return 'Шина разрушена · нужна замена'
  const max=Math.min(85,part.maxDurability??100);if(!part.tyrePunctured&&part.durability>=max)return 'NO_NEED'
  if(!consume(s,item))return 'NO_STOCK'
  if(part.durability<max)part.durability=Math.min(max,part.durability+20);delete part.tyrePunctured;delete part.tyreStress;touch(s,part) // patch seals, never inflates
 }else{
  const floor=ground(s,p),into=move(s,item,target,1,{preview:true}).code,out=move(s,part,floor,1,{preview:true}).code;if(into||out)return into||out
  if(move(s,part,floor).code)return 'NO_VOLUME'
  const result=move(s,item,target);if(result.code){move(s,part,target,1,{internal:true});return result.code}
  r.mounted[ref.slot]=item.id
 }
 r.generation[ref.slot]++;syncRoadWheelCondition(s,v);wear(s,jack,.4);wear(s,key,.2)
 practice(w,id,{skill:'mechanics',op:'service',object:v.id+'/wheel/'+ref.slot,source:wheelLabel[ref.slot]+' колесо',kind:'expert'})
 refresh(w,id);rollDrops(w);return ''
}
