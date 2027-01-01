import type {World} from '../sim.ts'
import type {RoadVehicle} from '../worldgen/road-vehicle-state.ts'
import {roadWheelPart} from '../worldgen/road-wheels.ts'
import {roadBrakeCondition} from '../worldgen/road-brakes.ts'
import {roadWheelSize} from '../worldgen/road-prototypes.ts'
import {wheelSlots,type WheelSlot} from '../worldgen/van-wheels.ts'
/** Read actual protected mounted wheels and brake kit only as part of the
 * existing private opened service view. No IDs, no remote access or tokens
 * that could allow a wheel repair through the bonnet. */
export type RoadWorkshopRead={revision:number,wheels:Record<WheelSlot,number>,size:'S'|'M'|'L',brakes:number}
export function readRoadWorkshop(w:World,v:RoadVehicle):RoadWorkshopRead|undefined{
 const s=w.store;if(!s)return
 const parts=wheelSlots.map(slot=>roadWheelPart(s,v,slot)),brake=roadBrakeCondition(s,v);if(parts.some(x=>!x)||brake===undefined)return
 const wheels=Object.fromEntries(wheelSlots.map((k,i)=>[k,Math.floor(parts[i]!.durability)])) as Record<WheelSlot,number>
 return {revision:v.revision,wheels,size:roadWheelSize(v.kind),brakes:Math.floor(brake)}
}
