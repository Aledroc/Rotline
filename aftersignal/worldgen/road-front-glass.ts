import type {World} from '../sim.ts'
import type {Ledger,Thing} from '../inventory/model.ts'
import {addRoot,issue,touch} from '../inventory/ledger.ts'
import {roadPrototype,roadBounds,roadVehicleLabel,roadSeat,validRoadKind,localVehiclePoint,type RoadVehicle,type RoadVehicleKind} from './road-vehicle-state.ts'
import type {Position} from './scene.ts'
import {emit} from '../sound/events.ts'
/** Actual front pane (not the side window), compatible sizes match original
 * native body width. Coordinates are the authored bottom windshield edge. */
const windshield:Record<RoadVehicleKind,{size:'S'|'M'|'L',x:number}>={sedan:{size:'S',x:1.23},hatchback:{size:'S',x:1.09},coupe:{size:'S',x:.82},pickup:{size:'M',x:1.53},wagon:{size:'M',x:1.26},suv:{size:'M',x:1.36},minivan:{size:'M',x:1.80},minibus:{size:'L',x:2.26},ambulance:{size:'L',x:2.20},boxtruck:{size:'L',x:2.73},flatbed:{size:'L',x:2.85}}
export const frontGlassDefs=['auto_21','auto_22','auto_23'] as const
const defs={S:'auto_21',M:'auto_22',L:'auto_23'} as const
export const roadFrontGlassSize=(kind:RoadVehicleKind)=>windshield[kind].size
export const roadFrontGlassDef=(kind:RoadVehicleKind)=>defs[roadFrontGlassSize(kind)]
export const roadFrontGlassLabel=(kind:RoadVehicleKind)=>'Лобовое стекло '+roadFrontGlassSize(kind)
export const roadFrontGlassKey=(id:string)=>id+'/front-glass-installed'
export const roadFrontGlassX=(kind:RoadVehicleKind)=>windshield[kind].x
export type RoadFrontGlassInstalled={part?:string,generation:number}
export type RoadFrontGlassRead={condition:number,generation:number,missing?:true}
export type RoadFrontGlassLook=0|1|3|4
export function roadFrontGlassPart(s:Ledger,v:Pick<RoadVehicle,'id'|'kind'>):Thing|undefined{
 const key=s.roadFrontGlass?.[v.id]?.part,p=key?s.items[key]:undefined
 return p?.definitionId===roadFrontGlassDef(v.kind)&&p.parent===roadFrontGlassKey(v.id)?p:undefined
}
export function validRoadFrontGlass(s:Ledger){
 if(s.roadFrontGlass!==undefined&&(!s.roadFrontGlass||typeof s.roadFrontGlass!=='object'||Array.isArray(s.roadFrontGlass)))return false
 for(const [id,r] of Object.entries(s.roadFrontGlass??{})){
  const [prefix,kind,num,...extra]=id.split('/'),root=s.roots[roadFrontGlassKey(id)]
  if(prefix!=='road'||!validRoadKind(kind)||!(/^[1-9][0-9]?$/).test(num??'')||extra.length||!r||!Number.isSafeInteger(r.generation)||r.generation<0||root?.kind!=='installed'||root.owner||root.where)return false
  if(r.part===undefined){if(root.contents.length||r.generation===0)return false;continue}
  const p=roadFrontGlassPart(s,{id,kind});if(!p||p.count!==1||root.contents.length!==1||root.contents[0]!==p.id)return false
 }
 for(const b of Object.values(s.roots))if(b.id.endsWith('/front-glass-installed')&&!Object.hasOwn(s.roadFrontGlass??{},b.id.slice(0,-'/front-glass-installed'.length)))return false
 return true
}
/** Legacy assumed intact glazing becomes one actual installed component;
 * no loose stock, no reroll, no replacing a missing pane on restart. */
export function initializeRoadFrontGlass(w:World){
 const s=w.store;if(!s||!w.roadVehicles?.length)return
 const records=s.roadFrontGlass??={}
 for(const v of w.roadVehicles){const key=roadFrontGlassKey(v.id)
  if(records[v.id]){if(!s.roots[key])throw Error('Потеряно лобовое стекло '+v.id);continue}
  if(s.roots[key])throw Error('Потеряно состояние лобового стекла '+v.id)
  const b=addRoot(s,key,'installed',roadVehicleLabel(v)+' · Лобовое стекло'),part=issue(s,b,roadFrontGlassDef(v.kind));records[v.id]={part:part.id,generation:0}
 }
}
export function roadFrontGlassRead(w:World,v:RoadVehicle):RoadFrontGlassRead{
 const s=w.store,r=s?.roadFrontGlass?.[v.id];if(!s||!r)return v.frontGlass??{condition:100,generation:0}
 return {condition:Math.ceil(roadFrontGlassPart(s,v)?.durability??0),generation:r.generation,...(!r.part?{missing:true as const}:{})}
}
export function roadFrontGlassPublic(w:World,v:RoadVehicle){const r=roadFrontGlassRead(w,v);return r.condition!==100||r.generation||r.missing?r:undefined}
export const roadFrontGlassLook=(r:RoadFrontGlassRead|undefined):RoadFrontGlassLook=>!r?0:r.missing?4:r.condition===0?3:r.condition<65?1:0
export const roadFrontGlassArtKey=(r:RoadFrontGlassRead|undefined)=>{const look=roadFrontGlassLook(r);return look?':frontGlass'+look:''}
export const roadFrontGlassAlpha=(r:RoadFrontGlassRead|undefined)=>{const k=roadFrontGlassLook(r);return k===1?.66:k>=3?.98:undefined}
/** Nearest real bottom pane point; a front approach over the bonnet or a
 * genuine side corner near the windscreen, never a remote/side door panel. */
export function roadFrontGlassPoint(v:RoadVehicle,p?:Position):Position{
 const x=roadFrontGlassX(v.kind),W=v.kind==='sedan'?.76:roadBounds(v).halfWidth*.91-.10,q=p?localVehiclePoint(v,p):{y:0},y=Math.max(-W,Math.min(W,q.y)),c=Math.cos(v.yaw),n=Math.sin(v.yaw)
 return {x:v.x+x*c-y*n,y:v.y+x*n+y*c,level:v.level,track:v.track}
}
export function damageRoadFrontGlass(w:World,v:RoadVehicle,amount:number){
 const s=w.store,r=s?.roadFrontGlass?.[v.id],part=s&&roadFrontGlassPart(s,v);if(!s||!r||!part?.durability||!Number.isFinite(amount)||amount<=0)return false
 part.durability=Math.max(0,part.durability-amount);r.generation++;touch(s,part);emit(w,{...roadFrontGlassPoint(v),t:w.t,type:part.durability===0?'glass':'hit',radius:part.durability===0?26:9});return true
}
/** Existing per-second weather/ambient update; actual broken/missing front
 * opening affects front seats more than farther rows, no new entity scan. */
export function roadFrontGlassLeak(w:World,v:RoadVehicle,seat:number){if(roadFrontGlassRead(w,v).condition>0)return 0;const row=roadPrototype(v.kind).seats[seat].row;return row===0?.58:.22/row}
