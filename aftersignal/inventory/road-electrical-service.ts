import {roadFuelLineServiceView,type FuelLineServiceView} from './fuel-line-service.ts'
import {airLabels} from '../worldgen/engine-air-spec.ts'
import {feedLabel,feedMin} from '../worldgen/engine-feed-spec.ts'
import {roadDoorOpen} from '../worldgen/road-door-geometry.ts'
import {roadBodyServiceView,type RoadBodyServiceView} from './road-body-service.ts'
import {readRoadWorkshop,type RoadWorkshopRead} from './road-workshop-view.ts'
import {roadOilServiceView,type RoadOilServiceView} from './road-oil-service.ts'
import {roadCoolingServiceView,type RoadCoolingServiceView} from './road-cooling-service.ts'
import {visible,type World} from '../sim.ts'
import type {Position} from '../worldgen/scene.ts'
import {roadBounds,localVehiclePoint,nearRoadHull,roadVehicleLabel,roadCount,type RoadVehicle} from '../worldgen/road-vehicle-state.ts'
import {roadDoorPoint,nearRoadVehicle} from '../worldgen/road-control.ts'
import {roadServiceAccess} from '../worldgen/road-prototypes.ts'
import {inAnyVehicle} from '../worldgen/van-seats.ts'
import {roadServiceSlots,roadElectricalDef,roadElectricalKey,roadElectricalPart,type RoadElectricalSlot} from '../worldgen/road-electrical.ts'
import {batteryCapacity} from '../worldgen/van-electrical.ts'
import {owned,ground,wear,refresh,rollDrops} from './actors.ts'
import {consume,move,rootOf,touch} from './ledger.ts'
import {practice,talent} from '../characters/growth.ts'
import type {Thing} from './model.ts'
import {contextId} from '../interiors/context.ts'
/** Native short-bonnet cars use the nose; true cab-over service trucks use
 * their actual driver's cab-side service access, not an imaginary bonnet. */
export const roadCabService=(v:RoadVehicle)=>roadServiceAccess(v.kind)==='cab-side'
export function roadElectricalPoint(v:RoadVehicle):Position{
 if(roadCabService(v))return roadDoorPoint(v,0)
 const x=roadBounds(v).halfLength+.55,c=Math.cos(v.yaw),s=Math.sin(v.yaw);return {x:v.x+x*c,y:v.y+x*s,level:v.level,track:v.track}
}
export function roadElectricalReach(w:World,id:string,v:RoadVehicle){
 const p=w.players[id],b=roadBounds(v)
 if(v.locked||roadCabService(v)&&roadDoorOpen(v,0)||!w.geo||!p?.online||p.hp<=0||p.vital.down||p.vital.deceased||p.carry.cart||inAnyVehicle(w,id)||roadCount(v)||Math.abs(v.speed)>.05||!nearRoadHull(v,p,.9)||!visible(w,p,v,false))return false
 const q=localVehiclePoint(v,p)
 if(roadCabService(v)){const door=roadElectricalPoint(v);return Math.hypot(p.x-door.x,p.y-door.y)<=.85&&q.y>=b.halfWidth*.8}
 return q.x>=b.halfLength*.72&&q.x<=b.halfLength+.9&&Math.abs(q.y)<=b.halfWidth*.86
}
const labels:Record<RoadElectricalSlot,string>={battery:'АКБ',starter:'Стартер',belt:'Ремень генератора',...feedLabel,airFilter:airLabels.airFilter}
const minimum:Record<RoadElectricalSlot,number>={battery:10,starter:15,belt:15,plugs:feedMin,pump:feedMin,airFilter:1}
const chargeBand=(p:number)=>p<15?'разряжена (<15%)':p<40?'низкий (15–39%)':p<75?'40–74%':'75–100%'
export type RoadElectricalRow={slot:RoadElectricalSlot,label:string,definitionId:string,value:number,charge?:string,option:string}
export type RoadElectricalServiceView={vehicle:string,label:string,access:'nose'|'cab-side',rows:RoadElectricalRow[],boost?:string,canBoost:boolean,cooling?:RoadCoolingServiceView,oil?:RoadOilServiceView,workshop?:RoadWorkshopRead,body?:RoadBodyServiceView,fuelLine?:FuelLineServiceView}
function option(v:RoadVehicle,g:number,slot:RoadElectricalSlot| 'boost'){return contextId('road-electrical',v.id,v.revision,g,slot)}
export const roadElectricalOption=(v:unknown)=>typeof v==='string'&&v.startsWith('["road-electrical",')
/** Only nearby, accessible peers receive condition readouts. Mounted roots
 * remain private/installed and are never exposed as transferable inventory. */
export function roadElectricalServiceView(w:World,id:string):RoadElectricalServiceView|undefined{
 const s=w.store,p=w.players[id];if(!s||!p)return
 const v=nearRoadVehicle(w,id);if(!v?.serviceOpen||!roadElectricalReach(w,id,v))return
 const record=s.roadElectrical?.[v.id],b=roadElectricalPart(s,v,'battery');if(!record||!b)return
 const rows:RoadElectricalRow[]=[]
 for(const slot of roadServiceSlots){const part=roadElectricalPart(s,v,slot);if(!part)return;rows.push({slot,label:labels[slot],definitionId:roadElectricalDef[slot],value:Math.floor(part.durability),...(slot==='battery'?{charge:chargeBand(part.charge)}:{}),option:option(v,record.generation,slot)})}
 return {vehicle:v.id,label:roadVehicleLabel(v),access:roadCabService(v)?'cab-side':'nose',rows,boost:option(v,record.generation,'boost'),canBoost:b.durability>=10&&b.charge<batteryCapacity(b)-.01,cooling:roadCoolingServiceView(w,id,v),oil:roadOilServiceView(w,id,v),workshop:readRoadWorkshop(w,v),body:roadBodyServiceView(w,id,v),fuelLine:roadFuelLineServiceView(w,id,v)}
}
function parse(raw:unknown){
 if(!roadElectricalOption(raw)||typeof raw!=='string'||raw.length>200)return
 try{const a=JSON.parse(raw);if(!Array.isArray(a)||a.length!==5||a[0]!=='road-electrical'||typeof a[1]!=='string'||!Number.isSafeInteger(a[2])||!Number.isSafeInteger(a[3])||![...roadServiceSlots,'boost'].includes(a[4]))return;return {id:a[1] as string,revision:a[2] as number,generation:a[3] as number,slot:a[4] as RoadElectricalSlot|'boost'}}catch{return}
}
/** Existing UseItem transaction reserves actual item and owner revisions.
 * Completion revalidates exact road ID, physical access, vehicle revision,
 * and per-car installed generation. No generic fallback to the van. */
export function serviceRoadElectrical(w:World,id:string,item:Thing,raw:unknown){
 const s=w.store,p=w.players[id],ref=parse(raw);if(!s||!p||!ref)return 'NO_ACCESS'
 const v=w.roadVehicles?.find(x=>x.id===ref.id),record=v&&s.roadElectrical?.[v.id]
 if(!v||!record||v.revision!==ref.revision||record.generation!==ref.generation)return 'STALE_CONTAINER'
 if(!v.serviceOpen||!roadElectricalReach(w,id,v)||s.items[item.id]!==item||rootOf(s,item).owner!==id||item.bound||item.durability<=0||p.carry.hands>=2&&rootOf(s,item).kind!=='hands')return 'NO_ACCESS'
 if(ref.slot==='boost'){
  const b=roadElectricalPart(s,v,'battery');if(item.definitionId!=='garage_12'||item.charge<1)return 'NO_CHARGE'
  if(!b||b.durability<10)return 'Замените разрушенную АКБ'
  const cap=batteryCapacity(b);if(b.charge>=cap-.01)return 'NO_NEED'
  if(item.charge>1){item.charge--;touch(s,item)}else if(!consume(s,item))return 'NO_STOCK'
  b.charge=Math.min(cap,b.charge+(talent(p,'mechanics',6)?36:24));record.generation++;touch(s,b)
  practice(w,id,{skill:'mechanics',op:'service',object:v.id+'/battery',source:'Подзарядка АКБ',kind:'expert'});refresh(w,id);return ''
 }
 const slot=ref.slot,old=roadElectricalPart(s,v,slot),target=s.roots[roadElectricalKey(v.id)]
 if(!old||!target||item===old||item.definitionId!==roadElectricalDef[slot]||item.durability<minimum[slot]||slot==='battery'&&item.charge<15)return 'INCOMPATIBLE'
 if((slot==='plugs'||slot==='pump'||slot==='airFilter')&&(s.roadCooling?.[v.id]?.temp??20)>=95)return 'Мотор горячий · дайте остыть'
 if((slot==='plugs'||slot==='pump'||slot==='airFilter')&&item.durability<=old.durability)return 'INCOMPATIBLE'
 const tool=owned(s,id,'tools_04').find(x=>x.durability>0);if(!tool)return 'Нужен гаечный ключ'
 const floor=ground(s,p),into=move(s,item,target,1,{preview:true}).code,out=move(s,old,floor,1,{preview:true}).code
 if(into||out)return into||out
 if(move(s,old,floor).code)return 'NO_VOLUME'
 const result=move(s,item,target);if(result.code){move(s,old,target,1,{internal:true});return result.code}
 record[slot]=item.id;record.generation++;touch(s,target);wear(s,tool,.4)
 practice(w,id,{skill:'mechanics',op:'service',object:v.id+'/'+slot,source:'Замена '+labels[slot]+' · '+roadVehicleLabel(v),kind:'expert'})
 refresh(w,id);rollDrops(w);return ''
}
