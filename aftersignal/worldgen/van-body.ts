import {impactVanFuelLine,fuelLineLeakRate} from './fuel-line.ts'
import type {World} from '../sim.ts'
import type {Ledger} from '../inventory/model.ts'
import {touch} from '../inventory/ledger.ts'
import {notify} from '../inventory/actors.ts'
import {emit} from '../sound/events.ts'

/** Original arcade balancing. The front structure is a saved vehicle state,
 * not a fictional inventory item, and doesn't change swept collision extents. */
export const frontServicePrice={metal:1,fastener:1,restore:18,cap:95} as const
export function validFrontBody(s:Ledger){
 const v=s.van.frontBody
 return v===undefined||Number.isFinite(v)&&v>=0&&v<=100
}
export const frontBody=(w:World)=>w.store?.van.frontBody??w.vehicleStatus?.frontBody??100
export const bodySpeedFactor=(w:World)=>Math.max(.4,Math.min(1,frontBody(w)/95))
export function bodyStatus(w:World){return {frontBody:Math.floor(frontBody(w))}}
/** Only a forward-moving, authority-confirmed solid impact invokes this.
 * A second tick holding against that wall starts effectively at zero and
 * can't re-trigger damage, noise or ledger changes. */
export function impactVanFront(w:World,speed:number,frontSolid=false){
 const s=w.store
 if(!w.geo||!s||!w.driver||!Number.isFinite(speed)||speed<3)return 0
 const damage=Math.min(34,Math.max(2,Math.round((speed-2.5)*3.2)))
 const before=frontBody(w),after=Math.max(0,before-damage)
 impactVanFuelLine(w,speed,before-after,frontSolid)
 const rad=s.items[s.equipment.auto_05],oldRad=rad?.durability??0
 if(rad&&rad.parent==='van/installed'&&rad.definitionId==='auto_05'){
  rad.durability=Math.max(0,rad.durability-Math.round(damage*(.45+.4*(1-after/100))))
  if(rad.durability!==oldRad)touch(s,rad)
 }
 if(after!==before){s.van.frontBody=after;const root=s.roots['van/installed'];if(root)touch(s,root)}
 const van=w.sites[1],p=w.players[w.driver]
 emit(w,{x:van.x,y:van.y,level:van.level,t:w.t,type:'bash',action:'vehicle-impact',radius:Math.min(28,8+Math.round(speed*1.6))})
 if(p)notify(w,w.driver,'Удар · передняя часть '+Math.floor(after)+'%'+(rad?' · радиатор '+Math.floor(rad.durability)+'%':'')+(fuelLineLeakRate(s.van.fuelLine)?' · течь топлива':''),7)
 return before-after
}
