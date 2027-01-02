import {hour} from '../characters/growth.ts'
import {movementHz} from './locomotion.ts'
import {payloadFuel} from './vehicle-suspension.ts'
import type {GripTerrain} from './vehicle-traction.ts'
/** GDD §11: travel plus stationary running-engine consumption, never both
 * for the same fixed tick. These four bounded surface coefficients are
 * explicit fictional tuning, not measured real-world fuel efficiency. The
 * supplied material is the same actual pre-sweep traction used by physics. */
export const gddSurfaceFuel:Readonly<Record<GripTerrain,number>>=Object.freeze({paved:1,gravel:1.10,earth:1.20,ice:1.12})
export const gddParkedMlPerGameHour=700
export function gddFuelUse(metres:number,travelMl:number,load:number,terrain:GripTerrain|undefined,hz=movementHz){
 // Unknown terrain is not an excuse to invent an extra charge. The native
 // movement path supplies its actual traction's terrain on every moving tick.
 return metres>0?metres*travelMl*payloadFuel(load)*gddSurfaceFuel[terrain??'paved']:gddParkedMlPerGameHour/hour*(movementHz/hz)
}
/** An exact integer boundary is allowed to be a few ulps below its math
 * result after repeated 700/3000 additions. Snap only at that boundary;
 * all real fractional fuel still lives in the existing persisted remainder. */
export const wholeGddFuel=(total:number)=>Math.floor(total+1e-10)
