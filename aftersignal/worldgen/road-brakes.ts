import type {World} from '../sim.ts'
import type {Ledger,Thing} from '../inventory/model.ts'
import {addRoot,issue,touch} from '../inventory/ledger.ts'
import {roadVehicleLabel,type RoadVehicle,validRoadKind} from './road-vehicle-state.ts'
import {brakeAxles,brakeWeight,mountCondition,twoAxleForce,validBrakeMount,type BrakeMount,type BrakeAxle} from './brake-axle.ts'
/** Front retains the previous aggregate physical kit and its exact ID.
 * Rear is an independent installed part; old records without it remain
 * readable until the additive migration reproduces the old condition. */
export type RoadBrakeMounted=BrakeMount&{rear?:BrakeMount}
export const roadBrakeKey=(id:string)=>id+'/brake-installed'
export const roadBrakeMount=(s:Ledger,id:string,axle:BrakeAxle='front'):BrakeMount|undefined=>axle==='front'?s.roadBrakes?.[id]:s.roadBrakes?.[id]?.rear
export function roadBrakePart(s:Ledger,v:Pick<RoadVehicle,'id'>,axle:BrakeAxle='front'):Thing|undefined{
 const key=roadBrakeMount(s,v.id,axle)?.part,p=key?s.items[key]:undefined
 return p?.definitionId==='auto_11'&&p.parent===roadBrakeKey(v.id)?p:undefined
}
export function roadBrakeCondition(s:Ledger,v:RoadVehicle,axle:BrakeAxle='front'){return mountCondition(roadBrakePart(s,v,axle),roadBrakeMount(s,v.id,axle))}
export function validRoadBrakes(s:Ledger){
 if(s.roadBrakes!==undefined&&(!s.roadBrakes||typeof s.roadBrakes!=='object'||Array.isArray(s.roadBrakes)))return false
 const shared=new Set(Object.values(s.equipment))
 for(const [id,r] of Object.entries(s.roadBrakes??{})){
  const [prefix,kind,num,...extra]=id.split('/'),root=s.roots[roadBrakeKey(id)],p=roadBrakePart(s,{id}),rear=roadBrakePart(s,{id},'rear')
  if(prefix!=='road'||!validRoadKind(kind)||!num||!(/^[1-9][0-9]?$/).test(num)||extra.length||!r||root?.kind!=='installed'||root.owner||root.where||!p||shared.has(p.id)||!validBrakeMount(r,p)||!root.contents.includes(p.id))return false
  if(r.rear!==undefined){if(!rear||rear.id===p.id||root.contents.length!==2||!root.contents.includes(rear.id)||shared.has(rear.id)||!validBrakeMount(r.rear,rear))return false}
  else if(root.contents.length!==1)return false
 }
 for(const b of Object.values(s.roots))if(b.id.endsWith('/brake-installed')&&!Object.hasOwn(s.roadBrakes??{},b.id.slice(0,-'/brake-installed'.length)))return false
 return true
}
export function initializeRoadBrakes(w:World){
 const s=w.store;if(!s||!w.roadVehicles?.length)return
 const mounted=s.roadBrakes??={}
 for(const v of w.roadVehicles){const key=roadBrakeKey(v.id);let r=mounted[v.id],root=s.roots[key]
  if(!r){if(root)throw Error('Потеряна привязка тормозов '+v.id);root=addRoot(s,key,'installed',roadVehicleLabel(v)+' · установленные тормоза');const p=issue(s,root,'auto_11');r=mounted[v.id]={part:p.id,generation:0,wear:0}}
  if(!root)throw Error('Потеряны тормоза '+v.id)
  if(!r.rear){const old=roadBrakePart(s,v)!;if(!old)throw Error('Потерян прежний тормоз '+v.id);const rear=issue(s,root,'auto_11');rear.durability=old.durability;rear.maxDurability=old.maxDurability;r.rear={part:rear.id,generation:0,wear:r.wear}}
 }
}
export function roadBrakeFactor(w:World,v:RoadVehicle){const s=w.store;if(!s)return 1;return twoAxleForce(roadBrakeCondition(s,v,'front'),roadBrakeCondition(s,v,'rear'))}
export function roadBrakeWeak(w:World,v:RoadVehicle){if(!w.store)return v.brakeWeak;const s=w.store;return brakeAxles.some(k=>(roadBrakeCondition(s,v,k)??100)<65)?true as const:undefined}
/** Actual dissipated squared speed from the existing swept kernel, divided
 * over genuine axles; no time/idling wear and no scanning other vehicles. */
export function wearRoadBrakes(w:World,v:RoadVehicle,energy:number){
 const s=w.store;if(!s||!Number.isFinite(energy)||energy<=0)return
 const rear=!!roadBrakeMount(s,v.id,'rear');for(const axle of brakeAxles){const r=roadBrakeMount(s,v.id,axle),p=roadBrakePart(s,v,axle);if(!r||!p||p.durability<=0)continue;r.wear+=energy*.004*(rear?brakeWeight[axle]:1);if(r.wear>=.1||r.wear>=p.durability)flushRoadBrakeWear(w,v,axle)}
}
export function flushRoadBrakeWear(w:World,v:RoadVehicle,only?:BrakeAxle){
 const s=w.store;if(!s)return
 for(const axle of only?[only]:brakeAxles){const r=roadBrakeMount(s,v.id,axle),p=roadBrakePart(s,v,axle);if(!r||!p||!r.wear)continue;const wear=r.wear;r.wear=0;const old=Math.floor(p.durability);p.durability=Math.max(0,p.durability-wear);if(Math.floor(p.durability)!==old)touch(s,p)}
}
