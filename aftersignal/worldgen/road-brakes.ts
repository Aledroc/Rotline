import type {World} from '../sim.ts'
import type {Ledger,Thing} from '../inventory/model.ts'
import {addRoot,issue,touch} from '../inventory/ledger.ts'
import {roadVehicleLabel,type RoadVehicle,validRoadKind} from './road-vehicle-state.ts'
/** One physical mounted auto_11 kit represents each car's brake system,
 * matching the existing original van game abstraction. Never borrow van
 * equipment. Legacy implicit brakes become healthy installed kits only. */
export type RoadBrakeMounted={part:string,generation:number,wear:number}
export const roadBrakeKey=(id:string)=>id+'/brake-installed'
export function roadBrakePart(s:Ledger,v:Pick<RoadVehicle,'id'>):Thing|undefined{
 const key=s.roadBrakes?.[v.id]?.part,p=key?s.items[key]:undefined
 return p?.definitionId==='auto_11'&&p.parent===roadBrakeKey(v.id)?p:undefined
}
export function roadBrakeCondition(s:Ledger,v:RoadVehicle){const p=roadBrakePart(s,v);return p?Math.max(0,p.durability-(s.roadBrakes?.[v.id]?.wear??0)):undefined}
export function validRoadBrakes(s:Ledger){
 if(s.roadBrakes!==undefined&&(!s.roadBrakes||typeof s.roadBrakes!=='object'||Array.isArray(s.roadBrakes)))return false
 const shared=new Set(Object.values(s.equipment))
 for(const [id,r] of Object.entries(s.roadBrakes??{})){
  const [prefix,kind,num,...extra]=id.split('/'),root=s.roots[roadBrakeKey(id)],p=roadBrakePart(s,{id})
  if(prefix!=='road'||!validRoadKind(kind)||!num||!(/^[1-9][0-9]?$/).test(num)||extra.length||!r||root?.kind!=='installed'||root.owner||root.where||root.contents.length!==1||!p||p.count!==1||root.contents[0]!==p.id||shared.has(p.id)||!Number.isSafeInteger(r.generation)||r.generation<0||!Number.isFinite(r.wear)||r.wear<0||r.wear>=.1||r.wear>0&&r.wear>=p.durability)return false
 }
 for(const b of Object.values(s.roots))if(b.id.endsWith('/brake-installed')&&!Object.hasOwn(s.roadBrakes??{},b.id.slice(0,-'/brake-installed'.length)))return false
 return true
}
export function initializeRoadBrakes(w:World){
 const s=w.store;if(!s||!w.roadVehicles?.length)return
 const mounted=s.roadBrakes??={}
 for(const v of w.roadVehicles){const key=roadBrakeKey(v.id)
  if(mounted[v.id]){if(!s.roots[key])throw Error('Потеряны тормоза '+v.id);continue}
  if(s.roots[key])throw Error('Потеряна привязка тормозов '+v.id)
  const b=addRoot(s,key,'installed',roadVehicleLabel(v)+' · установленные тормоза'),p=issue(s,b,'auto_11');mounted[v.id]={part:p.id,generation:0,wear:0}
 }
}
/** Use identical native van brake factor in the existing fixed-step swept
 * kernel. Hard geometry stops remain independent of wear. */
export function roadBrakeFactor(w:World,v:RoadVehicle){const n=w.store?roadBrakeCondition(w.store,v):undefined;return n===undefined?1:.28+.72*Math.min(1,n/65)}
export function roadBrakeWeak(w:World,v:RoadVehicle){if(!w.store)return v.brakeWeak;const n=roadBrakeCondition(w.store,v);return n!==undefined&&n<65?true as const:undefined}
/** Actual dissipated squared speed from the shared kernel; no time/idling
 * wear, no extra simulation, a single per-ID remainder and direct slot. */
export function wearRoadBrakes(w:World,v:RoadVehicle,energy:number){
 const s=w.store,r=s?.roadBrakes?.[v.id],p=s&&roadBrakePart(s,v);if(!s||!r||!p||p.durability<=0||!Number.isFinite(energy)||energy<=0)return
 r.wear+=energy*.004
 if(r.wear>=.1||r.wear>=p.durability)flushRoadBrakeWear(w,v)
}
export function flushRoadBrakeWear(w:World,v:RoadVehicle){
 const s=w.store,r=s?.roadBrakes?.[v.id],p=s&&roadBrakePart(s,v);if(!s||!r||!r.wear)return
 const wear=r.wear;r.wear=0;if(!p)return
 const old=Math.floor(p.durability);p.durability=Math.max(0,p.durability-wear);if(Math.floor(p.durability)!==old)touch(s,p)
}
