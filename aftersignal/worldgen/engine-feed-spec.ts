import type {Thing} from '../inventory/model.ts'
/** Shared fictional game-scale combustion supply, existing physical plugs and
 * fuel-pump catalogue. Healthy parts preserve the prior drive curve exactly. */
export const feedSlots=['plugs','pump'] as const
export type FeedSlot=typeof feedSlots[number]
export const feedDef:Record<FeedSlot,string>={plugs:'auto_02',pump:'auto_09'}
export const feedLabel:Record<FeedSlot,string>={plugs:'Свечи зажигания',pump:'Топливный насос'}
export const feedMin=15,feedHealthy=65
export type FeedRead={feedFault?:FeedSlot,feedWeak?:true}
export function feedRead(plugs:Thing|undefined,pump:Thing|undefined):FeedRead{
 const a=plugs?.durability??0,b=pump?.durability??0
 return a<feedMin?{feedFault:'plugs'}:b<feedMin?{feedFault:'pump'}:Math.min(a,b)<feedHealthy?{feedWeak:true}:{}
}
export const feedReason=(fault:FeedSlot)=>fault==='plugs'?'Нет зажигания · свечи':'Нет подачи топлива · насос'
export function feedFactor(plugs:Thing|undefined,pump:Thing|undefined){
 const n=Math.min(plugs?.durability??0,pump?.durability??0);return n<feedMin?0:Math.min(1,n/feedHealthy)
}
