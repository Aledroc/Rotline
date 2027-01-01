import type {World} from '../sim.ts'
import {roadSeat,roadVehicleLabel} from './road-vehicle-state.ts'
import {vanSeat,seatRevision} from './van-seats.ts'
import {contextId,type PrimaryTicket} from '../interiors/context.ts'
import {notify} from '../inventory/actors.ts'
import {emit} from '../sound/events.ts'
/** Native built-in restraint at the actor's exact occupied seat. No fake
 * portable belt item, no automatic protection for unbelted old saves. */
export const beltTicks=8,beltDamageFactor=.4
export type SeatBelt={vehicle:string,seat:number}
export type SeatBeltWork=SeatBelt&{start:number,until:number,hp:number,fasten:boolean,label:string}
function seatAt(w:World,id:string){const road=roadSeat(w,id);if(road)return {vehicle:road.vehicle.id,seat:road.seat,speed:road.vehicle.speed,revision:road.vehicle.revision,name:roadVehicleLabel(road.vehicle)}
 const seat=vanSeat(w,id);if(seat===undefined)return;return {vehicle:'van',seat,speed:w.sites[1].speed??0,revision:seatRevision(w),name:'Фургон'}
}
const same=(a:SeatBelt|undefined,b:SeatBelt|undefined)=>!!a&&!!b&&a.vehicle===b.vehicle&&a.seat===b.seat
export function beltedAt(w:World,id:string,vehicle:string,seat:number){const b=w.players[id]?.vehicleBelt;return !!b&&b.vehicle===vehicle&&b.seat===seat}
export function belted(w:World,id:string){const b=w.players[id]?.vehicleBelt;return !!b&&same(b,seatAt(w,id))}
const generation=(w:World,id:string)=>{const n=w.players[id]?.beltRevision;return Number.isSafeInteger(n)&&n!>=0?n!:0}
export function clearVehicleBelt(w:World,id:string){const p=w.players[id];if(!p)return;if(p.vehicleBelt||p.vehicleBeltWork){delete p.vehicleBelt;delete p.vehicleBeltWork;p.beltRevision=generation(w,id)+1}}
export function cancelBeltWork(w:World,id:string,why='Действие с ремнём прервано'){const p=w.players[id];if(!p?.vehicleBeltWork)return false;delete p.vehicleBeltWork;p.beltRevision=generation(w,id)+1;if(p.online&&p.hp>0)notify(w,id,why);return true}
export function beltExitReason(w:World,id:string){const p=w.players[id],s=seatAt(w,id);if(!s||!p)return
 if(p.vehicleBeltWork)return 'Завершите действие с ремнём'
 if(belted(w,id))return Math.abs(s.speed)>.05?'Остановите автомобиль · затем отстегните ремень':'Отстегните ремень через V'
}
export const beltToken=(v:unknown)=>typeof v==='string'&&v.startsWith('["vehicle-belt",')
/** Exact own seat and revision, shared V/keyboard interaction. Other seat
 * ownership is never replaced by a remote request. Both operations are
 * stop-only; the previous belt state remains until tick 8 is committed. */
export function beltPrompt(w:World,id:string):(PrimaryTicket&{run:()=>boolean})|undefined{
 const p=w.players[id],s=seatAt(w,id);if(!w.geo||!p?.online||p.hp<=0||p.vital.down||p.vital.deceased||!s)return
 const fasten=!belted(w,id),label=fasten?'Пристегнуть ремень':'Отстегнуть ремень',reason=p.vehicleBeltWork?'Действие уже выполняется':Math.abs(s.speed)>.05?'Остановите автомобиль':undefined,context=contextId('vehicle-belt',s.vehicle,s.seat,s.revision,generation(w,id),fasten,reason)
 return {context,label,detail:fasten?'0,4 с · травма при ударе −60%':'0,4 с · после этого можно выйти',reason,run:()=>{
  if(reason||beltPrompt(w,id)?.context!==context)return false
  p.beltRevision=generation(w,id)+1;p.vehicleBeltWork={vehicle:s.vehicle,seat:s.seat,start:w.t,until:w.t+beltTicks,hp:p.hp,fasten,label:fasten?'Пристёгивание ремня':'Отстёгивание ремня'};return true
 }}
}
export function advanceVehicleBelt(w:World,id:string){const p=w.players[id],job=p?.vehicleBeltWork;if(!job)return false;const s=seatAt(w,id)
 if(!s||!same(s,job)||!p.online||p.hp<=0||p.hp<job.hp||p.vital.down||p.vital.deceased||Math.abs(s.speed)>.05||belted(w,id)===job.fasten){cancelBeltWork(w,id,'Ремень · действие прервано, прежнее состояние сохранено');return false}
 if(w.t<job.until)return false
 if(job.fasten)p.vehicleBelt={vehicle:s.vehicle,seat:s.seat};else delete p.vehicleBelt
 delete p.vehicleBeltWork;p.beltRevision=generation(w,id)+1
 notify(w,id,job.fasten?'Ремень пристёгнут · защита при столкновении':'Ремень отстёгнут · можно выйти');emit(w,{x:p.x,y:p.y,level:p.level,track:p.track,t:w.t,type:'use',action:'service',radius:2});return true
}
