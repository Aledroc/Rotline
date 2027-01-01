import type {World} from '../sim.ts'
import {visible} from '../sim.ts'
import {nearRoadVehicle} from '../worldgen/road-control.ts'
import {roadBounds,roadCount,localVehiclePoint,sameDeck,type RoadVehicle} from '../worldgen/road-vehicle-state.ts'
import {roadFrontGlassDef,roadFrontGlassKey,roadFrontGlassLabel,roadFrontGlassPart,roadFrontGlassPoint,roadFrontGlassRead,roadFrontGlassX} from '../worldgen/road-front-glass.ts'
import {inAnyVehicle} from '../worldgen/van-seats.ts'
import type {Position} from '../worldgen/scene.ts'
import type {Ledger,Root,Thing} from './model.ts'
import {rootOf,move,touch} from './ledger.ts'
import {owned,wear,ground,refresh,rollDrops,notify} from './actors.ts'
import {practice} from '../characters/growth.ts'
import {contextId} from '../interiors/context.ts'
export function reachableRoadFrontGlass(w:World,id:string):{vehicle:RoadVehicle,point:Position}|undefined{
 const p=w.players[id],v=nearRoadVehicle(w,id);if(!v||!p?.online||p.hp<=0||p.vital.down||p.vital.deceased||p.carry.cart||inAnyVehicle(w,id)||roadCount(v)||v.serviceOpen||Math.abs(v.speed)>.05||!sameDeck(v,p))return
 const q=localVehiclePoint(v,p),{halfLength:L,halfWidth:W}=roadBounds(v),x=roadFrontGlassX(v.kind),nose=q.x>=L-.06&&q.x<=L+1.10&&Math.abs(q.y)<=W+.25,side=Math.abs(q.y)>=W*.86&&Math.abs(q.y)<=W+1.05&&q.x>=x-.28&&q.x<=L+.80
 if(!nose&&!side)return
 const point=roadFrontGlassPoint(v,p);return Math.hypot(point.x-p.x,point.y-p.y)<=1.65&&visible(w,p,point,false)?{vehicle:v,point}:undefined
}
export type RoadFrontGlassServiceView={vehicle:string,definitionId:string,label:string,condition:number,missing?:true,option:string}
export function roadFrontGlassServiceView(w:World,id:string):RoadFrontGlassServiceView|undefined{
 const a=reachableRoadFrontGlass(w,id);if(!w.store||!a||a.vehicle.locked)return
 const v=a.vehicle,r=roadFrontGlassRead(w,v);return {vehicle:v.id,definitionId:roadFrontGlassDef(v.kind),label:roadFrontGlassLabel(v.kind),condition:r.condition,...(r.missing?{missing:true as const}:{}),option:contextId('road-front-glass',v.id,v.revision,r.generation)}
}
export const roadFrontGlassOption=(v:unknown)=>typeof v==='string'&&v.startsWith('["road-front-glass",')
function parse(raw:unknown){
 if(!roadFrontGlassOption(raw)||typeof raw!=='string'||raw.length>200)return
 try{const a=JSON.parse(raw);if(!Array.isArray(a)||a.length!==4||a[0]!=='road-front-glass'||typeof a[1]!=='string'||!Number.isSafeInteger(a[2])||!Number.isSafeInteger(a[3]))return;return {id:a[1] as string,revision:a[2] as number,generation:a[3] as number}}catch{return}
}
export function fixedGlassTools(w:World,id:string){const s=w.store!,driver=owned(s,id,'tools_02').find(x=>x.durability>0),key=owned(s,id,'tools_04').find(x=>x.durability>0);return driver&&key?[driver,key]:undefined}
function finish(w:World,id:string,v:RoadVehicle,parts:Thing[]){const s=w.store!,r=s.roadFrontGlass![v.id];r.generation++;for(const t of parts)wear(s,t,.5);touch(s,s.roots[roadFrontGlassKey(v.id)]);practice(w,id,{skill:'mechanics',op:'service',object:v.id+'/windshield',source:roadFrontGlassLabel(v.kind),kind:'expert'});refresh(w,id);rollDrops(w)}
/** The intact removable pane is the exact previous mounted item, not a
 * generated spare; missing remains missing until actual compatible donor. */
export function removeRoadFrontGlass(w:World,id:string,v:RoadVehicle,revision:number,generation:number){
 const s=w.store,p=w.players[id],a=reachableRoadFrontGlass(w,id);if(!s||!p||a?.vehicle!==v||v.locked||v.revision!==revision||roadFrontGlassRead(w,v).generation!==generation)return 'STALE_CONTAINER'
 const r=s.roadFrontGlass?.[v.id],old=roadFrontGlassPart(s,v),parts=fixedGlassTools(w,id);if(!r||!old?.durability)return 'Нет целого стекла для снятия'
 if(!parts)return 'Нужны отвёртка и гаечный ключ';if(p.carry.hands)return 'Освободите обе руки'
 if(move(s,old,ground(s,p)).code)return 'NO_VOLUME'
 delete r.part;finish(w,id,v,parts);notify(w,id,'Лобовое стекло снято · тот же предмет на земле');return ''
}
/** Wide/heavy donors need genuine two hands or suitable carried storage.
 * Exact class, car revision, pane generation and tools checked at completion. */
export function serviceRoadFrontGlass(w:World,id:string,item:Thing,raw:unknown){
 const s=w.store,p=w.players[id],ref=parse(raw);if(!s||!p||!ref)return 'NO_ACCESS'
 const a=reachableRoadFrontGlass(w,id),v=a?.vehicle;if(!v||v.locked||v.id!==ref.id||v.revision!==ref.revision||roadFrontGlassRead(w,v).generation!==ref.generation)return 'STALE_CONTAINER'
 if(s.items[item.id]!==item||rootOf(s,item).owner!==id||item.bound||item.keyOwner||p.carry.hands>=2&&rootOf(s,item).kind!=='hands'||item.definitionId!==roadFrontGlassDef(v.kind)||item.count!==1||item.durability<=0)return 'NO_ACCESS'
 const r=s.roadFrontGlass?.[v.id],old=roadFrontGlassPart(s,v),target=s.roots[roadFrontGlassKey(v.id)],parts=fixedGlassTools(w,id);if(!r||!target||old===item||old&&item.durability<=old.durability)return 'INCOMPATIBLE'
 if(!parts)return 'Нужны отвёртка и гаечный ключ'
 const result=exchangeFixedGlass(s,item,old,target,ground(s,p));if(result)return result
 r.part=item.id;finish(w,id,v,parts);return ''
}

/** Shared existing physical swap, exact preview and rollback, no duplication. */
export function exchangeFixedGlass(s:Ledger,item:Thing,old:Thing|undefined,target:Root,floor:Root){
 const into=move(s,item,target,1,{preview:true}).code,out=old?move(s,old,floor,1,{preview:true}).code:'';if(into||out)return into||out
 if(old&&move(s,old,floor).code)return 'NO_VOLUME';const result=move(s,item,target);if(result.code){if(old)move(s,old,target,1,{internal:true});return result.code}return ''
}
