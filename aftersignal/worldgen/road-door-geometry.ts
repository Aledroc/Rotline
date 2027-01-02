import {roadPrototype,roadCivilWindows,roadWindowPaneIndex,roadServiceAccess,type RoadVehicleKind} from './road-prototypes.ts'
import type {RoadVehicle} from './road-vehicle-state.ts'
import type {Position} from './scene.ts'
import {segmentDistance2,distance2} from './shape.ts'
// A slot is the first actual seat at its physical (doorX,side) entrance.
// A shared minibus slider is one door, even though six seats use it.
export type RoadDoor={slot:number,seatIndices:number[],side:-1|1,doorX:number,row:number,mode:'hinge'|'slide',back:number,front:number,bottom:number,belt:number,roof:number}
// Actual native door cuts/rockers/cabin belt, not a rescaled generic car.
// Front then rear if present; remaining fixed trim and glass are not doors.
const lower:Record<RoadVehicleKind,{front:[number,number],rear?:[number,number],sill:number,belt:number,roof?:number}>={
 sedan:{front:[-.12,1.18],rear:[-1.28,-.12],sill:.43,belt:.86},hatchback:{front:[-.40,1.05],rear:[-1.42,-.40],sill:.43,belt:.91},coupe:{front:[-.98,.78],sill:.45,belt:.77},pickup:{front:[-.43,1.44],sill:.53,belt:1.04},wagon:{front:[-.37,1.20],rear:[-1.27,-.37],sill:.45,belt:.91},suv:{front:[-.36,1.30],rear:[-1.31,-.36],sill:.54,belt:1.13},minivan:{front:[-.14,1.72],rear:[-1.46,-.14],sill:.50,belt:1.04},minibus:{front:[.48,2.20],rear:[-1.28,.48],sill:.55,belt:1.28},ambulance:{front:[.0,2.16],sill:.51,belt:1.14,roof:2.06},boxtruck:{front:[.74,2.68],sill:.56,belt:1.20,roof:2.27},flatbed:{front:[.88,2.80],sill:.56,belt:1.21,roof:2.35}
}
const cache=new Map<RoadVehicleKind,readonly RoadDoor[]>()
export function roadDoors(kind:RoadVehicleKind){
 let found=cache.get(kind);if(found)return found
 const model=roadPrototype(kind),d=lower[kind],all:RoadDoor[]=[]
 for(const [seat,s] of model.seats.entries()){
  const shared=all.find(p=>p.doorX===s.doorX&&p.side===s.side);if(shared){shared.seatIndices.push(seat);continue}
  const [back,front]=s.row===0?d.front:d.rear!,mode=s.row>0&&(kind==='minibus'||kind==='minivan')?'slide':'hinge'
  all.push({slot:seat,seatIndices:[seat],side:s.side,doorX:s.doorX,row:s.row,mode,back,front,bottom:d.sill,belt:d.belt,roof:d.roof??model.bounds.height})
 }
 cache.set(kind,all);return all
}
export const roadDoor=(kind:RoadVehicleKind,slot:number)=>roadDoors(kind).find(p=>p.slot===slot)
export const roadDoorLabel=(d:RoadDoor)=>(d.row?'Задняя':'Передняя')+' '+(d.side===1?'левая':'правая')+(d.mode==='slide'?' раздвижная':'')+' дверь'
export const roadDoorArtKey=(open:readonly number[]|undefined)=>open?.length?':doors'+open.join('-'):''
export const roadDoorOpen=(v:RoadVehicle,slot:number)=>!!v.openDoors?.includes(slot)
export function validRoadDoorState(v:RoadVehicle){return v.openDoors===undefined||Array.isArray(v.openDoors)&&v.openDoors.length>0&&v.openDoors.every((k,i)=>Number.isInteger(k)&&!!roadDoor(v.kind,k)&&(i===0||k>v.openDoors![i-1]))&&!(v.serviceOpen&&roadServiceAccess(v.kind)==='cab-side'&&v.openDoors.includes(0))&&!v.locked&&!v.driver&&!v.passenger&&!v.rearPassengers?.some(Boolean)&&Math.abs(v.speed)<=.05}
export const doorSideY=(kind:RoadVehicleKind)=>roadPrototype(kind).bounds.halfWidth*(kind==='sedan'?.888/.92:.965)
export const doorAngle=1.02
export const doorSlide=(d:RoadDoor)=>(d.front-d.back)*.82
/** Same exact local transform for the visible leaf, physical panel and
 * collision sweep. +X nose; each actual hinge at its front-side seam. */
export function roadDoorTransform(kind:RoadVehicleKind,d:RoadDoor,p:readonly [number,number,number],t=1):[number,number,number]{
 const [x,y,z]=p
 if(d.mode==='slide')return [x-doorSlide(d)*t,y+d.side*.10*t,z]
 const h=d.front,hY=doorSideY(kind)*d.side,a=-d.side*doorAngle*t,c=Math.cos(a),s=Math.sin(a)
 return [h+(x-h)*c-(y-hY)*s,hY+(x-h)*s+(y-hY)*c,z]
}
export function doorOpenedNormal(d:RoadDoor,n:readonly [number,number,number],t=1):[number,number,number]{if(d.mode==='slide')return [...n];const a=-d.side*doorAngle*t,c=Math.cos(a),s=Math.sin(a);return [n[0]*c-n[1]*s,n[0]*s+n[1]*c,n[2]]}
const world=(v:RoadVehicle,x:number,y:number):Position=>({x:v.x+x*Math.cos(v.yaw)-y*Math.sin(v.yaw),y:v.y+x*Math.sin(v.yaw)+y*Math.cos(v.yaw),level:v.level,track:v.track})
export function roadDoorPanel(v:RoadVehicle,d:RoadDoor,t=1){const y=doorSideY(v.kind)*d.side,a=roadDoorTransform(v.kind,d,[d.front,y,0],t),b=roadDoorTransform(v.kind,d,[d.back,y,0],t);return {a:world(v,a[0],a[1]),b:world(v,b[0],b[1])}}
export const roadDoorGap=(kind:RoadVehicleKind,d:RoadDoor)=>{
 // A lower skin rectangle and one actual pane-shaped upper region. Do not
 // pull the fixed rear quarter/cargo glass with a seat's physical door.
 const z=d.belt,H=d.roof,lower=(kind==='sedan'&&d.row===1?[[-1.00,d.bottom],[d.front,d.bottom],[d.front,z],[d.back,z],[-1.10,.57]]:[[d.back,d.bottom],[d.front,d.bottom],[d.front,z],[d.back,z]]) as [number,number][]
 // The rear rocker is bevelled around the actual arch. The swept panel
 // uses the longer window/upper extent so the visible leaf stays covered.
 let rearLow:number,rearHigh:number,frontHigh:number,frontLow:number
 if(kind==='sedan'){if(d.row===0){rearLow=-.115;rearHigh=-.145;frontHigh=.77;frontLow=1.19}else{rearLow=-1.28;rearHigh=-.78;frontHigh=-.15;frontLow=-.13}}
 else {const i=roadWindowPaneIndex(kind,d.row)!,p=roadCivilWindows[kind][i],span=H-z-.16;const [a,b,c,e]=p;rearLow=a+(a-b)*.065/span-.025;rearHigh=b+(b-a)*.05/span-.025;frontHigh=c+(c-e)*.05/span+.025;frontLow=e+(e-c)*.065/span+.025}
 const upper=[[rearLow,z],[frontLow,z],[frontHigh,H-.045],[rearHigh,H-.045]] as [number,number][]
 return {lower,upper}
}
const same=(a:Position,b:Position)=>(a.level??0)===(b.level??0)&&(a.track?.deck??0)===(b.track?.deck??0)
export const panelDistance2=(p:Position,s:{a:Position,b:Position})=>distance2(p,s.a,s.b)
export function roadDoorNear(v:RoadVehicle,p:Position,range=.95){return !!(v.openDoors?.length&&same(v,p)&&v.openDoors.some(k=>panelDistance2(p,roadDoorPanel(v,roadDoor(v.kind,k)!))<=range*range))}
/** An open thin leaf, not a giant expanded vehicle rectangle; exact segment
 * collision with escape from any already-touching position. Closed fast path. */
export function roadDoorBlocksMove(v:RoadVehicle,p:Position,q:Position,padding:number){
 if(!v.openDoors?.length||!same(v,q))return false
 const r=padding+.065,rr=r*r
 for(const slot of v.openDoors){const s=roadDoorPanel(v,roadDoor(v.kind,slot)!),start=panelDistance2(p,s),end=panelDistance2(q,s);if(segmentDistance2(p,q,s.a,s.b)<rr&&(start>=rr||end<=start))return true}
 return false
}
/** Segment against a physical oriented hull, exact slab clipping with the
 * same small skin clearance as ordinary vehicle collisions. */
export function panelHitsHull(s:{a:Position,b:Position},h:Position&{yaw?:number},bounds:{halfLength:number,halfWidth:number},margin=.075){
 if(!same(s.a,h))return false
 const c=Math.cos(h.yaw??0),n=Math.sin(h.yaw??0),local=(p:Position)=>({x:(p.x-h.x)*c+(p.y-h.y)*n,y:-(p.x-h.x)*n+(p.y-h.y)*c}),a=local(s.a),b=local(s.b)
 let lo=0,hi=1
 for(const [u,v,L] of [[a.x,b.x,bounds.halfLength+margin],[a.y,b.y,bounds.halfWidth+margin]]){const d=v-u;if(Math.abs(d)<1e-10){if(Math.abs(u)>=L)return false;continue}const t1=(-L-u)/d,t2=(L-u)/d;lo=Math.max(lo,Math.min(t1,t2));hi=Math.min(hi,Math.max(t1,t2));if(lo>hi)return false}
 return true
}
export function roadDoorBlocksHull(v:RoadVehicle,pose:Position&{yaw?:number},bounds:{halfLength:number,halfWidth:number}){return !!(v.openDoors?.length&&v.openDoors.some(k=>panelHitsHull(roadDoorPanel(v,roadDoor(v.kind,k)!),pose,bounds)))}
export function movedRoadPane(v:RoadVehicle,slot:string){const [row,side]=slot.split('-');return !!v.openDoors?.some(k=>{const d=roadDoor(v.kind,k);return d&&d.row===+row&&d.side===(side==='left'?1:-1)})}
