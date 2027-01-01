import type {World} from '../sim.ts'
import type {Ledger,Root,Thing} from '../inventory/model.ts'
import {addRoot,children,consume,move,touch} from '../inventory/ledger.ts'
import {ground} from '../inventory/actors.ts'
import {clamp} from '../worldgen/spatial.ts'

const prefix='window/boards/'
export const windowStockKey=(piece:string)=>prefix+piece
/** Only freshly installed layers have a protected physical root. The prior
 * scalar-only saves intentionally remain scalar-only and never reroll IDs. */
export function installedWindow(w:World,piece:string){
 const stock=w.store?.roots[windowStockKey(piece)]
 return stock?.kind==='installed'&&stock.object===piece?stock:undefined
}
export function installWindowStock(s:Ledger,piece:string,boards:Thing[]){
 const key=windowStockKey(piece)
 if(boards.length!==2||new Set(boards.map(v=>v.id)).size!==2||boards.some(v=>v.definitionId!=='build_01'||v.count!==1)||s.roots[key])return false
 const root=addRoot(s,key,'installed','Доски на окне',{object:piece})
 // Actual two long boards fit the fixed empty physical root. Preflight both
 // native source paths before any movement; no partial or phantom charge.
 for(const v of boards)if(move(s,v,root,1,{internal:true,preview:true}).code){delete s.roots[key];return false}
 for(const v of boards)if(move(s,v,root,1,{internal:true}).code)throw Error('Window stock changed during reserved installation')
 return true
}
/** Each board accounts for 40 HP. The first is worn through first; the
 * second remains fully supported while the layer has at least 40 HP. The
 * original actual item condition is retained until removal (no per-hit item
 * scan or artificial material restoration). */
export function recoveredWindowCount(health:number,expert:boolean,mounted:boolean){
 return health>=40?(mounted&&expert&&health>=60?2:1):0
}
export function removeWindowStock(w:World,id:string,piece:string,health:number,expert:boolean){
 const s=w.store!,root=installedWindow(w,piece)
 if(!root||root.contents.length!==2)return false
 const boards=children(s,root),count=recoveredWindowCount(health,expert,true),keep=count===2?boards:count===1?[boards[1]]:[]
 if(boards.some(v=>v.definitionId!=='build_01'||v.count!==1))return false
 // The known base drop root is actual, accessible and long enough for a
 // physical plank. Preview all returned objects before removing the layer.
 if(keep.length){
  const serial=s.serial,drop=ground(s,w.players[id],'После снятия укрепления'),created=s.serial!==serial
  for(const v of keep)if(move(s,v,drop,1,{internal:true,preview:true}).code){if(created){delete s.roots[drop.id];s.serial=serial}return false}
  for(const v of keep){
   if(move(s,v,drop,1,{internal:true}).code)throw Error('Window stock changed during reserved removal')
   if(v===boards[0]){
    const condition=v.durability*clamp((health-40)/40,0,1)
    if(v.durability!==condition){v.durability=condition;touch(s,v)}
   }
  }
 }
 for(const v of boards)if(!keep.includes(v)&&!consume(s,v,1))throw Error('Window stock changed during destruction')
 if(root.contents.length)throw Error('Window stock not cleared')
 delete s.roots[root.id]
 return true
}
/** Infected destroy the actual remaining protected board instances only at
 * the confirmed total layer destruction; the legacy no-root case is inert. */
export function destroyWindowStock(w:World,piece:string){
 const s=w.store,root=installedWindow(w,piece)
 if(!s||!root)return
 for(const v of children(s,root))if(!consume(s,v,v.count))throw Error('Window stock changed during total destruction')
 delete s.roots[root.id]
}
function validRoot(s:Ledger,r:Root,piece:string){
 return r.kind==='installed'&&r.object===piece&&!r.owner&&!r.where&&!r.unavailable&&r.contents.length===2&&new Set(r.contents).size===2&&children(s,r).every(v=>v?.definitionId==='build_01'&&v.count===1&&v.parent===r.id&&!v.contents.length&&v.durability>0)
}
export function validateWindowStocks(w:World){
 const s=w.store;if(!s)return
 for(const [id,r] of Object.entries(s.roots))if(id.startsWith(prefix)){
  const piece=id.slice(prefix.length),patch=w.geo?.changes[piece]
  if(!patch?.windowMounted||!(patch.windowBoards!>0)||!validRoot(s,r,piece))throw Error('Повреждены физические доски окна')
 }
 for(const [piece,patch] of Object.entries(w.geo?.changes??{}))if(patch.windowMounted!==undefined){
  if(typeof patch.windowMounted!=='boolean'||patch.windowMounted&&(!(patch.windowBoards!>0)||!installedWindow(w,piece))||!patch.windowMounted&&s.roots[windowStockKey(piece)])throw Error('Повреждено крепление окна')
 }
}
