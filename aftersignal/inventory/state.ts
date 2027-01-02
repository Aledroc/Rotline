import {validForage} from './forage.ts'
import {conditionResource} from './water-filter-state.ts'
import {initializeVanHardware,initializeRoadHardware} from '../worldgen/wheel-hardware.ts'
import {initializeVanShocks,initializeRoadShocks} from '../worldgen/vehicle-suspension.ts'
import {initializeVanMuffler,initializeRoadMufflers} from '../worldgen/vehicle-exhaust.ts'
import {initializeVanAir} from '../worldgen/engine-air.ts'
import {initializeRoadFans} from '../worldgen/road-cooling.ts'
import {initializeRoadIntake} from '../worldgen/road-electrical.ts'
import {initializeVanFeed} from '../worldgen/engine-feed.ts'
import {initializeRoadFeed} from '../worldgen/road-electrical.ts'
import {initializeVanHeadlights} from '../worldgen/van-headlights.ts'
import {initializeRoadHeadlights} from '../worldgen/road-headlights.ts'
import {initializeRoadRearGlass} from '../worldgen/road-rear-glass.ts'
import {initializeRoadFrontGlass} from '../worldgen/road-front-glass.ts'
import {initializeRoadLocks} from './road-lock.ts'
import {initializeRoadWindows} from '../worldgen/road-windows.ts'
import {initializeRoadOil} from '../worldgen/road-oil.ts'
import {initializeRoadCooling} from '../worldgen/road-cooling.ts'
import {initializeVanBrakes} from '../worldgen/van-brakes.ts'
import {initializeRoadBrakes} from '../worldgen/road-brakes.ts'
import {initializeRoadWheels} from '../worldgen/road-wheels.ts'
import {initializeRoadCargo,migrateVanClassCargo} from './road-cargo.ts'
import {usesGddVehicleClasses,vanClassSpec} from '../worldgen/road-prototypes.ts'
import {initializeRoadElectrical} from '../worldgen/road-electrical.ts'
import {initializeVanWindows} from '../worldgen/van-windows.ts'
import {initializeWheels} from '../worldgen/van-wheels.ts'
import {newId} from '../uuid.ts'
import {practice,level,talent} from '../characters/growth.ts'
import {logistical} from '../characters/work.ts'
import {freshness} from './climate.ts'
import {caravan} from './market.ts'
import {syncAllFixtureStock} from './fixture-stock.ts'
import {definition} from './catalog.ts'
import type {World} from '../sim.ts'
import type {Ledger,Root,Thing} from './model.ts'
import {addRoot,children,consume,inside,issue,ledger,move,personalRoots,rootOf,syncCells,touch,verify} from './ledger.ts'
import {carrying,collect,equip,ground,notify,onFoot,personal,pockets,owned,refresh,restoreBag,rollDrops,stow,updateCarry} from './actors.ts'
import {insertMagazineRounds,loosePistolRounds,packLoadedPistol} from './magazine.ts'
import data from '../data.json' with {type:'json'}

export const fixedSource=(i:number,box=false)=>'site/'+i+(box?'/case':'')
function initialSupplies(w:World,s:Ledger){
 for(const i of [0,2,3,4]){
  const place=w.sites[i],key=fixedSource(i)
  const src=addRoot(s,key,'site',place.id,{object:place.id})
  if(place.empty)continue
  for(const g of data.sites[i].guaranteed){
   if(i===4&&g.def!=='power_05')continue
   const v=issue(s,src,g.def,g.count)
   if(g.def==='pocket_02')v.keyOwner='van'
   v.source=src.id
  }
 }
 const cold=addRoot(s,fixedSource(4,true),'site','Аптечный холод')
 const stored=addRoot(s,'home/fridge','installed','Камера медикаментов')
 if(!w.caseTaken||w.stored){
  const box=issue(s,w.stored?stored:cold,'clinic_05')
  issue(s,box,'clinic_06');issue(s,box,'clinic_12').bound='lamp/sample'
  box.sealed=true;box.bound='lamp'
 }
 const van=addRoot(s,'van/installed','installed','Под капотом')
 const battery=issue(s,van,'auto_01')
 if(!w.fixed){battery.charge=3;battery.durability=37}
 s.equipment.auto_01=battery.id
 if(w.geo){ensureVanPart(s,'auto_03');ensureVanPart(s,'auto_04');ensureVanPart(s,'auto_05');ensureVanPart(s,'auto_08');ensureVanPart(s,'auto_11');initializeVanBrakes(w);s.van.engineCondition??=100;s.van.frontBody??=100;initializeWheels(s);initializeVanWindows(s)}
 addRoot(s,'van/glove','vehicle','Бардачок',{capacityMl:7000,lengthMm:400,searchMs:600})
 const trunk=addRoot(s,'van/trunk','vehicle','Багажник',{...vanClassSpec(w).cargo,searchMs:2400})
 if(w.geo){issue(s,trunk,'garage_01');issue(s,trunk,'garage_02')}
 const base=addRoot(s,'home/power','installed','Малый контур')
 if(w.power){
  const cell=issue(s,base,'power_05')
  cell.charge=w.charge
  s.equipment.power_05=cell.id
 }
 const clinic=w.sites[4],cart=ground(s,clinic.outside??{x:clinic.x,y:clinic.y-7.5},'Тележка у входа')
 issue(s,cart,'carry_12')
 addRoot(s,'workshop','shipment','Запас мастерской')
 addRoot(s,'delivered','shipment','Использовано')
}
export function legacyRemains(w:World,body:World['dead'][number]){
 const s=w.store!
 if(body.root)return s.roots[body.root]
 const root=addRoot(s,'body/'+(++s.serial),'remains','Оставленный рюкзак',{where:onFoot(body)})
 restoreBag(s,root,body.bag,[...(body.accessKeys??[])],w.t)
 body.root=root.id
 return root
}
export function initialize(w:World,secret?:string,legacy=false){
 if(!w.store){
  w.store=ledger(secret??newId());if(usesGddVehicleClasses(w))w.store.vehicleClassVersion=1
  initialSupplies(w,w.store)
  initializeRoadCargo(w,legacy);initializeRoadElectrical(w);initializeRoadWheels(w);initializeRoadBrakes(w);initializeRoadCooling(w);initializeRoadOil(w);initializeRoadWindows(w);initializeRoadLocks(w);initializeRoadFrontGlass(w);initializeRoadRearGlass(w);initializeRoadHeadlights(w);initializeVanHeadlights(w);initializeRoadFeed(w);initializeVanFeed(w);initializeRoadFans(w);initializeRoadIntake(w);initializeVanAir(w);initializeRoadMufflers(w);initializeVanMuffler(w);initializeRoadShocks(w);initializeVanShocks(w);initializeRoadHardware(w);initializeVanHardware(w)
 }
 caravan(w)
 for(const id of Object.keys(w.players))equip(w,id)
 for(const corpse of w.dead)legacyRemains(w,corpse)
 updateCarry(w)
 return w.store
}
export function readyActor(w:World,id:string){
 if(!w.store)initialize(w)
 return equip(w,id)
}
// Migration for geographic worlds saved before individual van parts existed.
function ensureVanPart(s:Ledger,def:string){
 if(s.equipment[def])return
 const root=s.roots['van/installed']
 if(!root)return
 const part=children(s,root).find(x=>x.definitionId===def)??issue(s,root,def)
 s.equipment[def]=part.id
}
export function restoreInventory(w:World,legacySedans?:ReadonlySet<string>){
 if(w.store){
  verify(w.store,legacySedans)
  if(!validForage(w))throw Error('Повреждено восстановление природного участка')
  for(const hold of Object.values(w.store.market?.holds??{})){
   const p=Object.hasOwn(w.players,hold.actor)?w.players[hold.actor]:undefined
   if(!p||p.vital.deceased||p.vital.life!==hold.life||level(p,'trade')<7)throw Error('Владелец брони лота не найден')
  }
 }
 const s=initialize(w,undefined,true)
 if(!usesGddVehicleClasses(w)&&s.vehicleClassVersion!==undefined)throw Error('Классы разных районов')
 initializeRoadCargo(w,true);migrateVanClassCargo(w);if(usesGddVehicleClasses(w))s.vehicleClassVersion=1;initializeRoadElectrical(w);initializeRoadWheels(w);initializeRoadBrakes(w);initializeRoadCooling(w);initializeRoadOil(w);initializeRoadWindows(w,legacySedans);initializeRoadLocks(w);initializeRoadFrontGlass(w);initializeRoadRearGlass(w);initializeRoadHeadlights(w);initializeVanHeadlights(w);initializeRoadFeed(w);initializeVanFeed(w);initializeRoadFans(w);initializeRoadIntake(w);initializeVanAir(w);initializeRoadMufflers(w);initializeVanMuffler(w);initializeRoadShocks(w);initializeVanShocks(w);initializeRoadHardware(w);initializeVanHardware(w)
 if(w.geo&&!w.driver){delete s.van.electricalLocked;delete s.van.oilLocked;delete s.van.feedLocked}
 if(w.geo){ensureVanPart(s,'auto_03');ensureVanPart(s,'auto_04');ensureVanPart(s,'auto_05');ensureVanPart(s,'auto_08');ensureVanPart(s,'auto_11');initializeVanBrakes(w);s.van.engineCondition??=100;s.van.frontBody??=100;initializeWheels(s);initializeVanWindows(s)}
 // Repair old first-section-only empty flags using already saved roots.
 // Do not touch items, tables or ownership during this compatibility pass.
 syncAllFixtureStock(w)
 for(const v of Object.values(s.items)){if(v.definitionId==='camp_08'&&v.filterMl===undefined)v.filterMl=conditionResource(v.durability);syncCells(s,v)}
 for(const p of Object.values(w.players)){delete p.packing}
 for(const b of Object.values(s.roots)){
  if(b.owner&&!Object.hasOwn(w.players,b.owner))throw Error('Владелец не найден')
 }
 for(const id of Object.keys(w.players)){
  const p=w.players[id],loaded=inside(s,personal(s,id,'loaded'))
  if(p.reloadMag){
   const reserve=s.items[p.reloadMag]
   if(!reserve||reserve.definitionId!=='ammo_08'||rootOf(s,reserve).owner!==id||!p.progress&&!p.reloading)
    throw Error('Некорректный резерв магазина')
  }
  const ammo=loaded.filter(i=>i.definitionId===(p.roundDef??'ammo_01')).reduce((n,v)=>n+v.count,0)
  if(loaded.some(v=>v.magRounds))throw Error('Магазин в оружии не распакован')
  if(ammo!==p.ammo+Math.max(0,p.hand)||loaded.filter(i=>i.definitionId===(p.magDef??'ammo_08')).length!==Number(p.inserted||p.hand>=0))
   throw Error('Несогласованный магазин')
 }
 for(const key of Object.keys(s.equipment))if(!s.items[s.equipment[key]])throw Error('Узел потерян · '+key)
 for(const body of w.dead)if(!s.roots[body.root!])throw Error('Потерян рюкзак')
 verify(s)
}
export function takeSite(w:World,id:string,i:number,box=false){
 const s=w.store!,source=s.roots[fixedSource(i,box)]
 if(!source?.contents.length)return false
 const picked=collect(w,id,source)
 const done=!source.contents.length
 if(done){
  if(box)w.caseTaken=true
  else w.sites[i].empty=true
  notify(w,id,'Взято · '+picked.join(', '))
 }
 return done
}
export function putCase(w:World,id:string){
 const s=w.store!
 const box=owned(s,id,'clinic_05').find(v=>v.sealed&&children(s,v).some(c=>c.definitionId==='clinic_12'))
 if(!box||!box.sealed||!['clinic_06','clinic_12'].every(k=>children(s,box).some(c=>c.definitionId===k))){
  notify(w,id,'Поместите препараты и хладоэлемент в кейс и защёлкните его');return false
 }
 if(move(s,box,s.roots['home/fridge']).code)return false
 const batch=children(s,box).find(c=>c.definitionId==='clinic_12')!
 if(freshness(batch)==='spoiled')w.spoiled=true
 logistical(w,id,'medicine',batch.id,'Термокейс с препаратами')
 refresh(w,id);w.stored=true
 return true
}
export function install(w:World,id:string,v:Thing){
 const s=w.store!,d=v.definitionId,van=d.startsWith('auto_')
 if(w.geo&&['auto_02','auto_09','auto_06','auto_07'].includes(d))return 'Откройте капот · выберите реальный узел'
 if(w.geo&&d==='auto_19')return 'Подойдите к соответствующей фаре · V: заменить'
 const dest=s.roots[van?'van/installed':'home/power'],old=s.items[s.equipment[d]]
 if(d==='auto_01'&&w.geo&&v.durability<10)return 'АКБ разрушена · замените батарею'
 if(v.durability<=0||d==='auto_01'&&v.charge<15||d==='power_05'&&v.charge<=0)return 'NO_CHARGE'
 if(move(s,v,dest).code)return 'NO_ACCESS'
 if(old)move(s,old,ground(s,van?(w.geo?w.players[id]:w.sites[1]):w.sites[0]))
 s.equipment[d]=v.id
 if(van&&(!old||old.durability<35||d==='auto_01'&&!w.fixed)){
  const p=w.players[id]
  if(level(p,'mechanics')>=7)v.durability=Math.min(v.maxDurability??100,v.durability+6)
  if(old&&talent(p,'mechanics',2,1)&&!old.prepared){
   issue(s,ground(s,p),'salvage_12',1,w.t);old.prepared=1
  }
  practice(w,id,{skill:'mechanics',op:'service',object:'van/'+d,source:'Рабочий узел · '+d,kind:'expert'})
 }
 if(d==='auto_01'){if(!w.fixed)logistical(w,id,d,v.id,'Стартерная батарея');w.fixed=true}
 if(d==='power_05'){
  if(!w.power)logistical(w,id,d,v.id,'Резервный блок')
  w.power=true;w.charge=v.charge
 }
 refresh(w,id);rollDrops(w)
 return ''
}
export function installSource(w:World,id:string,d:string){
 const v=carrying(w.store!,id,d)
 if(!v)return
 const error=install(w,id,v)
 if(error)notify(w,id,error)
}
function emptyInto(s:Ledger,b:Root,r:Root){
 for(const v of children(s,b))if(move(s,v,r,v.count,{internal:true}).code)throw Error('Не удалось передать '+v.id)
}
export function leavePack(w:World,id:string){
 const s=w.store!,p=w.players[id]
 const body={...onFoot(p),bag:p.bag,accessKeys:p.accessKeys,root:'body/'+(++s.serial)}
 const root=addRoot(s,body.root,'remains','Вещи погибшего',{where:onFoot(p)})
 for(const b of personalRoots(s,id)){
  emptyInto(s,b,root)
  delete s.roots[b.id]
 }
 w.dead.push(body)
 delete p.packing
}
export function recover(w:World,id:string,body:World['dead'][number]){
 if(!w.dead.includes(body)||body.down||body.converted||body.carrier||!w.players[id]?.online||w.players[id].hp<=0)return
 const s=w.store!,root=legacyRemains(w,body)
 if(root.unavailable)return
 collect(w,id,root)
 if(!root.contents.length){
  w.dead.splice(w.dead.indexOf(body),1)
  delete s.roots[root.id]
 }
 updateCarry(w)
}
export function recoverOffline(w:World,id:string,holder:string){
 const s=w.store!
 equip(w,holder)
 const p=w.players[holder]
 if(p.online||p.hp<=0)return
 const loaded=personal(s,holder,'loaded')
 for(const v of children(s,loaded)){
  if(stow(s,holder,v,v.count,1e9).code)move(s,v,personal(s,holder,'overflow'))
 }
 delete p.roundDef;delete p.magDef
 for(const b of pockets(s,holder))collect(w,id,b)
 refresh(w,holder)
 if(!Object.values(p.bag).some(Boolean))p.bag={}
}
/** Match the phases of reload.ts, keeping the very same magazine through a pause or death. */
export function balanceWeapon(w:World,id:string,previous=0,oldHand=-1){
 const s=w.store!,p=w.players[id],loaded=personal(s,id,'loaded')
 if(previous<750&&p.progress>=750&&oldHand>=0)packLoadedPistol(s,id,oldHand)
 for(const [key,required] of [['ammo_08',Number(p.inserted||p.hand>=0)],['ammo_01',p.ammo+Math.max(0,p.hand)]] as const){
  const count=()=>children(s,loaded).filter(v=>v.definitionId===key).reduce((a,v)=>a+v.count,0)
  while(count()>required){
   const v=children(s,loaded).find(v=>v.definitionId===key)!
   const n=Math.min(v.count,count()-required)
   if(stow(s,id,v,n,1e9).code)move(s,v,personal(s,id,'overflow'),n)
  }
  while(count()<required){
   const v=key==='ammo_08'&&p.reloadMag?s.items[p.reloadMag]:key==='ammo_01'?loosePistolRounds(s,id)[0]:carrying(s,id,key)
   if(v&&rootOf(s,v).owner!==id)throw Error('Запасной магазин недоступен')
   if(!v)throw Error('Нарушена сборка магазина')
   const n=Math.min(required-count(),v.count)
   if(move(s,v,loaded,n).code)throw Error('Не удалось загрузить магазин')
   if(key==='ammo_08'&&v.magRounds&&insertMagazineRounds(s,loaded,v,w.t))throw Error('Не удалось перенести патроны магазина')
  }
 }
 refresh(w,id)
}
export function spendRound(w:World,id:string){
 const s=w.store!,loaded=personal(s,id,'loaded')
 const v=children(s,loaded).find(v=>v.definitionId===(w.players[id].roundDef??'ammo_01'))
 if(!v||!consume(s,v))return false
 const gun=s.items[w.players[id].gunId??'']??carrying(s,id,'ranged_01')
 if(gun){
  const d=definition(gun.definitionId)
  if(d.tag==='ranged'&&d.number<=8){gun.durability=Math.max(0,gun.durability-.12);gun.dirt=Math.min(100,gun.dirt+.1);touch(s,gun)}
 }
 refresh(w,id)
 return true
}
