import type {World} from '../sim.ts'
import type {Ledger} from '../inventory/model.ts'
import type {Position} from './scene.ts'
import {roadBounds,roadVehicleLabel,roadCount,validRoadKind,type RoadVehicle} from './road-vehicle-state.ts'
import {roadPrototype} from './road-prototypes.ts'
import {vanPhysics,normalizeYaw,type VanPose,type VanMotion} from './van-dynamics.ts'
import {vanCount} from './van-seats.ts'
/** A physical cable couples exactly two existing vehicle bodies. No
 * mutable reference, no remote owner or physical item ID in public frames. */
export const towCableDef='garage_04' as const
export const towSpeedCap=15/3.6
export const towGapMin=.85,towGapMax=3.0
export type TowRead={leader:string,follower:string,length:number,generation:number}
export type TowLink=TowRead&{cable:string}
export type TowBody={id:string,label:string,pose:Position&VanMotion,physics:{[K in keyof typeof vanPhysics]:number},road?:RoadVehicle}
export const towRoot=(leader:string)=>'tow/'+leader+'/installed'
export function towPublic(w:World):TowRead[]|undefined{if(!w.store)return w.towLinks;const rows=Object.values(w.store.tows??{});return rows.length?rows.map(({leader,follower,length,generation})=>({leader,follower,length,generation})):undefined}
export function towFor(w:World,id:string):TowRead|undefined{
 if(w.store){const links=w.store.tows;if(!links)return;return links[id]??Object.values(links).find(v=>v.follower===id)}
 return w.towLinks?.find(v=>v.leader===id||v.follower===id)
}
export const towLeader=(w:World,id:string)=>towFor(w,id)?.leader===id
export const towFollower=(w:World,id:string)=>towFor(w,id)?.follower===id
export function towBody(w:World,id:string):TowBody|undefined{
 if(id==='van'){const pose=w.sites[1];return pose?{id,label:'Фургон',pose,physics:vanPhysics}:undefined}
 const road=w.roadVehicles?.find(v=>v.id===id);return road?{id:road.id,label:roadVehicleLabel(road),pose:road,physics:roadPrototype(road.kind).physics,road}:undefined
}
export function towBodies(w:World):TowBody[]{const van=towBody(w,'van');return [...(van?[van]:[]),...(w.roadVehicles??[]).map(road=>({id:road.id,label:roadVehicleLabel(road),pose:road,physics:roadPrototype(road.kind).physics,road}))]}
export const towOccupied=(w:World,b:TowBody)=>b.road?roadCount(b.road):vanCount(w)
export const towDriver=(w:World,b:TowBody)=>b.road?b.road.driver:w.driver
export function towPose(b:TowBody):VanPose{const p=b.pose;return {x:p.x,y:p.y,level:p.level??0,track:p.track,yaw:normalizeYaw(p.yaw),speed:p.speed??0}}
/** Native bumper endpoints are outside the actual oriented hull, not at
 * the centre of a sprite or an arbitrary tile. */
export function towHitch(b:TowBody,end:'front'|'rear',p:Position&VanMotion=b.pose):Position{
 const yaw=normalizeYaw(p.yaw),x=(b.physics.halfLength+.075)*(end==='front'?1:-1)
 return {x:p.x+x*Math.cos(yaw),y:p.y+x*Math.sin(yaw),level:p.level??0,track:p.track}
}
export const towBodyCondition=(w:World,b:TowBody)=>b.road?b.road.condition:w.store?.van.frontBody??w.vehicleStatus?.frontBody??100
export const towClosed=(w:World,b:TowBody)=>b.road?!b.road.cargoOpen&&!b.road.serviceOpen&&!b.road.gloveOpen&&!b.road.openDoors?.length:(w.store?!w.store.van.hoodOpen&&!w.store.roots['van/trunk']?.open&&!w.store.roots['van/glove']?.open:!w.vehicleStatus?.hoodOpen&&!w.vehicleStatus?.cargoOpen)
export function legacyTowCable(s:Ledger|undefined){
 if(!s?.van.tow)return
 const b=s.roots['van/installed'],parts=b?.contents.map(id=>s.items[id]).filter(v=>v?.definitionId===towCableDef&&v.parent===b.id&&v.count===1)??[]
 return parts.length===1?parts[0]:undefined
}
const validId=(id:unknown):id is string=>{if(id==='van')return true;if(typeof id!=='string')return false;const a=id.split('/');return a.length===3&&a[0]==='road'&&validRoadKind(a[1])&&/^[1-9][0-9]?$/.test(a[2])}
export function validTowLedger(s:Ledger){
 const links=s.tows;if(links!==undefined&&(!links||typeof links!=='object'||Array.isArray(links)||Object.keys(links).length>6))return false
 const ids=new Set<string>(),roots=new Set<string>(),cables=new Set<string>()
 for(const [key,a] of Object.entries(links??{})){
  if(!a||key!==a.leader||!validId(a.leader)||!validId(a.follower)||a.leader===a.follower||ids.has(a.leader)||ids.has(a.follower)||!Number.isFinite(a.length)||a.length<towGapMin||a.length>towGapMax||!Number.isSafeInteger(a.generation)||a.generation<0||typeof a.cable!=='string'||cables.has(a.cable))return false
  const root=s.roots[towRoot(a.leader)],item=s.items[a.cable]
  if(!root||root.kind!=='installed'||root.owner||root.where||root.contents.length!==1||root.contents[0]!==a.cable||!item||item.definitionId!==towCableDef||item.parent!==root.id||item.count!==1||Object.values(s.equipment).includes(a.cable))return false
  ids.add(a.leader);ids.add(a.follower);roots.add(root.id);cables.add(a.cable)
 }
 return !Object.keys(s.roots).some(k=>k.startsWith('tow/')&&k.endsWith('/installed')&&!roots.has(k))
}
