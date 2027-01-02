import type {Revision} from './model.ts'
import {tickHour} from './catalog.ts'
import {solarEfficiency} from './solar-panel-state.ts'
/** One fictional GDD heavy-work consumer. The actual standalone reserve
 * stays at the bench; this is a temporary connection, not a power grid. */
export const workshopWatts=180,workshopBaseMs=9000,workshopWhPerTick=workshopWatts/(tickHour*solarEfficiency)
export const poweredCartRecipe='cartRepairPowered' as const
export type WorkshopPowerView={ms:number,wh:number,watts:number,charge?:number,source?:Revision,root?:Revision,reason?:string}
