import type {World} from '../sim.ts'
import {storedVanSpare} from '../worldgen/wheel-hardware-state.ts'
import {canReachVehicleBay,vehicleBayApproach} from './van-cargo.ts'
import {vanLocked} from './van-lock.ts'
import {seatOccupant} from '../worldgen/van-seats.ts'
import {ground,refresh,rollDrops} from './actors.ts'
import {move} from './ledger.ts'
export const hasLegacySpare=(w:World)=>w.store?!!storedVanSpare(w.store):!!w.vehicleStatus?.legacySpare
export function legacySpareReason(w:World,id:string):string|undefined{
 const p=w.players[id];if(!hasLegacySpare(w)||!p||!vehicleBayApproach(w,id,'van/trunk'))return 'Подойдите к задней части фургона'
 if(vanLocked(w))return 'Фургон заперт'
 if(seatOccupant(w,1)||seatOccupant(w,2))return 'Сначала освободите места фургона'
 if(p.carry.hands>0)return 'Освободите обе руки'
}
export function retrieveLegacySpare(w:World,id:string){
 const s=w.store,p=w.players[id],part=storedVanSpare(s);if(!s||!p||!part)return 'NO_TARGET'
 const reason=legacySpareReason(w,id);if(reason||!canReachVehicleBay(w,id,'van/trunk'))return reason??'NO_ACCESS'
 const result=move(s,part,ground(s,p),1);if(result.code)return result.code
 delete s.equipment.auto_18;refresh(w,id);rollDrops(w);return ''
}
