import {tickHour} from '../inventory/catalog.ts'
import type {World} from '../sim.ts'
import type {Ledger,Thing} from '../inventory/model.ts'
import {addRoot,issue,touch} from '../inventory/ledger.ts'
import {roadElectricalPart} from './road-electrical.ts'
import {roadPrototype,roadBounds,roadVehicleLabel,roadRunning,validRoadKind,roadSeat,type RoadVehicle,type RoadVehicleKind} from './road-vehicle-state.ts'
import type {Position} from './scene.ts'
import {emit} from '../sound/events.ts'
export const roadLampSides=['left','right'] as const
export type RoadLampSide=typeof roadLampSides[number]
export type RoadHeadlightMounted={left:string,right:string,on:boolean,generation:number}
export type RoadHeadlightRead={on:boolean,left:number,right:number,lit:number,generation:number}
export const roadHeadlightKey=(id:string)=>id+'/headlights-installed'
export const roadHeadlightLabel=(side:RoadLampSide)=>side==='left'?'Левая фара':'Правая фара'
export function roadHeadlightPart(s:Ledger,v:Pick<RoadVehicle,'id'>,side:RoadLampSide):Thing|undefined{
 const key=s.roadHeadlights?.[v.id]?.[side],p=key?s.items[key]:undefined;return p?.definitionId==='auto_19'&&p.parent===roadHeadlightKey(v.id)?p:undefined
}
export function validRoadHeadlights(s:Ledger){
 if(s.roadHeadlights!==undefined&&(!s.roadHeadlights||typeof s.roadHeadlights!=='object'||Array.isArray(s.roadHeadlights)))return false
 for(const [id,r] of Object.entries(s.roadHeadlights??{})){const [prefix,kind,num,...extra]=id.split('/'),root=s.roots[roadHeadlightKey(id)];if(prefix!=='road'||!validRoadKind(kind)||!(/^[1-9][0-9]?$/).test(num??'')||extra.length||!r||typeof r.on!=='boolean'||!Number.isSafeInteger(r.generation)||r.generation<0||root?.kind!=='installed'||root.owner||root.where||root.contents.length!==2||r.left===r.right)return false;for(const side of roadLampSides){const p=roadHeadlightPart(s,{id},side);if(!p||p.count!==1||!root.contents.includes(p.id))return false}}
 for(const root of Object.values(s.roots))if(root.id.endsWith('/headlights-installed')&&!Object.hasOwn(s.roadHeadlights??{},root.id.slice(0,-'/headlights-installed'.length)))return false;return true
}
/** Previously only engine-powered lens paint; legacy/new switch starts off,
 * no prior charge mutation, no loose donor, no previous van/cargo change. */
export function initializeRoadHeadlights(w:World){
 const s=w.store;if(!s||!w.roadVehicles?.length)return;const records=s.roadHeadlights??={};for(const v of w.roadVehicles){const key=roadHeadlightKey(v.id);if(records[v.id]){if(!s.roots[key])throw Error('Потеряны фары '+v.id);continue}if(s.roots[key])throw Error('Потеряно состояние фар '+v.id);const r=addRoot(s,key,'installed',roadVehicleLabel(v)+' · Фары');records[v.id]={left:issue(s,r,'auto_19').id,right:issue(s,r,'auto_19').id,on:false,generation:0}}
}
const defaultRead:RoadHeadlightRead={on:false,left:100,right:100,lit:0,generation:0}
const lampBit=(side:RoadLampSide)=>side==='left'?1:2
export function roadHeadlightRead(w:World,v:RoadVehicle):RoadHeadlightRead{
 const s=w.store,r=s?.roadHeadlights?.[v.id];if(!s||!r)return v.headlights??defaultRead
 const left=Math.floor(roadHeadlightPart(s,v,'left')?.durability??0),right=Math.floor(roadHeadlightPart(s,v,'right')?.durability??0),battery=roadElectricalPart(s,v,'battery'),powered=r.on&&!!battery&&battery.durability>=10&&battery.charge>0
 return {on:r.on,left,right,lit:powered?(Number(left>=15)+2*Number(right>=15)):0,generation:r.generation}
}
export function roadHeadlightPublic(w:World,v:RoadVehicle){const r=roadHeadlightRead(w,v);return r.on||r.left!==100||r.right!==100||r.generation?r:undefined}
export const roadHeadlightLit=(state:RoadHeadlightRead|undefined,side:RoadLampSide)=>!!(state&&state.lit&lampBit(side))
export const roadHeadlightStrength=(state:RoadHeadlightRead|undefined,side:RoadLampSide)=>roadHeadlightLit(state,side)?.50+.50*(state![side]/100):0
/** Native lens band, omitted state means legacy renderer call only; actual
 * production car always passes its physical switch state, never engine paint. */
export function roadHeadlightLook(state:RoadHeadlightRead|undefined,side:RoadLampSide,powered=false){if(!state)return powered?2:0;const n=state[side];return n<15?4:roadHeadlightLit(state,side)?n<65?3:2:n<65?1:0}
export function roadHeadlightArtKey(state:RoadHeadlightRead|undefined){return state?':headlights'+roadHeadlightLook(state,'left')+roadHeadlightLook(state,'right'):''}
const cabinZ:Record<Exclude<RoadVehicleKind,'sedan'>,number>={hatchback:.91,coupe:.77,pickup:1.04,wagon:.91,suv:1.13,minivan:1.04,minibus:1.28,ambulance:1.14,boxtruck:1.20,flatbed:1.21}
const tall=new Set<RoadVehicleKind>(['pickup','suv','minibus','ambulance','boxtruck','flatbed'])
/** The two authored fascia lens centres, shared by actual reach and beam
 * origin. Positive local Y is driver's/left side in native models. */
export function roadHeadlightPoint(v:RoadVehicle,side:RoadLampSide):Position&{height:number}{
 const b=roadBounds(v),x=b.halfLength-.006,y=(v.kind==='sedan'?.64:b.halfWidth*.91*.73)*(side==='left'?1:-1),height=v.kind==='sedan'?.675:cabinZ[v.kind]-.32+(v.kind==='coupe'?.20:tall.has(v.kind)?.30:.25)/2,c=Math.cos(v.yaw),n=Math.sin(v.yaw)
 return {x:v.x+x*c-y*n,y:v.y+x*n+y*c,level:v.level,track:v.track,height}
}
export function damageRoadHeadlight(w:World,v:RoadVehicle,side:RoadLampSide,amount:number){const s=w.store,r=s?.roadHeadlights?.[v.id],part=s&&roadHeadlightPart(s,v,side);if(!s||!r||!part?.durability||!Number.isFinite(amount)||amount<=0)return false;part.durability=Math.max(0,part.durability-amount);r.generation++;touch(s,part);emit(w,{...roadHeadlightPoint(v,side),t:w.t,type:part.durability<15?'glass':'hit',radius:part.durability<15?17:8});return true}
/** Existing per-second electrical loop, not a second world scan. Two 60W
 * lamps scaled to current game battery/alternator units; parked drains too. */
// GDD §11: two functioning lamps spend exactly 4 charge points
// per in-game quarter-hour (3000 ticks/hour, 20 simulation ticks/sec).
export const roadLampDrain=4/(tickHour/4/20*2)
export function advanceRoadHeadlights(w:World,v:RoadVehicle){const s=w.store,r=s?.roadHeadlights?.[v.id];if(!s||!r?.on)return false;const read=roadHeadlightRead(w,v);if(!read.lit)return false;const b=roadElectricalPart(s,v,'battery')!,prior=Math.floor(b.charge),draw=roadLampDrain*(Number(!!(read.lit&1))+Number(!!(read.lit&2)));b.charge=Math.max(0,b.charge-draw);if(Math.floor(b.charge)!==prior)touch(s,b);if(roadRunning(v)&&b.charge<=0&&(roadElectricalPart(s,v,'belt')?.durability??0)<15){v.electricalLocked=true;return true}return false}
