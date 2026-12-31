/** Native civilian vehicle prototypes. Metres, litres in ml, 20Hz shared
 * swept dynamics. +X nose, +Y driver's side. No manufactured map geometry. */
export const sedanBounds={halfLength:2.20,halfWidth:.92,height:1.46} as const
export const sedanPhysics={halfLength:sedanBounds.halfLength,halfWidth:sedanBounds.halfWidth,maxReverse:4.7,accel:8.6,brake:21,idleBrake:24,minTurnRadius:2.5,maxYawRate:2.1,sweep:.12} as const
export const sedanTank=45000,sedanMaxSpeed=12
export type SeatPrototype={doorX:number,side:-1|1}
type Bounds={halfLength:number,halfWidth:number,height:number}
type Physics={ [K in keyof typeof sedanPhysics]:number }
export type RoadPrototype={label:string,bounds:Bounds,physics:Physics,tank:number,speed:number,idleMl:number,travelMl:number,impact:number,seats:readonly SeatPrototype[],cargoLitres:number,minRoadWidth:number}
const front=(x:number):SeatPrototype[]=>[{doorX:x,side:1},{doorX:x,side:-1}]
const row=(x:number):SeatPrototype[]=>front(x)
function prototype(label:string,bounds:Bounds,params:Omit<RoadPrototype,'label'|'bounds'|'physics'>&{physics:Omit<Physics,'halfLength'|'halfWidth'|'sweep'>}):RoadPrototype{
 const {physics,...rest}=params
 return {label,bounds,...rest,physics:{...physics,halfLength:bounds.halfLength,halfWidth:bounds.halfWidth,sweep:.12}}
}
export const roadPrototypes={
 sedan:{label:'Седан',bounds:sedanBounds,physics:sedanPhysics,tank:sedanTank,speed:sedanMaxSpeed,idleMl:.20,travelMl:.65,impact:.24,seats:front(.38),cargoLitres:430,minRoadWidth:5},
 hatchback:prototype('Хэтчбек',{halfLength:1.93,halfWidth:.85,height:1.59},{tank:38000,speed:11.2,idleMl:.16,travelMl:.49,impact:.27,seats:[...front(.40),...row(-.70)],cargoLitres:300,minRoadWidth:4.8,physics:{maxReverse:4.4,accel:9.1,brake:22,idleBrake:25,minTurnRadius:2.25,maxYawRate:2.3}}),
 coupe:prototype('Купе',{halfLength:2.22,halfWidth:.91,height:1.30},{tank:48000,speed:14.4,idleMl:.22,travelMl:.76,impact:.26,seats:front(.12),cargoLitres:250,minRoadWidth:5,physics:{maxReverse:5.0,accel:11.0,brake:23,idleBrake:24,minTurnRadius:2.45,maxYawRate:2.35}}),
 pickup:prototype('Пикап',{halfLength:2.57,halfWidth:1.01,height:1.88},{tank:65000,speed:10.3,idleMl:.27,travelMl:.93,impact:.19,seats:front(.62),cargoLitres:960,minRoadWidth:5.4,physics:{maxReverse:4.3,accel:7.0,brake:18,idleBrake:21,minTurnRadius:3.0,maxYawRate:1.9}})
} satisfies Record<string,RoadPrototype>
export type RoadVehicleKind=keyof typeof roadPrototypes
export const roadKinds=Object.keys(roadPrototypes) as RoadVehicleKind[]
export const validRoadKind=(v:unknown):v is RoadVehicleKind=>typeof v==='string'&&Object.hasOwn(roadPrototypes,v)
export const roadPrototype=(kind:RoadVehicleKind):RoadPrototype=>roadPrototypes[kind]
