import {clear,dist,visible,type World} from '../sim.ts'
import {rootOf,line} from '../inventory/ledger.ts'
import {wear} from '../inventory/actors.ts'
import type {Thing} from '../inventory/model.ts'
import {inAnyVehicle} from '../worldgen/van-seats.ts'
import {around,SpatialIndex,type Bounds} from '../worldgen/spatial.ts'
import type {Position} from '../worldgen/scene.ts'
import {clamp,freeHands,type Memorial} from './model.ts'

export const memorialChalkWear=10,memorialMorale=4
export const usableChalk=(v:Thing)=>v.definitionId==='utility_03'&&v.durability>=memorialChalkWear&&!v.bound&&!v.keyOwner
const sameGround=(a:Position,b:Position)=>!a.track&&!b.track&&(a.level??0)===(b.level??0)
const samePoint=(a:Position,b:Position)=>sameGround(a,b)&&a.x===b.x&&a.y===b.y

/** A memorial is tied to one genuine final human loss, not an arbitrary
 * infected prop, old diary or coordinate. The private action token fences
 * the actual corpse, donor, ledger roots and exact placement until finish. */
export function memorialCandidate(w:World,id:string,chalk?:Thing){
 const p=w.players[id],s=w.store
 if(!s||!p?.online||p.hp<=0||p.vital.down||p.vital.deceased||p.vital.drag||p.vital.crateGrip||p.track||inAnyVehicle(w,id))return
 for(const body of w.dead){
  if(!body.record||!body.root||body.down||body.converted||body.carrier||!sameGround(p,body)||dist(p,body)>1.4||!visible(w,p,body,false))continue
  const root=s.roots[body.root],record=w.settlement.records.find(r=>r.key===body.record)
  if(!root||root.kind!=='remains'||root.unavailable||root.infectedCorpse||!root.where||!samePoint(root.where,body)||!record||record.turn)continue
  const d=dist(p,body),scale=d>.001?Math.min(.42,d)/d:0
  const near:Position={x:body.x+(p.x-body.x)*scale,y:body.y+(p.y-body.y)*scale,level:body.level??0}
  const where=clear(w,near)&&visible(w,p,near,false)?near:undefined
  const owner=chalk&&usableChalk(chalk)&&!line(s,chalk).some(v=>'sealed' in v&&v.sealed)?rootOf(s,chalk):undefined
  const source=owner?.owner===id&&!owner.unavailable&&owner.kind!=='loaded'?owner:undefined
  const reason=record.marked?'Памятная отметка уже оставлена':!where?'Здесь нет свободного места для мела':!chalk||!source?'Нужен мел · ресурс 10%':!freeHands(p)?'Освободите руку':undefined
  const subject=JSON.stringify(['memory',record.key,root.id,root.rev,where?.x,where?.y,where?.level,chalk?.id,chalk?.rev,source?.id,source?.rev])
  return {record,where,reason,subject}
 }
}

type MarkedPoint=Position & {bounds:Bounds}
const locations=new WeakMap<World,{records:Memorial[],index:SpatialIndex<MarkedPoint>,count:number}>()
function indexed(q:Position):MarkedPoint{return {...q,bounds:around(q,.001)}}
function viewIndex(w:World){
 const records=w.settlement.records,previous=locations.get(w)
 if(previous?.records===records)return previous
 const index=new SpatialIndex<MarkedPoint>([],16);let count=0
 for(const record of records)if(record.marked){index.add(indexed(record.marked.where));count++}
 const entry={records,index,count};locations.set(w,entry);return entry
}
export function leaveMemorial(w:World,id:string,subject:string|undefined,chalk:Thing){
 const c=memorialCandidate(w,id,chalk)
 if(!c||!c.where||c.reason||c.subject!==subject)return c?.reason??'Условия памятной отметки изменились'
 const p=w.players[id],entry=viewIndex(w)
 c.record.marked={where:c.where,at:w.t,by:p.profile.call}
 entry.index.add(indexed(c.where));entry.count++
 wear(w.store!,chalk,memorialChalkWear);p.morale=clamp((p.morale??60)+memorialMorale)
 return ''
}
/** Local existing insight suffix only; the journal carries no new location.
 * One lazy index per restored world, incremental insertion, bounded LOS and
 * payload. Hidden/other-level/track marks are never projected to this peer. */
export function memorialsNear(w:World,id:string):Position[]|undefined{
 const p=w.players[id]
 if(!p?.online||p.hp<=0||p.vital.deceased||p.track)return
 const entry=viewIndex(w);if(!entry.count)return
 const result:Position[]=[];let checks=0
 for(const q of entry.index.query(around(p,24))){
  if(!sameGround(p,q)||dist(p,q)>24)continue
  if(++checks>64||result.length>=12)break
  if(visible(w,p,q,false))result.push({x:q.x,y:q.y,level:q.level??0})
 }
 return result.length?result:undefined
}
export function validMemorialMark(record:Memorial,t:number){
 const m=record.marked
 if(m===undefined)return true
 return !!m&&!!m.where&&m.where.track===undefined&&Number.isFinite(m.where.x)&&Number.isFinite(m.where.y)&&Math.abs(m.where.x)<=1e6&&Math.abs(m.where.y)<=1e6&&
  Number.isSafeInteger(m.where.level)&&Number.isSafeInteger(m.at)&&m.at>=record.at&&m.at<=t&&
  typeof m.by==='string'&&m.by.length>0&&m.by.length<=16&&!record.turn
}
