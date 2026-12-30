import {definition} from '../inventory/catalog.ts'
import {carrying} from '../inventory/actors.ts'
import {touch} from '../inventory/ledger.ts'
import type {World} from '../sim.ts'

export const jamChance=(durability:number)=>Math.max(0,35-durability)*.0015
export function firearm(w:World,id:string){
 const p=w.players[id],s=w.store
 if(!s)return
 const gun=s.items[p.gunId??'']??carrying(s,id,'ranged_01')
 if(!gun)return
 const d=definition(gun.definitionId)
 return d.tag==='ranged'&&d.number<=8?gun:undefined
}
export function attemptShot(w:World,id:string,random=Math.random):'ok'|'jammed'|'broken'{
 const gun=firearm(w,id)
 if(!gun)return 'ok'
 if(gun.durability<=0)return 'broken'
 if(gun.jammed)return 'jammed'
 if(jamChance(gun.durability)>random()){
  gun.jammed=true;touch(w.store!,gun)
  return 'jammed'
 }
 return 'ok'
}
