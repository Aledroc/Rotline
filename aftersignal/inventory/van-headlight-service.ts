import {visible,type World} from '../sim.ts'
import {vanPhysics} from '../worldgen/van-dynamics.ts'
import {inAnyVehicle,vanCount,vanSeat,seatRevision} from '../worldgen/van-seats.ts'
import {sameDeck} from '../worldgen/road-vehicle-state.ts'
import {vanHeadlightRead,vanHeadlightPart,vanHeadlightPoint} from '../worldgen/van-headlights.ts'
import {roadHeadlightLabel,type RoadLampSide} from '../worldgen/road-headlights.ts'
import {vanLockReach,vanLocked,lockGeneration} from './van-lock.ts'
import type {Thing} from './model.ts'
import {rootOf,touch} from './ledger.ts'
import {owned,wear,ground,refresh,rollDrops,notify} from './actors.ts'
import {practice} from '../characters/growth.ts'
import {contextId} from '../interiors/context.ts'
import {emit} from '../sound/events.ts'
import {exchangeFixedGlass} from './road-front-glass-service.ts'
export function reachableVanHeadlight(w:World,id:string){
 const p=w.players[id],v=w.sites[1];if(!w.geo||!p?.online||p.hp<=0||p.vital.down||p.vital.deceased||p.carry.cart||inAnyVehicle(w,id)||vanCount(w)||Math.abs(v.speed??0)>.05||!sameDeck(v,p))return
 const yaw=v.yaw??0,c=Math.cos(yaw),n=Math.sin(yaw),dx=p.x-v.x,dy=p.y-v.y,q={x:dx*c+dy*n,y:-dx*n+dy*c},{halfLength:L,halfWidth:W}=vanPhysics
 if(q.x<L-.06||q.x>L+1.12||Math.abs(q.y)>W+.34)return
 const side:RoadLampSide=q.y>=0?'left':'right',point=vanHeadlightPoint(v,side)
 return Math.hypot(point.x-p.x,point.y-p.y)<=1.55&&visible(w,p,point,false)?{side,point}:undefined
}
/** Original campaign van has an existing driver handle, not a fictional
 * opening side door. Parked, unlocked, unoccupied recovery can only turn OFF. */
export function vanHeadlightSwitchReach(w:World,id:string){
 const p=w.players[id];if(!w.geo||!p?.online||p.hp<=0||p.vital.down||p.vital.deceased||p.carry.cart)return false
 if(inAnyVehicle(w,id))return vanSeat(w,id)===0
 return !vanLocked(w)&&vanHeadlightRead(w).on&&vanLockReach(w,id)==='left'
}
export function toggleVanHeadlights(w:World,id:string,revision:number,lock:number,generation:number,on:boolean){
 const s=w.store,r=s?.van.headlights,v=w.sites[1];if(!s||!r||!vanHeadlightSwitchReach(w,id)||seatRevision(w)!==revision||lockGeneration(w)!==lock||r.generation!==generation||r.on===on||on&&vanSeat(w,id)!==0)return false
 r.on=on;r.generation++;touch(s,s.roots['van/installed']);emit(w,{x:v.x,y:v.y,level:v.level,track:v.track,t:w.t,type:'use',action:on?'light-on':'light-off'});notify(w,id,on?'Фары включены · расход заряда':'Фары выключены');return true
}
export type VanHeadlightServiceView={side:RoadLampSide,label:string,condition:number,on:boolean,option:string}
export function vanHeadlightServiceView(w:World,id:string):VanHeadlightServiceView|undefined{
 const a=reachableVanHeadlight(w,id);if(!w.store||!a)return;const {side}=a,r=vanHeadlightRead(w)
 return {side,label:roadHeadlightLabel(side),condition:r[side],on:r.on,option:contextId('van-headlight',seatRevision(w),lockGeneration(w),side,r.generation)}
}
export const vanHeadlightOption=(v:unknown)=>typeof v==='string'&&v.startsWith('["van-headlight",')
export function serviceVanHeadlight(w:World,id:string,item:Thing,raw:unknown){
 const s=w.store,p=w.players[id];if(!s||!p||!vanHeadlightOption(raw)||typeof raw!=='string')return 'NO_ACCESS'
 const a=reachableVanHeadlight(w,id),r=s.van.headlights;if(!a||!r||vanHeadlightServiceView(w,id)?.option!==raw)return 'STALE_CONTAINER';if(r.on)return 'Выключите фары'
 if(s.items[item.id]!==item||rootOf(s,item).owner!==id||item.bound||item.keyOwner||p.carry.hands>=2&&rootOf(s,item).kind!=='hands'||item.definitionId!=='auto_19'||item.count!==1||item.durability<=0)return 'NO_ACCESS'
 const {side}=a,old=vanHeadlightPart(s,side),target=s.roots['van/installed'],tool=owned(s,id,'tools_02').find(x=>x.durability>0);if(!old||!target||old===item||item.durability<=old.durability)return 'INCOMPATIBLE';if(!tool)return 'Нужна отвёртка'
 const result=exchangeFixedGlass(s,item,old,target,ground(s,p));if(result)return result
 r[side]=item.id;if(side==='left')s.equipment.auto_19=item.id;r.generation++;wear(s,tool,.4);touch(s,target);practice(w,id,{skill:'mechanics',op:'service',object:'van/headlight/'+side,source:roadHeadlightLabel(side),kind:'expert'});refresh(w,id);rollDrops(w);return ''
}
