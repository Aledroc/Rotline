import {freeHands} from '../survival/model.ts'
import {definition} from './catalog.ts'
import {matchingAmmo} from './profiles.ts'
import {children,move,rootOf,touch,syncCells} from './ledger.ts'
import {carrying,limit,owned,personal,refresh,stow} from './actors.ts'
import type {World} from '../sim.ts'
import type {Thing} from './model.ts'

export const guns=[
 [23,1.6,240,14,58,12,8],[38,1.4,420,17,70,6,0],[80,5,320,8,98,2,0],[70,4.5,780,10,96,5,0],
 [19,2.1,110,12,65,24,9],[65,.55,1150,46,105,5,11],[34,1.15,220,30,88,20,10],[29,1.5,140,24,90,20,10],
 [36,1.3,1350,16,8,1,0],[54,.9,2800,22,12,1,0]
].map(([damage,spread,cooldownMs,range,noise,capacity,mag],index)=>({
 damage,spread,cooldownMs,range,noise,capacity,mag:mag?'ammo_'+String(mag).padStart(2,'0'):'',
 round:matchingAmmo[index]
}))
export function weaponInfo(w:World,id:string){
 const p=w.players[id],armed=p.gunId?w.store?.items[p.gunId]:undefined
 return guns[armed?definition(armed.definitionId).number-1:0]
}
export function arm(w:World,id:string,v:Thing){
 const s=w.store!,p=w.players[id],d=definition(v.definitionId)
 if(p.progress||p.ammo||p.inserted)return 'Сначала разрядите оружие'
 const dest=personal(s,id,d.slot&&d.slot!=='grip'?'body':'hands')
 if(v.parent===dest.id){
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
 if(p.progress||p.reloading)return 'BUSY'
 for(const v of children(s,loaded)){
  if(stow(s,id,v,v.count,1e9).code)move(s,v,personal(s,id,'overflow'))
 }
 p.ammo=0;p.chamber=false;p.inserted=false;p.hand=-1
 delete p.magDef;delete p.roundDef
 refresh(w,id)
 return ''
}
export function loadWeapon(w:World,id:string,supply?:Thing){
 const p=w.players[id],s=w.store!,gun=p.gunId?s.items[p.gunId]:carrying(s,id,'ranged_01')
 if(p.progress||p.reloading)return 'BUSY'
 if(!gun||rootOf(s,gun).owner!==id||gun.durability<=0)return 'Сначала возьмите оружие'
 const spec=guns[definition(gun.definitionId).number-1]
 const loaded=personal(s,id,'loaded')
 const loose=spec.mag==='ammo_11'
 const mag=spec.mag&&(supply?.definitionId===spec.mag?supply:carrying(s,id,spec.mag))
 const rounds=supply?.definitionId===spec.round?supply:carrying(s,id,spec.round)
 if(supply&&supply.definitionId!==spec.round&&supply.definitionId!==spec.mag)return 'INCOMPATIBLE'
 if(!rounds)return 'Нет подходящих боеприпасов'
 if(spec.mag&&!loose&&!p.inserted&&!mag)return 'Нужен '+definition(spec.mag).name
 const n=Math.min(spec.capacity-p.ammo+Number(p.chamber),rounds.count)
 if(n<=0)return 'NO_VOLUME'
 if(spec.mag&&mag&&!p.inserted){
  if(move(s,mag,loaded).code)return 'BUSY'
  p.magDef=mag.definitionId;p.inserted=true
 }
 const r=move(s,rounds,loaded,n)
 if(r.code)return r.code
 p.gunId=gun.id;p.ammo+=n;p.chamber=true;p.roundDef=spec.round
 refresh(w,id)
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
