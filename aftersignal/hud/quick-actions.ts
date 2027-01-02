import {roadCanFuelReason,roadCanFuelSupply,roadCanFuelToken} from '../inventory/road-can-fuel.ts'
import {bicycleInteraction} from '../worldgen/bicycle-control.ts'
import {bicycleCargo,ridingBicycle} from '../worldgen/bicycle-state.ts'
import {roadClassPrototype,roadClassCargoDimensions,vanClassSpec} from '../worldgen/road-prototypes.ts'
import type {CargoRepairView} from '../inventory/cargo-damage-service.ts'
import {beltPrompt} from '../worldgen/vehicle-belts.ts'
import {inAnyVehicle} from '../worldgen/van-seats.ts'
import {towCandidate} from '../worldgen/towing.ts'
import {towCableDef} from '../worldgen/tow-state.ts'
import {hardwareWork,type HardwareView} from '../inventory/wheel-hardware-service.ts'
import {liftedVehicle,rimCondition,spareDefinition} from '../worldgen/wheel-hardware-state.ts'
import type {TyrePressureRead} from '../inventory/tyre-pressure-service.ts'
import type {VanWheelView} from '../inventory/van-wheel-service.ts'
import {tyrePressure,tyrePressureBand} from '../worldgen/tyre-pressure-state.ts'
import type {VanBrakeView} from '../inventory/van-brake-service.ts'
import {vanShockReach,type ShockServiceView} from '../inventory/shock-service.ts'
import {roadMufflerReach,vanMufflerReach,type MufflerServiceView} from '../inventory/muffler-service.ts'
import {fuelLinePrice} from '../worldgen/fuel-line.ts'
import {vanCrankPrompt} from '../worldgen/van-control.ts'
import {reachableVanHeadlight,vanHeadlightSwitchReach} from '../inventory/van-headlight-service.ts'
import {vanHeadlightOptions,vanLegacySpareOptions,towRoomOptions} from '../interiors/actions.ts'
import {reachableRoadHeadlight} from '../inventory/road-headlight-service.ts'
import {reachableRoadRearGlass} from '../inventory/road-rear-glass-service.ts'
import {reachableRoadFrontGlass} from '../inventory/road-front-glass-service.ts'
import {roadDoorOpen} from '../worldgen/road-door-geometry.ts'
import {roadGloveKey,roadGlovePoint} from '../inventory/road-lock.ts'
import {roadCargoPoint} from '../inventory/road-cargo.ts'
import {reachableRoadWindow} from '../inventory/road-window-service.ts'
import {roadWheelReach} from '../inventory/road-wheel-service.ts'
import {wheelLabel,type WheelSlot} from '../worldgen/van-wheels.ts'
import {roadWheelSize} from '../worldgen/road-prototypes.ts'
import {roadServicePanelPrompt} from '../inventory/road-service-panel.ts'
import {roadElectricalReach,roadCabService} from '../inventory/road-electrical-service.ts'
import {roadCargoKey} from '../inventory/road-cargo.ts'
import {nearRoadVehicle,roadCrankPrompt} from '../worldgen/road-control.ts'
import {roadSeat,roadVehicleLabel,roadPrototype} from '../worldgen/road-vehicle-state.ts'
/** Read-only options. No gameplay mutation, fake fuel, or hidden item lookup.
 * Requests use only the most recent authorized private inventory projection
 * and the same existing protocol/room revisions as the full panels. */
import {quickVehicleInteraction,visible,type World} from '../sim.ts'
import {inVan} from '../worldgen/van-seats.ts'
import {vanHoodPrompt,vanHoodOpen} from '../inventory/van-hood.ts'
import {vanLocked} from '../inventory/van-lock.ts'
import {nearVanHull,nearVanRear} from '../worldgen/van-resources.ts'
import {distance} from '../worldgen/spatial.ts'
import {pumpOptions,roadCargoOptions,roadWindowOptions,roadFrontGlassOptions,roadRearGlassOptions,roadHeadlightOptions,roadLockOptions,roadDoorOptions,exactIntentOf,type Intent} from '../interiors/actions.ts'
import type {PrimaryTicket} from '../interiors/context.ts'
import {reachablePumps,fuelLitres} from '../inventory/fuel-station.ts'
import {stationStock} from '../worldgen/fuel-sites.ts'
import {definition,allowsLiquid,waterTypes} from '../inventory/catalog.ts'
import {freshness} from '../inventory/climate.ts'
import type {InventoryView,Thing,Root,Revision,Operation,Request} from '../inventory/model.ts'
export type QuickIcon='wheel'|'seat'|'exit'|'hood'|'can'|'pump'|'cargo'|'water'|'food'|'light'|'glass'|'lock'
export type QuickPage={vehicle:string,section:'cooling'|'oil'|'electrical'|'pressure'|'hardware'|'wheel-other',slot?:WheelSlot}
export type QuickAction={kind:'road-workshop',vehicle:string,revision:number}|{kind:'road-service-page',page?:QuickPage}|{kind:'vehicle',ticket:PrimaryTicket}|{kind:'room',intent:Intent}|{kind:'item',type:Operation,from:Revision,fields:Partial<Request>}|{kind:'hood',ticket:PrimaryTicket}|{kind:'cargo'}
export type QuickOption={id:string,icon:QuickIcon,label:string,detail:string,reason?:string,action?:QuickAction}
export type QuickView={title:string,subtitle:string,options:QuickOption[]}
type Owned={v:Thing,parent:Thing|Root,root:Root}
export function quickPersonal(view:InventoryView|undefined):Owned[]{
 if(!view)return []
 const roots=new Map(view.roots.map(b=>[b.id,b])),items=new Map(view.items.map(v=>[v.id,v])),mine=new Set(view.personal)
 const output:Owned[]=[]
 for(const v of view.items){
  const parent=roots.get(v.parent)??items.get(v.parent);let at=parent as Root|Thing|undefined,depth=0
  while(at&&'definitionId'in at&&depth++<16){if(at.sealed){at=undefined;break}at=roots.get(at.parent)??items.get(at.parent)}
  if(!parent||!at||!('kind'in at)||!mine.has(at.id)||!at.owner||at.unavailable||['loaded','installed','overflow'].includes(at.kind)||v.sealed||v.durability<=0||v.bound||v.keyOwner)continue
  output.push({v,parent,root:at})
 }
 return output.sort((a,b)=>a.v.id.localeCompare(b.v.id,'en'))
}
const item=(x:Owned,type:Operation='UseItem',option?:string):QuickAction=>({kind:'item',type,from:{id:x.parent.id,rev:x.parent.rev},fields:{itemId:x.v.id,itemRev:x.v.rev,...(option?{option}:{})}})
const unavailable=(label:string,icon:QuickIcon,id:string,reason:string):QuickOption=>({id,label,icon,detail:'',reason})
const qualified=(value:QuickOption,why?:string)=>why?{...value,reason:why,action:undefined}:value
const dataKey=(v:QuickOption)=>JSON.stringify([v.id,v.reason??'',v.action??null])
export const quickIdentity=dataKey
function cargoDamageAction(report:CargoRepairView|undefined,own:Owned[],hands:number):QuickOption{
 if(!report)return unavailable('Починить отсек','cargo','cargo-volume-repair','Освободите и отоприте отсек · проверяем доступ')
 const metal=own.find(x=>x.v.definitionId==='salvage_11'&&x.v.count>0&&!x.v.contents.length&&!x.v.magRounds),fastener=own.some(x=>x.v.definitionId==='salvage_12'&&x.v.count>0&&!x.v.contents.length&&!x.v.magRounds),hammer=own.some(x=>x.v.definitionId==='tools_01'),wrench=own.some(x=>x.v.definitionId==='tools_04'),reason=hands>=2?'Освободите руки':!metal||!fastener||!hammer||!wrench?'Нужны металл, крепёж, молоток и ключ':undefined
 return {id:'cargo-volume-repair',icon:'cargo',label:'Починить отсек',detail:report.label+' · −'+fuelLitres(report.blockedMl)+' л · 18 с',reason,action:!reason&&metal?item(metal,'UseItem',report.option):undefined}
}
function exhaustAction(report:MufflerServiceView|undefined,own:Owned[],hands:number,id:string):QuickOption{
 if(!report)return unavailable('Глушитель','hood',id,'Читаем установленный узел')
 const tool=own.some(x=>x.v.definitionId==='tools_04'&&x.v.durability>0),spare=own.filter(x=>x.v.definitionId===report.definitionId&&x.v.durability>report.condition).sort((a,b)=>b.v.durability-a.v.durability)[0],reason=report.hot?'Глушитель горячий · дайте остыть':report.condition===100||report.factor===1&&!spare?'Глушитель исправен':!tool?'Нужен гаечный ключ':!spare?'Нужен '+report.label.toLocaleLowerCase('ru'):hands>=2&&spare.root.kind!=='hands'?'Освободите руки':undefined
 return {id,icon:'hood',label:report.label+' · '+report.condition+'%',detail:'Шум ×'+report.factor.toFixed(1)+' · '+report.radius.toFixed(1)+' м'+(spare?' · заменить на '+Math.floor(spare.v.durability)+'%':''),reason,action:!reason&&spare?item(spare,'UseItem',report.option):undefined}
}
function shockAction(report:ShockServiceView|undefined,own:Owned[],hands:number,id:string):QuickOption{
 if(!report)return unavailable('Амортизатор','wheel',id,'Читаем установленный узел')
 const tools=own.some(x=>x.v.definitionId==='garage_01'&&x.v.durability>0)&&own.some(x=>x.v.definitionId==='tools_04'&&x.v.durability>0),spare=own.filter(x=>x.v.definitionId==='auto_12'&&x.v.durability>report.condition).sort((a,b)=>b.v.durability-a.v.durability)[0],reason=report.condition===100||report.condition>=65&&!spare?'Амортизатор исправен':!tools?'Нужны домкрат и ключ':!spare?'Нужен исправный амортизатор':hands>=2&&spare.root.kind!=='hands'?'Освободите руки':undefined
 return {id,icon:'wheel',label:'Амортизатор · '+report.condition+'%',detail:report.label+(spare?' · заменить на '+Math.floor(spare.v.durability)+'%':report.condition<65?' · ухудшает движение на неровностях':''),reason,action:!reason&&spare?item(spare,'UseItem',report.option):undefined}
}
function axleBrakeAction(report:Pick<VanBrakeView,'label'|'value'|'option'>|undefined,own:Owned[],hands:number,id:string):QuickOption{
 if(!report)return unavailable('Тормоза оси','wheel',id,'Читаем установленный узел')
 const tools=own.some(x=>x.v.definitionId==='garage_01'&&x.v.durability>0)&&own.some(x=>['tools_04','garage_02'].includes(x.v.definitionId)&&x.v.durability>0),spare=own.filter(x=>x.v.definitionId==='auto_11'&&x.v.durability>report.value).sort((a,b)=>b.v.durability-a.v.durability)[0],reason=report.value===100||report.value>=65&&!spare?'Тормоза оси исправны':!tools?'Нужны домкрат и ключ':!spare?'Нет исправного тормозного комплекта':hands>=2&&spare.root.kind!=='hands'?'Освободите руки':undefined
 return {id,icon:'wheel',label:report.label+' · '+report.value+'%',detail:spare?'Заменить комплект на '+Math.floor(spare.v.durability)+'%':report.value<65?'Удлинён тормозной путь':'Рабочая ось',reason,action:!reason&&spare?item(spare,'UseItem',report.option):undefined}
}
const pressureText=(r:TyrePressureRead)=>r.band+(r.punctured?' · прокол, утечка':'')
const pressureBack:QuickOption={id:'tyre-pressure-back',icon:'exit',label:'К машине',detail:'Вернуться к быстрым действиям автомобиля',action:{kind:'road-service-page'}}
function pressureActions(r:TyrePressureRead|undefined,own:Owned[],hands:number,prefix:string):QuickOption[]{
 if(!r)return [unavailable('Давление шины','wheel',prefix+'-measure','Читаем установленную шину')]
 const meter=own.find(x=>x.v.definitionId==='garage_05'&&x.v.durability>0),pump=own.find(x=>x.v.definitionId==='garage_03'&&x.v.durability>0),held=(x:Owned|undefined)=>hands>=2&&x?.root.kind!=='hands'
 const measure=r.destroyed?'Шина разрушена · нужна замена':!meter?'Нужен манометр':held(meter)?'Освободите руки':undefined,inflate=r.destroyed?'Шина разрушена · нужна замена':r.punctured?'Сначала залатайте прокол':!r.canPump?'Давление в норме':!pump?'Нужен насос':held(pump)?'Освободите руки':undefined
 return [{id:prefix+'-measure',icon:'wheel',label:'Манометр',detail:'Точный замер · 6 с · '+pressureText(r),reason:measure,action:!measure&&meter?item(meter,'UseItem',r.measure):undefined},{id:prefix+'-pump',icon:'wheel',label:'Подкачать шину',detail:'Насос · +30% нормы · '+pressureText(r),reason:inflate,action:!inflate&&pump?item(pump,'UseItem',r.pump):undefined}]
}
function chooseTyre(own:Owned[],def:string){return own.filter(x=>x.v.definitionId===def&&x.v.durability>0).sort((a,b)=>Number(!!a.v.tyrePunctured)-Number(!!b.v.tyrePunctured)||tyrePressure(b.v)-tyrePressure(a.v)||b.v.durability-a.v.durability)[0]}
function vanTyreActions(r:VanWheelView|undefined,own:Owned[],hands:number):QuickOption[]{
 if(!r)return [unavailable('Шина','wheel','van-wheel-replace','Читаем установленную шину')]
 const tools=own.some(x=>x.v.definitionId==='garage_01'&&x.v.durability>0)&&own.some(x=>['garage_02','tools_04'].includes(x.v.definitionId)&&x.v.durability>0),spare=chooseTyre(own,r.definitionId),patch=own.find(x=>x.v.definitionId==='garage_06'&&x.v.durability>0),held=(x:Owned|undefined)=>hands>=2&&x?.root.kind!=='hands',reason=r.assembly?'Снимите запаску целиком на домкрате':!tools?'Нужны домкрат и ключ':!spare?'Нет подходящей шины '+r.size:held(spare)?'Освободите руки':undefined,patchReason=!r.repairable?'Нет пригодного к ремонту повреждения':!tools?'Нужны домкрат и ключ':!patch?'Нужен ремкомплект':held(patch)?'Освободите руки':undefined
 return [{id:'van-wheel-replace',icon:'wheel',label:r.assembly?'Запаска M · '+r.value+'%':'Заменить шину '+r.size,detail:spare?'Донор '+Math.floor(spare.v.durability)+'% · '+tyrePressureBand(tyrePressure(spare.v))+(spare.v.tyrePunctured?' · прокол':''):r.label+' · '+r.value+'%',reason,action:!reason&&spare?item(spare,'UseItem',r.option):undefined},{id:'van-wheel-patch',icon:'wheel',label:r.pressure.punctured?'Залатать прокол':'Латать шину '+r.size,detail:'Ремкомплект · прокол герметизируется, воздух не добавляется',reason:patchReason,action:!patchReason&&patch?item(patch,'UseItem',r.option):undefined}]
}
function hardwareActions(r:HardwareView|undefined,own:Owned[],hands:number,prefix:string):QuickOption[]{
 if(!r)return [unavailable('Ступица и диск','wheel',prefix+'-prepare','Читаем реальные узлы')]
 const jack=own.find(x=>x.v.definitionId==='garage_01'&&x.v.durability>0),wrench=own.find(x=>['garage_02','tools_04'].includes(x.v.definitionId)&&x.v.durability>0),held=(x:Owned|undefined)=>hands>=2&&x?.root.kind!=='hands',keyReason=!wrench?'Нужен гаечный или баллонный ключ':held(wrench)?'Освободите руки':undefined
 if(r.removed&&r.removed!==r.slot)return [unavailable('Машина на домкрате','wheel',prefix+'-prepare','Домкрат: '+wheelLabel[r.removed])]
 if(!r.removed){const reason=!jack?'Нужен домкрат':!wrench?'Нужен гаечный или баллонный ключ':held(jack)?'Освободите руки':undefined;return [{id:prefix+'-prepare',icon:'wheel',label:'Подготовить домкрат',detail:hardwareWork.prepare.ms/1000+' с · ступица '+r.hub+'% · диск '+(r.rim??'—')+'% · колесо пока установлено',reason,action:!reason&&jack?item(jack,'UseItem',r.options.prepare):undefined}]}
 const finish:QuickOption={id:prefix+'-finish',icon:'wheel',label:r.phase==='prepared'?'Отменить · опустить':'Завершить · опустить',detail:hardwareWork.finish.ms/1000+' с · домкрат останется на земле · можно ехать',reason:keyReason,action:!keyReason&&wrench?item(wrench,'UseItem',r.options.finish):undefined}
 if(r.phase==='prepared')return [{id:prefix+'-strip',icon:'wheel',label:'Снять колесо',detail:hardwareWork.strip.ms/1000+' с · '+(r.spare?'цельная запаска останется на земле':'шина и диск останутся на земле'),reason:keyReason,action:!keyReason&&wrench?item(wrench,'UseItem',r.options.strip):undefined},finish]
 if(r.phase==='fitted')return [finish]
 const hub=own.filter(x=>x.v.definitionId==='auto_13'&&x.v.durability>r.hub).sort((a,b)=>b.v.durability-a.v.durability)[0],rim=own.filter(x=>(x.v.definitionId===r.rimDefinition||x.v.id===r.legacyRimId)&&x.v.durability>(r.rim??0)).sort((a,b)=>b.v.durability-a.v.durability)[0],tyre=chooseTyre(own,r.tyreDefinition),spare=own.filter(x=>x.v.definitionId===spareDefinition&&x.v.durability>0&&rimCondition(x.v)!>0).sort((a,b)=>Math.min(b.v.durability,rimCondition(b.v)!)-Math.min(a.v.durability,rimCondition(a.v)!))[0]
 const hr=r.rim!==undefined?'Сначала снимите диск':!wrench?'Нужен ключ':!hub?r.hub>=65?'Ступица исправна':'Нужна исправная ступица':held(hub)?'Освободите руки':undefined,rr=!wrench?'Нужен ключ':!rim?'Нужен совместимый диск '+r.size:held(rim)?'Освободите руки':undefined,ur=r.rim===undefined?'Диск уже снят':keyReason,fit=r.rim===undefined?'Сначала установите диск '+r.size:!wrench?'Нужен ключ':!tyre?'Нужна совместимая шина '+r.size:held(tyre)?'Освободите руки':undefined
 const sr=r.size!=='M'?'Запаска M не подходит к '+r.size:r.rim!==undefined?'Сначала снимите отдельный диск':!wrench&&!r.assist?'Нужен ключ или готовый напарник':!spare?'Нужна цельная запаска M':held(spare)?'Освободите руки':undefined,mode=r.assist?'spare-assist':'spare'
 return [{id:prefix+'-hub',icon:'wheel',label:'Ступица · '+r.hub+'%',detail:hub?hardwareWork.hub.ms/1000+' с · заменить на '+Math.floor(hub.v.durability)+'%':'Открытая ступица на домкрате',reason:hr,action:!hr&&hub?item(hub,'UseItem',r.options.hub):undefined},
 {id:prefix+'-rim',icon:'wheel',label:r.rim===undefined?'Установить диск '+r.size:'Диск · '+r.rim+'%',detail:rim?hardwareWork.rim.ms/1000+' с · донор '+Math.floor(rim.v.durability)+'%':'Требуется диск правильного размера',reason:rr,action:!rr&&rim?item(rim,'UseItem',r.options.rim):undefined},
 {id:prefix+'-unrim',icon:'wheel',label:'Снять диск',detail:hardwareWork.unrim.ms/1000+' с · диск останется на земле',reason:ur,action:!ur&&wrench?item(wrench,'UseItem',r.options.unrim):undefined},
 {id:prefix+'-fit',icon:'wheel',label:'Установить шину',detail:tyre?hardwareWork.fit.ms/1000+' с · шина '+Math.floor(tyre.v.durability)+'% · '+tyrePressureBand(tyrePressure(tyre.v))+' · затем опустить домкрат':'Шина '+r.size+' и установленный диск',reason:fit,action:!fit&&tyre?item(tyre,'UseItem',r.options.fit):undefined},
 {id:prefix+'-spare',icon:'wheel',label:r.assist?'Запаска M · вдвоём':'Цельная запаска M',detail:spare?hardwareWork[mode].ms/1000+' с · шина '+Math.floor(spare.v.durability)+'% · диск '+Math.floor(rimCondition(spare.v)!)+'%'+(r.assist?' · напарник держит ключ':'' ):'Одна физическая деталь · шина и диск',reason:sr,action:!sr&&spare?item(spare,'UseItem',r.options[mode]):undefined}]
}
const hardwareSubtitle=(r:HardwareView|undefined)=>r?.phase==='prepared'?'1/4 · Подготовлено · снимите колесо':r?.phase==='stripped'?'2/4 · Колесо снято · ремонт и установка':r?.phase==='fitted'?'3/4 · Колесо собрано · опустите домкрат':'Ремонт ступицы, диска или запаска M'
function towQuickActions(w:World,id:string,view:InventoryView|undefined):QuickOption[]{
 const rows:QuickOption[]=towRoomOptions(w,id).map(o=>({id:o.op,icon:'cargo',label:o.label,detail:o.tool??o.object,reason:o.reason,action:!o.reason?{kind:'room',intent:exactIntentOf(o)}:undefined}))
 if(rows.length)return rows
 const p=w.players[id],cable=quickPersonal(view).find(x=>x.v.definitionId===towCableDef&&x.v.durability>0)
 if(!w.geo||!p||inAnyVehicle(w,id))return []
 const a=towCandidate(w,id);if(!a)return []
 const reason=!cable?'Нужен исправный буксирный трос':p.carry.hands>=2&&cable.root.kind!=='hands'?'Освободите руки':undefined
 return [{id:'tow-attach',icon:'cargo',label:'Закрепить трос',detail:a.leader.label+' → '+a.follower.label+' · 3 с · до 15 км/ч вперёд',reason,action:!reason&&cable?item(cable,'UseItem',a.option):undefined}]
}
export function quickOptions(w:World,id:string,view:InventoryView|undefined,hoodNear:boolean,page?:QuickPage):QuickView{
 const bike=bicycleInteraction(w,id);if(bike){const mounted=ridingBicycle(w,id),options:QuickOption[]=[{id:'bike-seat',icon:mounted?'exit':'seat',label:bike.label,detail:bike.detail??'Остановка · Пробел',reason:bike.reason,action:bike.reason?undefined:{kind:'vehicle',ticket:bike}}];if(!mounted){const access=!!view&&(view.roots.some(r=>r.id===bicycleCargo)||view.contacts.some(r=>r.id===bicycleCargo&&!r.reason));options.push({id:'cargo',icon:'cargo',label:'Корзина',detail:'30 л · 25 кг',reason:access?undefined:'Сначала освободите велосипед',action:access?{kind:'cargo'}:undefined})}return {title:'ВЕЛОСИПЕД',subtitle:'Педали · без топлива',options}}
 const p=w.players[id],van=w.sites[1],seated=inVan(w,id),same=(p.level??0)===(van.level??0)&&(p.track?.deck??0)===(van.track?.deck??0)
 const shockVan=vanShockReach(w,id),exhaustVan=vanMufflerReach(w,id),crankVan=vanCrankPrompt(w,id),vanLamp=reachableVanHeadlight(w,id),vanLightSwitch=vanHeadlightSwitchReach(w,id),near=seated||!!shockVan||exhaustVan||!!vanLamp||vanLightSwitch||same&&distance(p,van)<3.2&&visible(w,p,van),parked=!w.driver&&Math.abs(van.speed??0)<=.05
 const road=nearRoadVehicle(w,id),towRows=towQuickActions(w,id,view),belt=beltPrompt(w,id),beltRows:QuickOption[]=belt?[{id:'vehicle-belt',icon:'seat',label:belt.label,detail:belt.detail??'',reason:belt.reason,action:belt.reason?undefined:{kind:'vehicle',ticket:belt}}]:[]
 if(road&&!seated&&!shockVan&&!exhaustVan&&!vanLamp&&!vanLightSwitch&&!crankVan){
  const inside=!!roadSeat(w,id),ticket=quickVehicleInteraction(w,id),crank=roadCrankPrompt(w,id)
  const seat:QuickOption=crank?{id:'road-crank',icon:'seat',label:crank.label,detail:crank.detail??'',action:{kind:'vehicle',ticket:crank}}:ticket?{id:'seat',icon:inside?'exit':road.locked?'lock':'seat',label:inside?'Выйти':road.locked?(ticket.reason?'Заперт':'Отпереть'):ticket.label.includes('пассажиром')?'Пассажир':'За руль',detail:ticket.label,reason:ticket.reason,action:ticket.reason?undefined:{kind:'vehicle',ticket}}:unavailable('Сесть','seat','seat','Подойдите к двери')
  const roadCan=quickPersonal(view).filter(x=>roadCanFuelSupply(x.v)).sort((a,b)=>b.v.fluid!.ml-a.v.fluid!.ml)[0],canReason=inside?'Сначала выйдите':roadCanFuelReason(w,id,road)||(!view?'Проверяем личные вещи…':!roadCan?'Нет доступной тары с бензином':p.carry.hands>=2&&roadCan.root.kind!=='hands'?'Освободите руки':undefined)
  const canFuel:QuickOption={id:'road-refuel-can',icon:'can',label:'Из канистры',detail:roadCan?definition(roadCan.v.definitionId).name+' · '+fuelLitres(roadCan.v.fluid!.ml)+' · до 1 л за действие':'Бензин · задняя боковая сторона',reason:canReason,action:!canReason&&roadCan?item(roadCan,'UseItem',roadCanFuelToken(road)):undefined}
  const refuel=pumpOptions(w,id).find(o=>o.op==='road-refuel:'+road.id)
  const station:QuickOption=refuel?{id:'station',icon:'pump',label:'Заправка АЗС',detail:refuel.tool??refuel.label,reason:refuel.reason,action:!refuel.reason?{kind:'room',intent:exactIntentOf(refuel)}:undefined}:unavailable('Заправка АЗС','pump','station',inside?'Сначала выйдите':'Подгоните машину к колонке')
  const spec=roadClassPrototype(w,road.kind),cargoSize=roadClassCargoDimensions(w,road.kind,!!road.rearFolded),key=roadCargoKey(road),roadBlocked=view?.cargoRepair?.root===key?view.cargoRepair.blocked:road.cargoBlocked,gloveKey=roadGloveKey(road),atBed=!!roadCargoPoint(w,id,road),atGlove=!!roadGlovePoint(w,id,road),gloveSelected=atGlove&&!atBed,actualKey=gloveSelected?gloveKey:key
  const access=!!view&&(view.roots.some(r=>r.id===actualKey&&r.kind==='vehicle'&&!r.unavailable)||view.contacts.some(c=>c.id===actualKey&&c.vehicle&&!c.reason)),lockedBay=!!road.locked&&(gloveSelected||spec.cargo.bedEnd===undefined)
  const cargo:QuickOption={id:'cargo',icon:'cargo',label:gloveSelected?'Бардачок':spec.cargo.label,detail:gloveSelected?'Передняя боковая дверь · 5 л':(roadBlocked?fuelLitres(Math.floor(cargoSize.capacityMl*(100-roadBlocked)/100))+' из '+cargoSize.capacityMl/1000+' л · смят':cargoSize.capacityMl/1000+' л')+' · '+cargoSize.maxLoadG/1000+' кг'+(road.rearFolded?' · ряд сложен':'')+(road.locked&&spec.cargo.bedEnd!==undefined?' · открытый кузов доступен':'') ,reason:inside?'Сначала выйдите':road.driver||Math.abs(road.speed)>.05?'Остановите автомобиль и выйдите':lockedBay?'Автомобиль заперт · нужен ключ':!view?'Проверяем отсек…':!access?spec.cargo.bedEnd===undefined?'Подойдите к задней или передней боковой двери':'Подойдите к открытому кузову или передней боковой двери':undefined,action:{kind:'cargo'}}
  const locking:QuickOption[]=roadLockOptions(w,id).filter(o=>o.op!=='road-unlock').map(o=>({id:o.op,icon:o.op==='road-glove-close'?'cargo':'lock',label:o.op==='road-lock'?'Запереть':o.op==='road-unlock-breach'?'Через стекло':'Закрыть бардачок',detail:o.label+(o.tool?' · '+o.tool:''),reason:o.reason,action:!o.reason?{kind:'room',intent:exactIntentOf(o)}:undefined}))
  const cargoOptions=roadCargoOptions(w,id),close=cargoOptions.find(o=>o.op==='road-cargo-close:'+road.id),fold=cargoOptions.find(o=>o.op==='wagon-rear-fold')
  const foldRows:QuickOption[]=fold?[{id:'rear-fold',icon:'seat',label:fold.label,detail:fold.tool??'',reason:fold.reason,action:!fold.reason?{kind:'room',intent:exactIntentOf(fold)}:undefined}]:[]
  const electrical:QuickOption[]=[],service=view?.roadService?.vehicle===road.id?view.roadService:undefined,here=roadElectricalReach(w,id,road)
  const panel=roadServicePanelPrompt(w,id,!road.serviceOpen),panelLabel=(road.serviceOpen?'Закрыть ':'Открыть ')+(roadCabService(road)?'сервисный лючок':'капот')
  if(!inside)electrical.push({id:'road-panel',icon:'hood',label:panelLabel,detail:road.serviceOpen?'Закрыть настоящий сервисный доступ':'Открыть для осмотра и замены установленных деталей',reason:panel?undefined:road.locked?'Автомобиль заперт':roadCabService(road)&&roadDoorOpen(road,0)?'Сначала закройте водительскую дверь':road.driver||Math.abs(road.speed)>.05?'Остановите автомобиль и выйдите':roadCabService(road)?'Подойдите к сервису сбоку кабины':'Подойдите к передней части автомобиля',action:panel?{kind:'vehicle',ticket:panel}:undefined})
  const cooling=service?.cooling,back:QuickOption={id:'road-service-back',icon:'exit',label:'К узлам',detail:'Вернуться к быстрым действиям автомобиля',action:{kind:'road-service-page'}}
  if(page?.vehicle===road.id&&page.section==='cooling'&&road.serviceOpen&&here){
   if(!cooling)return {title:roadVehicleLabel(road).toUpperCase()+' · ОХЛАЖДЕНИЕ',subtitle:'Читаем реальные установленные детали',options:[back,unavailable('Радиатор','hood','road-radiator','Читаем установленный узел') ]}
   const owned=quickPersonal(view),wrench=owned.some(x=>x.v.definitionId==='tools_04'),held=(x:Owned|undefined)=>p.carry.hands>=2&&x?.root.kind!=='hands'
   const spare=owned.filter(x=>x.v.definitionId==='auto_05'&&x.v.durability>cooling.radiator).sort((a,b)=>b.v.durability-a.v.durability)[0],fluid=owned.filter(x=>x.v.fluid?.type==='garage_11'&&x.v.fluid.ml>0&&!x.v.ration).sort((a,b)=>b.v.fluid!.ml-a.v.fluid!.ml)[0]
   const hot=cooling.hot?'Мотор горячий · дайте остыть':undefined,radiatorReason=hot??(cooling.radiator===100?'Радиатор исправен':!wrench?'Нужен гаечный ключ':!spare?'Нет исправного радиатора':held(spare)?'Освободите руки':undefined),pourReason=hot??(cooling.coolantMl>=cooling.capacityMl?'Бак ОЖ заполнен':!fluid?'Нужна охлаждающая жидкость':held(fluid)?'Освободите руки':undefined)
   const radiator:QuickOption={id:'road-radiator',icon:'hood',label:'Радиатор · '+cooling.radiator+'%',detail:spare?'Заменить на '+Math.floor(spare.v.durability)+'% · жидкость не восполняется':cooling.radiator<35?'Повреждён · возможна течь':'Установленный радиатор',reason:radiatorReason,action:!radiatorReason&&spare?item(spare,'UseItem',cooling.replace):undefined}
   const pour:QuickOption={id:'road-coolant-pour',icon:'can',label:'Долить ОЖ',detail:fluid?'Из своей тары '+fuelLitres(fluid.v.fluid!.ml)+' л · до 1 л за действие':'В бак из личной тары',reason:pourReason,action:!pourReason&&fluid?item(fluid,'UseItem',cooling.pour):undefined}
   const fanDonor=owned.filter(x=>x.v.definitionId==='auto_06'&&x.v.durability>cooling.fan).sort((a,b)=>b.v.durability-a.v.durability)[0],fanReason=hot??(cooling.fan===100?'Вентилятор исправен':!wrench?'Нужен гаечный ключ':!fanDonor?'Нет исправного вентилятора':held(fanDonor)?'Освободите руки':undefined)
   const fan:QuickOption={id:'road-fan',icon:'hood',label:'Вентилятор · '+cooling.fan+'%',detail:fanDonor?'Заменить на '+Math.floor(fanDonor.v.durability)+'%':cooling.fan<65?'Нагрев на малой скорости':'Установленный вентилятор',reason:fanReason,action:!fanReason&&fanDonor?item(fanDonor,'UseItem',cooling.replaceFan):undefined}
   const air=service?.rows.find(r=>r.slot==='airFilter'),airDonor=air&&owned.filter(x=>x.v.definitionId==='auto_07'&&x.v.durability>=1&&x.v.durability>air.value).sort((a,b)=>b.v.durability-a.v.durability)[0],airReason=hot??(!air?'Читаем установленный фильтр':air.value===100?'Фильтр исправен':!wrench?'Нужен гаечный ключ':!airDonor?'Нет исправного воздушного фильтра':held(airDonor)?'Освободите руки':undefined)
   const filter:QuickOption={id:'road-airFilter',icon:'hood',label:'Воздушный фильтр · '+(air?.value??'—')+'%',detail:airDonor?'Заменить на '+Math.floor(airDonor.v.durability)+'%':air&&air.value<65?'Тяга меньше · расход выше':'Установленный фильтр',reason:airReason,action:!airReason&&air&&airDonor?item(airDonor,'UseItem',air.option):undefined}
   return {title:roadVehicleLabel(road).toUpperCase()+' · ОХЛАЖДЕНИЕ И ВПУСК',subtitle:'Мотор '+cooling.tempC+' °C · ОЖ '+fuelLitres(cooling.coolantMl)+' / '+fuelLitres(cooling.capacityMl)+' л',options:[back,radiator,fan,filter,pour]}
  }
  const oil=service?.oil
  if(page?.vehicle===road.id&&page.section==='oil'&&road.serviceOpen&&here){
   if(!oil)return {title:roadVehicleLabel(road).toUpperCase()+' · СМАЗКА',subtitle:'Читаем установленный узел',options:[back,unavailable('Масляный фильтр','hood','road-oil-filter','Читаем установленный узел')]}
   const owned=quickPersonal(view),wrench=owned.some(x=>x.v.definitionId==='tools_04'),held=(x:Owned|undefined)=>p.carry.hands>=2&&x?.root.kind!=='hands'
   const spare=owned.filter(x=>x.v.definitionId==='auto_08'&&x.v.durability>oil.filter).sort((a,b)=>b.v.durability-a.v.durability)[0],fluid=owned.filter(x=>x.v.fluid?.type==='garage_10'&&x.v.fluid.ml>0&&!x.v.ration).sort((a,b)=>b.v.fluid!.ml-a.v.fluid!.ml)[0],gasket=owned.find(x=>x.v.definitionId==='salvage_14'&&x.v.count>=1),lube=owned.some(x=>x.v.definitionId==='salvage_16'&&x.v.count>=1)
   const hot=oil.hot?'Мотор горячий · дайте остыть':undefined,filterReason=hot??(oil.filter===100?'Фильтр исправен':!wrench?'Нужен гаечный ключ':!spare?'Нет исправного фильтра':held(spare)?'Освободите руки':undefined),pourReason=hot??(oil.oilMl>=oil.capacityMl?'Бак масла заполнен':!fluid?'Нужно моторное масло':held(fluid)?'Освободите руки':undefined),repairReason=hot??(oil.engine>=85?'Ресурс не ниже сервисного предела 85%':oil.filter<35?'Сначала замените масляный фильтр':oil.oilMl<oil.healthyMl+250?'Долейте масло до '+fuelLitres(oil.healthyMl+250)+' л':!wrench||!gasket||!lube?'Нужны прокладка, смазка и гаечный ключ':p.carry.hands>=2?'Освободите руки':undefined)
   const filter:QuickOption={id:'road-oil-filter',icon:'hood',label:'Фильтр · '+oil.filter+'%',detail:spare?'Заменить на '+Math.floor(spare.v.durability)+'% · масло не восполняется':oil.filter<35?'Повреждён · течь масла':'Установленный масляный фильтр',reason:filterReason,action:!filterReason&&spare?item(spare,'UseItem',oil.replace):undefined}
   const pour:QuickOption={id:'road-oil-pour',icon:'can',label:'Долить масло',detail:fluid?'Из своей тары '+fuelLitres(fluid.v.fluid!.ml)+' л · до 1 л за действие':'В бак из личной тары',reason:pourReason,action:!pourReason&&fluid?item(fluid,'UseItem',oil.pour):undefined}
   const repair:QuickOption={id:'road-engine-repair',icon:'hood',label:'Двигатель · '+oil.engine+'%',detail:'+14% не выше 85% · 1 прокладка, 1 смазка, 250 мл масла',reason:repairReason,action:!repairReason&&gasket?item(gasket,'UseItem',oil.repair):undefined}
   const line=service?.fuelLine,tube=owned.find(x=>x.v.definitionId==='salvage_13'&&x.v.durability>0&&x.v.count>=fuelLinePrice.tube),fastener=owned.some(x=>x.v.definitionId==='salvage_12'&&x.v.durability>0&&x.v.count>=fuelLinePrice.fastener),lineReason=hot??(!line?'Читаем топливную линию':line.condition>=fuelLinePrice.condition?'Линия герметична':!tube||!fastener||!wrench?'Нужны трубка, крепёж и ключ':p.carry.hands>=2?'Освободите руки':undefined)
   const lineAction:QuickOption={id:'road-fuel-line',icon:'can',label:'Топливная линия · '+(line?.condition??'—')+'%',detail:line?.rate?'Течь '+line.rate+' мл/с даже на стоянке · ремонт 12 с':'Ремонт линии · остаток топлива не восстанавливается',reason:lineReason,action:!lineReason&&tube&&line?item(tube,'UseItem',line.option):undefined}
   return {title:roadVehicleLabel(road).toUpperCase()+' · ЖИДКОСТИ И МОТОР',subtitle:'Масло '+fuelLitres(oil.oilMl)+' / '+fuelLitres(oil.capacityMl)+' л · Давление '+oil.pressure+'%',options:[back,filter,pour,repair,lineAction]}
  }
  if(road.serviceOpen&&here&&!service)electrical.push(unavailable('Пуск и подача','hood','road-service','Читаем реальные детали…'))
  if(road.serviceOpen&&service&&here){
   if(service.workshop?.revision===road.revision)electrical.push({id:'road-workshop',icon:'hood',label:'Механика',detail:'Все реальные узлы · состояние и обслуживание',action:{kind:'road-workshop',vehicle:road.id,revision:road.revision}})
   const owned=quickPersonal(view),wrench=owned.some(x=>x.v.definitionId==='tools_04'),blockedHands=(x:Owned|undefined)=>p.carry.hands>=2&&x?.root.kind!=='hands'
   if(page?.vehicle===road.id&&page.section==='electrical'){
    const nodes:QuickOption[]=[back]
   for(const row of service.rows.filter(r=>r.slot!=='airFilter')){
    const feed=row.slot==='plugs'||row.slot==='pump',hot=feed&&(service.cooling?.hot??false),spare=owned.filter(x=>x.v.definitionId===row.definitionId&&x.v.durability>=(row.slot==='battery'?10:15)&&(row.slot!=='battery'||x.v.charge>=15)&&(!feed||x.v.durability>row.value)).sort((a,b)=>b.v.durability-a.v.durability)[0]
    nodes.push({id:'road-'+row.slot,icon:'hood',label:row.label+' · '+row.value+'%',detail:(row.charge?'Заряд '+row.charge+' · ':'')+(spare?'Установить настоящий донор '+Math.floor(spare.v.durability)+'%':'Осмотр пускового узла'),reason:hot?'Мотор горячий · дайте остыть':blockedHands(spare)?'Освободите руки':!wrench?'Нужен гаечный ключ':!spare?'Нет исправной детали для замены':undefined,action:!hot&&!blockedHands(spare)&&wrench&&spare?item(spare,'UseItem',row.option):undefined})
   }
   const block=owned.find(x=>x.v.definitionId==='garage_12'&&x.v.charge>=1)
   if(block)nodes.push({id:'road-boost',icon:'hood',label:'Подзарядить АКБ',detail:'Реальный пусковой блок · '+Math.floor(block.v.charge)+' заряд(а)',reason:blockedHands(block)?'Освободите руки':!service.canBoost?'АКБ заряжена или разрушена':undefined,action:!blockedHands(block)&&service.canBoost&&service.boost?item(block,'UseItem',service.boost):undefined})
    return {title:roadVehicleLabel(road).toUpperCase()+' · ПУСК И ПОДАЧА',subtitle:'Установленные АКБ, стартер, ремень, свечи и насос',options:nodes}
   }
   electrical.push({id:'road-electrical-page',icon:'hood',label:'Пуск и подача',detail:'АКБ · стартер · ремень · свечи · насос',action:{kind:'road-service-page',page:{vehicle:road.id,section:'electrical'}}})
   if(cooling)electrical.push({id:'road-cooling-page',icon:'can',label:'Охлаждение и впуск',detail:'Мотор '+cooling.tempC+' °C · ОЖ '+fuelLitres(cooling.coolantMl)+' / '+fuelLitres(cooling.capacityMl)+' л',action:{kind:'road-service-page',page:{vehicle:road.id,section:'cooling'}}})
   if(oil)electrical.push({id:'road-oil-page',icon:'can',label:'Жидкости и мотор',detail:'Масло '+fuelLitres(oil.oilMl)+' л · Двигатель '+oil.engine+'%',action:{kind:'road-service-page',page:{vehicle:road.id,section:'oil'}}})
   const body=service.body
   if(body&&body.condition<95){const metal=owned.find(x=>x.v.definitionId==='salvage_11'&&x.v.count>=1),fastener=owned.some(x=>x.v.definitionId==='salvage_12'&&x.v.count>=1),hammer=owned.some(x=>x.v.definitionId==='tools_01'),reason=body.hot?'Мотор горячий · дайте остыть':!metal||!fastener||!hammer||!wrench?'Нужны металл, крепёж, молоток и гаечный ключ':p.carry.hands>=2?'Освободите руки':undefined
    electrical.push({id:'road-body',icon:'hood',label:'Кузов · '+body.condition+'%',detail:'+18% не выше 95% · металл и крепёж · остальные узлы не меняются',reason,action:!reason&&metal?item(metal,'UseItem',body.option):undefined})}

  }
  // An actually open reachable service panel has a compact contextual wheel.
  // Close the panel for cabin / glass / cargo / wheel actions.
  if(road.serviceOpen&&here)return {title:roadVehicleLabel(road).toUpperCase()+' · СЕРВИС',subtitle:'Закройте панель для обычных действий автомобиля',options:[...towRows,...electrical]}
  const tyres:QuickOption[]=[],wheel=roadWheelReach(w,id,road),report=view?.roadWheel?.vehicle===road.id&&view.roadWheel.slot===wheel?view.roadWheel:undefined
  const lift=liftedVehicle(w,road),hw=view?.roadHardware?.vehicle===road.id&&view.roadHardware.slot===wheel?view.roadHardware:undefined
  if(wheel&&page?.vehicle===road.id&&page.section==='hardware'&&page.slot===wheel)return {title:wheelLabel[wheel].toUpperCase(),subtitle:hardwareSubtitle(hw),options:[pressureBack,...hardwareActions(hw,quickPersonal(view),p.carry.hands,'road-hardware')]}
  if(wheel)tyres.push({id:'road-wheel-hardware',icon:'wheel',label:'Ступица и диск',detail:lift?'Машина на домкрате':'Снять колесо · физический ремонт',action:{kind:'road-service-page',page:{vehicle:road.id,section:'hardware',slot:wheel}}})
  if(wheel&&!lift&&page?.vehicle===road.id&&page.section==='pressure'&&page.slot===wheel)return {title:wheelLabel[wheel].toUpperCase(),subtitle:report?pressureText(report.pressure):'Читаем давление',options:[pressureBack,...pressureActions(report?.pressure,quickPersonal(view),p.carry.hands,'road-pressure')]}
  if(wheel&&!lift)tyres.push({id:'road-wheel-pressure',icon:'wheel',label:'Давление шины',detail:report?pressureText(report.pressure):'Замер и насос',action:{kind:'road-service-page',page:{vehicle:road.id,section:'pressure',slot:wheel}}})
  if(wheel&&!lift){
   if(!report)tyres.push(unavailable(wheelLabel[wheel]+' · шина '+roadWheelSize(road.kind),'wheel','road-wheel','Читаем установленную шину…'))
   else {
    const owned=quickPersonal(view),tools=owned.some(x=>x.v.definitionId==='garage_01')&&owned.some(x=>['garage_02','tools_04'].includes(x.v.definitionId)),held=(x:Owned|undefined)=>p.carry.hands>=2&&x?.root.kind!=='hands',spare=chooseTyre(owned.filter(x=>x.v.durability>report.value||report.pressure.punctured&&!x.v.tyrePunctured||report.pressure.band==='Спущена'&&tyrePressure(x.v)>=70),report.definitionId),patch=owned.find(x=>x.v.definitionId==='garage_06')
    const reason=report.assembly?'Снимите запаску целиком на домкрате':!tools?'Нужны домкрат и ключ':!spare?'Нет исправной подходящей шины '+report.size:held(spare)?'Освободите руки':undefined
    tyres.push({id:'road-wheel-replace',icon:'wheel',label:report.assembly?'Запаска M · '+report.value+'%':report.label+' · '+report.value+'%',detail:'Шина '+report.size+(spare?' · донор '+Math.floor(spare.v.durability)+'% · '+tyrePressureBand(tyrePressure(spare.v))+(spare.v.tyrePunctured?' · прокол':''):' · состояние установленной'),reason,action:!reason&&spare?item(spare,'UseItem',report.option):undefined})
    if(patch&&report.repairable)tyres.push({id:'road-wheel-patch',icon:'wheel',label:report.pressure.punctured?'Залатать прокол':'Латать шину '+report.size,detail:'Ремкомплект · до +20%, прокол герметизируется без накачивания',reason:!tools?'Нужны домкрат и ключ':held(patch)?'Освободите руки':undefined,action:tools&&!held(patch)?item(patch,'UseItem',report.option):undefined})
    if(report.brake)tyres.push(axleBrakeAction(report.brake,owned,p.carry.hands,'road-brakes'))
   }
  }
  const glazing:QuickOption[]=roadWindowOptions(w,id).map(o=>({id:o.op==='road-window-toggle'?'road-glass-toggle':'road-glass-smash',icon:'glass' as const,label:o.label,detail:o.tool??o.object,reason:o.reason,action:!o.reason?{kind:'room' as const,intent:exactIntentOf(o)}:undefined}))
  const doors:QuickOption[]=roadDoorOptions(w,id).map(o=>({id:o.op,icon:'exit',label:o.label,detail:o.tool??o.object,reason:o.reason,action:!o.reason?{kind:'room',intent:exactIntentOf(o)}:undefined}))
 const pane=view?.roadWindow
  if(!inside&&pane?.vehicle===road.id&&reachableRoadWindow(w,id,false)?.slot===pane.slot){const own=quickPersonal(view),tools=own.some(x=>x.v.definitionId==='tools_02')&&own.some(x=>x.v.definitionId==='tools_04'),spare=own.filter(x=>x.v.definitionId==='auto_20'&&x.v.durability>pane.condition).sort((a,b)=>b.v.durability-a.v.durability)[0],reason=pane.condition===100?'Стекло исправно':!tools?'Нужны отвёртка и гаечный ключ':!spare?'Нет исправного стекла':p.carry.hands>=2?'Освободите руки':undefined
   glazing.push({id:'road-glass-replace',icon:'glass',label:'Стекло · '+pane.condition+'%',detail:pane.label+(spare?' · заменить на '+Math.floor(spare.v.durability)+'%':pane.open?' · открыто / разбито':' · закрыто'),reason,action:!reason&&spare?item(spare,'UseItem',pane.option):undefined})}
  const fixed:QuickOption[]=roadFrontGlassOptions(w,id).map(o=>({id:o.op,icon:'glass',label:o.label,detail:o.tool??o.object,reason:o.reason,action:!o.reason?{kind:'room',intent:exactIntentOf(o)}:undefined}))
  const front=view?.roadFrontGlass
  if(!inside&&front?.vehicle===road.id&&reachableRoadFrontGlass(w,id)?.vehicle===road){const own=quickPersonal(view),tools=own.some(x=>x.v.definitionId==='tools_02')&&own.some(x=>x.v.definitionId==='tools_04'),spare=own.filter(x=>x.v.definitionId===front.definitionId&&x.v.durability>front.condition).sort((a,b)=>b.v.durability-a.v.durability)[0],reason=front.condition===100?'Лобовое стекло исправно':!tools?'Нужны отвёртка и гаечный ключ':!spare?'Нужно '+front.label.toLocaleLowerCase('ru'):p.carry.hands>=2&&spare.root.kind!=='hands'?'Освободите руки':undefined
   fixed.push({id:'road-front-replace',icon:'glass',label:front.label+' · '+(front.missing?'нет':front.condition+'%'),detail:spare?'Установить настоящий донор '+Math.floor(spare.v.durability)+'%':front.missing?'Стекло снято · открытый проём':front.condition===0?'Разбито · непогода':front.label,reason,action:!reason&&spare?item(spare,'UseItem',front.option):undefined})}
  const rear:QuickOption[]=roadRearGlassOptions(w,id).map(o=>({id:o.op,icon:'glass',label:o.label,detail:o.tool??o.object,reason:o.reason,action:!o.reason?{kind:'room',intent:exactIntentOf(o)}:undefined}))
  const rearReport=view?.roadRearGlass
  if(!inside&&rearReport?.vehicle===road.id&&reachableRoadRearGlass(w,id)?.slot===rearReport.slot){const own=quickPersonal(view),tools=own.some(x=>x.v.definitionId==='tools_02')&&own.some(x=>x.v.definitionId==='tools_04'),spare=own.filter(x=>x.v.definitionId===rearReport.definitionId&&x.v.durability>rearReport.condition).sort((a,b)=>b.v.durability-a.v.durability)[0],reason=rearReport.condition===100?'Заднее стекло исправно':!tools?'Нужны отвёртка и гаечный ключ':!spare?'Нужно '+rearReport.label.toLocaleLowerCase('ru'):p.carry.hands>=2&&spare.root.kind!=='hands'?'Освободите руки':undefined
   rear.push({id:'road-rear-replace',icon:'glass',label:rearReport.label+' · '+(rearReport.missing?'нет':rearReport.condition+'%'),detail:spare?'Установить настоящий донор '+Math.floor(spare.v.durability)+'%':rearReport.missing?'Стекло снято · открытый проём':rearReport.condition===0?'Разбито':rearReport.label,reason,action:!reason&&spare?item(spare,'UseItem',rearReport.option):undefined})}
  const lights:QuickOption[]=roadHeadlightOptions(w,id).map(o=>({id:o.op,icon:'light',label:o.label,detail:o.tool??o.object,reason:o.reason,action:!o.reason?{kind:'room',intent:exactIntentOf(o)}:undefined}))
  const lamp=view?.roadHeadlight
  if(!inside&&lamp?.vehicle===road.id&&reachableRoadHeadlight(w,id)?.side===lamp.side){const own=quickPersonal(view),tool=own.some(x=>x.v.definitionId==='tools_02'),spare=own.filter(x=>x.v.definitionId==='auto_19'&&x.v.durability>lamp.condition).sort((a,b)=>b.v.durability-a.v.durability)[0],reason=lamp.on?'Выключите фары':lamp.condition===100?'Лампа исправна':!tool?'Нужна отвёртка':!spare?'Нужна исправная лампа фары':p.carry.hands>=2&&spare.root.kind!=='hands'?'Освободите руки':undefined;lights.push({id:'road-lamp-replace',icon:'light',label:lamp.label+' · '+lamp.condition+'%',detail:spare?'Физическая замена на '+Math.floor(spare.v.durability)+'%':lamp.label,reason,action:!reason&&spare?item(spare,'UseItem',lamp.option):undefined})}
  const shock=wheel?shockAction(view?.roadShock?.vehicle===road.id&&view.roadShock.slot===wheel?view.roadShock:undefined,quickPersonal(view),p.carry.hands,'road-shock'):undefined
  const accessExhaust=!inside&&roadMufflerReach(w,id,road),exhaust=accessExhaust?exhaustAction(view?.roadMuffler?.vehicle===road.id?view.roadMuffler:undefined,quickPersonal(view),p.carry.hands,'road-muffler'):undefined
  const damage=atBed&&roadBlocked?[cargoDamageAction(view?.cargoRepair?.root===key?view.cargoRepair:undefined,quickPersonal(view),p.carry.hands)]:[]
  const options=[...towRows,seat,...beltRows,canFuel,station,cargo,...foldRows,...damage,...locking,...doors,...tyres,...glazing,...fixed,...rear,...lights,...electrical,...(close&&access?[{id:'cargo-close',icon:'cargo' as const,label:spec.cargo.bedEnd===undefined?'Закрыть отсек':'Закончить осмотр',detail:close.label,action:{kind:'room' as const,intent:exactIntentOf(close)}}]:[])]
  if(wheel){const essentials=[...towRows,...tyres,...(shock?[shock]:[])],other=[...options.filter(o=>!essentials.some(e=>e.id===o.id)&&(!o.reason||(o.id==='cargo'||o.id==='cargo-volume-repair'||o.id==='rear-fold'))),...(exhaust?[exhaust]:[])];if(page?.vehicle===road.id&&page.section==='wheel-other'&&page.slot===wheel)return {title:roadVehicleLabel(road).toUpperCase(),subtitle:'Остальные доступные действия',options:[pressureBack,...other]};const extra=essentials.length+other.length<=8?other:[{id:'road-wheel-other',icon:'hood' as const,label:'Другие действия',detail:'Двери, окна, груз и остальные доступные узлы',action:{kind:'road-service-page' as const,page:{vehicle:road.id,section:'wheel-other' as const,slot:wheel}}}];return {title:roadVehicleLabel(road).toUpperCase(),subtitle:lift?'Машина на домкрате · завершите работу':wheelLabel[wheel]+' · ходовая часть',options:[...essentials,...extra]}}
  return {title:roadVehicleLabel(road).toUpperCase(),subtitle:(road.locked?'ЗАПЕРТ · ':'')+'Бензин '+fuelLitres(road.fuelMl)+' / '+fuelLitres(spec.tank)+' · состояние '+road.condition+'%'+(road.fuelMl>spec.tank?' · старый остаток топлива, сначала расходуйте':''),options:exhaust?[...options.filter(o=>!o.reason||(o.id==='cargo'||o.id==='cargo-volume-repair'||o.id==='rear-fold')||towRows.some(t=>t.id===o.id)),exhaust]:shock?[...options.filter(o=>!o.reason||o.id.startsWith('road-wheel')||o.id==='road-brakes'||(o.id==='cargo'||o.id==='cargo-volume-repair'||o.id==='rear-fold')||towRows.some(t=>t.id===o.id)),shock]:towRows.length?options.filter(o=>!o.reason||(o.id==='cargo'||o.id==='cargo-volume-repair'||o.id==='rear-fold')||towRows.some(t=>t.id===o.id)):options}
 }
 const privateItems=quickPersonal(view),hands=p.carry.hands
 const vanLift=liftedVehicle(w),vanHw=view?.vanHardware&&view.vanHardware.slot===shockVan?view.vanHardware:undefined
 if(shockVan&&page?.vehicle==='van'&&page.section==='hardware'&&page.slot===shockVan)return {title:wheelLabel[shockVan].toUpperCase()+' · ФУРГОН',subtitle:hardwareSubtitle(vanHw),options:[pressureBack,...hardwareActions(vanHw,privateItems,hands,'van-hardware')]}
 if(shockVan&&!vanLift&&page?.vehicle==='van'&&page.section==='pressure'&&page.slot===shockVan){const r=view?.vanWheel?.slot===shockVan?view.vanWheel:undefined;return {title:wheelLabel[shockVan].toUpperCase()+' · ФУРГОН',subtitle:r?pressureText(r.pressure):'Читаем давление',options:[pressureBack,...vanTyreActions(r,privateItems,hands),...pressureActions(r?.pressure,privateItems,hands,'van-pressure')]}}
 const water=privateItems.find(x=>!!x.v.fluid&&waterTypes.includes(x.v.fluid.type)&&x.v.fluid.ml>0&&x.v.fluid.quality>=80&&freshness(x.v)!=='spoiled')
 const food=privateItems.find(x=>freshness(x.v)!=='spoiled'&&(x.v.cooked||x.v.ration||['eat','openCan'].includes(definition(x.v.definitionId).action)))
 const light=privateItems.find(x=>['power_13','power_14'].includes(x.v.definitionId)&&x.v.active)??privateItems.find(x=>['power_13','power_14'].includes(x.v.definitionId)&&x.v.charge>0)
 const notRead=view?undefined:'Проверяем личные вещи…'
 const held=(x:Owned|undefined)=>hands>=2&&x?.root.kind!=='hands'?'Освободите руки':undefined
 const fuelCan=privateItems.filter(x=>x.v.fluid?.type==='garage_08'&&x.v.fluid.ml>0&&definition(x.v.definitionId).action==='fill').sort((a,b)=>b.v.fluid!.ml-a.v.fluid!.ml)[0]
 const pump=reachablePumps(w,id).find(s=>s.kinds.petrol)
 const station=!!pump&&stationStock(w,pump,'petrol')
 const emptyCan=privateItems.find(x=>x.v.definitionId==='garage_07'&&!x.v.ration&&(!x.v.fluid||x.v.fluid.type==='garage_08')&&(x.v.fluid?.ml??0)<definition(x.v.definitionId).liquidMl)
 const tank=w.vehicleStatus?.fuelMl,vanSpec=vanClassSpec(w)
 const fill:QuickOption={id:'fill-can',icon:'pump',label:'Наполнить тару',detail:emptyCan?definition(emptyCan.v.definitionId).name+' · бензин из колонки':'До 5 л за действие',action:emptyCan&&pump?item(emptyCan,'Refill','station-petrol'):undefined,
  reason:seated?'Сначала выйдите':!pump?'Подойдите к колонке':!station?'Колонка пуста':notRead??(!emptyCan?'Нужна подходящая канистра с местом':held(emptyCan))}
 if(near){
  const locked=vanLocked(w)
  const seat=quickVehicleInteraction(w,id)
  const seatOption:QuickOption=crankVan?{id:'van-crank',icon:'seat',label:crankVan.label,detail:crankVan.detail??'',action:{kind:'vehicle',ticket:crankVan}}:seat?{id:'seat',icon:seated?'exit':'seat',label:seated?'Выйти':locked?(seat.reason?'Заперт':'Отпереть'):seat.label.startsWith('Установить батарею')?'Батарея':seat.label.startsWith('Сесть пассажиром')||w.driver?'Пассажир':'За руль',detail:seat.label,reason:seat.reason,action:!seat.reason?{kind:'vehicle',ticket:{context:seat.context,label:seat.label}}:undefined}:unavailable('За руль','seat','seat','Подойдите к свободной стороне')
  const walkReach=w.geo?nearVanHull(w,p):distance(p,van)<=1.4
  const common=seated?'Сначала выйдите':!parked?'Остановите фургон и выйдите':!walkReach||!visible(w,p,van,false)?'Подойдите вплотную к фургону':undefined
  const fuel=qualified({id:'refuel',icon:'can',label:'Из канистры',detail:fuelCan?definition(fuelCan.v.definitionId).name+' · '+fuelLitres(fuelCan.v.fluid!.ml)+' · до 1 л за действие':'Заправить из личной тары',action:fuelCan?item(fuelCan):undefined},
   common??(tank!==undefined&&tank>=vanSpec.tank?'Бак заполнен':notRead??(!fuelCan?'Нет доступной тары с бензином':held(fuelCan))))
  const pumpChoices=pumpOptions(w,id).filter(o=>o.op==='refuel')
  const atPump=pumpChoices.find(o=>!o.reason)??pumpChoices[0]
  const stationOption:QuickOption=atPump?{id:'station',icon:'pump',label:'Заправка АЗС',detail:atPump.tool??atPump.label,reason:atPump.reason,action:!atPump.reason?{kind:'room',intent:exactIntentOf(atPump)}:undefined}:
   unavailable('Заправка АЗС','pump','station',seated?'Сначала выйдите':'Подгоните фургон к колонке')
  const hoodTicket=vanHoodPrompt(w,id,true),closeTicket=vanHoodPrompt(w,id,true,true),hood:QuickOption={id:'hood',icon:'hood',label:vanHoodOpen(w)?'Капот · узлы':'Капот',detail:vanHoodOpen(w)?'Капот открыт · осмотр и обслуживание':'Открыть капот и осмотреть узлы',reason:seated?'Сначала выйдите':!parked?'Остановите фургон и выйдите':locked?'Фургон заперт':!hoodNear?'Подойдите к передней части фургона':!hoodTicket?'Нет доступа к капоту':undefined,action:hoodTicket?{kind:'hood',ticket:hoodTicket}:undefined}
  const closeHood:QuickOption={id:'hood-close',icon:'hood',label:'Закрыть капот',detail:'Закрыть настоящий капот фургона',action:closeTicket?{kind:'vehicle',ticket:closeTicket}:undefined,reason:closeTicket?undefined:'Подойдите к открытому капоту'}
  const cargoAt=(key:string)=>!!view&&(view.roots.some(r=>r.kind==='vehicle'&&r.id===key&&!r.unavailable)||view.contacts.some(c=>c.id===key&&!c.reason))
  const cargo=cargoAt('van/trunk'),glove=cargoAt('van/glove'),vanBlocked=view?.cargoRepair?.root==='van/trunk'?view.cargoRepair.blocked:w.vehicleStatus?.cargoBlocked
  const trunk:QuickOption={id:'cargo',icon:'cargo',label:!cargo&&glove?'Бардачок':'Багажник',detail:cargo?(vanBlocked?'Задние двери · '+fuelLitres(Math.floor(vanSpec.cargo.capacityMl*(100-vanBlocked)/100))+' из '+fuelLitres(vanSpec.cargo.capacityMl)+' · смят':'Задние двери · '+fuelLitres(vanSpec.cargo.capacityMl)+(vanSpec.cargo.capacityMl>540000?' · '+vanSpec.cargo.maxLoadG/1000+' кг':'')):glove?'Передняя боковая дверь':'Физические грузовые отделения',reason:seated?'Сначала выйдите':!parked?'Остановите фургон и выйдите':locked?'Фургон заперт':notRead??(!cargo&&!glove?'Подойдите к задним дверям или бардачку':undefined),action:{kind:'cargo'}}
  const lights:QuickOption[]=vanHeadlightOptions(w,id).map(o=>({id:o.op,icon:'light',label:o.label,detail:o.tool??o.object,reason:o.reason,action:!o.reason?{kind:'room',intent:exactIntentOf(o)}:undefined}))
  const lamp=view?.vanHeadlight
  if(!seated&&lamp&&vanLamp?.side===lamp.side){const tool=privateItems.some(x=>x.v.definitionId==='tools_02'),spare=privateItems.filter(x=>x.v.definitionId==='auto_19'&&x.v.durability>lamp.condition).sort((a,b)=>b.v.durability-a.v.durability)[0],reason=lamp.on?'Выключите фары':lamp.condition===100?'Лампа исправна':!tool?'Нужна отвёртка':!spare?'Нужна исправная лампа фары':held(spare);lights.push({id:'van-lamp-replace',icon:'light',label:lamp.label+' · '+lamp.condition+'%',detail:spare?'Физическая замена на '+Math.floor(spare.v.durability)+'%':lamp.label,reason,action:!reason&&spare?item(spare,'UseItem',lamp.option):undefined})}
  const stored:QuickOption[]=vanLegacySpareOptions(w,id).map(o=>({id:o.op,icon:'wheel',label:o.label,detail:o.tool??o.object,reason:o.reason,action:!o.reason?{kind:'room',intent:exactIntentOf(o)}:undefined}));const vanMain=[...towRows,seatOption,...beltRows,hood,...(vanHoodOpen(w)?[closeHood]:[]),fuel,stationOption,fill,trunk,...(vanBlocked&&nearVanRear(w,p)?[cargoDamageAction(view?.cargoRepair?.root==='van/trunk'?view.cargoRepair:undefined,privateItems,hands)]:[]),...lights,...stored]
  if(shockVan){
   const essential:QuickOption[]=[...towRows,shockAction(view?.vanShock?.slot===shockVan?view.vanShock:undefined,privateItems,hands,'van-shock'),axleBrakeAction(view?.vanBrake?.slot===shockVan?view.vanBrake:undefined,privateItems,hands,'van-brakes'),...(!vanLift?[{id:'van-wheel-page',icon:'wheel' as const,label:'Шина и давление',detail:view?.vanWheel?.slot===shockVan?pressureText(view.vanWheel.pressure):'Замена, ремонт, насос',action:{kind:'road-service-page' as const,page:{vehicle:'van',section:'pressure' as const,slot:shockVan}}}]:[]),{id:'van-wheel-hardware',icon:'wheel',label:'Ступица и диск',detail:vanLift?'Фургон на домкрате':'Снять колесо · физический ремонт',action:{kind:'road-service-page',page:{vehicle:'van',section:'hardware',slot:shockVan}}}]
   const other=vanMain.filter(o=>!towRows.some(t=>t.id===o.id)&&(!o.reason||(o.id==='cargo'||o.id==='cargo-volume-repair')))
   if(page?.vehicle==='van'&&page.section==='wheel-other'&&page.slot===shockVan)return {title:'ФУРГОН',subtitle:'Остальные доступные действия',options:[pressureBack,...other]}
   return {title:'ФУРГОН',subtitle:vanLift?'Фургон на домкрате · завершите работу':wheelLabel[shockVan]+' · ходовая часть',options:[...essential,...(essential.length+other.length<=8?other:[{id:'van-wheel-other',icon:'hood' as const,label:'Другие действия',detail:'Остальные доступные узлы',action:{kind:'road-service-page' as const,page:{vehicle:'van',section:'wheel-other' as const,slot:shockVan}}}])]}
  }
  return {title:'ФУРГОН',subtitle:locked?'Фургон заперт':tank!==undefined?'Бензин '+fuelLitres(tank)+' / '+fuelLitres(vanSpec.tank):'Транспорт рядом',options:exhaustVan?[...vanMain.filter(o=>!o.reason||(o.id==='cargo'||o.id==='cargo-volume-repair')||towRows.some(t=>t.id===o.id)),exhaustAction(view?.vanMuffler,privateItems,hands,'van-muffler')]:towRows.length?vanMain.filter(o=>!o.reason||(o.id==='cargo'||o.id==='cargo-volume-repair')||towRows.some(t=>t.id===o.id)):vanMain}
 }
 return {title:'БЫСТРЫЕ ДЕЙСТВИЯ',subtitle:'Личные вещи и местные ресурсы',options:[...towRows,
  qualified({id:'drink',icon:'water',label:'Выпить',detail:water?definition(water.v.definitionId).name+' · '+fuelLitres(water.v.fluid!.ml)+' чистой воды':'100 мл из своей ёмкости',action:water?item(water):undefined},p.water>=100?'Жажды нет':notRead??(!water?'Нет доступной чистой воды':held(water))),
  qualified({id:'food',icon:'food',label:'Перекусить',detail:food?definition(food.v.definitionId).name:'Одна готовая порция',action:food?item(food):undefined},p.food>=100?'Вы сыты':notRead??(!food?'Нет готовой пригодной еды':held(food))),
  qualified({id:'light',icon:'light',label:light?.v.active?'Выключить свет':'Фонарь',detail:light?definition(light.v.definitionId).name:'Личный электрический фонарь',action:light?item(light):undefined},notRead??(!light?'Нет доступного заряженного фонаря':held(light))),
  ...(pump?[fill]:[])
 ]}
}
