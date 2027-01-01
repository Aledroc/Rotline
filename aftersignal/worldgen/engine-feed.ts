import type {World} from '../sim.ts'
import type {Ledger,Thing} from '../inventory/model.ts'
import {issue,touch} from '../inventory/ledger.ts'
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
/** Running-only wear. Fixed two-part lookups, no allocation or root scan on
 * ordinary healthy frames; touch only crossing a displayed condition point. */
export function wearFeed(s:Ledger,plugs:Thing|undefined,pump:Thing|undefined,speed:number){
 if(!plugs||!pump||plugs.durability<feedMin||pump.durability<feedMin)return true
 for(const part of [plugs!,pump!]){const before=Math.floor(part.durability);part.durability=Math.max(0,part.durability-(part.definitionId===feedDef.plugs ? .003 : .002)-Math.abs(speed)*.0005);if(Math.floor(part.durability)!==before)touch(s,part)}
 return plugs.durability<feedMin||pump.durability<feedMin
}
export function vanFeedPart(s:Ledger,slot:FeedSlot):Thing|undefined{
 const p=s.items[s.equipment[feedDef[slot]]];return p?.definitionId===feedDef[slot]&&p.parent==='van/installed'&&p.count===1?p:undefined
}
export function validVanFeed(s:Ledger){
 const {feedGeneration:g,feedLocked:l}=s.van
 if(l!==undefined&&l!==true)return false
 if(g===undefined)return !l // historical optional equipment is migrated below
 return Number.isSafeInteger(g)&&g>=0&&feedSlots.every(slot=>{const p=vanFeedPart(s,slot);return !!p&&s.roots['van/installed']?.contents.includes(p.id)})
}
export function initializeVanFeed(w:World){
 const s=w.store;if(!s||!w.geo)return
 const root=s.roots['van/installed'];if(!root)throw Error('Нет установленных деталей фургона')
 if(s.van.feedGeneration!==undefined){if(!validVanFeed(s))throw Error('Потеряны узлы зажигания фургона');return}
 for(const slot of feedSlots){const def=feedDef[slot],old=vanFeedPart(s,slot);if(s.equipment[def]&&!old)throw Error('Некорректный прежний узел '+def);if(!old)s.equipment[def]=(root.contents.map(k=>s.items[k]).find(x=>x?.definitionId===def&&x.count===1)??issue(s,root,def)).id}
 s.van.feedGeneration=0
}
export function vanFeedRead(w:World):FeedRead{
 const s=w.store;if(!w.geo)return {};if(!s)return {...(w.vehicleStatus?.feedFault?{feedFault:w.vehicleStatus.feedFault}:{}),...(w.vehicleStatus?.feedWeak?{feedWeak:true as const}:{})}
 return feedRead(vanFeedPart(s,'plugs'),vanFeedPart(s,'pump'))
}
export const vanFeedStalled=(w:World)=>!!w.geo&&(w.store?!!w.store.van.feedLocked:!!w.vehicleStatus?.feedLocked)
export function vanFeedFactor(w:World){const s=w.store;return !w.geo||!s?1:feedFactor(vanFeedPart(s,'plugs'),vanFeedPart(s,'pump'))}
export function clearVanFeedStall(w:World){if(w.store&&!w.driver)delete w.store.van.feedLocked}
export function advanceVanFeed(w:World){
 const s=w.store;if(!s||!w.geo)return false
 if(!w.driver){clearVanFeedStall(w);return false}
 if(s.van.feedLocked)return true
 if(!s.van.fuel||s.van.heatLocked||s.van.electricalLocked||s.van.oilLocked)return false
 if(wearFeed(s,vanFeedPart(s,'plugs'),vanFeedPart(s,'pump'),w.sites[1].speed??0)){s.van.feedLocked=true;return true}return false
}
