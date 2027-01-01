import type {World} from '../sim.ts'
import {visible} from '../sim.ts'
import {nearRoadVehicle} from '../worldgen/road-control.ts'
import {roadBounds,roadCount,localVehiclePoint,sameDeck,type RoadVehicle} from '../worldgen/road-vehicle-state.ts'
import {roadRearGlassDef,roadRearGlassKey,roadRearGlassLabel,roadRearGlassPart,roadRearGlassPoint,roadRearGlassRead,roadRearGlassX,type RoadRearGlassSlot} from '../worldgen/road-rear-glass.ts'
import {inAnyVehicle} from '../worldgen/van-seats.ts'
import type {Position} from '../worldgen/scene.ts'
import type {Thing} from './model.ts'
import {rootOf,move,touch} from './ledger.ts'
import {wear,ground,refresh,rollDrops,notify} from './actors.ts'
import {practice} from '../characters/growth.ts'
import {contextId} from '../interiors/context.ts'
import {fixedGlassTools,exchangeFixedGlass} from './road-front-glass-service.ts'
/** Rear glazing installed in actual closed body/lid, never at the old
 * position of lifted cargo gate. Separate ambulance panes by nearest side. */
export function reachableRoadRearGlass(w:World,id:string):{vehicle:RoadVehicle,slot:RoadRearGlassSlot,point:Position}|undefined{
 const p=w.players[id],v=nearRoadVehicle(w,id);if(!v||!p?.online||p.hp<=0||p.vital.down||p.vital.deceased||p.carry.cart||inAnyVehicle(w,id)||roadCount(v)||v.cargoOpen||v.serviceOpen||Math.abs(v.speed)>.05||!sameDeck(v,p))return
 const x=roadRearGlassX(v.kind);if(x===undefined)return;const q=localVehiclePoint(v,p),{halfLength:L,halfWidth:W}=roadBounds(v),rear=q.x<=-L+.06&&q.x>=-L-1.10&&Math.abs(q.y)<=W+.25,corner=Math.abs(q.y)>=W*.86&&Math.abs(q.y)<=W+1.05&&q.x<=x+.20&&q.x>=-L-.8
 if(!rear&&!corner)return;const slot=v.kind==='ambulance'?(q.y>=0?'left':'right'):'center',point=roadRearGlassPoint(v,slot,p);return Math.hypot(point.x-p.x,point.y-p.y)<=1.80&&visible(w,p,point,false)?{vehicle:v,slot,point}:undefined
}
export type RoadRearGlassServiceView={vehicle:string,slot:RoadRearGlassSlot,definitionId:string,label:string,condition:number,missing?:true,option:string}
export function roadRearGlassServiceView(w:World,id:string):RoadRearGlassServiceView|undefined{
 const a=reachableRoadRearGlass(w,id);if(!w.store||!a||a.vehicle.locked)return;const {vehicle:v,slot}=a,r=roadRearGlassRead(w,v,slot);return {vehicle:v.id,slot,definitionId:roadRearGlassDef(v.kind,slot)!,label:roadRearGlassLabel(v.kind,slot),condition:r.condition,...(r.missing?{missing:true as const}:{}),option:contextId('road-rear-glass',v.id,v.revision,slot,r.generation)}
}
export const roadRearGlassOption=(v:unknown)=>typeof v==='string'&&v.startsWith('["road-rear-glass",')
function parse(raw:unknown){if(!roadRearGlassOption(raw)||typeof raw!=='string'||raw.length>200)return;try{const a=JSON.parse(raw);if(!Array.isArray(a)||a.length!==5||a[0]!=='road-rear-glass'||typeof a[1]!=='string'||!Number.isSafeInteger(a[2])||!['center','left','right'].includes(a[3])||!Number.isSafeInteger(a[4]))return;return {id:a[1] as string,revision:a[2] as number,slot:a[3] as RoadRearGlassSlot,generation:a[4] as number}}catch{return}}
function finish(w:World,id:string,v:RoadVehicle,slot:RoadRearGlassSlot,parts:Thing[]){const s=w.store!,r=s.roadRearGlass![v.id];r.generation[slot]=(r.generation[slot]??0)+1;for(const t of parts)wear(s,t,.5);touch(s,s.roots[roadRearGlassKey(v.id)]);practice(w,id,{skill:'mechanics',op:'service',object:v.id+'/rear-glass/'+slot,source:roadRearGlassLabel(v.kind,slot),kind:'expert'});refresh(w,id);rollDrops(w)}
export function removeRoadRearGlass(w:World,id:string,v:RoadVehicle,slot:RoadRearGlassSlot,revision:number,generation:number){
 const s=w.store,p=w.players[id],a=reachableRoadRearGlass(w,id);if(!s||!p||a?.vehicle!==v||a.slot!==slot||v.locked||v.revision!==revision||roadRearGlassRead(w,v,slot).generation!==generation)return 'STALE_CONTAINER'
 const r=s.roadRearGlass?.[v.id],old=roadRearGlassPart(s,v,slot),parts=fixedGlassTools(w,id);if(!r||!old?.durability)return 'Нет целого стекла для снятия';if(!parts)return 'Нужны отвёртка и гаечный ключ';if(p.carry.hands)return 'Освободите обе руки';if(move(s,old,ground(s,p)).code)return 'NO_VOLUME';delete r.mounted[slot];finish(w,id,v,slot,parts);notify(w,id,'Заднее стекло снято · тот же предмет на земле');return ''
}
export function serviceRoadRearGlass(w:World,id:string,item:Thing,raw:unknown){
 const s=w.store,p=w.players[id],ref=parse(raw);if(!s||!p||!ref)return 'NO_ACCESS';const a=reachableRoadRearGlass(w,id),v=a?.vehicle,slot=a?.slot;if(!v||!slot||v.locked||v.id!==ref.id||v.revision!==ref.revision||slot!==ref.slot||roadRearGlassRead(w,v,slot).generation!==ref.generation)return 'STALE_CONTAINER'
 if(s.items[item.id]!==item||rootOf(s,item).owner!==id||item.bound||item.keyOwner||p.carry.hands>=2&&rootOf(s,item).kind!=='hands'||item.definitionId!==roadRearGlassDef(v.kind,slot)||item.count!==1||item.durability<=0)return 'NO_ACCESS'
 const r=s.roadRearGlass?.[v.id],old=roadRearGlassPart(s,v,slot),target=s.roots[roadRearGlassKey(v.id)],parts=fixedGlassTools(w,id);if(!r||!target||old===item||old&&item.durability<=old.durability)return 'INCOMPATIBLE';if(!parts)return 'Нужны отвёртка и гаечный ключ';const result=exchangeFixedGlass(s,item,old,target,ground(s,p));if(result)return result;r.mounted[slot]=item.id;finish(w,id,v,slot,parts);return ''
}
