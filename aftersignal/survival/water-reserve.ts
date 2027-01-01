import {visible,type World} from '../sim.ts'
import type {Root} from '../inventory/model.ts'
import {floorOf} from '../interiors/layout.ts'
import {sceneOf,planAt,traversable,type Position,type Landmark} from '../worldgen/scene.ts'
import {contains,distance} from '../worldgen/spatial.ts'

/** Actual designated home floor, plus a small physically connected exterior
 * drop area at its real entrance. Never count another floor, bridge deck or
 * neighbouring building solely because of the same horizontal coordinates. */
export const baseStagingRadius=4
export function waterReserveScope(w:World,home:Landmark=w.sites[0]){
 const scene=sceneOf(w),homePlan=home.plan&&scene?.plans.get(home.plan),level=homePlan?homePlan.level:home.level??0
 const sameLevel=(p:Position)=>!p.track&&(p.level??0)===level
 if(!scene||!homePlan){
  // Old non-geographic/map-less saves have no authoritative home building.
  // Retain a smaller conservative legacy radius with actual same-level
  // visibility; with geography, reject crossing into other real buildings.
  const anchorPlan=scene&&planAt(scene,home)
  const at=(p:Position)=>sameLevel(p)&&distance(p,home)<=8&&(!scene||planAt(scene,p)?.id===anchorPlan?.id)&&visible(w,home,p,false)
  return {scope:'local' as const,at,stored:(r:Root)=>!!r.where&&!r.owner&&!r.unavailable&&(r.kind==='ground'||r.opened&&(r.kind==='fridge'||r.kind==='furniture'))&&at(r.where)}
 }
 const outside=home.outside&&{...home.outside,level},floor=floorOf(scene,homePlan)
 // The existing authored fixture face can sit just on a facade boundary.
 // Exact fixture membership plus its real face avoids losing such a known
 // base shelf, without trusting arbitrary object strings from another floor.
 const fixtures=new Map(floor?.fixtures.map(v=>[v.id,v.face])??[])
 const indoors=(p:Position)=>sameLevel(p)&&contains(homePlan.bounds,p,.02)&&planAt(scene,p)?.id===homePlan.id
 const staging=(p:Position)=>sameLevel(p)&&level===0&&!!outside&&distance(p,outside)<=baseStagingRadius&&!planAt(scene,p)&&!planAt(scene,outside)&&traversable(scene,w,outside,p,'walk')
 const at=(p:Position)=>indoors(p)||staging(p)
 const stored=(r:Root)=>{
  const p=r.where;if(!p||r.owner||r.unavailable||!sameLevel(p))return false
  if(r.kind==='ground')return at(p)
  if(!r.opened||r.kind!=='fridge'&&r.kind!=='furniture')return false
  const actual=r.object&&fixtures.get(r.object)
  return indoors(p)||!!actual&&sameLevel(actual)&&distance(actual,p)<.08
 }
 return {scope:'home' as const,at,stored}
}
