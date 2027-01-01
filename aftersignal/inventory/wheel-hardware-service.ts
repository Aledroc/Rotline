import type {World} from '../sim.ts'
import type {Thing,Root} from './model.ts'
import type {RoadVehicle} from '../worldgen/road-vehicle-state.ts'
import {nearRoadVehicle} from '../worldgen/road-control.ts'
import {roadWheelReach} from './road-wheel-service.ts'
import {vanShockReach} from './shock-service.ts'
import {wheelAt,wheelLabel,flushWheelWear,syncWheelCondition,wheelDef,type WheelSlot} from '../worldgen/van-wheels.ts'
import {roadWheelPart,roadWheelDef,roadWheelKey,flushRoadWheelWear,syncRoadWheelCondition} from '../worldgen/road-wheels.ts'
import {roadWheelSize} from '../worldgen/road-prototypes.ts'
import {hardwareRoot,rimDefinition,wheelHardware} from '../worldgen/wheel-hardware-state.ts'
import {hubPart,rimPart,syncHardware} from '../worldgen/wheel-hardware.ts'
import {seatRevision} from '../worldgen/van-seats.ts'
import {lockGeneration} from './van-lock.ts'
import {vanHoodGeneration} from './van-hood.ts'
import {contextId} from '../interiors/context.ts'
import {rootOf,move,bin,touch} from './ledger.ts'
import {owned,ground,wear,refresh,rollDrops} from './actors.ts'
import {practice} from '../characters/growth.ts'
import {exchangeFixedGlass} from './road-front-glass-service.ts'
export type HardwareMode='strip'|'hub'|'rim'|'unrim'|'fit'
const modes:HardwareMode[]=['strip','hub','rim','unrim','fit']
export const hardwareWork:Record<HardwareMode,{ms:number,label:string}>={strip:{ms:6000,label:'Поднять машину и снять колесо'},hub:{ms:10000,label:'Заменить открытую ступицу'},rim:{ms:4000,label:'Установить диск'},unrim:{ms:4000,label:'Снять диск'},fit:{ms:6000,label:'Собрать колесо и опустить домкрат'}}
export function wheelHardwareWork(raw:unknown){if(!wheelHardwareOption(raw)||typeof raw!=='string')return;const mode=modes.find(k=>raw.endsWith(',"'+k+'"]'));return mode?hardwareWork[mode]:undefined}
const roadToken=(v:RoadVehicle,k:WheelSlot,g:number,m:HardwareMode)=>contextId('road-wheel-hardware',v.id,v.revision,k,g,m)
const vanToken=(w:World,k:WheelSlot,g:number,m:HardwareMode)=>contextId('van-wheel-hardware',seatRevision(w),lockGeneration(w),vanHoodGeneration(w),k,g,m)
export const wheelHardwareOption=(v:unknown)=>typeof v==='string'&&(v.startsWith('["road-wheel-hardware",')||v.startsWith('["van-wheel-hardware",'))
export type HardwareView={vehicle:string,slot:WheelSlot,label:string,size:'S'|'M'|'L',hub:number,rim?:number,rimDefinition:string,tyreDefinition:string,removed?:WheelSlot,jack?:true,legacyRimId?:string,options:Record<HardwareMode,string>}
export function hardwareView(w:World,id:string,original=false):HardwareView|undefined{
 const s=w.store,v=original?undefined:nearRoadVehicle(w,id),k=original?vanShockReach(w,id):v&&roadWheelReach(w,id,v);if(!s||!k)return
 const key=v?.id??'van',r=wheelHardware(s,key),size=v?roadWheelSize(v.kind):s.van.tyre,h=hubPart(s,key,k),rim=rimPart(s,key,k,size);if(!r||!h)return
 return {vehicle:key,slot:k,label:wheelLabel[k],size,hub:Math.floor(h.durability),...(rim?{rim:Math.floor(rim.durability)}:{}),rimDefinition:rimDefinition(size),tyreDefinition:v?roadWheelDef(v.kind):wheelDef(s),...(r.removed?{removed:r.removed.slot,jack:true as const}:{}),...(r.legacyRim===k&&r.legacyRimId?{legacyRimId:r.legacyRimId}:{}),options:Object.fromEntries(modes.map(m=>[m,v?roadToken(v,k,r.generation[k],m):vanToken(w,k,r.generation[k],m)])) as Record<HardwareMode,string>}
}
/** Ledger preflight all physical moves and rollback any unexpected serial
 * transaction failure. The vehicle state is changed only after commit. */
function transact(s:NonNullable<World['store']>,steps:{v:Thing,dest:Root}[]){
 const prior=steps.map(({v})=>bin(s,v.parent));if(prior.some(x=>!x))return 'NO_ACCESS'
 for(const row of steps){const code=move(s,row.v,row.dest,1,{preview:true}).code;if(code)return code}
 let i=0;for(;i<steps.length;i++){const {v,dest}=steps[i],result=move(s,v,dest,1);if(result.code){for(let j=i-1;j>=0;j--)move(s,steps[j].v,prior[j]!,1,{internal:true});return result.code}}
 return ''
}
export function serviceHardware(w:World,id:string,item:Thing,raw:unknown):{code:string,message?:string}{
 const s=w.store,p=w.players[id],original=typeof raw==='string'&&raw.startsWith('["van-wheel-hardware",');if(!s||!p||!wheelHardwareOption(raw))return {code:'NO_ACCESS'}
 const v=original?undefined:nearRoadVehicle(w,id),k=original?vanShockReach(w,id):v&&roadWheelReach(w,id,v);if(!k)return {code:'NO_ACCESS'}
 const key=v?.id??'van',r=wheelHardware(s,key),size=v?roadWheelSize(v.kind):s.van.tyre,root=s.roots[hardwareRoot(key)],tyres=s.roots[v?roadWheelKey(v.id):'van/installed'],wheel=v?s.roadWheels?.[v.id]?.mounted:s.van.wheels,generations=v?s.roadWheels?.[v.id]?.generation:s.van.wheelGeneration
 if(!r||!root||!tyres||!wheel||!generations)return {code:'NO_TARGET'}
 const mode=modes.find(m=>(v?roadToken(v,k,r.generation[k],m):vanToken(w,k,r.generation[k],m))===raw);if(!mode)return {code:'STALE_CONTAINER'}
 if(s.items[item.id]!==item||rootOf(s,item).owner!==id||item.bound||item.keyOwner||item.count!==1||item.durability<=0||p.carry.hands>=2&&rootOf(s,item).kind!=='hands')return {code:'NO_ACCESS'}
 const wrench=owned(s,id).find(x=>['garage_02','tools_04'].includes(x.definitionId)&&x.durability>0);if(!wrench)return {code:'Нужен гаечный или баллонный ключ'}
 const floor=ground(s,p),rim=rimPart(s,key,k,size),hub=hubPart(s,key,k);if(!hub)return {code:'NO_TARGET'};let message=''
 if(mode==='strip'){
  if(item.definitionId!=='garage_01')return {code:'Нужен домкрат'}
  if(r.removed)return {code:'Машина уже на домкрате'}
  const tyre=v?roadWheelPart(s,v,k):wheelAt(s,k);if(!tyre||!rim)return {code:'NO_TARGET'}
  if(v)flushRoadWheelWear(w,v);else flushWheelWear(s)
  const code=transact(s,[{v:item,dest:root},{v:tyre,dest:floor},{v:rim,dest:floor}]);if(code)return {code}
  r.removed={slot:k,jack:item.id};r.rims[k]='';wheel[k]='';generations[k]++;wear(s,item,.3);message='Домкрат установлен · шина и диск на земле'
 }else{
  if(r.removed?.slot!==k)return {code:'Снимите колесо этой стороны на домкрате'}
  const jack=s.items[r.removed.jack];if(!jack||jack.parent!==root.id||jack.definitionId!=='garage_01')return {code:'NO_TARGET'}
  if(mode==='hub'){
   if(rim)return {code:'Сначала снимите диск'}
   if(item.definitionId!=='auto_13'||item.durability<=hub.durability)return {code:'Нужна более исправная ступица'}
   const code=exchangeFixedGlass(s,item,hub,root,floor);if(code)return {code};r.hubs[k]=item.id;message='Ступица заменена · старая на земле'
  }else if(mode==='rim'){
   const compatible=item.definitionId===rimDefinition(size)||original&&r.legacyRim===k&&item.id===r.legacyRimId;if(!compatible)return {code:'Нужен диск '+size}
   if(rim&&item.durability<=rim.durability)return {code:'Нужен более исправный диск'}
   const code=rim?exchangeFixedGlass(s,item,rim,root,floor):move(s,item,root,1).code;if(code)return {code};r.rims[k]=item.id;if(r.legacyRim===k&&item.id!==r.legacyRimId){delete r.legacyRim;delete r.legacyRimId}message='Диск установлен · теперь шина'
  }else if(mode==='unrim'){
   if(!['garage_02','tools_04'].includes(item.definitionId)||!rim)return {code:'Нет доступного установленного диска'}
   const code=move(s,rim,floor,1).code;if(code)return {code};r.rims[k]='';message='Диск снят · на земле'
  }else{
   if(!rim)return {code:'Сначала установите подходящий диск'}
   if(item.definitionId!==(v?roadWheelDef(v.kind):wheelDef(s)))return {code:'Нужна шина '+size}
   const code=transact(s,[{v:item,dest:tyres},{v:jack,dest:floor}]);if(code)return {code};wheel[k]=item.id;generations[k]++;delete r.removed;wear(s,jack,.2);message='Колесо собрано · домкрат опущен и оставлен на земле'
  }
 }
 r.generation[k]++;if(v){v.revision++;syncRoadWheelCondition(s,v)}else syncWheelCondition(s);syncHardware(s,key,size);wear(s,wrench,.25);touch(s,root);practice(w,id,{skill:'mechanics',op:'service',object:key+'/hardware/'+k+'/'+mode,source:message,kind:'expert'});refresh(w,id);rollDrops(w);return {code:'',message}
}
