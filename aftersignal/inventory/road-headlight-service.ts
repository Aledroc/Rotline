import type {World} from '../sim.ts'
import {visible} from '../sim.ts'
import {nearRoadVehicle} from '../worldgen/road-control.ts'
import {roadBounds,roadCount,localVehiclePoint,sameDeck,roadSeat,type RoadVehicle} from '../worldgen/road-vehicle-state.ts'
import {roadHeadlightKey,roadHeadlightLabel,roadHeadlightPart,roadHeadlightRead,roadHeadlightPoint,type RoadLampSide} from '../worldgen/road-headlights.ts'
import {roadDoorReach} from './road-door.ts'
import {roadDoorOpen} from '../worldgen/road-door-geometry.ts'
import {inAnyVehicle} from '../worldgen/van-seats.ts'
import type {Position} from '../worldgen/scene.ts'
import type {Thing} from './model.ts'
import {rootOf,touch} from './ledger.ts'
import {owned,wear,ground,refresh,rollDrops,notify} from './actors.ts'
import {practice} from '../characters/growth.ts'
import {contextId} from '../interiors/context.ts'
import {emit} from '../sound/events.ts'
import {exchangeFixedGlass} from './road-front-glass-service.ts'
export function reachableRoadHeadlight(w:World,id:string):{vehicle:RoadVehicle,side:RoadLampSide,point:Position}|undefined{
 const p=w.players[id],v=nearRoadVehicle(w,id);if(!v||!p?.online||p.hp<=0||p.vital.down||p.vital.deceased||p.carry.cart||inAnyVehicle(w,id)||roadCount(v)||Math.abs(v.speed)>.05||!sameDeck(v,p))return
 const q=localVehiclePoint(v,p),{halfLength:L,halfWidth:W}=roadBounds(v);if(q.x<L-.06||q.x>L+1.12||Math.abs(q.y)>W+.34)return;const side=q.y>=0?'left':'right',point=roadHeadlightPoint(v,side);return Math.hypot(point.x-p.x,point.y-p.y)<=1.55&&visible(w,p,point,false)?{vehicle:v,side,point}:undefined
}
/** Driver can operate its actual dashboard at any speed. An unlocked parked
 * car with the real driver door already open can only switch OFF externally,
 * so a dead starter cannot prevent extinguishing a forgotten light. */
export function roadHeadlightSwitchReach(w:World,id:string,v:RoadVehicle){
 const p=w.players[id];if(!p?.online||p.hp<=0||p.vital.down||p.vital.deceased||p.carry.cart)return false;const seat=roadSeat(w,id);if(seat)return seat.vehicle===v&&seat.seat===0
 if(inAnyVehicle(w,id)||v.locked||roadCount(v)||Math.abs(v.speed)>.05||!roadHeadlightRead(w,v).on||!roadDoorOpen(v,0))return false;const door=roadDoorReach(w,id);return door?.vehicle===v&&door.door.slot===0
}
export function toggleRoadHeadlights(w:World,id:string,v:RoadVehicle,revision:number,generation:number,on:boolean){const s=w.store,r=s?.roadHeadlights?.[v.id];if(!s||!r||!roadHeadlightSwitchReach(w,id,v)||v.revision!==revision||r.generation!==generation||r.on===on||on&&roadSeat(w,id)?.seat!==0)return false;r.on=on;r.generation++;touch(s,s.roots[roadHeadlightKey(v.id)]);emit(w,{x:v.x,y:v.y,level:v.level,track:v.track,t:w.t,type:'use',action:on?'light-on':'light-off'});notify(w,id,on?'Фары включены · расход заряда':'Фары выключены');return true}
export type RoadHeadlightServiceView={vehicle:string,side:RoadLampSide,label:string,condition:number,on:boolean,option:string}
export function roadHeadlightServiceView(w:World,id:string):RoadHeadlightServiceView|undefined{const a=reachableRoadHeadlight(w,id);if(!w.store||!a)return;const {vehicle:v,side}=a,r=roadHeadlightRead(w,v);return {vehicle:v.id,side,label:roadHeadlightLabel(side),condition:r[side],on:r.on,option:contextId('road-headlight',v.id,v.revision,side,r.generation)}}
export const roadHeadlightOption=(v:unknown)=>typeof v==='string'&&v.startsWith('["road-headlight",')
function parse(raw:unknown){if(!roadHeadlightOption(raw)||typeof raw!=='string'||raw.length>200)return;try{const a=JSON.parse(raw);if(!Array.isArray(a)||a.length!==5||a[0]!=='road-headlight'||typeof a[1]!=='string'||!Number.isSafeInteger(a[2])||!['left','right'].includes(a[3])||!Number.isSafeInteger(a[4]))return;return {id:a[1] as string,revision:a[2] as number,side:a[3] as RoadLampSide,generation:a[4] as number}}catch{return}}
export function serviceRoadHeadlight(w:World,id:string,item:Thing,raw:unknown){
 const s=w.store,p=w.players[id],ref=parse(raw);if(!s||!p||!ref)return 'NO_ACCESS';const a=reachableRoadHeadlight(w,id),v=a?.vehicle,side=a?.side;if(!v||!side||v.id!==ref.id||v.revision!==ref.revision||side!==ref.side||roadHeadlightRead(w,v).generation!==ref.generation)return 'STALE_CONTAINER';if(roadHeadlightRead(w,v).on)return 'Выключите фары'
 if(s.items[item.id]!==item||rootOf(s,item).owner!==id||item.bound||item.keyOwner||p.carry.hands>=2&&rootOf(s,item).kind!=='hands'||item.definitionId!=='auto_19'||item.count!==1||item.durability<=0)return 'NO_ACCESS'
 const r=s.roadHeadlights?.[v.id],old=roadHeadlightPart(s,v,side),target=s.roots[roadHeadlightKey(v.id)],tool=owned(s,id,'tools_02').find(x=>x.durability>0);if(!r||!old||!target||old===item||item.durability<=old.durability)return 'INCOMPATIBLE';if(!tool)return 'Нужна отвёртка'
 const result=exchangeFixedGlass(s,item,old,target,ground(s,p));if(result)return result;r[side]=item.id;r.generation++;wear(s,tool,.4);touch(s,target);practice(w,id,{skill:'mechanics',op:'service',object:v.id+'/headlight/'+side,source:roadHeadlightLabel(side),kind:'expert'});refresh(w,id);rollDrops(w);return ''
}
