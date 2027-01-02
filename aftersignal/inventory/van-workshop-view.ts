import {vanClassSpec} from '../worldgen/road-prototypes.ts'
import {hubPart,rimPart} from '../worldgen/wheel-hardware.ts'
import {removedWheel,liftedWheel,rimCondition,isSpare} from '../worldgen/wheel-hardware-state.ts'
import {tyrePressure,tyrePressureBand} from '../worldgen/tyre-pressure-state.ts'
import {vanShock,vanPayload} from '../worldgen/vehicle-suspension.ts'
import {vanMuffler,vanExhaustFactor,engineHearingBase} from '../worldgen/vehicle-exhaust.ts'
import {fuelLineCondition,fuelLineLeakRate} from '../worldgen/fuel-line.ts'
import {vanFuelLineToken} from './fuel-line-service.ts'
import {airDef,airHealthy,airLabels} from '../worldgen/engine-air-spec.ts'
import {vanAirToken} from './van-air-service.ts'
import {feedDef,feedMin,feedHealthy,feedLabel} from '../worldgen/engine-feed.ts'
import {vanFeedToken} from './van-feed-service.ts'
import {vanHoodOpen} from './van-hood.ts'
import {vanHeadlightRead} from '../worldgen/van-headlights.ts'
import {roadLampSides,roadHeadlightLabel,roadHeadlightLit,type RoadHeadlightRead} from '../worldgen/road-headlights.ts'
import type {World} from '../sim.ts'
import {vanLocked} from './van-lock.ts'
import {visible} from '../sim.ts'
import {nearVanHood} from '../worldgen/van-resources.ts'
import {coolingTemperature,vanHeatLocked,radiatorLeakRate} from '../worldgen/van-cooling.ts'
import {inAnyVehicle} from '../worldgen/van-seats.ts'
import {vanWindowRead,vanWindowLabel,vanWindowSides} from '../worldgen/van-windows.ts'
import {frontBody,bodySpeedFactor} from '../worldgen/van-body.ts'
import {brakeCondition,brakeFactor} from '../worldgen/van-brakes.ts'
import {engineHealth,oilFilter,oilPressure,oilLeakRate,oilFailure} from '../worldgen/van-oil.ts'
import {batteryFailure,beltCondition,batteryCapacity} from '../worldgen/van-electrical.ts'
import {wheelSlots,wheelAt,wheelLabel,wheelDef} from '../worldgen/van-wheels.ts'
import {definition,catalog} from './catalog.ts'
export type WorkshopRow={key:string,label:string,kind:'part'|'wheel'|'fluid'|'engine'|'body'|'window'|'lamp'|'fuel-line'|'muffler'|'shock'|'brake'|'hardware',lit?:boolean,definitionId?:string,option?:string,repairCap?:number,open?:boolean,canBoost?:boolean,value?:number,maximum?:number,charge?:string,payloadPct?:number,pressureBand?:string,punctured?:boolean,symptom?:string}
export type VanWorkshopView={headlights?:RoadHeadlightRead,rows:WorkshopRow[],temperature:number,blocked:boolean}
/** Inventory view contains only the current local hood readout, not a remote
 * installed root. Physical parts remain inaccessible to arbitrary transfers. */
export function canOpenVanWorkshop(w:World,id:string){
 const p=w.players[id]
 return !!(w.geo&&p?.online&&p.hp>0&&!p.vital.down&&!p.vital.deceased&&!inAnyVehicle(w,id)&&!vanLocked(w)&&nearVanHood(w,p)&&visible(w,p,w.sites[1],false))
}
const clamp=(v:number)=>Math.max(0,Math.min(100,Math.floor(v)))
export function vehicleWorkshopView(w:World,id:string):VanWorkshopView|undefined{
 const s=w.store;if(!s||!canOpenVanWorkshop(w,id))return
 const v=s.van,rows:WorkshopRow[]=[]
 const real=(key:string)=>{const item=s.items[s.equipment[key]];return item?.definitionId===key&&item.parent==='van/installed'?item:undefined}
 const known=['auto_01','auto_04','auto_05','auto_03','auto_08','auto_02','auto_09','auto_06','auto_07','auto_10']
 const other=Object.keys(s.equipment).filter(key=>/^auto_\d\d$/.test(key)&&catalog.has(key)&&key!=='auto_11'&&key!=='auto_18'&&!known.includes(key)&&(!v.headlights||key!=='auto_19')&&!!real(key)).sort()
 for(const key of [...known,...other]){
  const item=real(key),row:WorkshopRow={key,label:definition(key).name,kind:'part'}
  if(item)row.value=clamp(item.durability)
  else row.symptom='Состояние не зафиксировано'
  if(key==='auto_01'&&item){row.canBoost=item.durability>=10&&item.charge<batteryCapacity(item)-.01;row.charge=item.charge<15?'низкий (<15%)':item.charge<40?'15–39%':item.charge<75?'40–74%':'75–100%';if(batteryFailure(w)==='broken')row.symptom='АКБ разрушена';else if(item.charge<15)row.symptom='Нужен заряд';else if(item.durability<65)row.symptom='Предел заряда '+Math.floor(batteryCapacity(item))+'%'}
  if((key==='auto_02'||key==='auto_09')&&item){const slot=key===feedDef.plugs?'plugs':'pump';row.label=feedLabel[slot];if(vanHoodOpen(w))row.option=vanFeedToken(w,slot);row.symptom=item.durability<feedMin?(slot==='plugs'?'Нет зажигания':'Нет подачи топлива'):item.durability<feedHealthy?'Тяга ограничена':undefined}
  if((key==='auto_06'||key==='auto_07')&&item){const slot=key===airDef.fan?'fan':'airFilter';row.label=airLabels[slot];if(vanHoodOpen(w))row.option=vanAirToken(w,slot);if(item.durability<airHealthy)row.symptom=slot==='fan'?'Нагрев на малой скорости':'Тяга меньше · расход выше'}
  if(key==='auto_04'&&item&&item.durability<15)row.symptom='Не запускает двигатель'
  if(key==='auto_05'&&item&&radiatorLeakRate(w)>0)row.symptom='Течь под капотом'
  if(key==='auto_03'&&item&&beltCondition(w)<15)row.symptom='Нет зарядки АКБ при работе мотора'
  if(key==='auto_08'&&item&&oilLeakRate(w)>0)row.symptom='Течь масла · нарушена смазка'
  if(key==='auto_10'&&item){row.kind='muffler';row.label='Глушитель M';const factor=vanExhaustFactor(w);row.symptom=factor>1?'Шум ×'+factor.toFixed(1)+' · '+(engineHearingBase*factor).toFixed(1)+' м':undefined}
  rows.push(row)
 }
 const wheels:WorkshopRow[]=wheelSlots.map(slot=>{
  const part=wheelAt(s,slot),value=part?Math.ceil(part.durability):undefined
  return {key:'wheel-'+slot,label:wheelLabel[slot]+' · '+(isSpare(part)?'Запаска M':v.tyre),kind:'wheel',definitionId:wheelDef(s),pressureBand:part?(part.durability<=0?'Разрушена':tyrePressureBand(tyrePressure(part))):removedWheel(s,'van')===slot?'Колесо снято':undefined,punctured:!!part?.tyrePunctured,value,
   symptom:value===undefined?removedWheel(s,'van')===slot?'Снято · домкрат':'Неизвестно':liftedWheel(s,'van')===slot?'На домкрате':value===0?'Разрушено':value<35?'Снижает скорость':undefined}
 })
 if(v.hardware)for(const slot of wheelSlots){const hub=hubPart(s,'van',slot),rim=rimPart(s,'van',slot,v.tyre),label=wheelLabel[slot].toLocaleLowerCase('ru');rows.push({key:'hub-'+slot,label:'Ступица · '+label,kind:'hardware',value:hub?Math.floor(hub.durability):undefined,symptom:hub&&hub.durability<35?'Ограничение скорости':undefined},{key:'rim-'+slot,label:(isSpare(rim)?'Диск запаски · ':'Диск · ')+label,kind:'hardware',value:rim?Math.floor(rimCondition(rim)!):undefined,symptom:!rim?'Снят · домкрат':rimCondition(rim)!<35?'Деформация · ограничение скорости':undefined})}
 if(v.shocks)for(const slot of wheelSlots){const p=vanShock(s,slot);if(p)rows.push({key:'shock-'+slot,label:'Амортизатор · '+wheelLabel[slot].toLocaleLowerCase('ru'),kind:'shock',value:Math.floor(p.durability),symptom:p.durability<65?'Неустойчива на неровностях':undefined})}
 const brakes:WorkshopRow[]=(['front','rear'] as const).map(axle=>{const n=brakeCondition(s,axle);return {key:'brake-'+axle,label:axle==='front'?'Передние тормоза':'Задние тормоза',kind:'brake',value:n===undefined?undefined:clamp(n),symptom:n!==undefined&&n<65?'Удлинён тормозной путь · общее усилие '+Math.round(brakeFactor(w)*100)+'%':undefined}})
 rows.splice(known.length-1,0,{key:'engine',label:'Двигатель',kind:'engine',value:Math.floor(engineHealth(w)),symptom:oilFailure(w)==='engine'?'Не запускается':engineHealth(w)<65?'Ограничивает скорость':undefined},...wheels,...vanWindowSides.map(side=>{const row=vanWindowRead(w,side);return {key:'glass-'+side,label:vanWindowLabel[side],kind:'window' as const,open:row.open,value:row.condition,symptom:row.condition===0?'Разбито':row.open?'Открыто · ветер':row.condition<65?'Трещины':undefined}}),{key:'front-body',label:'Передняя часть кузова',kind:'body',value:Math.floor(frontBody(w)),symptom:bodySpeedFactor(w)<1?'Ограничение скорости '+Math.round(bodySpeedFactor(w)*100)+'%':undefined},...brakes)
 rows.push({key:'fuel-line',label:'Топливная линия',kind:'fuel-line',value:fuelLineCondition(v.fuelLine),option:vanHoodOpen(w)?vanFuelLineToken(w):undefined,symptom:fuelLineLeakRate(v.fuelLine)?'Течь · '+fuelLineLeakRate(v.fuelLine)+' мл/с даже на стоянке':undefined},
  {key:'garage_08',label:'Бензин',kind:'fluid',value:v.fuel,maximum:vanClassSpec(w).tank,payloadPct:Math.round(vanPayload(w)*100)},
  {key:'garage_10',label:'Моторное масло',kind:'fluid',value:v.oil,maximum:4500,symptom:oilPressure(w)<.6?'Низкое давление масла':oilLeakRate(w)>0?'Течь масла':undefined},
  {key:'garage_11',label:'Охлаждающая жидкость',kind:'fluid',value:v.coolant,maximum:6000})
 const headlights=v.headlights?vanHeadlightRead(w):undefined
 if(headlights)for(const side of roadLampSides){const lit=roadHeadlightLit(headlights,side);rows.push({key:'lamp-'+side,label:roadHeadlightLabel(side),kind:'lamp',value:headlights[side],lit,symptom:headlights[side]<15?'Лампа разрушена':headlights.on&&!lit?'Нет питания':headlights[side]<65?'Ослабленный свет':undefined})}
 return {headlights,rows,temperature:Math.round(coolingTemperature(w)),blocked:vanHeatLocked(w)}
}
