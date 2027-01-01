import type {World} from '../sim.ts'
import type {Ledger,Thing} from '../inventory/model.ts'
import {issue,touch} from '../inventory/ledger.ts'
import {batteryPart,beltCondition} from './van-electrical.ts'
import {roadLampSides,roadLampDrain,type RoadLampSide,type RoadHeadlightRead} from './road-headlights.ts'
import type {Position} from './scene.ts'
import {emit} from '../sound/events.ts'
const rootKey='van/installed'
export function vanHeadlightPart(s:Ledger,side:RoadLampSide):Thing|undefined{
 const key=s.van.headlights?.[side],p=key?s.items[key]:undefined
 return p?.definitionId==='auto_19'&&p.parent===rootKey&&p.count===1?p:undefined
}
export function validVanHeadlights(s:Ledger){
 const r=s.van.headlights;if(r===undefined)return true
 const root=s.roots[rootKey]
 return !!(r&&typeof r.on==='boolean'&&Number.isSafeInteger(r.generation)&&r.generation>=0&&r.left!==r.right&&s.equipment.auto_19===r.left&&root?.kind==='installed'&&roadLampSides.every(side=>{const p=vanHeadlightPart(s,side);return !!p&&root.contents.includes(p.id)}))
}
/** Retain the former optional installed lamp as the actual left lamp, including
 * its identity and wear. Only missing installed parts are added, never loot. */
export function initializeVanHeadlights(w:World){
 const s=w.store;if(!s||!w.geo)return
 if(s.van.headlights){if(!validVanHeadlights(s))throw Error('Потеряны фары фургона');return}
 const root=s.roots[rootKey];if(!root)throw Error('Нет установленных деталей фургона')
 const old=s.items[s.equipment.auto_19]
 if(s.equipment.auto_19&&(!old||old.definitionId!=='auto_19'||old.parent!==rootKey||old.count!==1||!root.contents.includes(old.id)))throw Error('Некорректная прежняя фара фургона')
 const left=old??issue(s,root,'auto_19'),right=issue(s,root,'auto_19')
 s.equipment.auto_19=left.id;s.van.headlights={left:left.id,right:right.id,on:false,generation:0}
}
const defaultRead:RoadHeadlightRead={on:false,left:100,right:100,lit:0,generation:0}
export function vanHeadlightRead(w:World):RoadHeadlightRead{
 const s=w.store,r=s?.van.headlights;if(!s||!r)return w.vehicleStatus?.headlights??defaultRead
 const left=Math.floor(vanHeadlightPart(s,'left')?.durability??0),right=Math.floor(vanHeadlightPart(s,'right')?.durability??0),battery=batteryPart(w),powered=r.on&&!!battery&&battery.durability>=10&&battery.charge>0
 return {on:r.on,left,right,lit:powered?(Number(left>=15)+2*Number(right>=15)):0,generation:r.generation}
}
export function vanHeadlightPublic(w:World){const r=vanHeadlightRead(w);return r.on||r.left!==100||r.right!==100||r.generation?r:undefined}
/** Original native fascia lens centres, shared by reach and beam rendering. */
export function vanHeadlightPoint(v:Position&{yaw?:number},side:RoadLampSide):Position&{height:number}{
 const x=2.391,y=(side==='left'?1:-1)*.755,c=Math.cos(v.yaw??0),s=Math.sin(v.yaw??0)
 return {x:v.x+x*c-y*s,y:v.y+x*s+y*c,level:v.level,track:v.track,height:.905}
}
export function damageVanHeadlight(w:World,side:RoadLampSide,amount:number){
 const s=w.store,r=s?.van.headlights,part=s&&vanHeadlightPart(s,side);if(!s||!r||!part?.durability||!Number.isFinite(amount)||amount<=0)return false
 part.durability=Math.max(0,part.durability-amount);r.generation++;touch(s,part)
 emit(w,{...vanHeadlightPoint(w.sites[1],side),t:w.t,type:part.durability<15?'glass':'hit',radius:part.durability<15?17:8});return true
}
export function advanceVanHeadlights(w:World){
 const s=w.store;if(!s||!w.geo||!s.van.headlights?.on)return false
 const read=vanHeadlightRead(w);if(!read.lit)return false
 const b=batteryPart(w)!,prior=Math.floor(b.charge)
 b.charge=Math.max(0,b.charge-roadLampDrain*(Number(!!(read.lit&1))+Number(!!(read.lit&2))))
 if(Math.floor(b.charge)!==prior)touch(s,b)
 if(w.driver&&b.charge<=0&&beltCondition(w)<15){s.van.electricalLocked=true;return true}return false
}
