import type {World} from '../sim.ts'
import type {Thing,Root} from './model.ts'
import {nearRoadVehicle} from '../worldgen/road-control.ts'
import {roadCount,roadPrototype,type RoadVehicle} from '../worldgen/road-vehicle-state.ts'
import {vanCount,seatRevision} from '../worldgen/van-seats.ts'
import {vehicleBayApproach,vehicleBayLocked} from './van-cargo.ts'
import {roadCargoKey} from './road-cargo.ts'
import {lockGeneration as vanLockGeneration} from './van-lock.ts'
import {frontServicePrice} from '../worldgen/van-body.ts'
import {cargoUsableVolume,cargoBlockedVolume,validCargoBlock} from './cargo-volume.ts'
import {owned,wear,refresh} from './actors.ts'
import {consume,rootOf,touch} from './ledger.ts'
import {contextId} from '../interiors/context.ts'
import {practice} from '../characters/growth.ts'
export const cargoRepairMs=18000
export type CargoRepairView={root:string,label:string,blocked:number,usableMl:number,blockedMl:number,baseMl:number,option:string}
/** Actual external rear/bed access, no imaginary bonnet repair or private
 * contents read. Even a damaged overfull root stays unloadable. */
function target(w:World,id:string):{root:Root,vehicle?:RoadVehicle,revision:number,generation:number}|undefined{
 const p=w.players[id],s=w.store,v=nearRoadVehicle(w,id);if(!w.geo||!s||!p?.online||p.hp<=0||p.vital.down||p.vital.deceased||p.carry.cart)return
 if(v&&vehicleBayApproach(w,id,roadCargoKey(v))){const root=s.roots[roadCargoKey(v)];if(root?.cargoBlocked&&validCargoBlock(root)&&!vehicleBayLocked(w,root.id)&&!roadCount(v))return {root,vehicle:v,revision:v.revision,generation:0};return}
 const root=s.roots['van/trunk'];if(root?.cargoBlocked&&validCargoBlock(root)&&!vanCount(w)&&vehicleBayApproach(w,id,root.id)&&!vehicleBayLocked(w,root.id))return {root,revision:seatRevision(w),generation:vanLockGeneration(w)}
}
const token=(r:NonNullable<ReturnType<typeof target>>)=>contextId('cargo-volume-repair',r.root.id,r.root.rev,r.revision,r.generation,r.root.cargoBlocked)
export const cargoRepairOption=(v:unknown)=>typeof v==='string'&&v.startsWith('["cargo-volume-repair",')
export function cargoRepairView(w:World,id:string):CargoRepairView|undefined{
 const r=target(w,id);if(!r)return;const root=r.root
 return {root:root.id,label:r.vehicle&&roadPrototype(r.vehicle.kind).cargo.bedEnd!==undefined?'Задняя рама кузова':'Задняя часть грузового отсека',blocked:root.cargoBlocked!,usableMl:cargoUsableVolume(root),blockedMl:cargoBlockedVolume(root),baseMl:root.capacityMl,option:token(r)}
}
const material=(v:Thing,n:number)=>v.count>=n&&v.durability>0&&!v.contents.length&&!v.magRounds&&!v.bound&&!v.keyOwner
export function repairCargoVolume(w:World,id:string,metal:Thing,raw:unknown){
 const s=w.store,p=w.players[id],r=target(w,id),price=frontServicePrice;if(!s||!p||!r||!cargoRepairOption(raw))return 'NO_ACCESS'
 if(token(r)!==raw)return 'STALE_CONTAINER'
 if(s.items[metal.id]!==metal||metal.definitionId!=='salvage_11'||rootOf(s,metal).owner!==id||!material(metal,price.metal))return 'INCOMPATIBLE'
 if(p.carry.hands>=2)return 'NEED_HANDS'
 const items=owned(s,id),fastener=items.find(v=>v.definitionId==='salvage_12'&&material(v,price.fastener)),hammer=items.find(v=>v.definitionId==='tools_01'&&v.durability>0),wrench=items.find(v=>v.definitionId==='tools_04'&&v.durability>0)
 if(!fastener||!hammer||!wrench||s.items[fastener.id]!==fastener||rootOf(s,fastener).owner!==id)return 'Нужны крепёж, молоток и гаечный ключ'
 if(!consume(s,metal,price.metal)||!consume(s,fastener,price.fastener))return 'NO_STOCK'
 const before=r.root.cargoBlocked!,after=Math.max(0,before-price.restore);if(after)r.root.cargoBlocked=after;else delete r.root.cargoBlocked
 touch(s,r.root);wear(s,hammer,.8);wear(s,wrench,.4);practice(w,id,{skill:'mechanics',op:'service',object:r.root.id+'/damage',source:'Восстановлен грузовой отсек',kind:'expert'});refresh(w,id)
 return ''
}
