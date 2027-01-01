import type {World} from '../sim.ts'
import {visible} from '../sim.ts'
import type {Thing} from './model.ts'
import {towCandidate,towCoupleOption,towNear,towDetachReason} from '../worldgen/towing.ts'
import {towRoot,towCableDef,legacyTowCable,type TowRead,type TowBody} from '../worldgen/tow-state.ts'
import {addRoot,rootOf,move,touch} from './ledger.ts'
import {ground,refresh,rollDrops,notify} from './actors.ts'
import {nearVanRear} from '../worldgen/van-resources.ts'
import {seatChanged,inAnyVehicle} from '../worldgen/van-seats.ts'
import {practice} from '../characters/growth.ts'
import {emit} from '../sound/events.ts'
function changed(w:World,b:TowBody){if(b.road)b.road.revision++;else seatChanged(w)}
export function attachTow(w:World,id:string,item:Thing,raw:unknown):{code:string,message?:string}{
 const s=w.store,p=w.players[id],a=towCandidate(w,id);if(!s||!p||!towCoupleOption(raw)||!a||a.option!==raw)return {code:'STALE_CONTAINER'}
 if(item.definitionId!==towCableDef||item.durability<=0||item.count!==1||item.bound||item.keyOwner||s.items[item.id]!==item||rootOf(s,item).owner!==id||p.carry.hands>=2&&rootOf(s,item).kind!=='hands')return {code:'Нужен исправный буксирный трос'}
 const rootId=towRoot(a.leader.id);if(s.roots[rootId]||s.tows?.[a.leader.id])return {code:'STALE_CONTAINER'}
 const root=addRoot(s,rootId,'installed','Буксирный трос · '+a.leader.label+' → '+a.follower.label),result=move(s,item,root,1)
 if(result.code){delete s.roots[rootId];return {code:result.code}}
 s.tows??={};s.tows[a.leader.id]={leader:a.leader.id,follower:a.follower.id,length:a.length,generation:s.rev,cable:item.id}
 changed(w,a.leader);changed(w,a.follower);touch(s,root);refresh(w,id)
 practice(w,id,{skill:'mechanics',op:'service',object:root.id,source:'Физический буксирный трос',kind:'expert'})
 return {code:'',message:'Трос закреплён · '+a.leader.label+' тянет '+a.follower.label+' · до 15 км/ч вперёд'}
}
export function detachTow(w:World,id:string,link:TowRead){
 const s=w.store,p=w.players[id],q=towNear(w,id);if(!s||!p||!q)return 'NO_ACCESS'
 const reason=towDetachReason(w,id,link);if(reason)return reason
 const actual=s.tows?.[link.leader],root=s.roots[towRoot(link.leader)],item=actual&&s.items[actual.cable]
 if(!actual||actual.follower!==link.follower||actual.generation!==link.generation||!root||!item||item.parent!==root.id||item.definitionId!==towCableDef)return 'STALE_CONTAINER'
 const result=move(s,item,ground(s,p),1);if(result.code)return result.code
 delete s.roots[root.id];delete s.tows![link.leader];if(!Object.keys(s.tows!).length)delete s.tows
 changed(w,q.lead);changed(w,q.follow);refresh(w,id);rollDrops(w);notify(w,id,'Трос отсоединён · та же физическая вещь на земле')
 emit(w,{x:p.x,y:p.y,level:p.level,track:p.track,t:w.t,type:'use',action:'service',radius:3})
 return ''
}
export const hasLegacyTow=(w:World)=>w.store?!!legacyTowCable(w.store):!!w.vehicleStatus?.legacyTow
export function legacyTowApproach(w:World,id:string){
 const p=w.players[id],van=w.sites[1];return !!(p?.online&&p.hp>0&&!p.vital.down&&!p.vital.deceased&&!inAnyVehicle(w,id)&&nearVanRear(w,p)&&visible(w,p,van,false)&&hasLegacyTow(w))
}
export function retrieveLegacyTow(w:World,id:string){
 const s=w.store,p=w.players[id],item=legacyTowCable(s);if(!s||!p||!item||!legacyTowApproach(w,id))return 'NO_ACCESS'
 if(p.carry.hands>=2)return 'Освободите руку'
 const r=move(s,item,ground(s,p),1);if(r.code)return r.code
 s.van.tow=false;seatChanged(w);refresh(w,id);rollDrops(w);return ''
}
