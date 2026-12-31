/** Public fixture state derived only from known section completion.
 * An unopened empty roll is not publicly known empty. A physical box, even
 * with no contents, is still an item occupying its section. */
import type {World} from '../sim.ts'
import type {Root} from './model.ts'
import {change} from '../worldgen/scene.ts'

export function sectionState(roots:Root[]){
 const next=roots.findIndex(root=>!root.unavailable&&(!root.opened||root.contents.length>0))
 return {empty:next<0,stockSection:next<0?0:next}
}
export function syncFixtureStock(w:World,key:string,open?:boolean){
 const s=w.store,ids=s?.searched[key]
 if(!w.geo||!s||!Array.isArray(ids)||!ids.length)return
 const old=w.geo.changes[key]
 if(old?.broken)return
 const roots=ids.map(id=>s.roots[id])
 if(roots.some(root=>!root||root.object!==key))return
 const state=sectionState(roots)
 if(open!==undefined||!!old?.empty!==state.empty||(old?.stockSection??0)!==state.stockSection)
  change(w,key,{...state,...(open===undefined?{}:{open})})
}
/** Only already materialised fixtures are synced; no lazy generation or
 * regeneration of old worlds. This also repairs the historical first-only
 * empty flag from the actual saved ledger without moving any objects. */
export function syncAllFixtureStock(w:World){
 if(!w.store||!w.geo)return
 for(const key of Object.keys(w.store.searched))syncFixtureStock(w,key)
}
