import type {Piece,Plan,Position} from '../worldgen/scene.ts'
import type {Bounds,XY} from '../worldgen/spatial.ts'
import type {Edge,Shape,Ring} from '../worldgen/shape.ts'
import type {FixtureKind,Program,RoomKind,Surface} from './presets.ts'

export const LEGACY_INTERIOR_VERSION=1
export const OPEN_INTERIOR_VERSION=2
export const SEMANTIC_INTERIOR_VERSION=3
export const COMPACT_INTERIOR_VERSION=4
export const CONNECTED_INTERIOR_VERSION=5
export const CLINICAL_INTERIOR_VERSION=6
export const POLICE_INTERIOR_VERSION=7
export const CONTIGUOUS_POLICE_INTERIOR_VERSION=8
export const FACADE_INTERIOR_VERSION=9
export const INTERIOR_VERSION=10
export type InteriorVersion=1|2|3|4|5|6|7|8|9|10
export const validInteriorVersion=(value:unknown):value is InteriorVersion=>value===LEGACY_INTERIOR_VERSION||value===OPEN_INTERIOR_VERSION||value===SEMANTIC_INTERIOR_VERSION||value===COMPACT_INTERIOR_VERSION||value===CONNECTED_INTERIOR_VERSION||value===CLINICAL_INTERIOR_VERSION||value===POLICE_INTERIOR_VERSION||value===CONTIGUOUS_POLICE_INTERIOR_VERSION||value===FACADE_INTERIOR_VERSION||value===INTERIOR_VERSION
export const openInteriorVersion=(value:InteriorVersion|undefined)=>value===OPEN_INTERIOR_VERSION||value===SEMANTIC_INTERIOR_VERSION||value===COMPACT_INTERIOR_VERSION||value===CONNECTED_INTERIOR_VERSION||value===CLINICAL_INTERIOR_VERSION||value===POLICE_INTERIOR_VERSION||value===CONTIGUOUS_POLICE_INTERIOR_VERSION||value===FACADE_INTERIOR_VERSION||value===INTERIOR_VERSION
export const semanticInteriorVersion=(value:InteriorVersion|undefined)=>value===SEMANTIC_INTERIOR_VERSION||value===COMPACT_INTERIOR_VERSION||value===CONNECTED_INTERIOR_VERSION||value===CLINICAL_INTERIOR_VERSION||value===POLICE_INTERIOR_VERSION||value===CONTIGUOUS_POLICE_INTERIOR_VERSION||value===FACADE_INTERIOR_VERSION||value===INTERIOR_VERSION
export const compactInteriorVersion=(value:InteriorVersion|undefined)=>value===COMPACT_INTERIOR_VERSION||value===CONNECTED_INTERIOR_VERSION||value===CLINICAL_INTERIOR_VERSION||value===POLICE_INTERIOR_VERSION||value===CONTIGUOUS_POLICE_INTERIOR_VERSION||value===FACADE_INTERIOR_VERSION||value===INTERIOR_VERSION
export const connectedInteriorVersion=(value:InteriorVersion|undefined)=>value===CONNECTED_INTERIOR_VERSION||value===CLINICAL_INTERIOR_VERSION||value===POLICE_INTERIOR_VERSION||value===CONTIGUOUS_POLICE_INTERIOR_VERSION||value===FACADE_INTERIOR_VERSION||value===INTERIOR_VERSION
export const clinicalInterior=(d:Design)=>(d.interiorVersion===CLINICAL_INTERIOR_VERSION||d.interiorVersion===POLICE_INTERIOR_VERSION||d.interiorVersion===CONTIGUOUS_POLICE_INTERIOR_VERSION||d.interiorVersion===FACADE_INTERIOR_VERSION||d.interiorVersion===INTERIOR_VERSION)&&!d.reference&&d.plan.area>=300&&(d.plan.kind==='hospital'||d.program.kind==='hospital')
export const policeInterior=(d:Design)=>(d.interiorVersion===POLICE_INTERIOR_VERSION||d.interiorVersion===CONTIGUOUS_POLICE_INTERIOR_VERSION||d.interiorVersion===FACADE_INTERIOR_VERSION||d.interiorVersion===INTERIOR_VERSION)&&!d.reference&&d.plan.area>=300&&d.program.kind==='police'
export const contiguousPolice=(d:Design)=>(d.interiorVersion===CONTIGUOUS_POLICE_INTERIOR_VERSION||d.interiorVersion===FACADE_INTERIOR_VERSION||d.interiorVersion===INTERIOR_VERSION)&&policeInterior(d)
export const internalWall=.10,externalWall=.18
/** All rectangle bounds are local to the same building axes. Exterior shells stay in world metres. */
export type Frame={origin:XY,right:XY,up:XY}
export type Perimeter={edges:(Edge & {bounds:Bounds})[],shape:Shape,bounds:Bounds}
export type Partition=Piece & {
 local:Edge,bounds:Bounds,room:string,kind:'inside'|'door'|'arch'|'glass',
 interior:true,heavy?:boolean,facadeJamb?:boolean,links?:[string,string]
}
export type Zone={
 id:string,kind:RoomKind|'hall',label:string,floor:Surface,bounds:Bounds,centre:Position,
 door?:string,ref?:string,shared?:string[],story?:string,openKind?:RoomKind,open?:true,aprons?:Ring[],regions?:Bounds[]
}
export type Accessory='key'|'patient'|'duty'|'technical'|'sterile'|'personal'
export type Binding='main'|'case'|'bed'|'service'
export type Fixture={
 id:string,owner:string,room:string,kind:FixtureKind,name:string,level:number,
 bounds:Bounds,approach:Bounds,front:XY,centre:Position,stand:Position,face:Position,
 key?:string,grants?:string,link?:string[],binding?:Binding,role?:Accessory,story?:string,semantic?:'linen'|'display'|'reserve'|'produce-display'|'cold-display'|'service-counter'
}
export type Shaft={id:string,bounds:Bounds,front:XY,floors:string[]}
export type Goal={id:string,local:XY,type:'entry'|'landing'|'portal'|'furniture'|'reserved',cart?:boolean}
export type Trace={attempt:number,cause:string,at?:string}
export type Receipt={version:number,attempt:number}
export type Interior={
 id:string,level:number,frame:Frame,outline:Perimeter,program:Program,
 zones:Zone[],walls:Partition[],facade?:Piece[],fixtures:Fixture[],goals:Goal[],errors:Trace[],
 unplaced:string[],simplified:boolean,attempt:number,shaftIds:string[],
 reference:boolean,architecture?:10,openLinks?:{a:string,b:string,width:number,localA?:XY,localB?:XY}[],spine?:Bounds,openBounds?:Bounds,hallRoutes?:{a:XY,b:XY}[],primary?:string,access?:Position,legacyFallback?:boolean
}
export type Design={
 plan:Plan,frame:Frame,outline:Perimeter,program:Program,seed:string,
 shafts:Shaft[],reserved:{a:XY,b:XY,r:number}[],points:Partial<Record<Binding,XY>>,
 spawn:XY[],reference:boolean,interiorVersion?:InteriorVersion
}
export type SiteContext={seed:string,home?:string,clinic?:string,case?:XY,cot?:XY,spawn?:XY[],training?:boolean,roles?:Map<string,string>,interiorVersion?:InteriorVersion}

export type RoomJob={
 subject:string,op:string,rev:number,until:number,start:number,origin:Position,damage:number
}
export type IndoorHero={
 accessKeys:string[],job?:RoomJob,notice?:{text:string,until:number},sleepCot?:string
}
