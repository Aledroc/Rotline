import {roadRearGlassLeak} from './road-rear-glass.ts'
import {roadFrontGlassLeak} from './road-front-glass.ts'
import {movedRoadPane} from './road-door-geometry.ts'
import type {World} from '../sim.ts'
import type {Ledger,Thing} from '../inventory/model.ts'
import {addRoot,issue,touch} from '../inventory/ledger.ts'
import {roadSeat,roadVehicleLabel,roadBounds,roadCount,localVehiclePoint,sameDeck,roadPrototype,validRoadKind,type RoadVehicle,type RoadVehicleKind} from './road-vehicle-state.ts'
import {roadWindowCenterX} from './road-prototypes.ts'
import {emit} from '../sound/events.ts'
import type {Position} from './scene.ts'
import type {VanWindowRead} from './van-windows.ts'
export type RoadWindowSlot=`${number}-${'left'|'right'}`
export type RoadWindowsRead=Partial<Record<RoadWindowSlot,VanWindowRead>>
export type RoadWindowInstalled={mounted:Record<RoadWindowSlot,string>,open:Record<RoadWindowSlot,boolean>,generation:Record<RoadWindowSlot,number>}
const slots=new Map<RoadVehicleKind,readonly RoadWindowSlot[]>()
export function roadWindowSlots(kind:RoadVehicleKind){let found=slots.get(kind);if(!found){found=[...new Set(roadPrototype(kind).seats.map(s=>roadWindowSlot(s.row,s.windowSide)))];slots.set(kind,found)}return found}
export const roadWindowSlot=(row:number,side:number):RoadWindowSlot=>`${row}-${side>0?'left':'right'}`
export const roadWindowLabel=(slot:RoadWindowSlot)=>{const [r,side]=slot.split('-');return (+r===0?'Переднее':`Ряд ${+r+1} ·`)+(side==='left'?' левое стекло':' правое стекло')}
const windowRow=(slot:RoadWindowSlot)=>Number(slot.split('-')[0]),windowSide=(slot:RoadWindowSlot)=>slot.endsWith('-left')?1:-1
export const roadWindowKey=(id:string)=>id+'/glass-installed'
export function roadWindowPart(s:Ledger,v:Pick<RoadVehicle,'id'>,slot:RoadWindowSlot):Thing|undefined{
 const key=s.roadWindows?.[v.id]?.mounted[slot],p=key?s.items[key]:undefined
 return p?.definitionId==='auto_20'&&p.parent===roadWindowKey(v.id)?p:undefined
}
export function validRoadWindows(s:Ledger,legacySedans?:ReadonlySet<string>){
 if(s.roadWindows!==undefined&&(!s.roadWindows||typeof s.roadWindows!=='object'||Array.isArray(s.roadWindows)))return false
 // A two-seat sedan can only carry its exact former two-window record,
 // or come from a genuinely pre-window save (entire optional ledger absent).
 if(s.roadWindows!==undefined&&legacySedans)for(const id of legacySedans)if(!Object.hasOwn(s.roadWindows,id))return false
 const shared=new Set(Object.values(s.equipment))
 for(const [id,r] of Object.entries(s.roadWindows??{})){
  const [prefix,kind,num,...extra]=id.split('/'),root=s.roots[roadWindowKey(id)]
  if(prefix!=='road'||!validRoadKind(kind)||!num||!(/^[1-9][0-9]?$/).test(num)||extra.length||!r||!r.mounted||!r.open||!r.generation)return false
  const actual=kind==='sedan'&&legacySedans?.has(id)?roadWindowSlots(kind).slice(0,2):roadWindowSlots(kind);if(root?.kind!=='installed'||root.owner||root.where||root.contents.length!==actual.length||Object.keys(r.mounted).length!==actual.length||Object.keys(r.open).length!==actual.length||Object.keys(r.generation).length!==actual.length)return false
  const parts=actual.map(k=>roadWindowPart(s,{id},k));if(parts.some((p,i)=>!p||p.count!==1||!root.contents.includes(p.id)||shared.has(p.id)||typeof r.open[actual[i]]!=='boolean'||!Number.isSafeInteger(r.generation[actual[i]])||r.generation[actual[i]]<0)||new Set(parts.map(p=>p?.id)).size!==actual.length)return false
 }
 for(const b of Object.values(s.roots))if(b.id.endsWith('/glass-installed')&&!Object.hasOwn(s.roadWindows??{},b.id.slice(0,-'/glass-installed'.length)))return false
 return true
}
export function initializeRoadWindows(w:World,legacySedans?:ReadonlySet<string>){
 const s=w.store;if(!s||!w.roadVehicles?.length)return
 const records=s.roadWindows??={}
 for(const v of w.roadVehicles){const key=roadWindowKey(v.id)
  if(records[v.id]){
   const root=s.roots[key],r=records[v.id];if(!root)throw Error('Потеряны стёкла '+v.id)
   // The loader has already verified the exact old two-glass ledger and
   // the former absent rear-seat array. Append only two mounted identities.
   if(v.kind==='sedan'&&legacySedans?.has(v.id)&&root.contents.length===2)for(const slot of roadWindowSlots(v.kind).slice(2)){r.mounted[slot]=issue(s,root,'auto_20').id;r.open[slot]=false;r.generation[slot]=0}
   continue
  }
  if(s.roots[key])throw Error('Потеряно остекление '+v.id)
  const root=addRoot(s,key,'installed',roadVehicleLabel(v)+' · установленные пассажирские стёкла'),mounted={} as Record<RoadWindowSlot,string>,open={} as Record<RoadWindowSlot,boolean>,generation={} as Record<RoadWindowSlot,number>
  for(const slot of roadWindowSlots(v.kind)){mounted[slot]=issue(s,root,'auto_20').id;open[slot]=false;generation[slot]=0}
  records[v.id]={mounted,open,generation}
 }
}
export function roadWindowRead(w:World,v:RoadVehicle,slot:RoadWindowSlot):VanWindowRead{
 const s=w.store,r=s?.roadWindows?.[v.id];if(!s||!r)return v.windows?.[slot]??{condition:100,open:false,generation:0}
 const condition=Math.ceil(roadWindowPart(s,v,slot)?.durability??100);return {condition,open:condition===0||!!r.open[slot],generation:r.generation[slot]??0}
}
/** Sparse public actual state; untouched healthy legacy frame remains exact.
 * Generations are retained after closing so exact existing context cannot replay. */
export function roadWindowsRead(w:World,v:RoadVehicle):RoadWindowsRead|undefined{
 if(!w.store)return v.windows
 const s=w.store,r=s.roadWindows?.[v.id];if(!r)return
 let records:RoadWindowsRead|undefined
 for(const k of roadWindowSlots(v.kind)){const condition=Math.ceil(roadWindowPart(s,v,k)?.durability??100),open=condition===0||!!r.open[k],generation=r.generation[k]??0;if(condition!==100||open||generation)(records??={})[k]={condition,open,generation}}
 return records
}
export function roadWindowPoint(v:RoadVehicle,slot:RoadWindowSlot,outside=0):Position{
 const x=roadWindowCenterX(v.kind,windowRow(slot))??0,y=windowSide(slot)*(roadBounds(v).halfWidth+outside),c=Math.cos(v.yaw),s=Math.sin(v.yaw);return {x:v.x+x*c-y*s,y:v.y+x*s+y*c,level:v.level,track:v.track}
}
/** Resolve only the nearest actual passenger pane on the approached side;
 * rear rows with a shared sliding door still use their actual window x. */
export function nearRoadWindow(v:RoadVehicle,p:Position):RoadWindowSlot|undefined{
 if(!sameDeck(v,p)||v.driver||Math.abs(v.speed)>.05||v.serviceOpen)return
 const b=roadBounds(v),q=localVehiclePoint(v,p);if(Math.abs(q.y)<b.halfWidth*.83||Math.abs(q.y)>b.halfWidth+.88)return
 const side=q.y>0?1:-1;let best:RoadWindowSlot|undefined,distance=.70
 for(const k of roadWindowSlots(v.kind)){if(windowSide(k)!==side||movedRoadPane(v,k))continue;const d=Math.abs(q.x-(roadWindowCenterX(v.kind,windowRow(k))??0));if(d<distance||d===distance&&(!best||k<best)){best=k;distance=d}}return best
}
export function roadWindowChanged(s:Ledger,v:RoadVehicle,slot:RoadWindowSlot){const r=s.roadWindows?.[v.id];if(!r)return;r.generation[slot]++;const p=roadWindowPart(s,v,slot);if(p)touch(s,p)}
export function damageRoadWindow(w:World,v:RoadVehicle,slot:RoadWindowSlot,amount:number){
 const s=w.store,r=s?.roadWindows?.[v.id];if(!s||!r||!Number.isFinite(amount)||amount<=0||!roadWindowSlots(v.kind).includes(slot))return false
 const part=roadWindowPart(s,v,slot);if(!part?.durability||r.open[slot])return false
 part.durability=Math.max(0,part.durability-amount);roadWindowChanged(s,v,slot);emit(w,{...roadWindowPoint(v,slot),t:w.t,type:part.durability===0?'glass':'hit',radius:part.durability===0?26:8});return true
}
export function toggleRoadWindow(w:World,v:RoadVehicle,slot:RoadWindowSlot){
 const s=w.store,r=s?.roadWindows?.[v.id];if(v.locked||!s||!r||!roadWindowPart(s,v,slot)?.durability||!roadWindowSlots(v.kind).includes(slot))return false
 const open=r.open[slot]=!r.open[slot];roadWindowChanged(s,v,slot);emit(w,{...roadWindowPoint(v,slot),t:w.t,type:'use',action:open?'window-open':'window-close'});return true
}
/** Existing per-second weather and ambient filtering, nearest open pane
 * dominates; distant rows leak less. No additional weather or entity loop. */
export function roadCabinWindowLeak(w:World,id:string){
 const seated=roadSeat(w,id);if(!w.geo||!seated)return 0
 const v=seated.vehicle,spec=roadPrototype(v.kind).seats[seated.seat],s=w.store,r=s?.roadWindows?.[v.id];let leak=roadFrontGlassLeak(w,v,seated.seat)+roadRearGlassLeak(w,v,seated.seat)
 for(const k of roadWindowSlots(v.kind)){const open=s&&r?r.open[k]||roadWindowPart(s,v,k)?.durability===0:!!v.windows?.[k]?.open;if(!open)continue;const d=Math.abs(windowRow(k)-spec.row),sameSide=windowSide(k)===spec.windowSide;leak+=d===0?spec.center?.35:sameSide?.6:.22:(sameSide?.35:.18)/d}
 return Math.min(1,leak)
}
export type RoadWindowLook=0|1|2|3
export function roadWindowLook(windows:RoadWindowsRead|undefined,slot:RoadWindowSlot):RoadWindowLook{
 const p=windows?.[slot];return !p?0:p.condition===0?3:p.open?2:p.condition<65?1:0
}
/** Only actual visible bands, never revisions/float conditions, in bounded
 * native model/sprite cache keys. Intact historical key remains unchanged. */
export function roadWindowArtKey(kind:RoadVehicleKind,windows?:RoadWindowsRead){
 if(!windows)return '';let key='',changed=false;for(const k of roadWindowSlots(kind)){const look=roadWindowLook(windows,k);key+=look;changed||=!!look}return changed?':glass'+key:''
}
