import type {World} from '../sim.ts'
import type {Ledger,Thing} from '../inventory/model.ts'
import {addRoot,issue,touch} from '../inventory/ledger.ts'
import {roadPrototype,roadBounds,roadVehicleLabel,validRoadKind,localVehiclePoint,type RoadVehicle,type RoadVehicleKind} from './road-vehicle-state.ts'
import type {Position} from './scene.ts'
import {emit} from '../sound/events.ts'
import {roadFrontGlassLook,type RoadFrontGlassRead} from './road-front-glass.ts'
/** Native rear lower pane edges; pickup, box truck and flatbed have no
 * authored rear cab glass. Ambulance has two separate cargo door panes. */
const center:Partial<Record<RoadVehicleKind,{size:'S'|'M'|'L',x:number}>>={sedan:{size:'S',x:-1.31},hatchback:{size:'S',x:-1.65},coupe:{size:'S',x:-1.26},wagon:{size:'M',x:-2.02},suv:{size:'M',x:-2.03},minivan:{size:'M',x:-2.19},minibus:{size:'L',x:-2.64}}
export const rearGlassDefs=['auto_24','auto_25','auto_26','auto_27'] as const
const defs={S:'auto_24',M:'auto_25',L:'auto_26'} as const
export type RoadRearGlassSlot='center'|'left'|'right'
const one=['center'] as const,two=['left','right'] as const,none=[] as const
export const roadRearGlassSlots=(kind:RoadVehicleKind):readonly RoadRearGlassSlot[]=>kind==='ambulance'?two:center[kind]?one:none
export const roadRearGlassDef=(kind:RoadVehicleKind,slot:RoadRearGlassSlot)=>kind==='ambulance'&&slot!=='center'?'auto_27':slot==='center'&&center[kind]?defs[center[kind].size]:undefined
export const roadRearGlassLabel=(kind:RoadVehicleKind,slot:RoadRearGlassSlot)=>slot==='center'?'Заднее стекло '+(center[kind]?.size??''):slot==='left'?'Левое стекло медотсека':'Правое стекло медотсека'
export const roadRearGlassKey=(id:string)=>id+'/rear-glass-installed'
export const roadRearGlassX=(kind:RoadVehicleKind)=>kind==='ambulance'?-roadPrototype(kind).bounds.halfLength+.071:center[kind]?.x
export type RoadRearGlassRead=Partial<Record<RoadRearGlassSlot,RoadFrontGlassRead>>
export type RoadRearGlassInstalled={mounted:Partial<Record<RoadRearGlassSlot,string>>,generation:Partial<Record<RoadRearGlassSlot,number>>}
export function roadRearGlassPart(s:Ledger,v:Pick<RoadVehicle,'id'|'kind'>,slot:RoadRearGlassSlot):Thing|undefined{
 const key=s.roadRearGlass?.[v.id]?.mounted[slot],p=key?s.items[key]:undefined;return p?.definitionId===roadRearGlassDef(v.kind,slot)&&p?.parent===roadRearGlassKey(v.id)?p:undefined
}
export function validRoadRearGlass(s:Ledger){
 if(s.roadRearGlass!==undefined&&(!s.roadRearGlass||typeof s.roadRearGlass!=='object'||Array.isArray(s.roadRearGlass)))return false
 for(const [id,r] of Object.entries(s.roadRearGlass??{})){
  const [prefix,kind,num,...extra]=id.split('/'),root=s.roots[roadRearGlassKey(id)];if(prefix!=='road'||!validRoadKind(kind)||!(/^[1-9][0-9]?$/).test(num??'')||extra.length||!r||!r.mounted||typeof r.mounted!=='object'||Array.isArray(r.mounted)||!r.generation||typeof r.generation!=='object'||Array.isArray(r.generation)||root?.kind!=='installed'||root.owner||root.where)return false
  const slots=roadRearGlassSlots(kind);if(!slots.length||Object.keys(r.generation).length!==slots.length||Object.keys(r.mounted).some(k=>!slots.includes(k as RoadRearGlassSlot)))return false
  const seen=new Set<string>();for(const slot of slots){const gen=r.generation[slot];if(!Number.isSafeInteger(gen)||gen!<0)return false;const key=r.mounted[slot];if(key===undefined){if(gen===0)return false;continue}const p=roadRearGlassPart(s,{id,kind},slot);if(!p||p.count!==1||seen.has(p.id))return false;seen.add(p.id)}if(root.contents.length!==seen.size||root.contents.some(k=>!seen.has(k)))return false
 }
 for(const b of Object.values(s.roots))if(b.id.endsWith('/rear-glass-installed')&&!Object.hasOwn(s.roadRearGlass??{},b.id.slice(0,-'/rear-glass-installed'.length)))return false
 return true
}
export function initializeRoadRearGlass(w:World){
 const s=w.store;if(!s||!w.roadVehicles?.length)return;const records=s.roadRearGlass??={}
 for(const v of w.roadVehicles){const slots=roadRearGlassSlots(v.kind);if(!slots.length)continue;const key=roadRearGlassKey(v.id);if(records[v.id]){if(!s.roots[key])throw Error('Потеряно заднее стекло '+v.id);continue}if(s.roots[key])throw Error('Потеряно состояние заднего стекла '+v.id)
  const b=addRoot(s,key,'installed',roadVehicleLabel(v)+' · Заднее остекление'),r:RoadRearGlassInstalled={mounted:{},generation:{}};for(const slot of slots){r.mounted[slot]=issue(s,b,roadRearGlassDef(v.kind,slot)!).id;r.generation[slot]=0}records[v.id]=r
 }
}
export function roadRearGlassRead(w:World,v:RoadVehicle,slot:RoadRearGlassSlot):RoadFrontGlassRead{
 const s=w.store,r=s?.roadRearGlass?.[v.id];if(!s||!r)return v.rearGlass?.[slot]??{condition:100,generation:0};return {condition:Math.ceil(roadRearGlassPart(s,v,slot)?.durability??0),generation:r.generation[slot]??0,...(!r.mounted[slot]?{missing:true as const}:{})}
}
export function roadRearGlassPublic(w:World,v:RoadVehicle){const out:RoadRearGlassRead={};for(const slot of roadRearGlassSlots(v.kind)){const r=roadRearGlassRead(w,v,slot);if(r.condition!==100||r.generation||r.missing)out[slot]=r}return Object.keys(out).length?out:undefined}
export function roadRearGlassArtKey(kind:RoadVehicleKind,r:RoadRearGlassRead|undefined){if(!r)return '';return roadRearGlassSlots(kind).map(slot=>{const look=roadFrontGlassLook(r[slot]);return look?':rear-'+slot+look:''}).join('')}
export function roadRearGlassPoint(v:RoadVehicle,slot:RoadRearGlassSlot,p?:Position):Position{
 const x=roadRearGlassX(v.kind)!,W=v.kind==='sedan'?.76:v.kind==='ambulance'?roadBounds(v).halfWidth*.965-.132:roadBounds(v).halfWidth*.91-.10,q=p?localVehiclePoint(v,p):{y:slot==='center'?0:slot==='left'?W/2:-W/2},lo=slot==='right'?-W:slot==='left'?.10:-W,hi=slot==='left'?W:slot==='right'?-.10:W,y=Math.max(lo,Math.min(hi,q.y)),c=Math.cos(v.yaw),n=Math.sin(v.yaw);return {x:v.x+x*c-y*n,y:v.y+x*n+y*c,level:v.level,track:v.track}
}
export function damageRoadRearGlass(w:World,v:RoadVehicle,slot:RoadRearGlassSlot,amount:number){
 const s=w.store,r=s?.roadRearGlass?.[v.id],part=s&&roadRearGlassPart(s,v,slot);if(!s||!r||!part?.durability||!Number.isFinite(amount)||amount<=0)return false
 part.durability=Math.max(0,part.durability-amount);r.generation[slot]=(r.generation[slot]??0)+1;touch(s,part);emit(w,{...roadRearGlassPoint(v,slot),t:w.t,type:part.durability===0?'glass':'hit',radius:part.durability===0?26:9});return true
}
/** Rear cabin aperture affects the nearest occupied row, not cargo-only
 * ambulance glazing. Preserve the former sedan front-row shelter factor. */
export function roadRearGlassLeak(w:World,v:RoadVehicle,seat:number){
 if(!center[v.kind]||roadRearGlassRead(w,v,'center').condition>0)return 0;const seats=roadPrototype(v.kind).seats,row=seats[seat].row,last=seats.at(-1)!.row;return last===0||v.kind==='sedan'&&row===0?.24:last===row?.58:.22/(last-row)
}
