import type {World} from '../sim.ts'
import {visible} from '../sim.ts'
import {localVehiclePoint,roadBounds,roadPrototype,roadVehicleLabel,sameDeck,type RoadVehicle} from '../worldgen/road-vehicle-state.ts'
import {inAnyVehicle} from '../worldgen/van-seats.ts'
import type {Position} from '../worldgen/scene.ts'
import {addRoot,children,limits,touch,used} from './ledger.ts'
import {definition} from './catalog.ts'
import {cargoUsableVolume} from './cargo-volume.ts'
import {roadCargoDimensions} from '../worldgen/road-prototypes.ts'
import {freeHands} from '../survival/model.ts'
import type {Ledger,Root} from './model.ts'
import {setLid} from './climate.ts'
import {emit} from '../sound/events.ts'
import {seedVehicleStore} from '../interiors/supplies.ts'
export const roadCargoKey=(v:RoadVehicle)=>v.id+'/cargo'
/** Exact identity lookup: no suffix/prefix is an authorization. */
export const roadCargoVehicle=(w:World,key:string)=>(w.roadVehicles??[]).find(v=>roadCargoKey(v)===key)
const at=(v:RoadVehicle,x:number,y:number):Position=>({x:v.x+Math.cos(v.yaw)*x-Math.sin(v.yaw)*y,y:v.y+Math.sin(v.yaw)*x+Math.cos(v.yaw)*y,level:v.level??0,track:v.track})
export const roadCargoRear=(v:RoadVehicle)=>at(v,-roadBounds(v).halfLength-.54,0)
/** Real rear contact or the rear section of an actually open bed. The cab,
 * different deck, moving/occupied driver, walls, and seated actors deny access. */
export function roadCargoPoint(w:World,id:string,v:RoadVehicle):Position|undefined{
 const p=w.players[id],{halfLength:L,halfWidth:W}=roadBounds(v),{bedEnd}=roadPrototype(v.kind).cargo
 if(!p?.online||p.hp<=0||p.vital.down||p.vital.deceased||inAnyVehicle(w,id)||v.driver||Math.abs(v.speed)>.05||!sameDeck(v,p))return
 const q=localVehiclePoint(v,p);let contact:Position|undefined
 if(q.x<=-L+.10&&q.x>=-L-1.05&&Math.abs(q.y)<=W+.30)contact=at(v,-L-.02,Math.max(-W+.12,Math.min(W-.12,q.y)))
 else if(bedEnd!==undefined&&q.x>=-L+.08&&q.x<=bedEnd&&Math.abs(q.y)>=W*.90&&Math.abs(q.y)<=W+1.05)contact=at(v,q.x,Math.sign(q.y)*(W+.02))
 if(contact&&visible(w,p,contact,false))return contact
}
/** Called only after validated vehicle state on restore, or normal fresh
 * district creation. Older saves receive empty already-rolled storage only;
 * no old bins, inventory, positions, fuel or seats are rewritten. */
export function initializeRoadCargo(w:World,legacy=false){
 const s=w.store!
 for(const v of w.roadVehicles??[]){
  const key=roadCargoKey(v),p=roadPrototype(v.kind),c=p.cargo,dimensions=roadCargoDimensions(v.kind,!!v.rearFolded),old=s.roots[key]
  if(old){
   if(old.kind!=='vehicle'||old.owner||old.where||old.capacityMl!==dimensions.capacityMl||old.lengthMm!==dimensions.lengthMm||old.maxLoadG!==dimensions.maxLoadG||old.profile!==c.profile||old.tableVersion!==2||!!old.open!==!!v.cargoOpen||old.open&&!old.opened)throw Error('Повреждён грузовой отсек '+key)
   continue
  }
  if(v.cargoOpen||v.rearFolded)throw Error('Потерян изменённый грузовой отсек '+key)
  const b=addRoot(s,key,'vehicle',roadVehicleLabel(v)+' · '+c.label,{...dimensions,searchMs:c.searchMs,opened:false,open:false})
  if(legacy){b.tableVersion=2;b.profile=c.profile;touch(s,b)}
  else seedVehicleStore(w,b,c.profile)
 }
}
export function openRoadCargo(w:World,v:RoadVehicle){
 if(v.cargoOpen)return
 v.cargoOpen=true;v.revision++
 if(roadPrototype(v.kind).cargo.bedEnd===undefined)emit(w,{x:v.x,y:v.y,level:v.level,type:'use',action:'open',t:w.t})
}
export function closeRoadCargo(w:World,v:RoadVehicle){
 const b=w.store?.roots[roadCargoKey(v)]
 if(!b?.open)return
 setLid(w,b,false);delete v.cargoOpen;v.revision++
 if(roadPrototype(v.kind).cargo.bedEnd===undefined)emit(w,{x:v.x,y:v.y,level:v.level,type:'use',action:'close',t:w.t})
}

type FoldBlock='long'|'volume'
const foldMemo=new WeakMap<Root,{rev:number,blocked?:FoldBlock}>()
const upright=()=>roadCargoDimensions('wagon')
function unfoldBlock(s:Ledger,b:Root):FoldBlock|undefined{
 const size=upright()
 if(children(s,b).some(v=>definition(v.definitionId).lengthMm>size.lengthMm))return 'long'
 if(used(s,b)>cargoUsableVolume({...b,...size}))return 'volume'
}
/** Only the coarse open wagon root revision and whether the physical row
 * can be unfolded; no inventory contents. Recompute only on actual touched
 * root changes. Commit below deliberately bypasses this presentation memo. */
export function wagonFoldRead(w:World,v:RoadVehicle):{revision:number,blocked?:FoldBlock}|undefined{
 if(v.kind!=='wagon'||!v.cargoOpen)return
 if(!w.store)return v.cargoRevision===undefined?undefined:{revision:v.cargoRevision,blocked:v.rearFoldBlock}
 const root=w.store.roots[roadCargoKey(v)];if(!root?.opened||!root.open)return
 if(!v.rearFolded)return {revision:root.rev}
 let memo=foldMemo.get(root)
 if(!memo||memo.rev!==root.rev){memo={rev:root.rev,blocked:unfoldBlock(w.store,root)};foldMemo.set(root,memo)}
 return {revision:root.rev,blocked:memo.blocked}
}
export function wagonFoldReason(w:World,id:string,v:RoadVehicle){
 const p=w.players[id],read=wagonFoldRead(w,v)
 if(v.kind!=='wagon'||!p?.online||p.hp<=0||p.vital.down||p.vital.deceased||!roadCargoPoint(w,id,v)||v.locked||!read)return 'Откройте багажник и подойдите сзади'
 if(v.rearPassengers?.some(Boolean))return 'Задние места заняты · сначала высадите пассажиров'
 if(freeHands(p)<2)return 'Освободите обе руки'
 if(read.blocked==='long')return 'Разгрузите длинные предметы'
 if(read.blocked==='volume')return 'Разгрузите лишний объём'
 return ''
}
/** Same actual root and IDs, one vehicle revision and one ledger touch.
 * A stale choice or any item that no longer fits upright rejects without
 * mutation, drop, re-roll or payload mass increase. */
export function setWagonRearFold(w:World,id:string,v:RoadVehicle,revision:number,rootRevision:number,fold:boolean){
 const s=w.store,root=s?.roots[roadCargoKey(v)]
 if(!s||!root||!w.roadVehicles?.includes(v)||v.revision!==revision||root.rev!==rootRevision||fold===!!v.rearFolded)return 'Автомобиль или груз изменились · выберите снова'
 const reason=wagonFoldReason(w,id,v);if(reason)return reason
 const prior=roadCargoDimensions(v.kind,!!v.rearFolded),target=roadCargoDimensions(v.kind,fold)
 if(root.capacityMl!==prior.capacityMl||root.lengthMm!==prior.lengthMm||root.maxLoadG!==prior.maxLoadG)return 'Грузовой отсек недоступен'
 // Re-evaluate the exact physical ledger, not the cached UI reason.
 if(!fold){const blocked=unfoldBlock(s,root);if(blocked)return blocked==='long'?'Разгрузите длинные предметы':'Разгрузите лишний объём'}
 if(limits(s,{...root,...target}))return 'Разгрузите грузовой отсек'
 Object.assign(root,target)
 if(fold)v.rearFolded=true;else delete v.rearFolded
 v.revision++;touch(s,root);return ''
}
