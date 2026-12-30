import {definition} from './catalog.ts'
import {magazineSpec} from './magazine-spec.ts'
import {children,consume,issue,line,mass,rootOf,touch,used} from './ledger.ts'
import {owned,personal,refresh,stow} from './actors.ts'
import type {Ledger,Root,Thing} from './model.ts'
import type {World} from '../sim.ts'

/** Filled spares keep their own count; choose one before an empty magazine. */
export function magazineSpare(w:World,id:string,type:string,usableOnly=false){
 const s=w.store!,mags=owned(s,id,type).filter(v=>available(s,v)&&(!usableOnly||v.durability>0))
 return mags.find(v=>(v.magRounds??0)>0)??mags[0]
}
export const pistolSpare=(w:World,id:string)=>magazineSpare(w,id,'ammo_08')
const available=(s:Ledger,v:Thing)=>!line(s,v).some(b=>'sealed' in b&&b.sealed)
export const looseRounds=(s:Ledger,id:string,type:string)=>owned(s,id,type).filter(v=>available(s,v))
export const loosePistolRounds=(s:Ledger,id:string)=>looseRounds(s,id,'ammo_01')
export function fillMagazine(w:World,id:string,mag:Thing,limit=Infinity){
 const s=w.store!,spec=magazineSpec(mag.definitionId)
 if(!spec||rootOf(s,mag).owner!==id)return 'INCOMPATIBLE'
 if(mag.durability<=0)return 'BROKEN'
 const room=spec.capacity-(mag.magRounds??0)
 if(!room)return spec.clip?'Обойма снаряжена':'Магазин заряжен'
 const rounds=looseRounds(s,id,spec.round)[0]
 if(!rounds)return 'Нет подходящих боеприпасов'
 const n=Math.min(room,rounds.count,limit)
 if(!consume(s,rounds,n))return 'NO_STOCK'
 mag.magRounds=(mag.magRounds??0)+n;touch(s,mag);refresh(w,id)
 return ''
}
export function emptyMagazine(w:World,id:string,mag:Thing){
 const s=w.store!,spec=magazineSpec(mag.definitionId)
 if(!spec||rootOf(s,mag).owner!==id)return 'INCOMPATIBLE'
 const n=mag.magRounds??0
 if(!n)return spec.clip?'Обойма пуста':'Магазин пуст'
 delete mag.magRounds;touch(s,mag)
 const loose=issue(s,personal(s,id,'overflow'),spec.round,n,w.t)
 stow(s,id,loose,n,1e9)
 refresh(w,id)
 return ''
}
/** Convert loaded-root cartridges into the exact detached magazine before stowing it. */
export function packMagazine(s:Ledger,mag:Thing,stacks:Thing[],n:number){
 const spec=magazineSpec(mag.definitionId)
 if(!spec||mag.magRounds||!Number.isSafeInteger(n)||n<0||n>spec.capacity||
  stacks.some(v=>v.definitionId!==spec.round)||stacks.reduce((a,v)=>a+v.count,0)<n)throw Error('Несогласованный заряд магазина')
 let remaining=n
 for(const v of stacks){
  const amount=Math.min(remaining,v.count)
  if(amount&&!consume(s,v,amount))throw Error('Не удалось сохранить патроны')
  remaining-=amount
  if(!remaining)break
 }
 if(n){mag.magRounds=n;touch(s,mag)}
}
/** Materialise rounds into the existing weapon ledger when a filled magazine enters it. */
export function insertMagazineRounds(s:Ledger,loaded:Root,mag:Thing,t:number){
 const n=mag.magRounds??0
 if(!n)return ''
 const spec=magazineSpec(mag.definitionId)
 if(!spec)return 'INCOMPATIBLE'
 const d=definition(spec.round)
 if(used(s,loaded)+d.volumeMl*n>loaded.capacityMl)return 'NO_VOLUME'
 if(mass(s,loaded)>loaded.maxLoadG)return 'TOO_HEAVY'
 delete mag.magRounds;touch(s,mag)
 issue(s,loaded,spec.round,n,t)
 return ''
}
/** Transfer up to the available weapon capacity while keeping the clip itself in its original slot. */
export function insertClipRounds(s:Ledger,loaded:Root,clip:Thing,room:number,t:number){
 const spec=magazineSpec(clip.definitionId),n=Math.min(room,clip.magRounds??0)
 if(!spec?.clip||!Number.isSafeInteger(room)||room<1||!n)return {code:'INCOMPATIBLE',count:0}
 const d=definition(spec.round)
 if(used(s,loaded)+d.volumeMl*n>loaded.capacityMl)return {code:'NO_VOLUME',count:0}
 if(mass(s,loaded)+d.massG*n>loaded.maxLoadG)return {code:'TOO_HEAVY',count:0}
 if(d.lengthMm>loaded.lengthMm)return {code:'TOO_LONG',count:0}
 if(clip.magRounds===n)delete clip.magRounds
 else clip.magRounds=clip.magRounds!-n
 touch(s,clip)
 issue(s,loaded,spec.round,n,t)
 return {code:'',count:n}
}
export function loadedPistolMagazine(s:Ledger,id:string){
 return children(s,personal(s,id,'loaded')).find(v=>v.definitionId==='ammo_08')
}
export function packLoadedPistol(s:Ledger,id:string,n:number){
 return packLoadedMagazine(s,id,'ammo_08',n)
}
export function packLoadedMagazine(s:Ledger,id:string,type:string,n:number){
 const loaded=personal(s,id,'loaded'),mag=children(s,loaded).find(v=>v.definitionId===type),spec=magazineSpec(type)
 if(!mag){if(n)throw Error('Магазин отсутствует');return}
 if(!spec)throw Error('Тип магазина не поддерживается')
 packMagazine(s,mag,children(s,loaded).filter(v=>v.definitionId===spec.round),n)
}
