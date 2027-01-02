import type {RoadHeadlightRead} from './road-headlights.ts'
import type {RoadRearGlassRead} from './road-rear-glass.ts'
import type {RoadFrontGlassRead} from './road-front-glass.ts'
import type {RoadWindowsRead} from './road-windows.ts'
import type {RoadOilRead} from './road-oil.ts'
import type {RoadCoolingRead} from './road-cooling.ts'
import type {VanWheelLooks} from './van-wheels.ts'
/** Independent, saved civilian road vehicles. The campaign van keeps its
 * existing mission identity and physical ledger. No borrowed van state. */
import type {RoadElectricalRead} from './road-electrical.ts'
import type {Position} from './scene.ts'
export const roadVehicleLimit=12
import {roadPrototype,type RoadVehicleKind} from './road-prototypes.ts'
export {sedanBounds,sedanPhysics,sedanTank,sedanMaxSpeed,roadPrototype,roadKinds,validRoadKind,type RoadVehicleKind} from './road-prototypes.ts'
// Fixed real rear medical bay geometry (metres), shared with the native art.
export const stretcherX=-1.60,stretcherLength=1.90,stretcherWidth=.64
export type StretcherLink={actor:string,life:number,downAt:number,root:string,dead?:true}
export type RoadVehicle=Position&{burned?:true,rescueSeat?:number,stretcher?:StretcherLink,stretcherOccupied?:true,stretcherPatient?:string,bodyMud?:number,bodyMudBand?:1|2,id:string,kind:RoadVehicleKind,yaw:number,speed:number,wheelAngle?:number,sideSpeed?:number,driver:string,passenger:string,rearPassengers?:string[],rearFolded?:true,cargoRevision?:number,rearFoldBlock?:'long'|'volume',cargoOpen?:true,openDoors?:number[],gloveOpen?:true,locked?:true,serviceOpen?:true,feedLocked?:true,electricalLocked?:true,electrical?:RoadElectricalRead,wheelLooks?:VanWheelLooks,tyrePressureLow?:true,brakeWeak?:true,heatLocked?:true,cooling?:RoadCoolingRead,oilLocked?:true,oil?:RoadOilRead,windows?:RoadWindowsRead,frontGlass?:RoadFrontGlassRead,rearGlass?:RoadRearGlassRead,headlights?:RoadHeadlightRead,revision:number,payloadPct?:number,shockWeak?:true,exhaustNoise?:number,fuelLine?:number,fuelLeak?:true,fuelMl:number,legacyFuelOverflow?:true,fuelRemainder?:number,condition:number,cargoBlocked?:number}
export type RoadVehicleWorld={roadVehicles?:readonly RoadVehicle[]}
export const roadBounds=(v:RoadVehicle)=>roadPrototype(v.kind).bounds
export const roadSeatCount=(v:RoadVehicle)=>roadPrototype(v.kind).seats.length
export const roadAvailableSeatCount=(v:RoadVehicle)=>v.rearFolded?2:roadSeatCount(v)
export const roadSeats=(v:RoadVehicle)=>[v.driver,v.passenger,...(v.rearPassengers??[])]
// The real NPC reserves one ordinary rear slot without ever entering the
// player arrays. roadSeats() remains actual players only (damage/restore).
export const rescueSeatOccupied=(v:RoadVehicle,seat:number)=>v.kind==='minibus'&&v.rescueSeat===seat
export const roadSeatOccupant=(v:RoadVehicle,seat:number)=>seat===0?v.driver:seat===1?v.passenger:v.rearPassengers?.[seat-2]??''
export const roadSeatTaken=(v:RoadVehicle,seat:number)=>rescueSeatOccupied(v,seat)||!!roadSeatOccupant(v,seat)
export function setRoadSeat(v:RoadVehicle,seat:number,id:string){
 if(id&&rescueSeatOccupied(v,seat))throw Error('Место занято выжившим')
 if(v.rearFolded&&seat>=2&&id)throw Error('Задний ряд сложен')
 if(seat===0)v.driver=id;else if(seat===1)v.passenger=id;else if(v.rearPassengers&&seat>=2&&seat<roadSeatCount(v))v.rearPassengers[seat-2]=id
 else throw Error('Несуществующее место автомобиля')
}
export function roadSeat(w:RoadVehicleWorld,id:string):{vehicle:RoadVehicle,seat:number}|undefined{
 if(!id)return
 for(const vehicle of w.roadVehicles??[]){if(vehicle.driver===id)return {vehicle,seat:0};if(vehicle.passenger===id)return {vehicle,seat:1};const rear=vehicle.rearPassengers?.indexOf(id)??-1;if(rear>=0)return {vehicle,seat:rear+2}}
}
export function roadDriver(w:RoadVehicleWorld,id:string){const s=roadSeat(w,id);return s?.seat===0?s.vehicle:undefined}
export const roadVehicleNumber=(v:RoadVehicle)=>v.id.split('/').at(-1)!.padStart(2,'0')
export const roadVehicleLabel=(v:RoadVehicle)=>roadPrototype(v.kind).label+' '+roadVehicleNumber(v)
export const hasStretcherPatient=(v:RoadVehicle)=>v.kind==='ambulance'&&!!(v.stretcher||v.stretcherOccupied)
export const stretcherActor=(v:RoadVehicle)=>v.kind==='ambulance'?(v.stretcher&&!v.stretcher.dead?v.stretcher.actor:v.stretcherPatient):undefined
export const roadStretcher=(w:RoadVehicleWorld,id:string)=>id?w.roadVehicles?.find(v=>stretcherActor(v)===id):undefined
export function inRoadVehicle(w:RoadVehicleWorld,id:string){if(!id)return false;for(const v of w.roadVehicles??[])if(v.driver===id||v.passenger===id||v.rearPassengers?.includes(id)||stretcherActor(v)===id)return true;return false}
export const roadSeatOccupants=(v:RoadVehicle)=>Number(!!v.driver)+Number(!!v.passenger)+(v.rearPassengers?.reduce((n,id)=>n+Number(!!id),0)??0)+Number(v.kind==='minibus'&&v.rescueSeat!==undefined)
export const roadCount=(v:RoadVehicle)=>roadSeatOccupants(v)+Number(hasStretcherPatient(v))
export function settleLegacyRoadFuel(v:RoadVehicle){if(v.legacyFuelOverflow&&v.fuelMl<=roadPrototype(v.kind).tank)delete v.legacyFuelOverflow}
export const roadRunning=(v:RoadVehicle)=>!!v.driver&&v.fuelMl>0&&v.condition>0&&!v.electricalLocked&&!v.heatLocked&&!v.oilLocked&&!v.feedLocked
export const sameDeck=(a:Position,b:Position)=>(a.level??0)===(b.level??0)&&(a.track?.deck??0)===(b.track?.deck??0)
/** OBB separating-axis test with broadphase. Ground-car and bridge-car
 * can overlap in projection but must not collide on different decks. */
type Hull=Position&{yaw?:number}
type Extent={halfLength:number,halfWidth:number}
export function hullOverlap(a:Hull,as:Extent,b:Hull,bs:Extent){
 if(!sameDeck(a,b))return false
 const dx=b.x-a.x,dy=b.y-a.y,limit=Math.hypot(as.halfLength,as.halfWidth)+Math.hypot(bs.halfLength,bs.halfWidth)+.09
 if(dx*dx+dy*dy>limit*limit)return false
 const ay=a.yaw??0,by=b.yaw??0,ac=Math.cos(ay),an=Math.sin(ay),bc=Math.cos(by),bn=Math.sin(by)
 for(const [x,y] of [[ac,an],[-an,ac],[bc,bn],[-bn,bc]]){
  const ra=as.halfLength*Math.abs(ac*x+an*y)+as.halfWidth*Math.abs(-an*x+ac*y)
  const rb=bs.halfLength*Math.abs(bc*x+bn*y)+bs.halfWidth*Math.abs(-bn*x+bc*y)
  if(Math.abs(dx*x+dy*y)>=ra+rb+.09)return false
 }
 return true
}
export function localVehiclePoint(v:Hull,p:Position){const c=Math.cos(v.yaw??0),s=Math.sin(v.yaw??0),dx=p.x-v.x,dy=p.y-v.y;return {x:dx*c+dy*s,y:-dx*s+dy*c}}
export function roadHullContains(v:RoadVehicle,p:Position,padding=.32){
 if(!sameDeck(v,p))return false
 const q=localVehiclePoint(v,p),bounds=roadBounds(v)
 return Math.abs(q.x)<bounds.halfLength+padding&&Math.abs(q.y)<bounds.halfWidth+padding
}
export function nearRoadHull(v:RoadVehicle,p:Position,padding=1.1){
 if(!sameDeck(v,p))return false
 const q=localVehiclePoint(v,p),bounds=roadBounds(v),dx=Math.max(0,Math.abs(q.x)-bounds.halfLength),dy=Math.max(0,Math.abs(q.y)-bounds.halfWidth)
 return Math.hypot(dx,dy)<=padding
}
