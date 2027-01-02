import type {Ledger,Thing} from './model.ts'

export const marketKey='market/workshop',marketHoldLimit=8,marketLotLimit=5
export type MarketHold={actor:string,life:number,until:number}
export function protectedMarketThing(v:Thing){
 return !!(v.contents.length||v.bound||v.keyOwner||['clinic_12','clinic_05','clinic_06','power_05','signal_01','ranged_01'].includes(v.definitionId))
}
export function marketHold(s:Ledger,v:Thing){
 const holds=s.market?.holds
 return v.parent===marketKey&&holds&&Object.hasOwn(holds,v.id)?holds[v.id]:undefined
}
export function actorMarketHold(s:Ledger,id:string){
 return Object.entries(s.market?.holds??{}).find(([,h])=>h.actor===id)
}
export function removeMarketHold(s:Ledger,id:string){
 const m=s.market
 if(!m?.holds||!Object.hasOwn(m.holds,id))return false
 delete m.holds[id];if(!Object.keys(m.holds).length)delete m.holds
 return true
}
/** The hold is metadata on one real finite market leaf, never an item,
 * special root, price promise or pre-paid order. Old absent is exact. */
export function validMarketHolds(s:Ledger){
 const m=s.market,h=m?.holds
 if(h===undefined)return true
 if(!h||typeof h!=='object'||Array.isArray(h)||!Number.isSafeInteger(m!.arrival)||m!.arrival<0||m!.arrival>=Number.MAX_SAFE_INTEGER)return false
 const root=s.roots[marketKey],rows=Object.entries(h),actors=new Set<string>()
 if(root?.kind!=='market'||root.owner||!rows.length||rows.length>marketHoldLimit)return false
 for(const [id,r] of rows){
  const v=Object.hasOwn(s.items,id)?s.items[id]:undefined
  if(!v||v.parent!==marketKey||!root.contents.includes(id)||v.count<1||v.count>marketLotLimit||protectedMarketThing(v)||
    !r||typeof r!=='object'||Array.isArray(r)||Object.keys(r).length!==3||
    !Object.hasOwn(r,'actor')||!Object.hasOwn(r,'life')||!Object.hasOwn(r,'until')||
    typeof r.actor!=='string'||!r.actor.length||r.actor.length>200||actors.has(r.actor)||
    !Number.isSafeInteger(r.life)||r.life<1||r.until!==m!.arrival+1)return false
  actors.add(r.actor)
 }
 return true
}
