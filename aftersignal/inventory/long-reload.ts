import {addRoot,children,move} from './ledger.ts'
import {ground,personal,refresh,rollDrops,stow} from './actors.ts'
import {packLoadedMagazine} from './magazine.ts'
import type {World} from '../sim.ts'

/** A separate one-item ledger slot models the support hand during reload. */
export function reloadHand(w:World,id:string){
 const s=w.store!,key='p/'+id+'/reloadhand'
 return s.roots[key]??addRoot(s,key,'overflow','Рука при перезарядке',{owner:id,capacityMl:5000,lengthMm:950})
}
export function stowReloadHand(w:World,id:string){
 const s=w.store!,hand=reloadHand(w,id)
 for(const v of children(s,hand)){
  const result=stow(s,id,v,v.count,1e9)
  if(result.code){const fallback=move(s,v,personal(s,id,'overflow'));if(fallback.code)return fallback.code}
 }
 refresh(w,id)
 return ''
}
/** Remove the current magazine and its cartridges as one physical item. */
export function extractReloadMagazine(w:World,id:string,type:string){
 const s=w.store!,p=w.players[id],loaded=personal(s,id,'loaded'),hand=reloadHand(w,id)
 if(!p.inserted)return ''
 const mag=children(s,loaded).find(v=>v.definitionId===type)
 if(!mag||hand.contents.length)return 'BUSY'
 packLoadedMagazine(s,id,type,p.ammo-Number(p.chamber))
 const result=move(s,mag,hand)
 if(result.code)throw Error('Не удалось извлечь магазин: '+result.code)
 p.ammo=Number(p.chamber);p.inserted=false
 refresh(w,id)
 return ''
}
export function drawReloadMagazine(w:World,id:string,source:string){
 const s=w.store!,hand=reloadHand(w,id),mag=s.items[source]
 if(!mag)return 'NOT_FOUND'
 if(mag.parent===hand.id)return ''
 if(hand.contents.length)return 'BUSY'
 const result=move(s,mag,hand)
 if(!result.code)refresh(w,id)
 return result.code
}
/** Falling drops the item from the support hand without changing its id or contents. */
export function dropReloadHand(w:World,id:string){
 const s=w.store!,hand=s.roots['p/'+id+'/reloadhand']
 if(!hand?.contents.length)return
 const floor=ground(s,w.players[id])
 for(const v of children(s,hand))if(move(s,v,floor).code)throw Error('Не удалось уронить магазин')
 refresh(w,id);rollDrops(w)
}
