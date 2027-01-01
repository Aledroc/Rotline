import type {World} from '../sim.ts'
import type {RoadVehicle} from '../worldgen/road-vehicle-state.ts'
import {cargoBlockLimit,cargoRearDamage,cargoBlockedVolume,cargoUsableVolume} from './cargo-volume.ts'
import {touch,used} from './ledger.ts'
import {notify} from './actors.ts'
import {emit} from '../sound/events.ts'
/** Caller already confirmed swept solid contact on the actual rear strip.
 * No tick scan, no items moved/deleted, no front or terrain damage. Root
 * revision invalidates stale transfer/repair views. */
export function impactCargoRear(w:World,v:RoadVehicle|undefined,speed:number,rearSolid:boolean){
 const s=w.store;if(!w.geo||!s||!rearSolid)return 0
 const loss=cargoRearDamage(speed);if(!loss)return 0
 const key=v?v.id+'/cargo':'van/trunk',root=s.roots[key];if(!root)return 0
 const before=root.cargoBlocked??0,after=Math.min(cargoBlockLimit,before+loss);if(after===before)return 0
 root.cargoBlocked=after;touch(s,root)
 const at=v??w.sites[1],id=v?.driver??w.driver,over=Math.max(0,used(s,root)-cargoUsableVolume(root))
 if(id)notify(w,id,'Задний удар · отсек −'+Math.round(cargoBlockedVolume(root)/1000)+' л'+(over?' · переполнен, вещи сохранены':''),7)
 // The original van's reverse path previously had no front-body impact cue.
 // Road body already emitted its one confirmed contact cue; no duplicate.
 if(!v)emit(w,{x:at.x,y:at.y,level:at.level,t:w.t,type:'bash',action:'vehicle-impact',radius:Math.min(28,8+Math.round(Math.abs(speed)*1.6))})
 return after-before
}
