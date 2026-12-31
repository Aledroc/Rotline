import type {GroundItem} from './model.ts'
import type {Position} from '../worldgen/scene.ts'
import {around,SpatialIndex} from '../worldgen/spatial.ts'
/** Native item IDs, original fictional recovery multipliers, metres. No
 * new inventory slots. A rolled pad is not a bed until actually deployed. */
export const bedSpecs={
 camp_02:{l:.97,b:.36,h:.07,comfort:.86,warmth:2},
 camp_03:{l:.95,b:.33,h:.035,comfort:.74,warmth:1.2},
 home_01:{l:1.0,b:.42,h:.14,comfort:1,warmth:1.6},
 home_04:{l:.9,b:.40,h:.022,comfort:.64,warmth:.4}
} as const
export type BedKind=keyof typeof bedSpecs
export const isBedBase=(id:string):id is BedKind=>Object.hasOwn(bedSpecs,id)
export const bedAccessories=['camp_14','home_02'] as const
export const isBedAccessory=(id:string)=>bedAccessories.includes(id as typeof bedAccessories[number])
export const bedObject='portable-bed'
export type BedLook={kind:BedKind,yaw:number,blanket:boolean,pillow:boolean}
export type BedPose=Position & {bedding:BedLook}
export const bedComfort=(look:BedLook)=>Math.min(1.08,bedSpecs[look.kind].comfort+(look.blanket?.035:0)+(look.pillow?.065:0))
export const bedWarmth=(look:BedLook)=>bedSpecs[look.kind].warmth+(look.blanket?2:0)
export function bedPoint(v:BedPose,x:number,y:number):Position{
 const c=Math.cos(v.bedding.yaw),s=Math.sin(v.bedding.yaw);return {x:v.x+x*c-y*s,y:v.y+x*s+y*c,level:v.level??0}
}
export function underBed(v:BedPose,p:Position,pad=0){
 if((p.level??0)!==(v.level??0)||p.track||v.track)return false
 const dx=p.x-v.x,dy=p.y-v.y,c=Math.cos(v.bedding.yaw),s=Math.sin(v.bedding.yaw),r=bedSpecs[v.bedding.kind]
 return Math.abs(dx*c+dy*s)<=r.l+pad&&Math.abs(-dx*s+dy*c)<=r.b+pad
}
type Indexed=GroundItem & BedPose & {bounds:ReturnType<typeof around>}
const cache=new WeakMap<GroundItem[],SpatialIndex<Indexed>>()
export function bedAt(w:{drops:GroundItem[]},p:Position){
 if(p.track)return
 let space=cache.get(w.drops)
 if(!space){space=new SpatialIndex(w.drops.flatMap(d=>d.bedding?[{...d,bedding:d.bedding,bounds:around(d,Math.hypot(bedSpecs[d.bedding.kind].l,bedSpecs[d.bedding.kind].b))}]:[]),4);cache.set(w.drops,space)}
 return space.query(around(p,.001)).find(b=>underBed(b,p))
}
