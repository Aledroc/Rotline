import type {World} from '../sim.ts'
import type {Thing,Root} from './model.ts'
import type {RoadVehicle} from '../worldgen/road-vehicle-state.ts'
import {nearRoadVehicle} from '../worldgen/road-control.ts'
import {roadWheelReach} from './road-wheel-service.ts'
import {vanShockReach} from './shock-service.ts'
import {wheelAt,wheelLabel,flushWheelWear,syncWheelCondition,wheelDef,type WheelSlot} from '../worldgen/van-wheels.ts'
import {roadWheelPart,roadWheelDef,roadWheelKey,flushRoadWheelWear,syncRoadWheelCondition} from '../worldgen/road-wheels.ts'
import {roadWheelSize} from '../worldgen/road-prototypes.ts'
import {hardwareRoot,rimDefinition,wheelHardware,isSpare,spareDefinition,rimCondition,type WheelHardware} from '../worldgen/wheel-hardware-state.ts'
import {hubPart,rimPart,syncHardware} from '../worldgen/wheel-hardware.ts'
import {seatRevision} from '../worldgen/van-seats.ts'
import {lockGeneration} from './van-lock.ts'
import {vanHoodGeneration} from './van-hood.ts'
import {contextId} from '../interiors/context.ts'
import {rootOf,move,bin,touch} from './ledger.ts'
import {owned,ground,wear,refresh,rollDrops} from './actors.ts'
import {practice} from '../characters/growth.ts'
import {exchangeFixedGlass} from './road-front-glass-service.ts'
export type HardwareMode='prepare'|'strip'|'hub'|'rim'|'unrim'|'fit'|'spare'|'spare-assist'|'finish'
const modes:HardwareMode[]=['prepare','strip','hub','rim','unrim','fit','spare','spare-assist','finish']
/** GDD §11.4 actual committed phases 3 / 4 / 6 / 2 seconds.
 * Additional independent hub/rim work is separate, not free wheel magic. */
export const hardwareWork:Record<HardwareMode,{ms:number,label:string}>={prepare:{ms:3000,label:'Подготовить машину на домкрате'},strip:{ms:4000,label:'Снять колесо'},hub:{ms:10000,label:'Заменить открытую ступицу'},rim:{ms:4000,label:'Установить диск'},unrim:{ms:4000,label:'Снять диск'},fit:{ms:6000,label:'Установить шину'},spare:{ms:6000,label:'Установить запаску M'},'spare-assist':{ms:4000,label:'Установить запаску вдвоём'},finish:{ms:2000,label:'Завершить работу · опустить домкрат'}}
export function wheelHardwareWork(raw:unknown){if(!wheelHardwareOption(raw)||typeof raw!=='string')return;const mode=modes.find(k=>raw.endsWith(',"'+k+'"]'));return mode?hardwareWork[mode]:undefined}
const roadToken=(v:RoadVehicle,k:WheelSlot,g:number,m:HardwareMode)=>contextId('road-wheel-hardware',v.id,v.revision,k,g,m)
const vanToken=(w:World,k:WheelSlot,g:number,m:HardwareMode)=>contextId('van-wheel-hardware',seatRevision(w),lockGeneration(w),vanHoodGeneration(w),k,g,m)
export const wheelHardwareOption=(v:unknown)=>typeof v==='string'&&(v.startsWith('["road-wheel-hardware",')||v.startsWith('["van-wheel-hardware",'))
export type HardwareView={vehicle:string,slot:WheelSlot,label:string,size:'S'|'M'|'L',hub:number,rim?:number,rimDefinition:string,tyreDefinition:string,removed?:WheelSlot,jack?:true,phase?:'prepared'|'stripped'|'fitted',spare?:true,assist?:true,legacyRimId?:string,options:Record<HardwareMode,string>}
const wrenchOf=(w:World,id:string)=>w.store&&owned(w.store,id).find(x=>['garage_02','tools_04'].includes(x.definitionId)&&x.durability>0)
/** Real second actor supplies the physical M spare. The original operator
 * is alive, online, at this same actual corner and has their real wrench.
 * Never grant a speed bonus for a party name, remote player or stale token. */
function assistantWrench(w:World,id:string,v:RoadVehicle|undefined,k:WheelSlot,r:WheelHardware){
 const op=r.removed?.operator,p=op&&w.players[op];if(!op||op===id||!p||!p.online||p.hp<=0||p.vital.down||p.vital.deceased||p.packing||p.job||p.vital.job||p.carry.hands>=2||p.motion.pace>0)return
 if((v?roadWheelReach(w,op,v):vanShockReach(w,op))!==k)return
 return wrenchOf(w,op)
}
export function hardwareView(w:World,id:string,original=false):HardwareView|undefined{
 const s=w.store,v=original?undefined:nearRoadVehicle(w,id),k=original?vanShockReach(w,id):v&&roadWheelReach(w,id,v);if(!s||!k)return
 const key=v?.id??'van',r=wheelHardware(s,key),size=v?roadWheelSize(v.kind):s.van.tyre,h=hubPart(s,key,k),rim=rimPart(s,key,k,size);if(!r||!h)return
 return {vehicle:key,slot:k,label:wheelLabel[k],size,hub:Math.floor(h.durability),...(rim?{rim:Math.floor(rimCondition(rim)!)}:{}),rimDefinition:rimDefinition(size),tyreDefinition:v?roadWheelDef(v.kind):wheelDef(s),...(r.removed?{removed:r.removed.slot,jack:true as const,phase:r.removed.phase??'stripped'}:{}),...(isSpare(rim)?{spare:true as const}:{}),...(size==='M'&&r.removed?.slot===k&&!r.removed.phase&&assistantWrench(w,id,v,k,r)?{assist:true as const}:{}),...(r.legacyRim===k&&r.legacyRimId?{legacyRimId:r.legacyRimId}:{}),options:Object.fromEntries(modes.map(m=>[m,v?roadToken(v,k,r.generation[k],m):vanToken(w,k,r.generation[k],m)])) as Record<HardwareMode,string>}
}
/** Ledger preflight all physical moves and rollback unexpected serial
 * failure; a combined spare appears in one step and one physical root. */
function transact(s:NonNullable<World['store']>,steps:{v:Thing,dest:Root}[]){
 if(new Set(steps.map(a=>a.v.id)).size!==steps.length)return 'NO_ACCESS'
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
 const help=mode==='spare-assist'?assistantWrench(w,id,v,k,r):undefined
 if(mode==='spare-assist'&&!help)return {code:'Напарник с ключом должен остаться у этого колеса'}
 const wrench=help??wrenchOf(w,id);if(!wrench)return {code:'Нужен гаечный или баллонный ключ'}
 const floor=()=>ground(s,p),rim=rimPart(s,key,k,size),hub=hubPart(s,key,k),tyre=v?roadWheelPart(s,v,k):wheelAt(s,k);if(!hub)return {code:'NO_TARGET'};let message=''
 if(mode==='prepare'){
  if(item.definitionId!=='garage_01')return {code:'Нужен домкрат'}
  if(r.removed)return {code:'Машина уже на домкрате'}
  if(!tyre||!rim)return {code:'NO_TARGET'}
  if(v)flushRoadWheelWear(w,v);else flushWheelWear(s)
  const code=move(s,item,root,1).code;if(code)return {code}
  r.removed={slot:k,jack:item.id,phase:'prepared',operator:id};wear(s,item,.3);message='Домкрат установлен · можно снять колесо'
 }else{
  if(r.removed?.slot!==k)return {code:'Подготовьте домкрат у этого колеса'}
  const jack=s.items[r.removed.jack];if(!jack||jack.parent!==root.id||jack.definitionId!=='garage_01')return {code:'NO_TARGET'}
  if(mode==='finish'){
   if(!r.removed.phase||!tyre||!rim)return {code:'Сначала соберите колесо'}
   if(!['garage_02','tools_04'].includes(item.definitionId))return {code:'Нужен ключ'}
   const code=move(s,jack,floor(),1).code;if(code)return {code};delete r.removed;wear(s,jack,.2);message='Домкрат опущен и оставлен на земле · можно ехать'
  }else if(mode==='strip'){
   if(r.removed.phase!=='prepared'||!tyre||!rim)return {code:'Сначала подготовьте машину на домкрате'}
   if(!['garage_02','tools_04'].includes(item.definitionId))return {code:'Нужен гаечный или баллонный ключ'}
   const dest=floor(),parts=rim===tyre?[{v:tyre,dest}]:[{v:tyre,dest},{v:rim,dest}]
   const code=transact(s,parts);if(code)return {code}
   delete r.removed.phase;r.rims[k]='';wheel[k]='';generations[k]++;message=rim===tyre?'Колесо снято целиком · запаска на земле':'Шина и диск сняты · обе детали на земле'
  }else{
   if(r.removed.phase)return {code:'Сначала снимите колесо'}
   if(mode==='hub'){
    if(rim)return {code:'Сначала снимите диск'}
    if(item.definitionId!=='auto_13'||item.durability<=hub.durability)return {code:'Нужна более исправная ступица'}
    const code=exchangeFixedGlass(s,item,hub,root,floor());if(code)return {code};r.hubs[k]=item.id;message='Ступица заменена · старая на земле'
   }else if(mode==='rim'){
    const compatible=item.definitionId===rimDefinition(size)||original&&r.legacyRim===k&&item.id===r.legacyRimId;if(!compatible)return {code:'Нужен диск '+size}
    if(rim&&item.durability<=rimCondition(rim)!)return {code:'Нужен более исправный диск'}
    const code=rim?exchangeFixedGlass(s,item,rim,root,floor()):move(s,item,root,1).code;if(code)return {code};r.rims[k]=item.id;if(r.legacyRim===k&&item.id!==r.legacyRimId){delete r.legacyRim;delete r.legacyRimId}message='Диск установлен · теперь шина'
   }else if(mode==='unrim'){
    if(!['garage_02','tools_04'].includes(item.definitionId)||!rim||isSpare(rim))return {code:'Нет доступного отдельного диска'}
    const code=move(s,rim,floor(),1).code;if(code)return {code};r.rims[k]='';message='Диск снят · на земле'
   }else if(mode==='spare'||mode==='spare-assist'){
    if(size!=='M'||item.definitionId!==spareDefinition)return {code:'Нужна цельная запаска M · другие размеры несовместимы'}
    if(rim)return {code:'Сначала снимите отдельный диск'}
    if(rimCondition(item)!<=0)return {code:'Диск запаски разрушен'}
    const condition=rimCondition(item)!;const code=move(s,item,tyres,1).code;if(code)return {code}
    // Exactly one physical ID, no duplicated rim in the hardware root.
    if(item.spareRimCondition===undefined)item.spareRimCondition=condition
    touch(s,item);wheel[k]=item.id;r.rims[k]=item.id;generations[k]++;r.removed.phase='fitted'
    message=(mode==='spare-assist'?'Запаска установлена вдвоём':'Цельная запаска установлена')+' · опустите домкрат'
   }else{
    if(!rim)return {code:'Сначала установите подходящий диск'}
    if(item.definitionId!==(v?roadWheelDef(v.kind):wheelDef(s)))return {code:'Нужна шина '+size}
    const code=move(s,item,tyres,1).code;if(code)return {code};wheel[k]=item.id;generations[k]++;r.removed.phase='fitted';message='Шина установлена · опустите домкрат'
   }
  }
 }
 r.generation[k]++;if(v){v.revision++;syncRoadWheelCondition(s,v)}else syncWheelCondition(s);syncHardware(s,key,size);wear(s,wrench,.25);touch(s,root)
 if(['hub','rim','fit','spare','spare-assist'].includes(mode))practice(w,id,{skill:'mechanics',op:'service',object:key+'/hardware/'+k+'/'+mode,source:message,kind:'expert'})
 refresh(w,id);if(help&&rootOf(s,help).owner&&rootOf(s,help).owner!==id)refresh(w,rootOf(s,help).owner!);rollDrops(w);return {code:'',message}
}
