/** Native seat-specific scope for simple passenger first aid. All seats share
 * the server hull centre, so proximity alone cannot authorize an actor on
 * another car or the opposite end of the bus. No moving cabin treatment. */
import type {World} from '../sim.ts'
import {roadSeat,roadPrototype,roadSeatOccupant} from '../worldgen/road-vehicle-state.ts'
import {vanSeat,seatRevision} from '../worldgen/van-seats.ts'
export type CabinAidContext={vehicle:string,helperSeat:number,patientSeat:number,revision:number,helperBelt:number,patientBelt:number,x:number,y:number,yaw:number,level:number,lane?:string,deck?:number}
type Gate={cabin:CabinAidContext}|{reason:string}
function seat(w:World,id:string){
 const road=roadSeat(w,id)
 if(road){const v=road.vehicle,place=roadPrototype(v.kind).seats[road.seat];if(place)return {vehicle:v.id,seat:road.seat,row:place.row,side:place.windowSide,revision:v.revision,body:v}}
 const s=vanSeat(w,id)
 if(s!==undefined)return {vehicle:'van',seat:s,row:s===2?1:0,side:s===0?1:-1,revision:seatRevision(w),body:w.sites[1]}
}
export function cabinAidGate(w:World,id:string,who:string):Gate|undefined{
 const a=seat(w,id),b=seat(w,who)
 if(!a&&!b)return
 if(!w.geo||!a||!b||a.vehicle!==b.vehicle)return {reason:'Нужны соседние места в одном салоне'}
 if(id===who)return {reason:'Выберите раненого рядом · помощь пассажира'}
 if(a.seat===0)return {reason:'Водитель не оказывает помощь · смените место'}
 // Adjacent across one row or directly front/back on the same side.
 if(a.row!==b.row&&(Math.abs(a.row-b.row)!==1||a.side!==b.side))return {reason:'Пациент слишком далеко · пересядьте ближе'}
 const road=roadSeat(w,id);if(road?.vehicle.kind==='ambulance'&&a.seat!==2&&b.seat!==2&&roadSeatOccupant(road.vehicle,2))return {reason:'Между вами занято среднее место · пересядьте ближе'}
 const p=w.players[id],q=w.players[who],v=a.body
 if(!p?.online||!q?.online||p.hp<=0||q.hp<=0||p.vital.down||q.vital.down||p.vital.deceased||q.vital.deceased)return {reason:'Нужны живые пассажиры в салоне'}
 if(!Number.isFinite(v.speed??0)||Math.abs(v.speed??0)>.05)return {reason:'Дождитесь полной остановки автомобиля'}
 if(p.vehicleBelt||q.vehicleBelt||p.vehicleBeltWork||q.vehicleBeltWork)return {reason:'Оба должны отстегнуть ремни через V'}
 const centre=(who:typeof p)=>Math.hypot(who.x-v.x,who.y-v.y)<=.12&&(who.level??0)===(v.level??0)&&(who.track?.deck??0)===(v.track?.deck??0)
 if(!centre(p)||!centre(q))return {reason:'Места изменились · выберите пациента снова'}
 return {cabin:{vehicle:a.vehicle,helperSeat:a.seat,patientSeat:b.seat,revision:a.revision,helperBelt:p.beltRevision??0,patientBelt:q.beltRevision??0,x:v.x,y:v.y,yaw:v.yaw??0,level:v.level??0,lane:v.track?.lane,deck:v.track?.deck}}
}
export function sameCabinAid(w:World,id:string,who:string,expected?:CabinAidContext){
 const current=cabinAidGate(w,id,who)
 return expected?!!current&&'cabin' in current&&JSON.stringify(current.cabin)===JSON.stringify(expected):current===undefined
}
