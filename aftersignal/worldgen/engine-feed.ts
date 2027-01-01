import {vanAirPart,wearIntake} from './engine-air.ts'
import type {World} from '../sim.ts'
import type {Ledger,Thing} from '../inventory/model.ts'
import {issue,touch} from '../inventory/ledger.ts'
import {feedSlots,feedDef,feedRead,feedMin,feedFactor,type FeedSlot,type FeedRead} from './engine-feed-spec.ts'
export {feedSlots,feedDef,feedLabel,feedMin,feedHealthy,feedRead,feedReason,feedFactor,type FeedSlot,type FeedRead} from './engine-feed-spec.ts'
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
 const {feedGeneration:g,feedLocked:l,crankGeneration:c}=s.van
 if(c!==undefined&&(!Number.isSafeInteger(c)||c<0))return false
 if(l!==undefined&&l!==true)return false
 if(g===undefined)return !l&&c===undefined // historical optional equipment is migrated below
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
 if(wearFeed(s,vanFeedPart(s,'plugs'),vanFeedPart(s,'pump'),w.sites[1].speed??0)){s.van.feedLocked=true;return true}wearIntake(s,vanAirPart(s,'airFilter'),w.sites[1].speed??0);return false
}
