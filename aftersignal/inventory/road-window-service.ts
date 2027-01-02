import type {World} from '../sim.ts'
import {visible} from '../sim.ts'
import {nearRoadVehicle} from '../worldgen/road-control.ts'
import {roadSeat,roadCount,roadPrototype,roadSeatOccupant,type RoadVehicle} from '../worldgen/road-vehicle-state.ts'
import {nearRoadWindow,roadWindowPoint,roadWindowPart,roadWindowKey,roadWindowRead,roadWindowSlot,roadWindowLabel,roadWindowChanged,type RoadWindowSlot} from '../worldgen/road-windows.ts'
import type {Thing} from './model.ts'
import {rootOf,move} from './ledger.ts'
import {owned,wear,ground,refresh,rollDrops} from './actors.ts'
import {practice} from '../characters/growth.ts'
import {contextId} from '../interiors/context.ts'
export function reachableRoadWindow(w:World,id:string,inside=true):{vehicle:RoadVehicle,slot:RoadWindowSlot,seated:boolean}|undefined{
 const p=w.players[id];if(!p?.online||p.hp<=0||p.vital.down||p.vital.deceased||p.carry.cart)return
 const seat=roadSeat(w,id);if(seat){if(!inside)return;const spec=roadPrototype(seat.vehicle.kind).seats[seat.seat];if(spec.center&&roadSeatOccupant(seat.vehicle,1))return;return {vehicle:seat.vehicle,slot:roadWindowSlot(spec.row,spec.windowSide),seated:true}}
 const v=nearRoadVehicle(w,id),slot=v&&nearRoadWindow(v,p);if(!v||!slot||!visible(w,p,roadWindowPoint(v,slot),false))return
 return {vehicle:v,slot,seated:false}
}
export type RoadWindowServiceView={vehicle:string,slot:RoadWindowSlot,label:string,condition:number,open:boolean,option:string}
export function roadWindowServiceView(w:World,id:string):RoadWindowServiceView|undefined{
 const a=reachableRoadWindow(w,id,false);if(!w.store||!a||a.vehicle.locked||roadCount(a.vehicle))return
 const v=a.vehicle,slot=a.slot,r=roadWindowRead(w,v,slot);return {vehicle:v.id,slot,label:roadWindowLabel(slot),condition:r.condition,open:r.open,option:contextId('road-window',v.id,v.revision,slot,r.generation)}
}
export const roadWindowOption=(v:unknown)=>typeof v==='string'&&v.startsWith('["road-window",')
function parse(raw:unknown){
 if(!roadWindowOption(raw)||typeof raw!=='string'||raw.length>200)return
 try{const a=JSON.parse(raw);if(!Array.isArray(a)||a.length!==5||a[0]!=='road-window'||typeof a[1]!=='string'||!Number.isSafeInteger(a[2])||typeof a[3]!=='string'||!Number.isSafeInteger(a[4]))return;return {id:a[1] as string,revision:a[2] as number,slot:a[3] as RoadWindowSlot,generation:a[4] as number}}catch{return}
}
/** Physical replacement only at the actual parked unoccupied pane; exact
 * per-pane generation, old physical glass dropped, other rows untouched. */
export function serviceRoadWindow(w:World,id:string,item:Thing,raw:unknown){
 const s=w.store,p=w.players[id],ref=parse(raw);if(!s||!p||!ref)return 'NO_ACCESS'
 const a=reachableRoadWindow(w,id,false),v=a?.vehicle,slot=a?.slot;if(!v||!slot||v.id!==ref.id||v.revision!==ref.revision||slot!==ref.slot||roadWindowRead(w,v,slot).generation!==ref.generation)return 'STALE_CONTAINER'
 if(v.locked||roadCount(v)||s.items[item.id]!==item||rootOf(s,item).owner!==id||item.bound||item.keyOwner||p.carry.hands>=2||item.definitionId!=='auto_20'||item.count!==1||item.durability<=0)return 'NO_ACCESS'
 const record=s.roadWindows?.[v.id],old=roadWindowPart(s,v,slot),dest=s.roots[roadWindowKey(v.id)];if(!record||!old||!dest||old===item)return 'NO_TARGET'
 const driver=owned(s,id,'tools_02').find(x=>x.durability>0),key=owned(s,id,'tools_04').find(x=>x.durability>0);if(!driver||!key)return 'Нужны отвёртка и гаечный ключ'
 const floor=ground(s,p),into=move(s,item,dest,1,{preview:true}).code,out=move(s,old,floor,1,{preview:true}).code;if(into||out)return into||out
 if(move(s,old,floor).code)return 'NO_VOLUME'
 const result=move(s,item,dest);if(result.code){move(s,old,dest,1,{internal:true});return result.code}
 record.mounted[slot]=item.id;record.open[slot]=false;roadWindowChanged(s,v,slot);wear(s,driver,.4);wear(s,key,.3)
 practice(w,id,{skill:'mechanics',op:'service',object:v.id+'/glass/'+slot,source:roadWindowLabel(slot),kind:'expert'});refresh(w,id);rollDrops(w);return ''
}
