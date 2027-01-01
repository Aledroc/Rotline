import {hubPart,rimPart} from '../worldgen/wheel-hardware.ts'
import {wheelHardware,removedWheel,rimCondition,isSpare} from '../worldgen/wheel-hardware-state.ts'
import {tyrePressure,tyrePressureBand} from '../worldgen/tyre-pressure-state.ts'
import {roadShock,roadPayload} from '../worldgen/vehicle-suspension.ts'
import {roadMuffler,roadExhaustFactor,mufflerLabel,engineHearingBase} from '../worldgen/vehicle-exhaust.ts'
import {roadHeadlightRead} from '../worldgen/road-headlights.ts'
import {roadRearGlassRead,roadRearGlassLabel,roadRearGlassSlots,type RoadRearGlassSlot} from '../worldgen/road-rear-glass.ts'
import {roadFrontGlassRead,roadFrontGlassLabel} from '../worldgen/road-front-glass.ts'
import {roadWindowSlots,roadWindowRead,roadWindowLabel,type RoadWindowSlot} from '../worldgen/road-windows.ts'
import type {World} from '../sim.ts'
import type {RoadVehicle} from '../worldgen/road-vehicle-state.ts'
import {roadWheelPart} from '../worldgen/road-wheels.ts'
import {roadBrakeCondition} from '../worldgen/road-brakes.ts'
import {roadWheelSize} from '../worldgen/road-prototypes.ts'
import {wheelSlots,type WheelSlot} from '../worldgen/van-wheels.ts'
/** Read actual protected mounted wheels and brake kit only as part of the
 * existing private opened service view. No IDs, no remote access or tokens
 * that could allow a wheel repair through the bonnet. */
export type RoadWorkshopRead={revision:number,wheels:Record<WheelSlot,number>,pressure:Record<WheelSlot,{band:string,punctured:boolean}>,hardware?:Record<WheelSlot,{hub:number,rim?:number,lifted:boolean,missing:boolean,spare?:true}>,size:'S'|'M'|'L',brakes:number,rearBrakes:number,shocks?:Record<WheelSlot,number>,payloadPct?:number,muffler?:{label:string,condition:number,factor:number,radius:number},frontGlass?:{label:string,condition:number,missing?:true},headlights?:{left:number,right:number,on:boolean,lit:number},rearGlass?:{slot:RoadRearGlassSlot,label:string,condition:number,missing?:true}[],glass:{slot:RoadWindowSlot,label:string,condition:number,open:boolean}[]}
export function readRoadWorkshop(w:World,v:RoadVehicle):RoadWorkshopRead|undefined{
 const s=w.store;if(!s)return
 const parts=wheelSlots.map(slot=>roadWheelPart(s,v,slot)),brake=roadBrakeCondition(s,v,'front'),rearBrake=roadBrakeCondition(s,v,'rear');if(parts.some((x,i)=>!x&&removedWheel(s,v.id)!==wheelSlots[i])||brake===undefined||rearBrake===undefined)return
 const wheels=Object.fromEntries(wheelSlots.map((k,i)=>[k,Math.floor(parts[i]?.durability??0)])) as Record<WheelSlot,number>
 const exhaust=roadMuffler(s,v),factor=roadExhaustFactor(w,v),shocks=s.roadShocks?.[v.id],payloadPct=Math.round(roadPayload(w,v)*100)
 const pressure=Object.fromEntries(wheelSlots.map((k,i)=>[k,{band:!parts[i]?'Колесо снято':parts[i]!.durability<=0?'Разрушена':tyrePressureBand(tyrePressure(parts[i]!)),punctured:!!parts[i]?.tyrePunctured}])) as Record<WheelSlot,{band:string,punctured:boolean}>
 const h=wheelHardware(s,v.id),size=roadWheelSize(v.kind),hardware=h?Object.fromEntries(wheelSlots.map(k=>[k,{hub:Math.floor(hubPart(s,v.id,k)?.durability??0),...(rimPart(s,v.id,k,size)?{rim:Math.floor(rimCondition(rimPart(s,v.id,k,size))!)}:{}),lifted:h.removed?.slot===k,missing:removedWheel(s,v.id)===k,...(isSpare(roadWheelPart(s,v,k))?{spare:true as const}:{})}])) as Record<WheelSlot,{hub:number,rim?:number,lifted:boolean,missing:boolean,spare?:true}>:undefined
 return {revision:v.revision,wheels,pressure,hardware,size:roadWheelSize(v.kind),brakes:Math.floor(brake),rearBrakes:Math.floor(rearBrake),payloadPct,...(shocks?{shocks:Object.fromEntries(wheelSlots.map(k=>[k,Math.floor(roadShock(s,v,k)?.durability??0)])) as Record<WheelSlot,number>}:{}),...(exhaust?{muffler:{label:mufflerLabel(v.kind),condition:Math.floor(exhaust.durability),factor,radius:engineHearingBase*factor}}:{}),frontGlass:{label:roadFrontGlassLabel(v.kind),...roadFrontGlassRead(w,v)},headlights:roadHeadlightRead(w,v),rearGlass:roadRearGlassSlots(v.kind).map(slot=>({slot,label:roadRearGlassLabel(v.kind,slot),...roadRearGlassRead(w,v,slot)})),glass:roadWindowSlots(v.kind).map(slot=>{const r=roadWindowRead(w,v,slot);return {slot,label:roadWindowLabel(slot),condition:r.condition,open:r.open}})}
}
