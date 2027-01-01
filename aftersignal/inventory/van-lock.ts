import type {World} from '../sim.ts'
import {visible} from '../sim.ts'
import {nearVanRear,nearVanHull} from '../worldgen/van-resources.ts'
import {nearVanWindow,vanWindowRead} from '../worldgen/van-windows.ts'
import {vanCount} from '../worldgen/van-seats.ts'
import type {Ledger,Thing} from './model.ts'
import {touch,line} from './ledger.ts'
import {owned,notify} from './actors.ts'
import {closeVanHood} from './van-hood.ts'
import {closeVehicleCargo} from './van-cargo.ts'
import {emit} from '../sound/events.ts'
import {contextId,type PrimaryTicket} from '../interiors/context.ts'

/** Old training saves and the initially accessible starter van stay unlocked.
 * State is saved in the physical ledger rather than one player's UI. */
export const vanLocked=(w:World)=>!!(w.geo&&(w.store?w.store.van.locked:w.vehicleStatus?.locked))
export const lockGeneration=(w:World)=>w.store?.van.lockGeneration??w.vehicleStatus?.lockGeneration??0
export function validVanLock(s:Ledger){
 const {locked,lockGeneration:g}=s.van
 return (locked===undefined||typeof locked==='boolean')&&(g===undefined||Number.isSafeInteger(g)&&g>=0)&&
  (!locked||g!==undefined&&!s.roots['van/trunk']?.open&&!s.roots['van/glove']?.open)
}
export function vanLockReach(w:World,id:string){
 const p=w.players[id],van=w.sites[1]
 if(!w.geo||!p?.online||p.hp<=0||p.vital.down||p.vital.deceased||vanCount(w)!==0||Math.abs(van.speed??0)>.05||!visible(w,p,van,false))return
 const side=nearVanWindow(w,p)
 return side??(nearVanRear(w,p)?'rear':undefined)
}
/** Projection is cached by inventory refresh. Authoritative lock changes
 * recheck the physical key (including sealed ancestry), not bag counters. */
export const projectedVanKey=(w:World,id:string)=>!!w.players[id]?.accessKeys?.includes('van')
export function physicalVanKey(s:Ledger,id:string,v:Thing){
 if(s.items[v.id]!==v||v.definitionId!=='pocket_02'||v.keyOwner!=='van'||v.durability<=0||v.bound)return false
 const path=line(s,v),root=path.at(-1)!
 return 'kind' in root&&root.owner===id&&root.kind!=='loaded'&&!root.unavailable&&path.every(b=>!('sealed' in b&&b.sealed))
}
export type LockMode='lock'|'unlock'|'breach'
export function setVanLock(w:World,id:string,mode:LockMode,expected:number,key?:Thing){
 const s=w.store,p=w.players[id],reach=vanLockReach(w,id)
 if(!s||!p||!reach)return 'Подойдите к боковой или задней двери остановленного фургона'
 if(lockGeneration(w)!==expected)return 'STALE_CONTAINER'
 if(mode==='breach'){
  if(!vanLocked(w)||reach==='rear'||!vanWindowRead(w,reach).open)return 'Нужно открытое или разбитое боковое стекло'
 }else {
  const physical=key?physicalVanKey(s,id,key):owned(s,id,'pocket_02').some(v=>physicalVanKey(s,id,v))
  if(!physical)return 'Нужен ключ этого фургона'
 }
 const locked=mode==='lock'
 if(vanLocked(w)===locked){notify(w,id,locked?'Фургон уже заперт':'Фургон уже открыт');return ''}
 // Close access before invalidating its exact revisions. Concurrent queued
 // item transfers reevaluate reachability and do not touch hidden cargo.
 if(locked){closeVehicleCargo(w);closeVanHood(w)}
 s.van.locked=locked;s.van.lockGeneration=expected+1
 const roots=['van/installed','van/glove','van/trunk'].flatMap(k=>s.roots[k]?[s.roots[k]]:[])
 if(roots.length)touch(s,...roots)
 const van=w.sites[1]
 emit(w,{x:van.x,y:van.y,level:van.level,track:van.track,t:w.t,type:'use',action:'unlock',radius:3})
 notify(w,id,locked?'Фургон заперт':mode==='breach'?'Дверь открыта · стекло не восстановлено':'Фургон открыт ключом',5)
 return ''
}
/** Read-only ticket used by both existing E priority and V vehicle action.
 * Generation belongs to the shared lock, not an actor's selection. */
export function vanLockedPrompt(w:World,id:string):(PrimaryTicket&{run:()=>unknown})|undefined{
 if(!vanLocked(w))return
 const p=w.players[id],van=w.sites[1];if(!p||(!nearVanHull(w,p,1.1)&&!(nearVanHull(w,p,2.2)&&Math.hypot(p.x-van.x,p.y-van.y)<3.2))||!visible(w,p,van,false))return
 const reach=vanLockReach(w,id),has=projectedVanKey(w,id),g=lockGeneration(w)
 const reason=!reach?'Фургон заперт · подойдите к боковой или задней двери':!has?'Нужен ключ фургона · удерживайте E для вариантов':undefined
 return {context:contextId('van-lock',van.id,g,reach,has),label:reason?'Фургон заперт':'Отпереть фургон ключом',reason,run:()=>setVanLock(w,id,'unlock',g)}
}
