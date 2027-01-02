import type {Profile} from '../inventory/profiles.ts'
import {gddDryBrake,gddSedanCeiling} from './vehicle-driving-spec.ts'
/** Native civilian vehicle prototypes. Metres, litres in ml, 20Hz shared
 * swept dynamics. +X nose, +Y driver's side. No manufactured map geometry. */
export const sedanBounds={halfLength:2.20,halfWidth:.92,height:1.46} as const
export const sedanPhysics={halfLength:sedanBounds.halfLength,halfWidth:sedanBounds.halfWidth,maxReverse:4.7,accel:8.6,brake:gddDryBrake,idleBrake:3.5,minTurnRadius:2.5,maxYawRate:2.1,sweep:.12} as const
export const sedanTank=45000,sedanMaxSpeed=gddSedanCeiling
export type SeatPrototype={doorX:number,side:-1|1,windowSide:-1|1,row:number,center?:true}
type Bounds={halfLength:number,halfWidth:number,height:number}
type Physics={ [K in keyof typeof sedanPhysics]:number }
type CargoSpec={lengthMm:number,maxLoadG:number,profile:Profile,label:string,bedEnd?:number,searchMs:number}
const cargo=(lengthMm:number,maxLoadG:number,profile:Profile,label='Багажник',bedEnd?:number,searchMs=2200):CargoSpec=>({lengthMm,maxLoadG,profile,label,bedEnd,searchMs})
export type RoadPrototype={label:string,bounds:Bounds,physics:Physics,tank:number,speed:number,idleMl:number,travelMl:number,impact:number,seats:readonly SeatPrototype[],cargoLitres:number,cargo:CargoSpec,minRoadWidth:number}
const row=(x:number,n:number,entry?:-1|1):SeatPrototype[]=>[{doorX:x,side:entry??1,windowSide:1,row:n},{doorX:x,side:entry??-1,windowSide:-1,row:n}]
const front=(x:number)=>row(x,0)
function prototype(label:string,bounds:Bounds,params:Omit<RoadPrototype,'label'|'bounds'|'physics'>&{physics:Omit<Physics,'halfLength'|'halfWidth'|'sweep'>}):RoadPrototype{
 const {physics,...rest}=params
 return {label,bounds,...rest,physics:{...physics,halfLength:bounds.halfLength,halfWidth:bounds.halfWidth,sweep:.12}}
}
export const roadPrototypes={
 sedan:{label:'Седан',bounds:sedanBounds,physics:sedanPhysics,tank:sedanTank,speed:sedanMaxSpeed,idleMl:.20,travelMl:.65,impact:.24,seats:[...front(.38),...row(-.65,1)],cargoLitres:430,cargo:cargo(1100,150000,'trunk'),minRoadWidth:5},
 hatchback:prototype('Хэтчбек',{halfLength:1.93,halfWidth:.85,height:1.59},{tank:38000,speed:11.2,idleMl:.16,travelMl:.49,impact:.27,seats:[...front(.40),...row(-.70,1)],cargoLitres:300,cargo:cargo(900,120000,'trunk'),minRoadWidth:4.8,physics:{maxReverse:4.4,accel:9.1,brake:22,idleBrake:25,minTurnRadius:2.25,maxYawRate:2.3}}),
 coupe:prototype('Купе',{halfLength:2.22,halfWidth:.91,height:1.30},{tank:48000,speed:14.4,idleMl:.22,travelMl:.76,impact:.26,seats:front(.12),cargoLitres:250,cargo:cargo(800,100000,'luggage'),minRoadWidth:5,physics:{maxReverse:5.0,accel:11.0,brake:23,idleBrake:24,minTurnRadius:2.45,maxYawRate:2.35}}),
 pickup:prototype('Пикап',{halfLength:2.57,halfWidth:1.01,height:1.88},{tank:65000,speed:10.3,idleMl:.27,travelMl:.93,impact:.19,seats:front(.62),cargoLitres:960,cargo:cargo(1850,700000,'technical','Открытый кузов',-.70,2000),minRoadWidth:5.4,physics:{maxReverse:4.3,accel:7.0,brake:18,idleBrake:21,minTurnRadius:3.0,maxYawRate:1.9}}),
 wagon:prototype('Универсал',{halfLength:2.37,halfWidth:.94,height:1.62},{tank:55000,speed:11.6,idleMl:.21,travelMl:.71,impact:.23,seats:[...front(.43),...row(-.78,1)],cargoLitres:620,cargo:cargo(1550,250000,'domestic'),minRoadWidth:5.1,physics:{maxReverse:4.5,accel:8.1,brake:21,idleBrake:23,minTurnRadius:2.7,maxYawRate:2.0}}),
 suv:prototype('Внедорожник',{halfLength:2.42,halfWidth:1.035,height:1.98},{tank:70000,speed:10.7,idleMl:.28,travelMl:.96,impact:.18,seats:[...front(.42),...row(-.81,1)],cargoLitres:720,cargo:cargo(1500,280000,'camping'),minRoadWidth:5.4,physics:{maxReverse:4.4,accel:7.4,brake:19,idleBrake:21,minTurnRadius:3.0,maxYawRate:1.9}}),
 // The two rear rows of the MPV enter via the same real sliding door on
 // their side; seat window positions remain independent of that door.
 minivan:prototype('Минивэн',{halfLength:2.52,halfWidth:1.01,height:1.94},{tank:65000,speed:10.6,idleMl:.26,travelMl:.86,impact:.20,seats:[...front(.72),...row(-.50,1),...row(-.50,2)],cargoLitres:490,cargo:cargo(1250,320000,'luggage'),minRoadWidth:5.4,physics:{maxReverse:4.3,accel:7.1,brake:19,idleBrake:21,minTurnRadius:3.1,maxYawRate:1.86}}),
 // One actual wide passenger entrance on right. Six rear positions, with
 // independent left/right glazing, board through this common door.
 minibus:prototype('Микроавтобус',{halfLength:2.93,halfWidth:1.07,height:2.43},{tank:80000,speed:9.6,idleMl:.33,travelMl:1.16,impact:.16,seats:[...front(.98),...row(-.12,1,-1),...row(-.12,2,-1),...row(-.12,3,-1)],cargoLitres:580,cargo:cargo(1350,420000,'service'),minRoadWidth:5.7,physics:{maxReverse:3.9,accel:5.8,brake:16,idleBrake:19,minTurnRadius:3.5,maxYawRate:1.6}}),
 ambulance:prototype('Скорая помощь',{halfLength:2.78,halfWidth:1.10,height:2.58},{tank:75000,speed:10.0,idleMl:.32,travelMl:1.06,impact:.17,seats:[...front(1.18),{doorX:1.18,side:-1,windowSide:-1,row:0,center:true}],cargoLitres:1250,cargo:cargo(2200,700000,'infirmary','Медицинский отсек',undefined,3000),minRoadWidth:5.9,physics:{maxReverse:4.1,accel:6.6,brake:17.5,idleBrake:20,minTurnRadius:3.4,maxYawRate:1.65}}),
 boxtruck:prototype('Фургон-грузовик',{halfLength:3.13,halfWidth:1.18,height:2.95},{tank:105000,speed:9.0,idleMl:.40,travelMl:1.45,impact:.13,seats:front(1.90),cargoLitres:3350,cargo:cargo(3000,1500000,'warehouse_bulk','Грузовой отсек',undefined,3200),minRoadWidth:6.3,physics:{maxReverse:3.6,accel:5.1,brake:15.5,idleBrake:18,minTurnRadius:4.1,maxYawRate:1.45}}),
 flatbed:prototype('Бортовой грузовик',{halfLength:3.28,halfWidth:1.18,height:2.35},{tank:100000,speed:9.3,idleMl:.38,travelMl:1.32,impact:.14,seats:front(2.04),cargoLitres:4100,cargo:cargo(3200,1800000,'hardware_bulk','Открытый кузов',.58,2600),minRoadWidth:6.2,physics:{maxReverse:3.7,accel:5.6,brake:16,idleBrake:18,minTurnRadius:3.9,maxYawRate:1.5}})
} satisfies Record<string,RoadPrototype>
export type RoadVehicleKind=keyof typeof roadPrototypes
export const roadKinds=Object.keys(roadPrototypes) as RoadVehicleKind[]
export const validRoadKind=(v:unknown):v is RoadVehicleKind=>typeof v==='string'&&Object.hasOwn(roadPrototypes,v)
export const roadPrototype=(kind:RoadVehicleKind):RoadPrototype=>roadPrototypes[kind]
// Native wagon row spans .90m (-1.27..-.37), usable width ~1.6m and
// conservative .28m effective stacked height (~403L). Use 380L of the
// actual freed cabin space, not more payload mass or a new inventory.
export const wagonFoldVolumeMl=380000,wagonFoldLengthMm=650
export function roadCargoDimensions(kind:RoadVehicleKind,folded=false){
 const model=roadPrototype(kind),extra=kind==='wagon'&&folded
 return {capacityMl:model.cargoLitres*1000+(extra?wagonFoldVolumeMl:0),lengthMm:model.cargo.lengthMm+(extra?wagonFoldLengthMm:0),maxLoadG:model.cargo.maxLoadG}
}

/** Actual service access, matching native body and its reachable point. */
export const roadServiceAccess=(kind:RoadVehicleKind):'nose'|'cab-side'=>kind==='boxtruck'||kind==='flatbed'?'cab-side':'nose'
/** Actual native axle coordinates (rear/front) in metres. Shared by visual
 * tyre facets, actual approach and service, never synthetic hitboxes. */
const nativeAxles:Record<RoadVehicleKind,readonly [number,number]>={sedan:[-1.34,1.35],hatchback:[-1.16,1.18],coupe:[-1.33,1.34],pickup:[-1.55,1.50],wagon:[-1.43,1.42],suv:[-1.47,1.48],minivan:[-1.56,1.50],minibus:[-1.80,1.85],ambulance:[-1.67,1.73],boxtruck:[-1.78,2.10],flatbed:[-2.02,2.12]}
export const roadWheelAxles=(kind:RoadVehicleKind)=>nativeAxles[kind]
export const roadWheelSize=(kind:RoadVehicleKind):'S'|'M'|'L'=>kind==='hatchback'?'S':['sedan','coupe','wagon','minivan'].includes(kind)?'M':'L'

/** Actual originally authored cabin window bands, shared by native art and
 * physical service reach. Rows are actual seated positions; other fixed
 * decorative cargo/rear panes are not claimed as opening service parts. */
export const roadCivilWindows:Record<Exclude<RoadVehicleKind,'sedan'>,[number,number,number,number][]>= {
 hatchback:[[-1.53,-1.37,-.42,-.45],[-.37,-.38,.47,.94]],coupe:[[-1.17,-.62,-.43,-.45],[-.39,-.40,.19,.74]],pickup:[[-.38,-.27,.78,1.40]],wagon:[[-1.92,-1.80,-1.29,-1.29],[-1.23,-1.22,-.39,-.40],[-.32,-.33,.55,1.13]],suv:[[-1.97,-1.88,-1.32,-1.32],[-1.25,-1.24,-.39,-.39],[-.32,-.33,.71,1.27]],minivan:[[-2.09,-2.00,-1.28,-1.28],[-1.20,-1.19,-.17,-.18],[-.11,-.11,.96,1.69]],minibus:[[-2.54,-2.49,-1.63,-1.65],[-1.56,-1.56,-.56,-.57],[-.49,-.49,.45,.44],[.52,.52,1.44,2.15]],ambulance:[[.08,.14,1.32,2.10]],boxtruck:[[.83,.90,1.80,2.60]],flatbed:[[.94,1.01,1.94,2.72]]
}
const actualRowPanes:Partial<Record<RoadVehicleKind,readonly number[]>>={wagon:[2,1],suv:[2,1],minivan:[2,1,0],minibus:[3,2,1,0]}
export function roadWindowPaneIndex(kind:RoadVehicleKind,row:number){
 if(kind==='sedan')return row===0?1:row===1?0:undefined
 const bands=roadCivilWindows[kind],mapping=actualRowPanes[kind]??(roadPrototype(kind).seats.some(s=>s.row>0)?[bands.length-1,0]:[bands.length-1]);return mapping[row]
}
export function roadWindowCenterX(kind:RoadVehicleKind,row:number){
 const index=roadWindowPaneIndex(kind,row);if(index===undefined)return
 if(kind==='sedan')return row===0?(.07*-1+1.15)/2:(-1.23-.14)/2
 const b=roadCivilWindows[kind][index];return (b[0]+b[3])/2
}
