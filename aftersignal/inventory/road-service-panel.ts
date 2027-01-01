import type {World} from '../sim.ts'
import {nearRoadVehicle} from '../worldgen/road-control.ts'
import type {RoadVehicle} from '../worldgen/road-vehicle-state.ts'
import {roadElectricalReach,roadElectricalPoint,roadCabService} from './road-electrical-service.ts'
import {contextId,type PrimaryTicket} from '../interiors/context.ts'
import {emit} from '../sound/events.ts'
/** Optional shared physical service panel. A legacy absent state is shut;
 * open only while completely parked and unoccupied. Never trust a caller ID. */
function change(w:World,v:RoadVehicle,open:boolean){
 if(!!v.serviceOpen===open)return false
 if(open)v.serviceOpen=true;else delete v.serviceOpen
 v.revision++;const p=roadElectricalPoint(v)
 emit(w,{...p,t:w.t,type:'use',action:open?'open':'close',radius:2.5})
 return true
}
export function closeRoadServicePanel(w:World,v:RoadVehicle){if(v.serviceOpen)change(w,v,false)}
export function setRoadServicePanel(w:World,id:string,v:RoadVehicle,revision:number,open:boolean){
 if(!w.store||nearRoadVehicle(w,id)!==v||v.revision!==revision||!roadElectricalReach(w,id,v))return false
 return change(w,v,open)
}
export const quickRoadPanelOpenToken=(v:unknown)=>typeof v==='string'&&v.startsWith('["quick-road-service-open",')
export const quickRoadPanelCloseToken=(v:unknown)=>typeof v==='string'&&v.startsWith('["quick-road-service-close",')
export const anyRoadPanelToken=(v:unknown)=>quickRoadPanelOpenToken(v)||quickRoadPanelCloseToken(v)
export function roadServicePanelPrompt(w:World,id:string,open:boolean):(PrimaryTicket&{run:()=>unknown})|undefined{
 const v=nearRoadVehicle(w,id);if(!v||!!v.serviceOpen===open||!roadElectricalReach(w,id,v))return
 const revision=v.revision,label=(open?'Открыть ':'Закрыть ')+(roadCabService(v)?'сервисный лючок':'капот')
 return {context:contextId(open?'quick-road-service-open':'quick-road-service-close',v.id,revision),label,run:()=>setRoadServicePanel(w,id,v,revision,open)}
}
