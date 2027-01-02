import {vanClassSpec} from '../worldgen/road-prototypes.ts'
import {mufflerDefs} from '../worldgen/vehicle-exhaust.ts'
import {rearGlassDefs} from '../worldgen/road-rear-glass.ts'
import {frontGlassDefs} from '../worldgen/road-front-glass.ts'
import {setRoadLock,roadKeyLabel} from './road-lock.ts'
import {practice,talent,level} from '../characters/growth.ts'
import {repaired} from '../characters/work.ts'
import {definition,fuelTypes} from './catalog.ts'
import {consume,issue,move,touch} from './ledger.ts'
import {carrying,ground,owned,wear,reservedWeapon} from './actors.ts'
import {drain,refill,useUnit,drink} from './care.ts'
import {vanLocked,lockGeneration,setVanLock} from './van-lock.ts'
import {nearVanHull} from '../worldgen/van-resources.ts'
import {coolingTemperature} from '../worldgen/van-cooling.ts'
import {installGenerator,fuelGenerator} from './generator.ts'
import {boostBattery} from '../worldgen/van-electrical.ts'
import {serviceVanWindow} from './van-window-service.ts'
import {inspectVanStartingGear} from './van-workshop.ts'
import {install} from './state.ts'
import {visible,type World} from '../sim.ts'
import {nearbyFixtures,portalOptions} from '../interiors/actions.ts'
import {change,localWalls} from '../worldgen/scene.ts'
import {distance} from '../worldgen/spatial.ts'
import type {Thing} from './model.ts'
import {cartId,cartWheel} from './cart-service.ts'

const clamped=(v:number)=>Math.min(100,Math.max(0,v))
function at(w:World,id:string,i:number){
 const p=w.players[id],site=w.sites[i]
 return (i===1&&w.geo?nearVanHull(w,p):distance(p,site)<=1.4)&&visible(w,p,site,false)
}
export function salvage(w:World,id:string,v:Thing){
 if(v.definitionId===cartId)return 'Оставьте пустую тележку на земле и снимите колесо в ремесле'
 if(v.definitionId==='camp_16')return 'Колышки предназначены для разметки лагеря'
 if(v.definitionId===cartWheel)return 'Колесо предназначено для ремонта тележки'
 if(v.ration)return 'Сначала съешьте или передайте походный набор'
 if(reservedWeapon(w,id,v)||v.contents.length||v.magRounds||v.fluid||v.bound||v.keyOwner||['signal_01','power_05','clinic_05','clinic_12','clinic_06','auto_01'].includes(v.definitionId))return 'RESERVED'
 const d=definition(v.definitionId)
 if(d.massG<40||['salvage','fresh','snack','pantry','cans'].includes(d.tag))return 'INCOMPATIBLE'
 const s=w.store!,p=w.players[id]
 if(!consume(s,v))return 'NO_STOCK'
 const b=ground(s,p,'Детали')
 const textile=['wear','guard','wash','carry'].includes(d.tag)
 const material=textile?'salvage_01':d.massG>=320?'salvage_11':'salvage_12'
 const max=talent(p,'mechanics',10)&&d.tag==='auto'?6:5
 issue(s,b,material,Math.max(1,Math.min(max,Math.floor(d.massG/definition(material).massG))),w.t)
 p.cleanliness=clamped((p.cleanliness??0)+4)
 return ''
}
export function work(w:World,id:string,v:Thing,other?:Thing):string|undefined{
 const s=w.store!,p=w.players[id],d=definition(v.definitionId),a=d.action
 if(a==='repair'||a==='mend'){
  const target=other??owned(s,id).find(x=>v!==x&&x.definitionId!==cartId&&x.definitionId!==cartWheel&&x.durability<(x.maxDurability??100))
  if(!target||target===v||target.durability>=(target.maxDurability??100))return 'Выберите изношенный предмет'
  if(target.definitionId===cartId||target.definitionId===cartWheel)return 'Для тележки нужен отдельный рецепт и донорское колесо'
  const before=target.durability
  let limit=target.maxDurability??100
  if(before<Math.min(35,Math.max(0,limit-5))&&!target.severeRepair){
   limit=Math.max(5,limit-5);target.maxDurability=limit;target.severeRepair=true
  }
  // Level seven restores extra resource only after a genuine ordinary
  // tool repair of an actual auto part, not installation/mending or other
  // items. The same finite tool wear and existing damage cap still apply.
  const extra=a==='repair'&&definition(target.definitionId).tag==='auto'&&level(p,'mechanics')>=7?6:0
  target.durability=Math.min(limit,clamped(before+(a==='repair'?8:12)+extra))
  repaired(w,id,target,before)
  if(target.durability>=Math.min(35,Math.max(0,limit-5)))delete target.severeRepair
  touch(s,target)
  if(a==='mend'){
   if(level(p,'repair')>=3&&before<50&&v.definitionId==='salvage_03')wear(s,v,1)
   else useUnit(s,v)
  }else wear(s,v,talent(p,'mechanics',4,1)?1:2)
  return ''
 }
 if(a==='dismantle'){
  if(!other||v===other)return 'Выберите предмет для разбора'
  const error=salvage(w,id,other)
  if(!error)wear(s,v,2)
  return error
 }
 if(a==='measure'||a==='diagnose'){
  if(v.definitionId==='tools_16'&&!other&&at(w,id,1)&&w.geo){
   if(vanLocked(w))return 'Фургон заперт'
   if(w.driver)return 'Нужен остановленный фургон рядом'
   return inspectVanStartingGear(w,id,true,v)
  }
  const check=other??(at(w,id,1)?s.items[s.equipment.auto_01]:undefined)
  const detail=check?definition(check.definitionId).name+' · ресурс '+Math.round(check.durability)+'% · заряд '+Math.round(check.charge):
   'Груз '+Math.round(p.carry.massG)+' г · рукам доступно '+(2-p.carry.hands)+' мест'
  p.notes=[...(p.notes??[]),detail].slice(-30)
  wear(s,v,.25);return ''
 }
 if(a==='unlock'){
  if(v.definitionId==='pocket_02'){
   if(w.geo&&roadKeyLabel(v.keyOwner)){const car=w.roadVehicles?.find(a=>a.id===v.keyOwner);return car?setRoadLock(w,id,car,'unlock',car.revision,v):'Нет автомобиля этого ключа'}
   if(w.geo)return setVanLock(w,id,'unlock',lockGeneration(w),v)
   if(!at(w,id,1)||v.keyOwner!=='van')return 'Нужен фургон этого ключа'
   const b=s.roots['van/glove']
   b.open=true;touch(s,b)
   p.notes=[...(p.notes??[]),'Фургон · доступ подтверждён'].slice(-30)
   return ''
  }
  if(!v.keyOwner)return 'KEY'
  for(const e of localWalls(w,p)){
   const unlock=portalOptions(w,id,e).find(x=>x.op==='unlock'&&!x.reason&&e.key===v.keyOwner)
   if(unlock){unlock.execute();return ''}
  }
  const b=nearbyFixtures(w,p).find(a=>a.key===v.keyOwner)
  if(!b)return 'KEY'
  change(w,b.id,{unlocked:true,open:true});return ''
 }
 const base=s.base
 if(['brace','fasten','glaze','curtain'].includes(a)){
  const walled=localWalls(w,p).filter(e=>portalOptions(w,id,e).length||e.kind==='window'&&distance(p,e.a)<1.4)
  const piece=walled.find(e=>e.kind===(a==='glaze'||a==='curtain'?'window':'door'))
  if(!piece)return a==='glaze'||a==='curtain'?'Подойдите к окну':'Подойдите к двери'
  const old=w.geo!.changes[piece.id]??{}
  if(a==='glaze'){
   if(!old.broken)return 'NO_NEED'
   change(w,piece.id,{broken:false,open:false})
  }else if(a==='curtain'){
   if(old.curtain)return 'NO_NEED'
   change(w,piece.id,{curtain:true})
  }else{
   if((old.strength??0)>=120||old.open)return 'Сначала закройте дверь без укреплений'
   change(w,piece.id,{strength:Math.min(120,(old.strength??0)+(a==='brace'?level(p,'building')>=3?55:40:12))})
  }
  base.defence++;useUnit(s,v);return ''
 }
 if(a==='connect'&&d.id==='power_15'&&w.geo)return installGenerator(w,id,v)
 if(a==='wire'||a==='connect'){
  if(!at(w,id,0))return 'Подойдите к малому контуру прачечной'
  if(a==='wire'&&!w.power)return 'NO_POWER'
  const status=install(w,id,v)
  if(status)return status
  if(a==='wire')base.wire++
  else if(d.id!=='power_05')base.heat++
  return ''
 }
}
export function garage(w:World,id:string,v:Thing,option?:string):string|undefined{
 const s=w.store!,d=definition(v.definitionId),van=s.van
 if(d.action==='fill'&&!v.fluid)return refill(w,id,v)
 if(d.action==='fill'&&v.fluid&&!fuelTypes.includes(v.fluid.type))return drink(w,id,v)
 if(!['install','service','boost','tow','refuel','fill'].includes(d.action))return
 if(w.geo&&['auto_02','auto_09','auto_06','auto_07'].includes(d.id))return 'Откройте капот · выберите реальный узел'
 if(w.geo&&d.id==='auto_12')return 'Подойдите к нужному колесу · V: заменить амортизатор'
 if(w.geo&&mufflerDefs.some(k=>k===d.id))return 'Подойдите сзади к подходящему автомобилю · V: заменить'
 if(w.geo&&d.id==='auto_19')return 'Подойдите к соответствующей фаре · V: заменить'
 if(rearGlassDefs.some(k=>k===d.id))return 'Подойдите к заднему стеклу подходящего автомобиля · V: заменить'
 if(frontGlassDefs.some(k=>k===d.id))return 'Подойдите к лобовому стеклу подходящего автомобиля · V: заменить'
 if(v.fluid?.type==='garage_09'&&w.geo)return fuelGenerator(w,id,v)
 if(v.fluid?.type==='garage_09'&&at(w,id,0)){
  const amount=Math.min(v.fluid.ml,1000,Math.max(0,20000-van.diesel))
  if(!s.equipment.power_15)return 'Нужен подключённый генератор'
  if(!amount||!drain(s,v,amount))return 'NO_VOLUME'
  van.diesel+=amount
  return ''
 }
 if(w.geo&&d.action==='tow')return 'Поставьте две машины друг за другом · V у точек крепления'
 if(w.geo&&d.id==='auto_18')return 'Подойдите к колесу M · V: цельная запаска на домкрате'
 if(w.geo&&['auto_13','auto_17','auto_30','auto_31'].includes(d.id))return 'Подойдите к нужному колесу · V: ступица и диск на домкрате'
 if(w.geo&&(d.tag==='auto'&&d.number>=14&&d.number<=16||['garage_03','garage_05','garage_06'].includes(d.id)))return 'Подойдите к нужному колесу · V: шина, давление и ремонт'
 if(!at(w,id,1)||w.driver)return 'Нужен остановленный фургон рядом'
 if(w.geo&&vanLocked(w)&&!(v.fluid?.type==='garage_08'||d.id==='auto_11'||d.tag==='auto'&&d.number>=14&&d.number<=16||d.id==='garage_06'||d.action==='tow'))return 'Фургон заперт · откройте капот из доступного салона'
 if(w.geo&&d.id==='auto_20')return serviceVanWindow(w,id,v,option)
 if(w.geo&&d.id==='auto_11')return 'Подойдите к колесу нужной оси · V: заменить тормоза'
 const battery=s.items[s.equipment.auto_01]
 switch(d.action){
  case 'install':{
   if(d.number>=14&&d.number<=16&&['S','M','L'][d.number-14]!==van.tyre)return 'Нужна шина '+van.tyre
   if(!carrying(s,id,'tools_04'))return 'Нужен ключ гаечный'
   if(w.geo&&['auto_05','auto_08'].includes(v.definitionId)&&coolingTemperature(w)>=95)return 'Мотор горячий · дайте ему остыть'
   return install(w,id,v)
  }
  case 'boost':
   if(w.geo)return boostBattery(w,id,v)
   if(battery.charge>=99)return 'NO_NEED'
   if(!w.fixed&&battery.durability)practice(w,id,{skill:'mechanics',op:'service',object:battery.id,source:'Восстановлен запуск',kind:'expert'})
   battery.charge=Math.min(100,battery.charge+(talent(w.players[id],'mechanics',6)?36:24))
   touch(s,battery);useUnit(s,v);w.fixed=battery.charge>=15&&battery.durability>0
   return ''
  case 'tow':
   if(van.tow)return 'NO_NEED'
   if(move(s,v,s.roots['van/installed']).code)return 'BUSY'
   van.tow=true;return ''
  case 'service':
   if(van.service>=100)return 'NO_NEED'
   van.service=clamped(van.service+(talent(w.players[id],'mechanics',10,1)?18:10))
   if(d.id==='garage_06')useUnit(s,v)
   else wear(s,v,1)
   return ''
  default:{
   const f=v.fluid
   if(!f)return 'EMPTY'
   const kind=['fuel','diesel','oil','coolant'][fuelTypes.indexOf(f.type)] as 'fuel'|'diesel'|'oil'|'coolant'
   if(kind==='diesel'||!kind)return 'Фургон принимает бензин'
   if(w.geo&&(kind==='coolant'||kind==='oil')&&coolingTemperature(w)>=95)return 'Мотор горячий · дайте ему остыть'
   const capacity={fuel:vanClassSpec(w).tank,oil:4500,coolant:6000}[kind]
   const amount=Math.min(f.ml,1000,Math.max(0,capacity-van[kind]))
   if(!amount||!drain(s,v,amount))return 'NO_VOLUME'
   van[kind]+=amount;return ''
  }
 }
}
