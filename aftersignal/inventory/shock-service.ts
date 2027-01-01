import type {World} from '../sim.ts'
import type {Thing} from './model.ts'
import type {Position} from '../worldgen/scene.ts'
import {roadShock,vanShock,shockKey,syncShockMin,flushShockWear} from '../worldgen/vehicle-suspension.ts'
import {roadWheelReach,roadWheelPoint} from './road-wheel-service.ts'
import {wheelLabel,vanWheelAxles,type WheelSlot} from '../worldgen/van-wheels.ts'
import {inAnyVehicle,vanCount,seatRevision} from '../worldgen/van-seats.ts'
import {vanPhysics,normalizeYaw} from '../worldgen/van-dynamics.ts'
import {sameDeck,localVehiclePoint} from '../worldgen/road-vehicle-state.ts'
import {nearRoadVehicle} from '../worldgen/road-control.ts'
import {lockGeneration} from './van-lock.ts'
import {vanHoodGeneration} from './van-hood.ts'
import {visible} from '../sim.ts'
import {contextId} from '../interiors/context.ts'
import {owned,ground,wear,refresh,rollDrops} from './actors.ts'
import {rootOf,touch} from './ledger.ts'
import {exchangeFixedGlass} from './road-front-glass-service.ts'
import {practice} from '../characters/growth.ts'

/** Actual original van native wheel centres (-1.47/+1.43) from its
 * established vehicle-art.ts mesh, same outside clearance as road wheels. */
export const vanShockAxles=vanWheelAxles
export function vanShockPoint(w:World,k:WheelSlot,outside=.48):Position{
 const v=w.sites[1],x=vanShockAxles[k.startsWith('f')?1:0],y=(k.endsWith('l')?1:-1)*(vanPhysics.halfWidth+outside),c=Math.cos(normalizeYaw(v.yaw)),s=Math.sin(normalizeYaw(v.yaw))
 return {x:v.x+x*c-y*s,y:v.y+x*s+y*c,level:v.level,track:v.track}
}
export function vanShockReach(w:World,id:string):WheelSlot|undefined{
 const v=w.sites[1],p=w.players[id],b=vanPhysics
 if(!w.geo||!p?.online||p.hp<=0||p.vital.down||p.vital.deceased||p.carry.cart||inAnyVehicle(w,id)||vanCount(w)||Math.abs(v.speed??0)>.05||!sameDeck(v,p))return
 const q=localVehiclePoint(v,p);if(Math.abs(q.y)<b.halfWidth*.83||Math.abs(q.y)>b.halfWidth+.95)return
 const [rear,front]=vanShockAxles,f=Math.abs(q.x-front)<Math.abs(q.x-rear);if(Math.abs(q.x-(f?front:rear))>.68)return
 const slot=(f?'f':'r')+(q.y>0?'l':'r') as WheelSlot
 if(visible(w,p,vanShockPoint(w,slot,.015),false))return slot
}
export type ShockServiceView={vehicle:string,slot:WheelSlot,label:string,condition:number,option:string}
const label=(slot:WheelSlot)=>'Амортизатор · '+wheelLabel[slot].toLocaleLowerCase('ru')
const roadToken=(v:{id:string,revision:number},slot:WheelSlot,g:number)=>contextId('road-shock',v.id,v.revision,slot,g)
const vanToken=(w:World,slot:WheelSlot,g:number)=>contextId('van-shock',seatRevision(w),lockGeneration(w),vanHoodGeneration(w),slot,g)
export const shockOption=(raw:unknown)=>typeof raw==='string'&&(raw.startsWith('["road-shock",')||raw.startsWith('["van-shock",'))
export function roadShockServiceView(w:World,id:string):ShockServiceView|undefined{
 const s=w.store,v=nearRoadVehicle(w,id),slot=v&&roadWheelReach(w,id,v);if(!s||!v||!slot)return
 const r=s.roadShocks?.[v.id],p=roadShock(s,v,slot);if(!r||!p)return
 return {vehicle:v.id,slot,label:label(slot),condition:Math.floor(p.durability),option:roadToken(v,slot,r.generation[slot])}
}
export function vanShockServiceView(w:World,id:string):ShockServiceView|undefined{
 const s=w.store,slot=vanShockReach(w,id);if(!s||!slot)return
 const r=s.van.shocks,p=vanShock(s,slot);if(!r||!p)return
 return {vehicle:'van',slot,label:label(slot),condition:Math.floor(p.durability),option:vanToken(w,slot,r.generation[slot])}
}
export function serviceShock(w:World,id:string,item:Thing,raw:unknown){
 const s=w.store,p=w.players[id];if(!s||!p||!shockOption(raw))return 'NO_ACCESS'
 const isVan=(raw as string).startsWith('["van-shock",'),v=isVan?undefined:nearRoadVehicle(w,id),slot=isVan?vanShockReach(w,id):v&&roadWheelReach(w,id,v),r=isVan?s.van.shocks:v&&s.roadShocks?.[v.id];if(!slot||!r)return 'NO_ACCESS'
 if((isVan?vanToken(w,slot,r.generation[slot]):roadToken(v!,slot,r.generation[slot]))!==raw)return 'STALE_CONTAINER'
 if(s.items[item.id]!==item||rootOf(s,item).owner!==id||item.bound||item.keyOwner||p.carry.hands>=2&&rootOf(s,item).kind!=='hands'||item.definitionId!=='auto_12'||item.count!==1||item.durability<=0)return 'NO_ACCESS'
 const key=isVan?'van/installed':shockKey(v!.id);flushShockWear(s,r,key)
 const old=isVan?vanShock(s,slot):roadShock(s,v!,slot),target=s.roots[key];if(!old||!target||old===item||item.durability<=old.durability)return 'INCOMPATIBLE'
 const jack=owned(s,id,'garage_01').find(x=>x.durability>0),tool=owned(s,id,'tools_04').find(x=>x.durability>0);if(!jack||!tool)return 'Нужны домкрат и гаечный ключ'
 const result=exchangeFixedGlass(s,item,old,target,ground(s,p));if(result)return result
 r.mounted[slot]=item.id;r.generation[slot]++;syncShockMin(s,r,key);wear(s,jack,.4);wear(s,tool,.4);touch(s,target)
 practice(w,id,{skill:'mechanics',op:'service',object:(isVan?'van':v!.id)+'/shock/'+slot,source:label(slot),kind:'expert'});refresh(w,id);rollDrops(w);return ''
}
