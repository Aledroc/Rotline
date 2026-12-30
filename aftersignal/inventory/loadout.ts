import {freeHands} from '../survival/model.ts'
import {definition} from './catalog.ts'
import {matchingAmmo} from './profiles.ts'
import {insertClipRounds,insertMagazineRounds,looseRounds,magazineSpare,packLoadedMagazine,packMagazine,pistolSpare} from './magazine.ts'
import {magazineSpec} from './magazine-spec.ts'
import {bin,children,line,mass,move,rootOf,touch,syncCells,used,volume} from './ledger.ts'
import {carrying,limit,owned,personal,refresh,stow} from './actors.ts'
import type {World} from '../sim.ts'
import type {Thing} from './model.ts'

export const guns=[
 [23,1.6,240,14,58,12,8],[38,1.4,420,17,70,6,0],[80,5,320,8,98,2,0],[70,4.5,780,10,96,5,0],
 [19,2.1,110,12,65,24,9],[65,.55,1150,46,105,5,11],[34,1.15,220,30,88,20,10],[29,1.5,140,24,90,20,10],
 [36,1.3,1350,16,8,1,0],[54,.9,2800,22,12,1,0]
].map(([damage,spread,cooldownMs,range,noise,capacity,mag],index)=>({
 damage,spread,cooldownMs,range,noise,capacity,pellets:index===2||index===3?10:1,mag:mag?'ammo_'+String(mag).padStart(2,'0'):'',
 round:matchingAmmo[index]
}))
export function weaponInfo(w:World,id:string){
 const p=w.players[id],armed=p.gunId?w.store?.items[p.gunId]:undefined
 return guns[armed?definition(armed.definitionId).number-1:0]
}
export function arm(w:World,id:string,v:Thing){
 const s=w.store!,p=w.players[id],d=definition(v.definitionId)
 if(p.cycleWeapon||p.singleLoad||p.longReload||p.magPrep)return 'BUSY'
 if(p.progress||p.reloading||(p.ammo||p.inserted)&&p.gunId!==v.id)return 'Сначала разрядите оружие'
 const dest=personal(s,id,d.slot&&d.slot!=='grip'?'body':'hands')
 if(v.parent===dest.id){
  if(p.ammo||p.inserted)return 'Сначала разрядите оружие'
  const result=stow(s,id,v,1,limit(p))
  if(!result.code&&p.gunId===v.id)delete p.gunId
  return result.code
 }
 if(dest.kind==='hands'&&d.hands>freeHands(p))return 'NEED_HANDS'
 const result=move(s,v,dest,1,{limit:limit(p)})
 if(!result.code){
  if(d.tag==='ranged')p.gunId=v.id
  else if(['pry','strike'].includes(d.action))delete p.gunId
 }
 return result.code
}
export function unload(w:World,id:string){
 const p=w.players[id],s=w.store!,loaded=personal(s,id,'loaded')
 if(p.progress||p.reloading||p.cycleWeapon||p.singleLoad||p.longReload||p.magPrep)return 'BUSY'
 const gun=p.gunId?s.items[p.gunId]:carrying(s,id,'ranged_01')
 const mag=p.magDef??(gun?.definitionId==='ranged_01'?'ammo_08':'')
 if(p.inserted&&magazineSpec(mag))packLoadedMagazine(s,id,mag,p.ammo-Number(p.chamber))
 for(const v of children(s,loaded)){
  if(stow(s,id,v,v.count,1e9).code)move(s,v,personal(s,id,'overflow'))
 }
 if(gun?.needsCycle){delete gun.needsCycle;touch(s,gun)}
 p.ammo=0;p.chamber=false;p.inserted=false;p.hand=-1
 delete p.magDef;delete p.roundDef
 refresh(w,id)
 return ''
}
/** Provisional instant swap for the non-pistol detachable magazines. */
function swapMagazine(w:World,id:string,spare:Thing,type:string,round:string){
 const p=w.players[id],s=w.store!,loaded=personal(s,id,'loaded'),spec=magazineSpec(type)
 const old=children(s,loaded).find(v=>v.definitionId===type),n=spare.magRounds??0
 if(!spec||!old||!n||spare.definitionId!==type||rootOf(s,spare).owner!==id)return 'INCOMPATIBLE'
 if(line(s,spare).some(v=>'sealed' in v&&v.sealed))return 'SEALED'
 const oldRounds=p.ammo-Number(p.chamber),ammo=definition(round)
 const stacks=children(s,loaded).filter(v=>v.definitionId===round)
 if(oldRounds<0||oldRounds>spec.capacity||stacks.reduce((sum,v)=>sum+v.count,0)<oldRounds)return 'INCOMPATIBLE'
 const finalVolume=used(s,loaded)-volume(s,old)-oldRounds*ammo.volumeMl+volume(s,spare)+n*ammo.volumeMl
 const finalMass=mass(s,loaded)-mass(s,old)-oldRounds*ammo.massG+mass(s,spare)
 if(finalVolume>loaded.capacityMl)return 'NO_VOLUME'
 if(finalMass>loaded.maxLoadG)return 'TOO_HEAVY'
 if(definition(spare.definitionId).lengthMm>loaded.lengthMm)return 'TOO_LONG'
 packMagazine(s,old,stacks,oldRounds)
 if(stow(s,id,old,1,1e9).code&&move(s,old,personal(s,id,'overflow')).code)throw Error('Не удалось убрать магазин')
 if(move(s,spare,loaded).code)throw Error('Не удалось установить магазин')
 if(insertMagazineRounds(s,loaded,spare,w.t))throw Error('Не удалось перенести патроны магазина')
 p.ammo=Number(p.chamber)+n;p.chamber=p.ammo>0;p.magDef=type;p.roundDef=round
 refresh(w,id)
 return ''
}
export function loadWeapon(w:World,id:string,supply?:Thing){
 const p=w.players[id],s=w.store!,gun=p.gunId?s.items[p.gunId]:carrying(s,id,'ranged_01')
 if(p.progress||p.reloading||p.cycleWeapon||p.singleLoad||p.longReload||p.magPrep)return 'BUSY'
 if(!gun||rootOf(s,gun).owner!==id||gun.durability<=0)return 'Сначала возьмите оружие'
 if(gun.needsCycle&&p.ammo>0)return 'Требуется передёрнуть затвор · R'
 const spec=guns[definition(gun.definitionId).number-1]
 const loaded=personal(s,id,'loaded')
 const loose=spec.mag==='ammo_11'
 if(supply&&rootOf(s,supply).owner!==id)return 'NO_ACCESS'
 if(supply&&supply.definitionId!==spec.round&&supply.definitionId!==spec.mag)return 'INCOMPATIBLE'
 if(p.ammo>0&&p.roundDef&&p.roundDef!==spec.round)return 'INCOMPATIBLE'
 if(!supply&&p.ammo>0&&!p.chamber&&(!spec.mag||loose||p.inserted)){p.chamber=true;return ''}
 const detachable=!!spec.mag&&!loose
 const mag=spec.mag?(supply?.definitionId===spec.mag?supply:magazineSpec(spec.mag)?magazineSpare(w,id,spec.mag,loose):carrying(s,id,spec.mag)):undefined
 if(detachable&&p.inserted&&spec.mag!=='ammo_08'&&mag?.magRounds&&(!supply||supply.id===mag.id))return swapMagazine(w,id,mag,spec.mag,spec.round)
 const nmax=spec.capacity+(detachable?Number(p.chamber):0)-p.ammo
 if(nmax<=0)return 'Оружие заряжено'
 const rounds=supply?.definitionId===spec.round?supply:looseRounds(s,id,spec.round)[0]
 if(loose&&mag&&supply?.id===mag.id&&mag.durability<=0)return 'BROKEN'
 if(loose&&mag?.magRounds&&(!supply||supply.id===mag.id)){
  if(line(s,mag).some(v=>'sealed' in v&&v.sealed))return 'SEALED'
  const result=insertClipRounds(s,loaded,mag,nmax,w.t)
  if(result.code)return result.code
  if(gun.needsCycle){delete gun.needsCycle;touch(s,gun)}
  p.gunId=gun.id;p.ammo+=result.count;p.chamber=true;p.roundDef=spec.round
  refresh(w,id)
  return ''
 }
 if(loose&&supply?.definitionId===spec.mag)return 'Обойма пуста'
 if(detachable&&!p.inserted&&mag&&magazineSpec(mag.definitionId)&&mag.magRounds){
  if(mag.magRounds>nmax)return 'Оружие заряжено'
  const source=bin(s,mag.parent)!,n=mag.magRounds
  if(move(s,mag,loaded).code)return 'BUSY'
  const code=insertMagazineRounds(s,loaded,mag,w.t)
  if(code){if(move(s,mag,source).code)throw Error('Не удалось вернуть магазин');return code}
  p.magDef=mag.definitionId;p.inserted=true;p.gunId=gun.id;p.ammo+=n;p.chamber=true;p.roundDef=spec.round
  refresh(w,id)
  return ''
 }
 if(!rounds)return 'Нет подходящих боеприпасов'
 if(detachable&&!p.inserted&&!mag)return missingMagazine(w,id,spec.mag)
 const n=Math.min(nmax,rounds.count,['ranged_02','ranged_03','ranged_04','ranged_06'].includes(gun.definitionId)?1:nmax)
 let source:ReturnType<typeof bin>
 if(detachable&&mag&&!p.inserted){
  source=bin(s,mag.parent)
  if(move(s,mag,loaded).code)return 'BUSY'
 }
 const r=move(s,rounds,loaded,n)
 if(r.code){
  if(source&&mag&&move(s,mag,source).code)throw Error('Не удалось вернуть магазин')
  return r.code
 }
 if(source&&mag){p.magDef=mag.definitionId;p.inserted=true}
 if(gun.needsCycle){delete gun.needsCycle;touch(s,gun)}
 p.gunId=gun.id;p.ammo+=n;p.chamber=true;p.roundDef=spec.round
 refresh(w,id)
 return ''
}
export function missingMagazine(w:World,id:string,required:string){
 const p=w.players[id]
 const wrong=['ammo_08','ammo_09','ammo_10','ammo_11'].some(key=>key!==required&&p.bag[key]>0)
 return (wrong?'Несовместимый магазин · нужен ':'Нужен ')+definition(required).name
}
export function pistolReloadIssue(w:World,id:string){
 const p=w.players[id]
 if(p.progress||!p.chamber&&p.inserted&&p.ammo)return ''
 if(!p.bag.ranged_01)return 'Сначала возьмите оружие'
 if(p.ammo>=12+Number(p.chamber))return 'Оружие заряжено'
 const spare=pistolSpare(w,id)
 if(!looseRounds(w.store!,id,'ammo_01').length&&!spare?.magRounds)return 'Нет подходящих боеприпасов'
 if(!spare)return p.inserted?'Нужен запасной: '+definition('ammo_08').name:missingMagazine(w,id,'ammo_08')
 return ''
}
export function supplyCharge(w:World,id:string,battery:Thing,receiver?:Thing){
 const s=w.store!,d=definition(battery.definitionId)
 if(d.action!=='supplyCharge'||rootOf(s,battery).owner!==id)return 'INCOMPATIBLE'
 if(!battery.charge)return 'NO_CHARGE'
 const accepts=(v:Thing)=>definition(v.definitionId).accepts?.includes(d.id)
 const to=receiver??owned(s,id).find(x=>accepts(x)&&x.contents.length<(definition(x.definitionId).detail?.batterySlots??1))
 if(!to||!accepts(to))return 'Выберите совместимое устройство'
 const slots=definition(to.definitionId).detail?.batterySlots??1
 if(to.contents.length>=slots)return 'NO_SLOT'
 const r=move(s,battery,to,1,{limit:limit(w.players[id])})
 if(r.code)return r.code
 return ''
}
export function discharge(w:World,id:string,v:Thing,n:number){
 const s=w.store!,p=w.players[id]
 syncCells(s,v)
 if(v.charge<n)return false
 v.charge=Math.max(0,v.charge-n)
 for(const c of children(s,v)){
  c.charge=Math.max(0,c.charge-n);touch(s,c)
 }
 if(!v.charge&&v.active){v.active=false;p.light=false}
 touch(s,v)
 return true
}
