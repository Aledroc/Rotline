import type {World} from '../sim.ts'
import type {RoomJob} from '../interiors/model.ts'
import type {Thing,Ledger} from './model.ts'
import {owned,notify,wear} from './actors.ts'
import {line} from './ledger.ts'
import {nearRoadVehicle} from '../worldgen/road-control.ts'
import {roadVehicleLabel,type RoadVehicle} from '../worldgen/road-vehicle-state.ts'
import {roadElectricalReach} from './road-electrical-service.ts'
import {roadElectricalPart,roadIntakeDeficit} from '../worldgen/road-electrical.ts'
import {roadRadiator,roadFan,roadCoolantCapacity,roadRadiatorLeakRate} from '../worldgen/road-cooling.ts'
import {roadOilCapacity,roadOilFilter,roadOilPressure,roadOilLeakRate} from '../worldgen/road-oil.ts'
import {feedMin,feedHealthy} from '../worldgen/engine-feed-spec.ts'
import {airHealthy} from '../worldgen/engine-air-spec.ts'
import {fuelLineCondition,fuelLineLeakRate} from '../worldgen/fuel-line.ts'
import {vehicleDiagnosticBand} from './van-workshop.ts'
/** Existing RoomUse and private notes, actual reached installed vehicle.
 * No global progress scan, charge debit or phantom measuring instrument. */
export const roadDiagnosticGroups=['start','cooling','oil','body'] as const
export type RoadDiagnosticGroup=typeof roadDiagnosticGroups[number]
export const roadDiagnosticTitle:Record<RoadDiagnosticGroup,string>={start:'Пуск и подача',cooling:'Охлаждение',oil:'Смазка',body:'Кузов'}
export const roadDiagnosticInspect=(g:RoadDiagnosticGroup)=>'road-diagnose-'+g
export const roadDiagnosticMeasure='road-diagnose-measure'
export const roadDiagnosticOp=(op:string)=>op===roadDiagnosticMeasure||roadDiagnosticGroups.some(g=>roadDiagnosticInspect(g)===op)
export function roadDiagnosticGroup(op:string):RoadDiagnosticGroup|undefined{return op===roadDiagnosticMeasure?'start':roadDiagnosticGroups.find(g=>roadDiagnosticInspect(g)===op)}
export function roadDiagnosticSubject(v:RoadVehicle,g:RoadDiagnosticGroup){return 'workshop/road-diagnostic/'+v.id+'/'+v.revision+'/'+g}
export function roadDiagnosticTarget(w:World,id:string){const v=nearRoadVehicle(w,id);return v?.serviceOpen&&roadElectricalReach(w,id,v)?v:undefined}
const format=(v:number)=>Math.floor(Math.max(0,Math.min(100,v)))+'%'
const band=(v:number)=>vehicleDiagnosticBand(v)
const reading=(v:Thing|undefined,precise=false)=>v?(precise?format(v.durability):band(v.durability)):'нет детали'
const percent=(n:number,cap:number)=>Math.max(0,Math.min(100,100*n/Math.max(1,cap)))
/** The meter checks the actual electrical/start/feed chain. Other
 * mechanical/chemical groups have visual ranges, not multimeter fantasy. */
function startReport(w:World,v:RoadVehicle,precise:boolean){
 const s=w.store!,battery=roadElectricalPart(s,v,'battery'),starter=roadElectricalPart(s,v,'starter'),beltPart=roadElectricalPart(s,v,'belt'),plugs=roadElectricalPart(s,v,'plugs'),pump=roadElectricalPart(s,v,'pump'),filter=roadElectricalPart(s,v,'airFilter'),fmt=precise?format:band
 const lineValue=fuelLineCondition(v.fuelLine),oil=s.roadOil?.[v.id],labels=[
 'АКБ: заряд '+(battery?fmt(battery.charge):'нет')+' · ресурс '+reading(battery,precise),
 'Стартер: ресурс '+reading(starter,precise),'Привод зарядки '+reading(beltPart,precise),'Свечи '+reading(plugs,precise),'Насос '+reading(pump,precise),
 'Воздушный фильтр (осмотр) '+reading(filter),'Топливная линия (осмотр) '+band(lineValue),'Двигатель (осмотр) '+(oil?band(oil.engine):'неизвестно')]
 const symptoms=[!battery||battery.durability<10?'АКБ разрушена или отсутствует':battery.charge<15?'АКБ разряжена':undefined,!starter||starter.durability<15?'Стартер не проворачивает мотор':undefined,!beltPart||beltPart.durability<15?'Привод зарядки не передаёт заряд':undefined,!plugs||plugs.durability<feedMin?'Нет зажигания · свечи':plugs.durability<feedHealthy?'Зажигание нестабильно · свечи':undefined,!pump||pump.durability<feedMin?'Нет подачи топлива · насос':pump.durability<feedHealthy?'Слабая подача топлива · насос':undefined,roadIntakeDeficit(w,v)>0?'Загрязнён воздушный фильтр · расход выше':undefined,fuelLineLeakRate(v.fuelLine)>0?'Течь топлива · в том числе на стоянке':undefined,!v.fuelMl?'Бак пуст':undefined,!v.condition?'Кузов разрушен':undefined,oil&&oil.engine<10?'Мотор остановлен · ресурс критический':undefined].filter(Boolean)
 // Keep simple inspection qualitative; exact electrical causes and multiple
 // simultaneous faults are only diagnosed with a real instrument.
 const hint=precise?(symptoms.length?'Причины: '+symptoms.join('; ')+'.':'Пусковые узлы исправны.'):(symptoms.length?'Есть признаки неисправности. Для уточнения пусковой цепи нужен мультиметр.':'Явных признаков неисправности нет.')
 return labels.join(' · ')+'. '+hint
}
function visualReport(w:World,v:RoadVehicle,g:Exclude<RoadDiagnosticGroup,'start'>){
 const s=w.store!,cool=s.roadCooling?.[v.id],oil=s.roadOil?.[v.id]
 if(g==='cooling'){const rad=roadRadiator(s,v),fan=roadFan(s,v);return 'Радиатор '+reading(rad)+' · Вентилятор '+reading(fan)+' · Запас ОЖ '+(cool?band(percent(cool.coolant,roadCoolantCapacity(v.kind))):'неизвестно')+' · Температура '+(cool&&cool.temp>=95?'горячий мотор':'не перегрет')+'. '+(roadRadiatorLeakRate(s,v)>0?'Следы течи. ':'')+(fan&&fan.durability<airHealthy?'Слабое охлаждение при малой скорости.':'')}
 if(g==='oil'){const f=roadOilFilter(s,v);return 'Двигатель '+(oil?band(oil.engine):'неизвестно')+' · Фильтр '+reading(f)+' · Масло '+(oil?band(percent(oil.oil,roadOilCapacity(v.kind))):'неизвестно')+' · Давление '+band(100*roadOilPressure(w,v))+'. '+(roadOilLeakRate(s,v)>0?'Следы утечки. ':'')+(roadOilPressure(w,v)<.6?'Недостаточная смазка.':'')}
 return 'Кузов '+band(v.condition)+' · Передняя часть: радиатор '+reading(roadRadiator(s,v))+'. '+(v.condition<95?'Есть повреждения кузова; не путайте с ресурсом мотора.':'Явных повреждений нет.')
}
function meterOwn(s:Ledger,id:string,v:Thing,hands:number){
 if(v.definitionId!=='tools_16'||v.durability<=0||v.bound||v.keyOwner||v.sealed)return false
 const chain=line(s,v),root=chain.at(-1)!
 return 'kind'in root&&root.owner===id&&!root.unavailable&&!['loaded','installed','overflow'].includes(root.kind)&&!chain.some(n=>'definitionId'in n&&n.sealed)&&(hands<2||root.kind==='hands')
}
export function roadDiagnosticMeter(w:World,id:string){const s=w.store,p=w.players[id];return s&&p?owned(s,id,'tools_16').filter(v=>meterOwn(s,id,v,p.carry.hands)).sort((a,b)=>a.id.localeCompare(b.id,'en'))[0]:undefined}
type Reservation={vehicle:string,revision:number,group:RoadDiagnosticGroup,precise:boolean,meter?:{id:string,rev:number}}
const diagnostics=new WeakMap<RoomJob,Reservation>()
export function reserveRoadDiagnostic(w:World,id:string,op:string,subject:string):Reservation|string|undefined{
 if(!roadDiagnosticOp(op))return
 const v=roadDiagnosticTarget(w,id),group=roadDiagnosticGroup(op),precise=op===roadDiagnosticMeasure;if(!v||!group||subject!==roadDiagnosticSubject(v,group))return 'Подойдите к открытому сервисному доступу этой машины'
 if(!precise)return {vehicle:v.id,revision:v.revision,group,precise}
 const meter=roadDiagnosticMeter(w,id);if(!meter)return 'Нужен собственный исправный мультиметр и свободная рука'
 return {vehicle:v.id,revision:v.revision,group,precise,meter:{id:meter.id,rev:meter.rev}}
}
export function bindRoadDiagnostic(job:RoomJob,reservation:Reservation){diagnostics.set(job,reservation)}
const prefix=(v:RoadVehicle,g:RoadDiagnosticGroup,precise:boolean)=>(precise?'Замер ':'Осмотр ')+roadVehicleLabel(v)+' · '+roadDiagnosticTitle[g]+': '
/** Note remains a private bounded observation from the time of inspection,
 * never an always-on live remote sensor. Reuse existing saved journal. */
export function roadDiagnosticObservation(notes:readonly string[]|undefined,v:RoadVehicle,g:RoadDiagnosticGroup){const a=prefix(v,g,false),b=prefix(v,g,true);return notes?.findLast(n=>n.startsWith(a)||n.startsWith(b))}
export function finishRoadDiagnostic(w:World,id:string,job:RoomJob){
 const r=diagnostics.get(job),v=roadDiagnosticTarget(w,id),p=w.players[id],s=w.store
 if(!r||!v||!p||!s||r.vehicle!==v.id||r.revision!==v.revision||job.subject!==roadDiagnosticSubject(v,r.group))return 'Сервисный доступ изменился · осмотр отменён'
 if(r.precise){const tool=r.meter&&s.items[r.meter.id];if(!tool||tool.rev!==r.meter!.rev||!meterOwn(s,id,tool,p.carry.hands))return 'Мультиметр изменился или недоступен · замер отменён';wear(s,tool,.25)}
 const text=r.group==='start'?startReport(w,v,r.precise):visualReport(w,v,r.group),head=prefix(v,r.group,r.precise)
 p.notes=[...(p.notes??[]).filter(n=>!n.startsWith(head)),head+text].slice(-30)
 notify(w,id,(r.precise?'Замер завершён':'Осмотр завершён')+' · '+roadVehicleLabel(v)+' · результат в механике и заметках',8);return ''
}
