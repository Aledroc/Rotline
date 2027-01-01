import type {World} from '../sim.ts'
import type {Thing} from './model.ts'
import type {Position} from '../worldgen/scene.ts'
import {roadBounds,roadCount,localVehiclePoint,sameDeck,type RoadVehicle} from '../worldgen/road-vehicle-state.ts'
import {vanPhysics} from '../worldgen/van-dynamics.ts'
import {vanMuffler,roadMuffler,mufflerDef,mufflerKey,mufflerLabel,engineHearingBase,exhaustFactor} from '../worldgen/vehicle-exhaust.ts'
import {roadCoolingTemperature} from '../worldgen/road-cooling.ts'
import {coolingTemperature} from '../worldgen/van-cooling.ts'
import {inAnyVehicle,vanCount,seatRevision} from '../worldgen/van-seats.ts'
import {lockGeneration} from './van-lock.ts'
import {nearRoadVehicle} from '../worldgen/road-control.ts'
import {visible} from '../sim.ts'
import {contextId} from '../interiors/context.ts'
import {owned,ground,wear,refresh,rollDrops} from './actors.ts'
import {rootOf,touch} from './ledger.ts'
import {exchangeFixedGlass} from './road-front-glass-service.ts'
import {practice} from '../characters/growth.ts'

type Hull=Position&{yaw?:number}
export function exhaustServicePoint(v:Hull,length:number):Position{
 const c=Math.cos(v.yaw??0),s=Math.sin(v.yaw??0);return {x:v.x-c*(length+.55),y:v.y-s*(length+.55),level:v.level,track:v.track}
}
function rearReach(w:World,id:string,v:Hull,length:number,width:number){
 const p=w.players[id];if(!w.geo||!p?.online||p.hp<=0||p.vital.down||p.vital.deceased||p.carry.cart||inAnyVehicle(w,id)||!sameDeck(p,v))return false
 const q=localVehiclePoint(v,p)
 return q.x>=-length-1.05&&q.x<=-length+.08&&Math.abs(q.y)<=width*.85&&visible(w,p,exhaustServicePoint(v,length),false)
}
export function roadMufflerReach(w:World,id:string,v:RoadVehicle){const b=roadBounds(v);return !roadCount(v)&&Math.abs(v.speed)<=.05&&!v.cargoOpen&&!v.serviceOpen&&rearReach(w,id,v,b.halfLength,b.halfWidth)}
export function vanMufflerReach(w:World,id:string){const v=w.sites[1];return !vanCount(w)&&Math.abs(v.speed??0)<=.05&&!(w.store?w.store.roots['van/trunk']?.open:w.vehicleStatus?.cargoOpen)&&rearReach(w,id,v,vanPhysics.halfLength,vanPhysics.halfWidth)}
export type MufflerServiceView={vehicle:string,label:string,definitionId:string,condition:number,factor:number,radius:number,hot:boolean,option:string}
const roadToken=(v:RoadVehicle,g:number)=>contextId('road-muffler',v.id,v.revision,g)
const vanToken=(w:World)=>contextId('van-muffler',seatRevision(w),lockGeneration(w),w.store?.van.exhaustGeneration??0)
export const mufflerOption=(raw:unknown)=>typeof raw==='string'&&(raw.startsWith('["road-muffler",')||raw.startsWith('["van-muffler",'))
export function roadMufflerServiceView(w:World,id:string):MufflerServiceView|undefined{
 const s=w.store,v=nearRoadVehicle(w,id);if(!s||!v||!roadMufflerReach(w,id,v))return
 const p=roadMuffler(s,v),r=s.roadMufflers?.[v.id];if(!p||!r)return
 const factor=exhaustFactor(p.durability);return {vehicle:v.id,label:mufflerLabel(v.kind),definitionId:mufflerDef(v.kind),condition:Math.floor(p.durability),factor,radius:engineHearingBase*factor,hot:roadCoolingTemperature(w,v)>=95,option:roadToken(v,r.generation)}
}
export function vanMufflerServiceView(w:World,id:string):MufflerServiceView|undefined{
 const s=w.store;if(!s||!vanMufflerReach(w,id))return
 const p=vanMuffler(s);if(!p)return
 const factor=exhaustFactor(p.durability);return {vehicle:'van',label:'Глушитель M',definitionId:'auto_10',condition:Math.floor(p.durability),factor,radius:engineHearingBase*factor,hot:coolingTemperature(w)>=95,option:vanToken(w)}
}
/** Real exterior rear component, independent of cabin lock possession. The
 * lock revision still invalidates stale work; no open hood or cargo bypass. */
export function serviceMuffler(w:World,id:string,item:Thing,raw:unknown){
 const s=w.store,p=w.players[id];if(!s||!p||!mufflerOption(raw))return 'NO_ACCESS'
 const isVan=(raw as string).startsWith('["van-muffler",'),v=isVan?undefined:nearRoadVehicle(w,id),r=v?s.roadMufflers?.[v.id]:undefined
 if(isVan?vanToken(w)!==raw:!v||!r||roadToken(v,r.generation)!==raw)return 'STALE_CONTAINER'
 if(isVan?!vanMufflerReach(w,id):!roadMufflerReach(w,id,v!))return 'NO_ACCESS'
 if((isVan?coolingTemperature(w):roadCoolingTemperature(w,v!))>=95)return 'Глушитель горячий · дайте остыть'
 if(s.items[item.id]!==item||rootOf(s,item).owner!==id||item.bound||item.keyOwner||p.carry.hands>=2&&rootOf(s,item).kind!=='hands'||item.count!==1||item.durability<=0)return 'NO_ACCESS'
 const old=isVan?vanMuffler(s):roadMuffler(s,v!),target=s.roots[isVan?'van/installed':mufflerKey(v!.id)]
 if(!old||!target||old===item||item.definitionId!==(isVan?'auto_10':mufflerDef(v!.kind))||item.durability<=old.durability)return 'INCOMPATIBLE'
 const tool=owned(s,id,'tools_04').find(x=>x.durability>0);if(!tool)return 'Нужен гаечный ключ'
 const result=exchangeFixedGlass(s,item,old,target,ground(s,p));if(result)return result
 if(isVan){s.equipment.auto_10=item.id;s.van.exhaustGeneration=(s.van.exhaustGeneration??0)+1}else {r!.part=item.id;r!.generation++}
 wear(s,tool,.4);touch(s,target);practice(w,id,{skill:'mechanics',op:'service',object:isVan?'van/exhaust':v!.id+'/exhaust',source:'Замена глушителя',kind:'expert'});refresh(w,id);rollDrops(w);return ''
}
