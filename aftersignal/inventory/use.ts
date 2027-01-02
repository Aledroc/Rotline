import {roadCanFuelOption,serviceRoadCanFuel} from './road-can-fuel.ts'
import {baseClaimOption} from './base-claim-state.ts'
import {baseBoardAction} from './base-claim.ts'
import {cargoRepairOption,repairCargoVolume} from './cargo-damage-service.ts'
import {attachTow} from './tow-service.ts'
import {towCoupleOption} from '../worldgen/towing.ts'
import {serviceHardware,wheelHardwareOption} from './wheel-hardware-service.ts'
import {serviceTyrePressure,tyrePressureOption} from './tyre-pressure-service.ts'
import {wheelService,vanWheelOption} from './van-wheel-service.ts'
import {brakeService,vanBrakeOption} from './van-brake-service.ts'
import {shockOption,serviceShock} from './shock-service.ts'
import {mufflerOption,serviceMuffler} from './muffler-service.ts'
import {fuelLineOption,serviceFuelLine} from './fuel-line-service.ts'
import {vanAirOption,serviceVanAir} from './van-air-service.ts'
import {vanFeedOption,serviceVanFeed} from './van-feed-service.ts'
import {vanHeadlightOption,serviceVanHeadlight} from './van-headlight-service.ts'
import {roadHeadlightOption,serviceRoadHeadlight} from './road-headlight-service.ts'
import {roadRearGlassOption,serviceRoadRearGlass} from './road-rear-glass-service.ts'
import {roadFrontGlassOption,serviceRoadFrontGlass} from './road-front-glass-service.ts'
import {roadWindowOption,serviceRoadWindow} from './road-window-service.ts'
import {roadBodyOption,serviceRoadBody} from './road-body-service.ts'
import {roadOilOption,serviceRoadOil} from './road-oil-service.ts'
import {roadCoolingOption,serviceRoadCooling} from './road-cooling-service.ts'
import {roadBrakeOption,serviceRoadBrake} from './road-brake-service.ts'
import {roadWheelOption,serviceRoadWheel} from './road-wheel-service.ts'
import {roadElectricalOption,serviceRoadElectrical} from './road-electrical-service.ts'
import type {World} from '../sim.ts'
import type {Thing,Request} from './model.ts'
import {definition} from './catalog.ts'
import {carrying,limit,grant} from './actors.ts'
import {consume,move,rootOf} from './ledger.ts'
import {closeCase,freshness} from './climate.ts'
import {care,nourishment,refill} from './care.ts'
import {arm,loadWeapon,supplyCharge,unload} from './loadout.ts'
import {emptyMagazine,fillMagazine} from './magazine.ts'
import {magazineSpec} from './magazine-spec.ts'
import {exchange,market} from './market.ts'
import {serviceVanFront} from './van-body-service.ts'
import {serviceVanEngine} from './van-engine-service.ts'
import {work,garage,salvage} from './service.ts'
import {outdoors} from './field.ts'
import {used} from '../characters/work.ts'
import {actionName} from './verbs.ts'
import {inReach} from './access.ts'
import {removeShelf} from './storage.ts'
import {useSolar} from './solar-panel.ts'
import {solarAction} from './solar-panel-state.ts'
import {deployRain,redeployLargeRain,cleanLargeRain} from './rain-collector.ts'
import {attachBed,detachBed,foldBed,sleepBed} from './bedding.ts'
import {foldTent,sleepTent} from './tent.ts'
import {refillStation,stationGrade} from './fuel-station.ts'
import {driedName} from './preservation.ts'
export {actionName,actionMs} from './verbs.ts'

function effect(w:World,id:string,v:Thing,other:Thing|undefined,c:Request){
 const p=w.players[id],s=w.store!,d=definition(v.definitionId)
 if(c.option==='pack-magazine')return fillMagazine(w,id,v,1)
 if(c.option==='unpack-magazine')return emptyMagazine(w,id,v)
 if(c.option==='empty')return d.tag==='ranged'&&(!p.gunId||p.gunId===v.id)?unload(w,id):'INCOMPATIBLE'
 if(v.durability<=0)return 'BROKEN'
 if(v===other)return 'NO_TARGET'
 if(c.option==='compost'&&d.tag==='fresh'&&freshness(v)==='spoiled'){
  if(!consume(s,v))return 'NO_STOCK'
  grant(w,id,'farm_11')
  return ''
 }
 if(d.action==='supplyCharge')return supplyCharge(w,id,v,other)
 if(['equip','wear','haul','strike','pry','shoot'].includes(d.action))return arm(w,id,v)
 if(['load','chamber'].includes(d.action))return loadWeapon(w,id,v)
 if(d.action==='insulate')return closeCase(w,v)
 if(['deliver','cool'].includes(d.action)){
  const box=other??carrying(s,id,'clinic_05')
  if(!box||box.definitionId!=='clinic_05')return 'Нужен термокейс'
  return move(s,v,box,1,{limit:limit(p)}).code
 }
 if(d.action==='barter'){
  if(!inReach(w,id,w.sites[2]))return 'Подойдите к мастерской'
  return exchange(w,id,v,Number(c.option))
 }
 return nourishment(w,id,v,other)??care(w,id,v,other,c.option)??work(w,id,v,other)??
  garage(w,id,v,c.option)??outdoors(w,id,v,c)??'INCOMPATIBLE'
}
export function applyItem(w:World,id:string,v:Thing,other:Thing|undefined,c:Request){
 const p=w.players[id],s=w.store!
 const name=actionName(v),last=p.notes?.at(-1)
 if(solarAction(c.option)){const code=useSolar(w,id,v,c.option!,other);return {code,message:code?undefined:({ 'solar-deploy':'Модуль развёрнут · тот же предмет','solar-attach':'Подключён настоящий резервный блок','solar-detach':'Тот же блок отсоединён · заряд сохранён','solar-clean':'Стекло очищено от грязи и снега','solar-fold':'Модуль сложен · заберите тот же предмет'} as Record<string,string>)[c.option!]}}
 if(baseClaimOption(c.option))return baseBoardAction(w,id,v,c.option,p.packing?.camp)
 if(vanAirOption(c.option)){const code=serviceVanAir(w,id,v,c.option);return {code,message:code?undefined:'Конкретный вентилятор / фильтр заменён'}}
 if(vanFeedOption(c.option)){const code=serviceVanFeed(w,id,v,c.option);return {code,message:code?undefined:'Конкретный узел зажигания / подачи топлива заменён'}}
 if(vanHeadlightOption(c.option)){const code=serviceVanHeadlight(w,id,v,c.option);return {code,message:code?undefined:'Конкретная лампа фары фургона заменена'}}
 if(roadHeadlightOption(c.option)){const code=serviceRoadHeadlight(w,id,v,c.option);return {code,message:code?undefined:'Конкретная лампа фары заменена'}}
 if(roadRearGlassOption(c.option)){const code=serviceRoadRearGlass(w,id,v,c.option);return {code,message:code?undefined:'Конкретное заднее стекло заменено'}}
 if(roadFrontGlassOption(c.option)){const code=serviceRoadFrontGlass(w,id,v,c.option);return {code,message:code?undefined:'Конкретное лобовое стекло заменено'}}
 if(roadWindowOption(c.option)){const code=serviceRoadWindow(w,id,v,c.option);return {code,message:code?undefined:'Конкретное пассажирское стекло заменено'}}
 if(shockOption(c.option)){const code=serviceShock(w,id,v,c.option);return {code,message:code?undefined:'Конкретный амортизатор заменён'}}
 if(mufflerOption(c.option)){const code=serviceMuffler(w,id,v,c.option);return {code,message:code?undefined:'Конкретный глушитель заменён'}}
 if(fuelLineOption(c.option)){const code=serviceFuelLine(w,id,v,c.option);return {code,message:code?undefined:'Топливная линия герметична · израсходованы трубка и крепёж'}}
 if(cargoRepairOption(c.option)){const code=repairCargoVolume(w,id,v,c.option);return {code,message:code?undefined:'Грузовой отсек восстановлен · вещи сохранены'}}
 if(roadBodyOption(c.option)){const code=serviceRoadBody(w,id,v,c.option);return {code,message:code?undefined:'Кузов восстановлен · израсходован металл и крепёж'}}
 if(roadOilOption(c.option)){const code=serviceRoadOil(w,id,v,c.option);return {code,message:code?undefined:'Система смазки автомобиля обслужена'}}
 if(roadCoolingOption(c.option)){const code=serviceRoadCooling(w,id,v,c.option);return {code,message:code?undefined:'Система охлаждения автомобиля обслужена'}}
 if(vanBrakeOption(c.option)){const code=brakeService(w,id,v,c.option);return {code,message:code?undefined:'Тормоза выбранной оси фургона заменены'}}
 if(roadBrakeOption(c.option)){const code=serviceRoadBrake(w,id,v,c.option);return {code,message:code?undefined:'Тормоза выбранной оси автомобиля заменены'}}
 if(towCoupleOption(c.option))return attachTow(w,id,v,c.option)
 if(wheelHardwareOption(c.option))return serviceHardware(w,id,v,c.option)
 if(tyrePressureOption(c.option))return serviceTyrePressure(w,id,v,c.option)
 if(vanWheelOption(c.option)){const code=wheelService(w,id,v,c.option);return {code,message:code?undefined:'Конкретное колесо фургона обслужено'}}
 if(roadWheelOption(c.option)){const code=serviceRoadWheel(w,id,v,c.option);return {code,message:code?undefined:'Конкретное колесо обслужено'}}
 if(roadCanFuelOption(c.option))return serviceRoadCanFuel(w,id,v,c.option)
 if(roadElectricalOption(c.option)){const code=serviceRoadElectrical(w,id,v,c.option);return {code,message:code?undefined:'Пусковые узлы автомобиля обслужены'}}
 if(c.option==='van-body-service'){const code=serviceVanFront(w,id,v);return {code,message:code?undefined:'Кузов восстановлен · израсходован металл и крепёж'}}
 if(c.option==='van-engine-service'){const code=serviceVanEngine(w,id,v);return {code,message:code?undefined:'Двигатель обслужен · израсходованы прокладка, смазка и масло'}}
 if(c.option==='bed-add'){const code=attachBed(w,id,v,other);return {code,message:code?undefined:'Добавлено к настоящей постели'}}
 if(c.option==='bed-detach'){const code=detachBed(w,id,v);return {code,message:code?undefined:'Снято · тот же предмет на земле'}}
 if(c.option==='bed-fold'){const code=foldBed(w,id,v);return {code,message:code?undefined:'Постель собрана · предметы на земле'}}
 if(c.option==='bed-sleep'){const code=sleepBed(w,id,v);return {code,message:code?undefined:'Сон в постели'}}
 if(c.option==='tent-fold'){const code=foldTent(w,id,v);return {code,message:code?undefined:'Палатка сложена · заберите тот же комплект'}}
 if(c.option==='tent-sleep'){const code=sleepTent(w,id,v);return {code,message:code?undefined:'Сон под тентом'}}
 if(c.option==='unmount-storage'){const code=removeShelf(w,id,v);return {code,message:code?undefined:'Полка снята · тот же предмет на земле'}}
 if(c.option==='collect-large-rain'){const code=redeployLargeRain(w,id,v);return {code,message:code?undefined:'Сборник развёрнут · тот же бак 80 л'}}
 if(c.option==='rain-clean'){const code=cleanLargeRain(w,id,v);return {code,message:code?undefined:'Решётка очищена · качество воды без изменений'}}
 if(c.option==='collect-rain'){const code=deployRain(w,id,v);return {code,message:code?undefined:'Ведро поставлено под дождь · до 10 л технической воды'}}
 if(v.definitionId==='camp_15'&&c.option!=='empty')return {code:v.fluid?'Перелейте воду из большого бака в переносную тару':refill(w,id,v)}
 if(p.carry.hands>=2&&rootOf(s,v).kind!=='hands'&&!['equip','haul','deliver','cool'].includes(definition(v.definitionId).action))
  return {code:'NEED_HANDS'}
 const wasCooked=v.cooked,wasRation=!!v.ration,priorMealDay=p.vital.mealDay
 const code=effect(w,id,v,other,c)
 if(!code&&wasCooked&&p.vital.mealDay!==priorMealDay)return {code:'',message:'Горячая еда вместе · мораль +4'}
 if(!code&&!wasCooked&&!wasRation&&c.option!=='compost'&&c.option!=='empty')used(w,id,v,other)
 if(wasRation&&!code)return {code:'',message:v.ration?'Съедена порция · одна осталась':'Последняя порция · пустая банка сохранена'}
 const note=p.notes?.at(-1)
 const label=c.option==='pack-magazine'?(magazineSpec(v.definitionId)?.clip?'Снаряжена':'Снаряжён'):c.option==='unpack-magazine'?'Патроны извлечены':name
 const magazineAction=c.option==='pack-magazine'||c.option==='unpack-magazine'
 return {code,message:code&&magazineAction?undefined:note!==last?note:label+' · '+(v.meal==='stew'?'Овощная похлёбка':v.preserved==='dried'?(driedName(v.definitionId)??definition(v.definitionId).name):definition(v.definitionId).name)}
}
export function extraItem(w:World,id:string,v:Thing,other:Thing|undefined,c:Request){
 if(c.type==='Load')return {code:supplyCharge(w,id,v,other)}
 if(c.type==='Refill'){const grade=stationGrade(c.option);return {code:grade?refillStation(w,id,v,grade):refill(w,id,v)}}
 if(c.type==='Salvage')return {code:salvage(w,id,v)}
 if(c.type==='Trade'){
  if(c.to?.id!==market&&v.parent!==market)return {code:'NO_TARGET'}
  return {code:exchange(w,id,v,Number(c.option),c.count)}
 }
 return {code:'BAD_COMMAND'}
}
