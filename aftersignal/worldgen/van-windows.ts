import {roadCabinWindowLeak} from './road-windows.ts'
import type {World} from '../sim.ts'
import type {Ledger} from '../inventory/model.ts'
import {vanLocked} from '../inventory/van-lock.ts'
import {issue,children,touch} from '../inventory/ledger.ts'
import {normalizeYaw,vanPhysics} from './van-dynamics.ts'
import {vanSeat} from './van-seats.ts'
import {emit} from '../sound/events.ts'
import type {Position} from './scene.ts'

export const vanWindowSides=['left','right'] as const
export type VanWindowSide=typeof vanWindowSides[number]
export const vanWindowLabel:Record<VanWindowSide,string>={left:'Левое стекло двери',right:'Правое стекло двери'}
export type VanWindowRead={condition:number,open:boolean,generation:number}
export type VanWindowsRead=Record<VanWindowSide,VanWindowRead>
export const vanWindowPart=(s:Ledger,side:VanWindowSide)=>s.van.windows?s.items[s.van.windows[side]]:undefined
export function validVanWindows(s:Ledger){
 const v=s.van;if(!v.windows)return true
 const [left,right]=vanWindowSides.map(side=>vanWindowPart(s,side))
 return !!left&&!!right&&left.id!==right.id&&[left,right].every(p=>p.parent==='van/installed'&&p.definitionId==='auto_20'&&p.count===1)&&
  Object.keys(v.windows).length===2&&vanWindowSides.every(side=>typeof v.windowOpen?.[side]==='boolean'&&Number.isSafeInteger(v.windowGeneration?.[side])&&v.windowGeneration![side]>=0)
}
/** The old installed auto_20 represented the car's glass. Preserve its exact
 * ID and condition on the left, with the formerly implicit right pane at the
 * same condition. No portable spares from migration. */
export function initializeVanWindows(s:Ledger){
 const v=s.van;if(v.windows){if(!validVanWindows(s))throw Error('Некорректные установленные стёкла');return}
 const root=s.roots['van/installed'];if(!root)return
 const old=s.items[s.equipment.auto_20]??children(s,root).find(p=>p.definitionId==='auto_20')
 const left=old?.parent===root.id&&old.definitionId==='auto_20'?old:issue(s,root,'auto_20'),right=issue(s,root,'auto_20')
 right.durability=left.durability;right.dirt=left.dirt;right.wet=left.wet
 if(left.maxDurability!==undefined)right.maxDurability=left.maxDurability
 delete s.equipment.auto_20
 v.windows={left:left.id,right:right.id};v.windowOpen={left:false,right:false};v.windowGeneration={left:0,right:0}
}
export function vanWindowRead(w:World,side:VanWindowSide):VanWindowRead{
 const s=w.store;if(!s)return w.vehicleStatus?.windows?.[side]??{condition:100,open:false,generation:0}
 const part=vanWindowPart(s,side),condition=Math.ceil(part?.durability??100)
 return {condition,open:condition===0||!!s.van.windowOpen?.[side],generation:s.van.windowGeneration?.[side]??0}
}
export function vanWindowsStatus(w:World){return {windows:{left:vanWindowRead(w,'left'),right:vanWindowRead(w,'right')}}}
export function vanWindowLook(row?:Pick<VanWindowRead,'condition'|'open'>){return !row?0:row.condition===0?3:row.open?2:row.condition<65?1:0}
/** Cabin side, not a generic radius around the entire vehicle. The actual art
 * has glass at +X .04–1.39; only the corresponding standing side can work. */
export function nearVanWindow(w:World,p:Position):VanWindowSide|undefined{
 const van=w.sites[1]
 if(!w.geo||w.driver||Math.abs(van.speed??0)>.05||(p.level??0)!==(van.level??0)||(p.track?.deck??0)!==(van.track?.deck??0))return
 const yaw=normalizeYaw(van.yaw),dx=p.x-van.x,dy=p.y-van.y,u=dx*Math.cos(yaw)+dy*Math.sin(yaw),v=-dx*Math.sin(yaw)+dy*Math.cos(yaw)
 if(u<-.3||u>1.78||Math.abs(v)<vanPhysics.halfWidth*.87||Math.abs(v)>vanPhysics.halfWidth+.85)return
 return v>0?'left':'right'
}
export function vanWindowPoint(w:World,side:VanWindowSide):Position{
 const v=w.sites[1],yaw=normalizeYaw(v.yaw),s=side==='left'?vanPhysics.halfWidth:-vanPhysics.halfWidth
 return {x:v.x+.72*Math.cos(yaw)-s*Math.sin(yaw),y:v.y+.72*Math.sin(yaw)+s*Math.cos(yaw),level:v.level,track:v.track}
}
export function windowChanged(s:Ledger,side:VanWindowSide){
 s.van.windowGeneration![side]++
 const p=vanWindowPart(s,side);if(p)touch(s,p)
}
export function damageVanWindow(w:World,side:VanWindowSide,amount:number){
 const s=w.store;if(!w.geo||!s||!Number.isFinite(amount)||amount<=0)return false
 const part=vanWindowPart(s,side)
 if(!part?.durability||s.van.windowOpen?.[side])return false
 part.durability=Math.max(0,part.durability-amount)
 windowChanged(s,side)
 emit(w,{...vanWindowPoint(w,side),t:w.t,type:part.durability===0?'glass':'hit',radius:part.durability===0?26:8})
 return true
}
export function toggleVanWindow(w:World,side:VanWindowSide){
 const s=w.store;if(!s||vanLocked(w)||!vanWindowPart(s,side)?.durability||!s.van.windowOpen)return false
 const value=s.van.windowOpen[side]=!s.van.windowOpen[side]
 windowChanged(s,side)
 emit(w,{...vanWindowPoint(w,side),t:w.t,type:'use',action:value?'window-open':'window-close'})
 return true
}
/** Existing once-a-second clothing update uses partial cabin leakage;
 * no separate weather or injury loops. A rear seat still has some shelter. */
export function cabinWindowLeak(w:World,id:string){
 const seat=vanSeat(w,id);if(!w.geo)return 0;if(seat===undefined)return roadCabinWindowLeak(w,id)
 const left=vanWindowRead(w,'left').open,right=vanWindowRead(w,'right').open
 return (left?(seat===0?.6:seat===1?.22:.35):0)+(right?(seat===1?.6:seat===0?.22:.35):0)
}
