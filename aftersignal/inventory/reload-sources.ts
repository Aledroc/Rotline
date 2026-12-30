import {definition} from './catalog.ts'
import {owned} from './actors.ts'
import {bin,line} from './ledger.ts'
import {guns} from './loadout.ts'
import {magazineSpec} from './magazine-spec.ts'
import {looseRounds} from './magazine.ts'
import type {World} from '../sim.ts'

export type ReloadSource={id:string,rev:number,gun:string,gunRev:number,label:string}
/** Only personal, reachable items are offered; callers must repeat this lookup on selection. */
export function reloadSources(w:World,id:string):ReloadSource[]{
 const p=w.players[id],s=w.store
 if(!p||!s||!p.online||p.hp<=0||!p.gunId)return []
 const gun=s.items[p.gunId]
 if(!gun||gun.durability<=0||definition(gun.definitionId).tag!=='ranged')return []
 const spec=guns[definition(gun.definitionId).number-1]
 if(!spec)return []
 const detachable=!!spec.mag&&spec.mag!=='ammo_11'
 return owned(s,id).filter(v=>{
  if(line(s,v).some(b=>'sealed' in b&&b.sealed))return false
  if(detachable)return v.definitionId===spec.mag&&v.durability>0&&((v.magRounds??0)>0||looseRounds(s,id,spec.round).length>0&&(gun.definitionId==='ranged_01'||!p.inserted))
  if(v.definitionId===spec.round)return v.count>0
  return !!spec.mag&&v.definitionId===spec.mag&&v.durability>0&&(v.magRounds??0)>0
 }).map(v=>{
  const mag=magazineSpec(v.definitionId)
  const amount=mag?`${v.magRounds??0}/${mag.capacity}`:`× ${v.count}`
  const parent=bin(s,v.parent)!
  const location='label' in parent?parent.label:definition(parent.definitionId).name
  return {id:v.id,rev:v.rev,gun:gun.id,gunRev:gun.rev,label:definition(v.definitionId).name+' · '+amount+' · '+location}
 })
}
export function selectedReloadSource(w:World,id:string,choice:unknown){
 if(!choice||typeof choice!=='object')return
 const v=choice as Partial<ReloadSource>
 if(typeof v.id!=='string'||typeof v.gun!=='string'||!Number.isSafeInteger(v.rev)||!Number.isSafeInteger(v.gunRev))return
 if(!reloadSources(w,id).some(x=>x.id===v.id&&x.rev===v.rev&&x.gun===v.gun&&x.gunRev===v.gunRev))return
 return w.store!.items[v.id]
}
