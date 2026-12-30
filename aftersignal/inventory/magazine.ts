import {definition} from './catalog.ts'
import {children,consume,issue,line,mass,rootOf,touch,used} from './ledger.ts'
import {owned,personal,refresh,stow} from './actors.ts'
import type {Ledger,Root,Thing} from './model.ts'
import type {World} from '../sim.ts'

/** Loose C cartridges only: a filled spare has its own persistent count and weight. */
export function pistolSpare(w:World,id:string){
 const s=w.store!,mags=owned(s,id,'ammo_08').filter(v=>available(s,v))
 return mags.find(v=>(v.magRounds??0)>0)??mags[0]
}
const available=(s:Ledger,v:Thing)=>!line(s,v).some(b=>'sealed' in b&&b.sealed)
export const loosePistolRounds=(s:Ledger,id:string)=>owned(s,id,'ammo_01').filter(v=>available(s,v))
export function fillMagazine(w:World,id:string,mag:Thing){
 const s=w.store!
 if(mag.definitionId!=='ammo_08'||rootOf(s,mag).owner!==id)return 'INCOMPATIBLE'
 if(mag.durability<=0)return 'BROKEN'
 const room=12-(mag.magRounds??0)
 if(!room)return 'Магазин заряжен'
 const rounds=loosePistolRounds(s,id)[0]
 if(!rounds)return 'Нет подходящих боеприпасов'
 const n=Math.min(room,rounds.count)
 if(!consume(s,rounds,n))return 'NO_STOCK'
 mag.magRounds=(mag.magRounds??0)+n;touch(s,mag);refresh(w,id)
 return ''
}
export function emptyMagazine(w:World,id:string,mag:Thing){
 const s=w.store!
 if(mag.definitionId!=='ammo_08'||rootOf(s,mag).owner!==id)return 'INCOMPATIBLE'
 const n=mag.magRounds??0
 if(!n)return 'Магазин пуст'
 delete mag.magRounds;touch(s,mag)
 const loose=issue(s,personal(s,id,'overflow'),'ammo_01',n,w.t)
 stow(s,id,loose,n,1e9)
 refresh(w,id)
 return ''
}
/** Convert loaded-root cartridges into the exact detached magazine before stowing it. */
export function packMagazine(s:Ledger,mag:Thing,stacks:Thing[],n:number){
 if(mag.definitionId!=='ammo_08'||mag.magRounds||!Number.isSafeInteger(n)||n<0||n>12||
  stacks.some(v=>v.definitionId!=='ammo_01')||stacks.reduce((a,v)=>a+v.count,0)<n)throw Error('Несогласованный заряд магазина')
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
 const d=definition('ammo_01')
 if(used(s,loaded)+d.volumeMl*n>loaded.capacityMl)return 'NO_VOLUME'
 if(mass(s,loaded)>loaded.maxLoadG)return 'TOO_HEAVY'
 delete mag.magRounds;touch(s,mag)
 issue(s,loaded,'ammo_01',n,t)
 return ''
}
export function loadedPistolMagazine(s:Ledger,id:string){
 return children(s,personal(s,id,'loaded')).find(v=>v.definitionId==='ammo_08')
}
export function packLoadedPistol(s:Ledger,id:string,n:number){
 const loaded=personal(s,id,'loaded'),mag=loadedPistolMagazine(s,id)
 if(!mag){if(n)throw Error('Магазин отсутствует');return}
 packMagazine(s,mag,children(s,loaded).filter(v=>v.definitionId==='ammo_01'),n)
}
