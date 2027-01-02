/** Ephemeral consent, never a seat reservation or a saved/public roster.
 * At most one request per real vehicle; only its two actual riders see it.
 * The current seat revision, both riders, pose and stop/belt gates must
 * still be exact when the recipient explicitly commits. */
import type {World} from '../sim.ts'
import {roadSeat,type RoadVehicle} from './road-vehicle-state.ts'
import {seatRevision,vanSeat,type VanSeat} from './van-seats.ts'
import {commitRoadSeatSwap,roadSeatSwapReason} from './road-control.ts'
import {commitVanSeatSwap,vanSeatSwapReason} from './van-control.ts'
export const seatSwapTicks=300
export type SeatSwapOffer={kind:'offer',serial:number,vehicle:string,from:string,to:string,fromSeat:number,toSeat:number,revision:number,until:number}
type Outcome={kind:'result',text:string,until:number}
export type SeatSwapRead=SeatSwapOffer|Outcome
type Pose={x:number,y:number,yaw:number,level:number,lane?:string,deck?:number}
type Pending=SeatSwapOffer&{pose:Pose,fromBelt:number,toBelt:number}
type State={serial:number,vehicles:Map<string,Pending>,actors:Map<string,Pending>,results:Map<string,Outcome>}
const states=new WeakMap<World,State>()
function state(w:World){let s=states.get(w);if(!s){s={serial:0,vehicles:new Map(),actors:new Map(),results:new Map()};states.set(w,s)}return s}
function car(w:World,vehicle:string){return vehicle==='van'?w.sites[1]:w.roadVehicles?.find(v=>v.id===vehicle)}
function pose(p:NonNullable<ReturnType<typeof car>>):Pose{return {x:p.x,y:p.y,yaw:p.yaw??0,level:p.level??0,lane:p.track?.lane,deck:p.track?.deck}}
function samePose(a:Pose,b:Pose){return a.x===b.x&&a.y===b.y&&a.yaw===b.yaw&&a.level===b.level&&a.lane===b.lane&&a.deck===b.deck}
function revision(w:World,vehicle:string){return vehicle==='van'?seatRevision(w):w.roadVehicles?.find(v=>v.id===vehicle)?.revision}
function actualSeat(w:World,id:string,vehicle:string){if(vehicle==='van')return vanSeat(w,id);const s=roadSeat(w,id);return s?.vehicle.id===vehicle?s.seat:undefined}
function riderReady(w:World,id:string){
 const p=w.players[id]
 return !!(p?.online&&p.hp>0&&!p.vital.down&&!p.vital.deceased&&!p.vital.drag&&!p.vital.job&&!p.wake&&!p.job&&!p.packing&&!p.reloading&&!p.clearJam&&!p.cycleWeapon&&!p.singleLoad&&!p.longReload&&!p.magPrep&&!p.push&&!p.swing&&!p.carry.cart)
}
export function seatSwapReason(w:World,vehicle:string,a:string,from:number,b:string,to:number){
 if(!w.geo||!a||!b||a===b||from===to||!Number.isInteger(from)||!Number.isInteger(to)||actualSeat(w,a,vehicle)!==from||actualSeat(w,b,vehicle)!==to||!riderReady(w,a)||!riderReady(w,b))return 'Обмен недоступен'
 if(vehicle==='van')return vanSeatSwapReason(w,a,from as VanSeat,b,to as VanSeat)
 const v=w.roadVehicles?.find(x=>x.id===vehicle)
 return v?roadSeatSwapReason(w,v,a,from,b,to):'Автомобиль недоступен'
}
function privateResult(w:World,s:State,id:string,text:string){
 if(!w.players[id]?.online)return
 s.results.delete(id);s.results.set(id,{kind:'result',text,until:w.t+80})
 // Bounded feedback only, never a queued intent; pending remains separate.
 while(s.results.size>32)s.results.delete(s.results.keys().next().value!)
}
export function seatSwapFeedback(w:World,id:string,text:string){if(w.store)privateResult(w,state(w),id,text)}
function finish(w:World,s:State,r:Pending,text:string){
 s.vehicles.delete(r.vehicle);s.actors.delete(r.from);s.actors.delete(r.to)
 privateResult(w,s,r.from,text);privateResult(w,s,r.to,text)
}
function invalid(w:World,r:Pending){
 if(w.t>=r.until)return 'Запрос обмена истёк'
 const v=car(w,r.vehicle)
 if(!v||r.revision!==revision(w,r.vehicle)||!samePose(r.pose,pose(v)))return 'Обмен отменён · состояние автомобиля изменилось'
 if((w.players[r.from]?.beltRevision??0)!==r.fromBelt||(w.players[r.to]?.beltRevision??0)!==r.toBelt||seatSwapReason(w,r.vehicle,r.from,r.fromSeat,r.to,r.toSeat))return 'Обмен отменён · условие нарушено'
 return ''
}
export function advanceSeatSwaps(w:World){
 const s=states.get(w);if(!s)return
 for(const r of s.vehicles.values()){const why=invalid(w,r);if(why)finish(w,s,r,why)}
 for(const [id,r] of s.results)if(w.t>=r.until||!w.players[id]?.online)s.results.delete(id)
}
export function seatSwapFor(w:World,id:string):SeatSwapRead|undefined{
 // Client gets only its private suffix; do not infer other requests.
 if(!w.store){const r=w.seatSwap;return r&&r.until>w.t&&(r.kind==='result'||r.from===id||r.to===id)?r:undefined}
 const s=states.get(w);if(!s)return
 const r=s.actors.get(id)
 if(r){const why=invalid(w,r);if(why)finish(w,s,r,why);else{const {pose:_,fromBelt:__,toBelt:___,...view}=r;return view}}
 const result=s.results.get(id);return result&&result.until>w.t?result:undefined
}
export function offerSeatSwap(w:World,vehicle:string,a:string,from:number,b:string,to:number,expected:number){
 if(!w.store)return false
 advanceSeatSwaps(w)
 const s=state(w),v=car(w,vehicle),reason=seatSwapReason(w,vehicle,a,from,b,to)
 if(!v||revision(w,vehicle)!==expected||reason||s.vehicles.has(vehicle)||s.actors.has(a)||s.actors.has(b)||s.vehicles.size>=13){privateResult(w,s,a,reason||'Обмен сейчас недоступен');return false}
 const r:Pending={kind:'offer',serial:++s.serial,vehicle,from:a,to:b,fromSeat:from,toSeat:to,revision:expected,until:w.t+seatSwapTicks,pose:pose(v),fromBelt:w.players[a].beltRevision??0,toBelt:w.players[b].beltRevision??0}
 s.results.delete(a);s.results.delete(b);s.vehicles.set(vehicle,r);s.actors.set(a,r);s.actors.set(b,r);return true
}
export function answerSeatSwap(w:World,id:string,serial:number,answer:'accept'|'decline'|'cancel'){
 const s=states.get(w),r=s?.actors.get(id)
 if(!s||!r||r.serial!==serial||(answer==='cancel'?r.from!==id:r.to!==id))return false
 const why=invalid(w,r);if(why){finish(w,s,r,why);return false}
 if(answer!=='accept'){finish(w,s,r,answer==='decline'?'Обмен отклонён':'Обмен отменён');return true}
 const v=car(w,r.vehicle),ok=r.vehicle==='van'?commitVanSeatSwap(w,r.from,r.fromSeat as VanSeat,r.to,r.toSeat as VanSeat,r.revision):!!v&&commitRoadSeatSwap(w,v as RoadVehicle,r.from,r.fromSeat,r.to,r.toSeat,r.revision)
 finish(w,s,r,ok?'Места обменены':'Обмен отменён · запуск недоступен')
 return ok
}
