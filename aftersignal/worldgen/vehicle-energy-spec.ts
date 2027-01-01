import {tickHour} from '../inventory/catalog.ts'
/** GDD §11.2 game-scale charge points, 20 simulation ticks/sec.
 * Real successful crank 4, explicit unsuccessful crank 2, intact
 * alternator 6 per in-game quarter-hour. Existing belt wear factor remains. */
export const startupDebit=4,failedCrankDebit=2
export const alternatorGain=6/(tickHour/4/20)
