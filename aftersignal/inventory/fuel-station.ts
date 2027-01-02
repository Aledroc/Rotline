import {roadClassPrototype,vanClassSpec} from '../worldgen/road-prototypes.ts'
import {nearRoadHull,type RoadVehicle} from '../worldgen/road-vehicle-state.ts'
import {allowsLiquid,definition} from './catalog.ts'
import {freeHands,awake} from '../survival/model.ts'
import {fluid,isItem,limits,line,load,rootOf,item,touch} from './ledger.ts'
import {limit} from './actors.ts'
import {inAnyVehicle} from '../worldgen/van-seats.ts'
import {nearVanHull,vanStatus} from '../worldgen/van-resources.ts'
import {change,sceneOf,traversable,type Position} from '../worldgen/scene.ts'
import {nearbyFuelStations,stationStock,type FuelGrade,type FuelStation} from '../worldgen/fuel-sites.ts'
import type {World} from '../sim.ts'
import type {Thing} from './model.ts'
export const fuelName=(grade:FuelGrade)=>grade==='petrol'?'Бензин':'Дизель'
export const fuelDef=(grade:FuelGrade)=>grade==='petrol'?'garage_08':'garage_09'
export const fuelLitres=(ml:number)=>(ml/1000).toLocaleString('ru-RU',{maximumFractionDigits:3})+' л'
export function stationGrade(option?:string):FuelGrade|undefined{return option==='station-petrol'?'petrol':option==='station-diesel'?'diesel':undefined}
export function reachablePumps(w:World,id:string){
 const scene=sceneOf(w),p=w.players[id]
 if(!scene||!p?.online||!awake(p)||inAnyVehicle(w,id)||p.track||p.level)return []
 return nearbyFuelStations(scene,p).filter(s=>traversable(scene,w,p,s,'hand'))
}
function spend(w:World,s:FuelStation,grade:FuelGrade,ml:number){
 // Source and destinations change synchronously after all validations.
 // One immutable-per-action revision prevents two timed users consuming
 // the same final stock. All later stock stays in the existing save.
 const next={...w.geo!.changes[s.id]?.fuel,[grade]:stationStock(w,s,grade)-ml}
 change(w,s.id,{fuel:next})
}
export function refillStation(w:World,id:string,v:Thing,grade:FuelGrade){
 const ledger=w.store,p=w.players[id],def=definition(v.definitionId),liquid=fuelDef(grade)
 const s=reachablePumps(w,id).find(s=>s.kinds[grade])
 if(!ledger||!s)return 'Подойдите к колонке с нужным топливом'
 if(item(ledger,v.id)!==v||rootOf(ledger,v).owner!==id||v.durability<=0)return 'NO_ACCESS'
 if(v.ration||v.fluid&&v.fluid.type!==liquid||!['garage_07','camp_07'].includes(v.definitionId)||!allowsLiquid(def,liquid))return 'INCOMPATIBLE'
 if(!freeHands(p)&&rootOf(ledger,v).kind!=='hands')return 'NEED_HANDS'
 const path=line(ledger,v)
 if(path.some(x=>isItem(x)&&x.sealed))return 'SEALED'
 const old=v.fluid,stock=stationStock(w,s,grade),room=def.liquidMl-(old?.ml??0)
 if(!stock)return 'Колонка пуста'
 if(room<=0)return 'NO_VOLUME'
 const amount=Math.min(stock,room,5000),prior=load(ledger,id),next=amount+(old?.ml??0)
 v.fluid=fluid(liquid,next,((old?.quality??100)*(old?.ml??0)+amount*100)/next,
  ((old?.tempC??20)*(old?.ml??0)+amount*20)/next)
 v.fluid.warm=old?.warm??0
 const error=path.map(x=>limits(ledger,x)).find(Boolean)||(load(ledger,id)>Math.max(limit(p),prior)?'OVERLOAD':'')
 if(error){if(old)v.fluid=old;else delete v.fluid;return error}
 spend(w,s,grade,amount);touch(ledger,v)
 return ''
}
export function vanPumpReason(w:World,id:string,s:FuelStation){
 const p=w.players[id],scene=sceneOf(w),van=w.sites[1]
 if(!scene||!p||!s.kinds.petrol)return 'Нужен бензин'
 if(!stationStock(w,s,'petrol'))return 'Колонка пуста'
 if(!freeHands(p))return 'Освободите руку'
 if(w.driver||Math.abs(van.speed??0)>.05)return 'Сначала остановите фургон и выйдите'
 if(!nearVanHull(w,s,1.9)||!nearVanHull(w,p,2.2)||!traversable(scene,w,p,van,'hand')||
  !traversable(scene,w,s,van,'hand'))return 'Подгоните остановленный фургон к колонке'
 const status=w.store?vanStatus(w):w.vehicleStatus
 if((status?.fuelMl??0)>=vanClassSpec(w).tank)return 'Бак заполнен'
 return ''
}
export function refuelParkedVan(w:World,id:string,s:FuelStation){
 const ledger=w.store
 if(!ledger||!reachablePumps(w,id).includes(s))return 'Колонка недоступна'
 const reason=vanPumpReason(w,id,s)
 if(reason)return reason
 const amount=Math.min(stationStock(w,s,'petrol'),vanClassSpec(w).tank-ledger.van.fuel,5000)
 if(!amount)return 'NO_VOLUME'
 spend(w,s,'petrol',amount);ledger.van.fuel+=amount
 // Trigger the existing critical save and invalidate inventory views.
 const root=ledger.roots['van/installed'];if(root)touch(ledger,root);else ledger.rev++
 return ''
}

/** Real pump stock, independent car tank; timed room intent revalidates the
 * pump, actor, vehicle identity, access and parked state at completion. */
export function roadPumpReason(w:World,id:string,s:FuelStation,v:RoadVehicle){
 const p=w.players[id],scene=sceneOf(w)
 if(!scene||!p||!s.kinds.petrol||!w.roadVehicles?.includes(v))return 'Нужен бензин'
 if(!stationStock(w,s,'petrol'))return 'Колонка пуста'
 if(!freeHands(p)||inAnyVehicle(w,id))return 'Выйдите и освободите руку'
 if(v.driver||Math.abs(v.speed)>.05)return 'Остановите машину и выйдите'
 if(!nearRoadHull(v,s,1.9)||!nearRoadHull(v,p,2.2)||!traversable(scene,w,p,v,'hand')||!traversable(scene,w,s,v,'hand'))return 'Подгоните машину к колонке'
 if(v.fuelMl>=roadClassPrototype(w,v.kind).tank)return 'Бак заполнен'
 return ''
}
export function refuelParkedRoad(w:World,id:string,s:FuelStation,v:RoadVehicle){
 if(!w.store||!reachablePumps(w,id).includes(s))return 'Колонка недоступна'
 const reason=roadPumpReason(w,id,s,v);if(reason)return reason
 const amount=Math.min(stationStock(w,s,'petrol'),roadClassPrototype(w,v.kind).tank-v.fuelMl,5000)
 if(!amount)return 'NO_VOLUME'
 spend(w,s,'petrol',amount);v.fuelMl+=amount;v.revision++;w.store.rev++
 return ''
}
