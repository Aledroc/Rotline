import type {World} from '../sim.ts'
import {visible} from '../sim.ts'
import type {Ledger} from './model.ts'
import {touch} from './ledger.ts'
import {vanLocked,lockGeneration} from './van-lock.ts'
import {nearVanHood} from '../worldgen/van-resources.ts'
import {inAnyVehicle} from '../worldgen/van-seats.ts'
import {emit} from '../sound/events.ts'
import {contextId,type PrimaryTicket} from '../interiors/context.ts'
/** Optional shared physical latch; legacy saves remain closed and unchanged. */
export const vanHoodOpen=(w:World)=>!!(w.geo&&(w.store?w.store.van.hoodOpen:w.vehicleStatus?.hoodOpen))
export const vanHoodGeneration=(w:World)=>(w.store?w.store.van.hoodGeneration:w.vehicleStatus?.hoodGeneration)??0
export function validVanHood(s:Ledger){const {hoodOpen,hoodGeneration:g,locked}=s.van;return (hoodOpen===undefined||typeof hoodOpen==='boolean')&&(g===undefined||Number.isSafeInteger(g)&&g>=0)&&(!hoodOpen||g!==undefined&&!locked)}
export function vanHoodReach(w:World,id:string){
 const p=w.players[id],van=w.sites[1]
 return !!(w.geo&&p?.online&&p.hp>0&&!p.vital.down&&!p.vital.deceased&&!inAnyVehicle(w,id)&&!vanLocked(w)&&Math.abs(van.speed??0)<=.05&&nearVanHood(w,p)&&visible(w,p,van,false))
}
function change(w:World,open:boolean){
 const s=w.store;if(!s||vanHoodOpen(w)===open)return false
 s.van.hoodOpen=open;s.van.hoodGeneration=vanHoodGeneration(w)+1
 const root=s.roots['van/installed'];if(root)touch(s,root)
 const v=w.sites[1];emit(w,{x:v.x,y:v.y,level:v.level,track:v.track,t:w.t,type:'use',action:open?'open':'close',radius:2.5})
 return true
}
/** Boarding, seat-control take-over and locking always fold the real lid. */
export function closeVanHood(w:World){if(vanHoodOpen(w))change(w,false)}
export function setVanHood(w:World,id:string,open:boolean,expected:number){
 if(!w.store||!vanHoodReach(w,id)||vanHoodGeneration(w)!==expected)return false
 if(vanHoodOpen(w)===open)return true
 return change(w,open)
}
type HoodTicket=PrimaryTicket & {run:()=>unknown}
export const vanHoodToken=(token:unknown)=>typeof token==='string'&&token.startsWith('["van-hood",')
export const quickHoodOpenToken=(token:unknown)=>typeof token==='string'&&token.startsWith('["quick-hood-open",')
export const quickHoodCloseToken=(token:unknown)=>typeof token==='string'&&token.startsWith('["quick-hood-close",')
export const anyHoodToken=(token:unknown)=>vanHoodToken(token)||quickHoodOpenToken(token)||quickHoodCloseToken(token)
/** Never execute a caller-supplied hood mode/target. These three tickets
 * are reconstructed from the current real nose reach, lock, and revision. */
export function vanHoodPrompt(w:World,id:string,quick=false,close=false):HoodTicket|undefined{
 if(!vanHoodReach(w,id))return
 const open=vanHoodOpen(w),g=vanHoodGeneration(w),v=w.sites[1]
 if(close&&!open)return
 const context=contextId(close?'quick-hood-close':quick?'quick-hood-open':'van-hood',v.id,open,g,lockGeneration(w))
 return {context,label:close?'Закрыть капот':open?'Осмотреть капот · открыт':'Осмотреть капот · состояние машины',run:()=>setVanHood(w,id,!close,g)}
}
