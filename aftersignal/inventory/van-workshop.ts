import {fuelLineCondition,fuelLineLeakRate} from '../worldgen/fuel-line.ts'
import {vanFeedPart} from '../worldgen/engine-feed.ts'
import {vanAirPart} from '../worldgen/engine-air.ts'
import {airHealthy} from '../worldgen/engine-air-spec.ts'
import type {World} from '../sim.ts'
import type {Thing} from './model.ts'
import {owned,wear,notify} from './actors.ts'
import {frontBody,bodySpeedFactor} from '../worldgen/van-body.ts'
import {brakeCondition,brakeFactor} from '../worldgen/van-brakes.ts'
import {engineHealth,oilFilter,oilLeakRate,oilPressure} from '../worldgen/van-oil.ts'
import {batteryFailure,beltCondition} from '../worldgen/van-electrical.ts'
import {coolingTemperature,radiatorLeakRate} from '../worldgen/van-cooling.ts'

export const vehicleDiagnosticBand=(value:number)=>value<15?'критический (<15%)':value<40?'низкий (15–39%)':value<75?'средний (40–74%)':'в норме (75–100%)'
const band=vehicleDiagnosticBand
/** Store observations, never a live remote view of parts. The existing
 * journal is private, bounded and saved; no per-tick scans or new packets. */
export function inspectVanStartingGear(w:World,id:string,precise:boolean,used?:Thing){
 const s=w.store,p=w.players[id];if(!s||!p)return 'Узлы недоступны'
 const battery=s.items[s.equipment.auto_01],starter=s.items[s.equipment.auto_04]
 if(precise){
  const meter=used??owned(s,id,'tools_16').find(v=>v.durability>0)
  if(!meter||meter.durability<=0){const error='Нужен исправный мультиметр';notify(w,id,error);return error}
  wear(s,meter,.25)
 }
 const fmt=(v:number)=>precise?Math.floor(Math.max(0,Math.min(100,v)))+'%':band(v)
 const plugs=vanFeedPart(s,'plugs'),pump=vanFeedPart(s,'pump'),filter=vanAirPart(s,'airFilter'),summary='АКБ: заряд '+(battery?fmt(battery.charge):'нет')+' · Стартер: ресурс '+(starter?fmt(starter.durability):'нет')+' · Свечи '+(plugs?fmt(plugs.durability):'нет')+' · Насос '+(pump?fmt(pump.durability):'нет')+' · Воздушный фильтр '+(filter?fmt(filter.durability):'нет')+' · Топливная линия '+fmt(fuelLineCondition(s.van.fuelLine))
 const problems=[!starter||starter.durability<15?'Стартер требует замены.':'',batteryFailure(w)==='broken'?'Замените разрушенную АКБ.':batteryFailure(w)?'Зарядите или замените АКБ.':'',beltCondition(w)<15?'Ремень изношен · зарядки не будет.':'',!plugs||plugs.durability<15?'Нет зажигания · свечи.':plugs.durability<65?'Свечи изношены.':'',!pump||pump.durability<15?'Нет подачи топлива · насос.':pump.durability<65?'Насос изношен.':'',filter&&filter.durability<airHealthy?'Воздушный фильтр загрязнён · расход выше.':'',fuelLineLeakRate(s.van.fuelLine)?'Течь топлива сохраняется на стоянке.':''].filter(Boolean),symptom=problems.join(' ')||'Пусковые узлы исправны.'
 notify(w,id,summary+'. '+symptom,9)
 const prefix=precise?'Замер фургона: ':'Осмотр фургона: '
 p.notes=[...(p.notes??[]).filter(x=>!x.startsWith(prefix)),prefix+summary+'. '+symptom].slice(-30)
 return ''
}

export function inspectVanCooling(w:World,id:string){
 const s=w.store,p=w.players[id];if(!s||!p)return
 const rad=s.items[s.equipment.auto_05]
 const fan=vanAirPart(s,'fan'),summary='Радиатор '+(rad&&rad.durability>=35?'исправен':'изношен')+' · Вентилятор '+(fan?Math.floor(fan.durability)+'%':'нет')+' · ОЖ '+(s.van.coolant/1000).toFixed(2)+' л.'
 const hint=radiatorLeakRate(w)>0?'Требуется замена радиатора.':s.van.coolant<500?'Долейте охлаждающую жидкость.':'Течь не обнаружена.'
 const thermal=(coolingTemperature(w)>=94?' Мотор горячий.':'')+(fan&&fan.durability<airHealthy?' Слабый вентилятор · нагрев на малой скорости.':'')
 notify(w,id,summary+' '+hint+thermal,12)
 const prefix='Осмотр охлаждения: ';p.notes=[...(p.notes??[]).filter(x=>!x.startsWith(prefix)),prefix+summary+' '+hint+thermal].slice(-30)
}

export function inspectVanOil(w:World,id:string){
 const s=w.store,p=w.players[id];if(!s||!p)return
 const filter=oilFilter(w)
 const summary='Масло '+s.van.oil+' мл · мотор '+Math.floor(engineHealth(w))+'% · фильтр '+(filter?Math.floor(filter.durability)+'%':'нет')+'.'
 const hint=oilLeakRate(w)>0?' Течь.':oilPressure(w)<.6?' Давление низкое.':' Смазка в норме.'
 notify(w,id,summary+hint,9)
 const prefix='Осмотр смазки: ';p.notes=[...(p.notes??[]).filter(x=>!x.startsWith(prefix)),prefix+summary+hint].slice(-30)
}

export function inspectVanBrakes(w:World,id:string){
 const s=w.store,p=w.players[id];if(!s||!p)return
 const front=brakeCondition(s,'front'),rear=brakeCondition(s,'rear')
 const summary='Передние '+(front===undefined?'неизвестно':Math.floor(front)+'%')+' · задние '+(rear===undefined?'неизвестно':Math.floor(rear)+'%')+' · усилие '+Math.round(brakeFactor(w)*100)+'%.'
 const hint=brakeFactor(w)<1?' Увеличен тормозной путь.':' Тормоза в норме.'
 notify(w,id,summary+hint,9)
 const prefix='Осмотр тормозов: ';p.notes=[...(p.notes??[]).filter(x=>!x.startsWith(prefix)),prefix+summary+hint].slice(-30)
}

export function inspectVanBody(w:World,id:string){
 const s=w.store,p=w.players[id];if(!s||!p)return
 const rad=s.items[s.equipment.auto_05]
 const summary='Передняя часть '+Math.floor(frontBody(w))+'% · предел скорости '+Math.round(bodySpeedFactor(w)*100)+'% · радиатор '+(rad?Math.floor(rad.durability)+'%':'неизвестно')+'.'
 notify(w,id,summary,9)
 const prefix='Осмотр кузова: ';p.notes=[...(p.notes??[]).filter(x=>!x.startsWith(prefix)),prefix+summary].slice(-30)
}
