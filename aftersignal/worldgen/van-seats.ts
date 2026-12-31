/** Shared, constant-size vehicle seating state. Driver remains the existing
 * authoritative controller; passenger IDs are actual actors, not inventories. */
export const vanCapacity=3
export type VanPassengers=[string,string]
type Seats={driver:string,vanPassengers?:readonly string[]}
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
