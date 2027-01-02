import {inRoadVehicle,stretcherActor,type RoadVehicleWorld} from './road-vehicle-state.ts'
/** Shared, constant-size vehicle seating state. Driver remains the existing
 * authoritative controller; passenger IDs are actual actors, not inventories. */
export const vanCapacity=3
export type VanPassengers=[string,string]
export type VanSeat=0|1|2
export const vanSeatLabel:Record<VanSeat,string>={0:'Водительское (левое)',1:'Переднее правое',2:'Заднее'}
export const vanSeatShort:Record<VanSeat,string>={0:'Водитель',1:'Справа',2:'Сзади'}
type Seats={driver:string,vanPassengers?:readonly string[],vanSeatRevision?:number}
export const seatOccupant=(w:Seats,seat:VanSeat)=>seat===0?w.driver:w.vanPassengers?.[seat-1]??''
export const seatRevision=(w:Seats)=>Number.isSafeInteger(w.vanSeatRevision)&&w.vanSeatRevision!>=0?w.vanSeatRevision!:0
export function seatChanged(w:Seats){w.vanSeatRevision=seatRevision(w)+1}
export function passengerSeat(w:Seats,id:string):1|2|undefined{
 if(!id)return
 return w.vanPassengers?.[0]===id?1:w.vanPassengers?.[1]===id?2:undefined
}
export function vanSeat(w:Seats,id:string):0|1|2|undefined{
 return id&&w.driver===id?0:passengerSeat(w,id)
}
export const inVan=(w:Seats,id:string)=>vanSeat(w,id)!==undefined
export function freePassengerSeat(w:Seats):1|2|undefined{return !w.vanPassengers?.[0]?1:!w.vanPassengers?.[1]?2:undefined}
export const vanCount=(w:Seats)=>Number(!!w.driver)+Number(!!w.vanPassengers?.[0])+Number(!!w.vanPassengers?.[1])

/** Generic cabin protection/access. Original van-specific operations keep inVan. */
export const inAnyVehicle=(w:Seats&RoadVehicleWorld,id:string)=>inVan(w,id)||inRoadVehicle(w,id)

/** The synchronous infected pass starts AFTER all native vehicle/actor
 * commands. No infected action can board a new occupant; injuries can remove
 * existing occupants. Only initially off-foot IDs may skip traversal of the
 * fleet. Initially occupied IDs still use the original live lookup. Never
 * reuse this set across ticks, actions, reconnects or player movement. */
export function initialMobVehicleOccupants(w:Seats&RoadVehicleWorld){
 const ids=new Set<string>()
 if(w.driver)ids.add(w.driver)
 for(const id of w.vanPassengers??[])if(id)ids.add(id)
 for(const v of w.roadVehicles??[]){
  if(v.driver)ids.add(v.driver)
  if(v.passenger)ids.add(v.passenger)
  for(const id of v.rearPassengers??[])if(id)ids.add(id)
  const patient=stretcherActor(v);if(patient)ids.add(patient)
 }
 return ids
}
export function inMobVehicle(w:Seats&RoadVehicleWorld,id:string,initial?:ReadonlySet<string>){
 return (!initial||initial.has(id))&&inAnyVehicle(w,id)
}
