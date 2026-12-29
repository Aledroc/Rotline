import {definition,fuelTypes} from './catalog.ts'
import {consume,issue,move,touch} from './ledger.ts'
import {carrying,ground,owned,wear} from './actors.ts'
import {drain,refill,useUnit,drink} from './care.ts'
import {install} from './state.ts'
import {visible,type World} from '../sim.ts'
import {nearbyFixtures,portalOptions} from '../interiors/actions.ts'
import {change,localWalls} from '../worldgen/scene.ts'
import {distance} from '../worldgen/spatial.ts'
import type {Thing} from './model.ts'

const clamped=(v:number)=>Math.min(100,Math.max(0,v))
function at(w:World,id:string,i:number){
 const p=w.players[id],site=w.sites[i]
 return distance(p,site)<=1.4&&visible(w,p,site,false)
}
export function salvage(w:World,id:string,v:Thing){
 if(v.contents.length||v.fluid||v.bound||v.keyOwner||['signal_01','power_05','clinic_05','clinic_12','clinic_06','auto_01'].includes(v.definitionId))return 'RESERVED'
 const d=definition(v.definitionId)
 if(d.massG<40||d.tag==='salvage')return 'INCOMPATIBLE'
 const s=w.store!,p=w.players[id]
 if(!consume(s,v))return 'NO_STOCK'
 const b=ground(s,p,'Детали')
 const textile=['wear','guard','wash','carry'].includes(d.tag)
 const material=textile?'salvage_01':d.massG>=320?'salvage_11':'salvage_12'
 issue(s,b,material,Math.min(5,Math.floor(d.massG/definition(material).massG)),w.t)
 p.cleanliness=clamped((p.cleanliness??0)+4)
 return ''
}
export function work(w:World,id:string,v:Thing,other?:Thing):string|undefined{
 const s=w.store!,p=w.players[id],d=definition(v.definitionId),a=d.action
 if(a==='repair'||a==='mend'){
  const target=other??owned(s,id).find(x=>v!==x&&x.durability<100)
  if(!target||target===v||target.durability>=100)return 'Выберите изношенный предмет'
  target.durability=clamped(target.durability+(a==='repair'?8:12))
  touch(s,target)
  if(a==='mend')useUnit(s,v)
  else wear(s,v,2)
  return ''
 }
 if(a==='dismantle'){
  if(!other||v===other)return 'Выберите предмет для разбора'
  const error=salvage(w,id,other)
  if(!error)wear(s,v,2)
  return error
 }
 if(a==='measure'||a==='diagnose'){
  const check=other??(at(w,id,1)?s.items[s.equipment.auto_01]:undefined)
  const detail=check?definition(check.definitionId).name+' · ресурс '+Math.round(check.durability)+'% · заряд '+Math.round(check.charge):
   'Груз '+Math.round(p.carry.massG)+' г · рукам доступно '+(2-p.carry.hands)+' мест'
  p.notes=[...(p.notes??[]),detail].slice(-30)
  wear(s,v,.25);return ''
 }
 if(a==='unlock'){
  if(v.definitionId==='pocket_02'){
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
   change(w,piece.id,{strength:Math.min(120,(old.strength??0)+(a==='brace'?40:12))})
  }
  base.defence++;useUnit(s,v);return ''
 }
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
export function garage(w:World,id:string,v:Thing):string|undefined{
 const s=w.store!,d=definition(v.definitionId),van=s.van
 if(d.action==='fill'&&!v.fluid)return refill(w,id,v)
 if(d.action==='fill'&&v.fluid&&!fuelTypes.includes(v.fluid.type))return drink(w,id,v)
 if(!['install','service','boost','tow','refuel','fill'].includes(d.action))return
 if(v.fluid?.type==='garage_09'&&at(w,id,0)){
  const amount=Math.min(v.fluid.ml,1000,Math.max(0,20000-van.diesel))
  if(!s.equipment.power_15)return 'Нужен подключённый генератор'
  if(!amount||!drain(s,v,amount))return 'NO_VOLUME'
  van.diesel+=amount
  return ''
 }
 if(!at(w,id,1)||w.driver)return 'Нужен остановленный фургон рядом'
 const battery=s.items[s.equipment.auto_01]
 switch(d.action){
  case 'install':{
   if(d.number>=14&&d.number<=16&&['S','M','L'][d.number-14]!==van.tyre)return 'Нужна шина '+van.tyre
   if(!carrying(s,id,'tools_04'))return 'Нужен ключ гаечный'
   return install(w,id,v)
  }
  case 'boost':
   if(battery.charge>=99)return 'NO_NEED'
   battery.charge=Math.min(100,battery.charge+24)
   touch(s,battery);useUnit(s,v);w.fixed=battery.charge>=15&&battery.durability>0
   return ''
  case 'tow':
   if(van.tow)return 'NO_NEED'
   if(move(s,v,s.roots['van/installed']).code)return 'BUSY'
   van.tow=true;return ''
  case 'service':
   if(van.service>=100)return 'NO_NEED'
   van.service=clamped(van.service+10)
   if(d.id==='garage_06')useUnit(s,v)
   else wear(s,v,1)
   return ''
  default:{
   const f=v.fluid
   if(!f)return 'EMPTY'
   const kind=['fuel','diesel','oil','coolant'][fuelTypes.indexOf(f.type)] as 'fuel'|'diesel'|'oil'|'coolant'
   if(kind==='diesel'||!kind)return 'Фургон принимает бензин'
   const capacity={fuel:55000,oil:4500,coolant:6000}[kind]
   const amount=Math.min(f.ml,1000,Math.max(0,capacity-van[kind]))
   if(!amount||!drain(s,v,amount))return 'NO_VOLUME'
   van[kind]+=amount;return ''
  }
 }
}
