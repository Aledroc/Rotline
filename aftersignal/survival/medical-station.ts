/** Original Rotline gameplay: an equipped, mapped treatment room can use
 * exactly the reachable opened shared furniture stock. No free health,
 * extra treatment powers, generated medication or real medical advice. */
import type {World} from '../sim.ts'
import type {Hero} from '../inventory/actors.ts'
import {definition} from '../inventory/catalog.ts'
import {inside,isItem,line} from '../inventory/ledger.ts'
import type {Thing,Root} from '../inventory/model.ts'
import {floorAt,sceneOf} from '../worldgen/scene.ts'
import {zoneAt} from '../interiors/layout.ts'
import {nearbyFixtures} from '../interiors/actions.ts'
import type {Interior,Fixture} from '../interiors/model.ts'

const storageKinds=new Set(['trolley','medicine','tray'])
const roomKinds=new Set(['treatment','exam'])
export type MedicalSupply={item:Thing,root:Root,fixture:Fixture}
export type MedicalStation={room:string,stock:MedicalSupply[],missing:string}
export function medicalRoom(w:World,f:Interior,zone:string){
 const scene=sceneOf(w),plan=scene?.plans.get(f.id),room=f.zones.find(z=>z.id===zone)
 if(!scene||scene.map.header.kind!=='osm'||!plan||plan.synthetic||plan.kind==='abandoned'||!room||!roomKinds.has(room.kind))return
 // The location has a real active medical tag/campus, and the room is a
 // modeled gameplay interior of that actual facility. Generic "hospital"
 // building guesses and campaign scenario overlays do not qualify.
 const tagged=plan.uses.some(u=>['hospital','clinic','ward'].includes(u.kind)&&u.confidence>=.6&&
  ((u.source==='amenity'||u.source==='healthcare')&&u.ref.startsWith('osm/')||
   u.source==='campus'&&u.ref.startsWith('campus/osm/')))
 if(!tagged||!f.fixtures.some(x=>x.room===room.id&&x.kind==='couch'&&!w.geo?.changes[x.id]?.broken))return
 return room
}
export const isMedicalStorage=(v:Fixture)=>!v.binding&&storageKinds.has(v.kind)
/** Called only while health actions are requested/validated, not per
 * physics tick. Do not materialize any unopened fixture as a side effect. */
export function medicalStation(w:World,actor:Hero,patient:Hero):MedicalStation|undefined{
 const ledger=w.store,scene=sceneOf(w),f=floorAt(w,actor)
 if(!ledger||!scene||!f||floorAt(w,patient)?.id!==f.id)return
 const room=medicalRoom(w,f,zoneAt(f,actor).id)
 if(!room||zoneAt(f,patient).id!==room.id)return
 const stock:MedicalSupply[]=[],near=nearbyFixtures(w,actor).filter(v=>v.room===room.id&&isMedicalStorage(v))
 let opened=false,unopened=false
 for(const v of near){
  const state=w.geo!.changes[v.id]
  if(v.key&&!state?.unlocked)continue
  const known=ledger.searched[v.id]
  if(!known){unopened=true;continue}
  for(const id of known){
   const root=ledger.roots[id]
   if(!root||root.object!==v.id||root.owner||root.unavailable||!['furniture','fridge'].includes(root.kind))continue
   if(!root.opened||!root.open){unopened=true;continue}
   opened=true
   for(const item of inside(ledger,root)){
    if(item.durability<=0||item.count<1||definition(item.definitionId).tag!=='med'&&definition(item.definitionId).tag!=='clinic'||
      line(ledger,item).some(b=>isItem(b)&&b.sealed))continue
    stock.push({item,root,fixture:v})
   }
  }
 }
 const missing=!near.length?'Подойдите к лечебной тележке или шкафу':
  unopened?'Откройте доступную секцию в инвентаре (I)':
  opened?'В открытых секциях нет подходящего расходника':'Нет доступного общего запаса'
 return {room:room.label,stock,missing}
}
