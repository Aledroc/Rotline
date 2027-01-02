import type {World} from '../sim.ts'
import type {Fixture,Interior,RoomJob} from './model.ts'
import type {Root} from '../inventory/model.ts'
import {awake,freeHands} from '../survival/model.ts'
import {floorOf} from './layout.ts'
import {change,floorAt,sceneOf,traversable} from '../worldgen/scene.ts'
import {distance} from '../worldgen/spatial.ts'
import {addRoot,children,limits,move} from '../inventory/ledger.ts'
import {onFoot,recoverable,rollDrops} from '../inventory/actors.ts'
import {setLid} from '../inventory/climate.ts'
import {sectionState} from '../inventory/fixture-stock.ts'

/** A bounded reversible state of an existing free-standing domestic table.
 * No authored fixture/bounds/obstacle/portal moves; a cooker is not a table. */
const residential=new Set(['house','detached','apartments','terrace'])
export const canTipTable=(f:Interior,v:Fixture)=>v.kind==='table'&&!f.reference&&residential.has(f.program.kind)&&
 !v.binding&&!v.key&&!v.grants&&!v.link&&!v.role&&!v.story&&!v.semantic&&
 f.zones.some(z=>z.id===v.room&&['living','dining'].includes(z.openKind??z.kind))
export const tableOp=(op:string)=>op==='table-overturn'||op==='table-right'
function roots(w:World,v:Fixture){
 const s=w.store,ids=s?.searched[v.id]
 if(!s||ids?.length!==2||ids[0]===ids[1])return
 const a=s.roots[ids[0]],b=s.roots[ids[1]]
 if(!a||!b||[a,b].some((r,i)=>r.kind!=='furniture'||r.object!==v.id||r.id!==`sec/${v.id}/${i}`||r.slot!==String(i)||r.unavailable||r.owner||
  !r.where||r.where.level!==v.level||r.where.track||distance(r.where,v.face)>.001))return
 return [a,b] as const
}
function actual(w:World,id:string,subject:string,op:string){
 const p=w.players[id],f=p&&floorAt(w,p),scene=sceneOf(w),v=f?.fixtures.find(x=>x.id===subject),state=w.geo?.changes[subject]
 if(!p||!p.online||!awake(p)||p.track||freeHands(p)<2||!f||!scene||!v||!canTipTable(f,v)||state?.broken||
  !!state?.tableTipped!==(op==='table-right')||distance(p,v.face)>1.4||
  (p.x-v.face.x)*(v.face.x-v.centre.x)+(p.y-v.face.y)*(v.face.y-v.centre.y)<-.001||
  !traversable(scene,w,p,v.face,'hand',v.id)||!traversable(scene,w,v.stand,v.stand,'walk')||!traversable(scene,w,p,v.stand,'hand'))return
 const bins=roots(w,v)
 if(!bins||!bins[0].opened||op==='table-overturn'&&(!state?.open||!bins[0].open)||op==='table-right'&&(bins[0].contents.length||bins.some(b=>b.open)))return
 return {p,v,bins}
}
type Reservation={actor:string,life:number,op:string,subject:string,bins:readonly [Root,Root],revs:readonly number[]}
const jobs=new WeakMap<RoomJob,Reservation>()
export function reserveTable(w:World,id:string,op:string,subject:string):Reservation|string{
 const a=actual(w,id,subject,op)
 if(!a)return 'Стол недоступен · откройте поверхность в I и освободите обе руки'
 return {actor:id,life:a.p.vital.life,op,subject,bins:a.bins,revs:a.bins.map(b=>b.rev)}
}
export function bindTableJob(job:RoomJob,reservation:Reservation){jobs.set(job,reservation)}
/** The only destination is a new ordinary ground root in the table's legal
 * approach. Preview the exact physical children before committing. A single
 * synchronous mutation cannot race another actor; the bounded rollback keeps
 * the original same object instances even on an unexpected ledger rejection. */
function spill(w:World,v:Fixture,source:Root){
 if(!source.contents.length)return ''
 const s=w.store!,serial=s.serial,rev=s.rev,oldContents=source.contents.slice(),oldRev=source.rev
 const rows=children(s,source),before=rows.map(item=>({...item})),floor=addRoot(s,'g/'+(++s.serial).toString(36),'ground','Со стола',{where:onFoot(v.stand)})
 const rollback=()=>{
  source.contents.splice(0,source.contents.length,...oldContents);source.rev=oldRev
  for(const [i,item] of rows.entries())Object.assign(item,before[i])
  delete s.roots[floor.id];s.serial=serial;s.rev=rev
 }
 // Check cumulative actual mass/volume/length as well as native move guards.
 floor.contents.push(...oldContents);const capacityCode=limits(s,floor);floor.contents.length=0
 if(capacityCode){rollback();return capacityCode}
 for(const row of rows){const preview=move(s,row,floor,row.count,{internal:true,preview:true});if(preview.code){rollback();return preview.code}}
 for(const row of rows){const result=move(s,row,floor,row.count,{internal:true});if(result.code){rollback();return result.code}}
 return ''
}
export function finishTableJob(w:World,id:string,job:RoomJob){
 const a=actual(w,id,job.subject,job.op),r=jobs.get(job)
 if(!a||!r||r.actor!==id||r.life!==a.p.vital.life||r.subject!==job.subject||r.op!==job.op||a.bins.some((b,i)=>b!==r.bins[i]||b.rev!==r.revs[i]))return 'Содержимое или состояние стола изменилось · действие отменено'
 if(job.op==='table-overturn'){
  const code=spill(w,a.v,a.bins[0]);if(code)return 'Не удалось безопасно переместить содержимое · '+code
  for(const b of a.bins)if(b.open)setLid(w,b,false)
  change(w,a.v.id,{tableTipped:true,open:false,...sectionState([...a.bins])})
  rollDrops(w);recoverable(w)
 }else change(w,a.v.id,{tableTipped:undefined,open:false})
 return ''
}
/** Optional additive state, never re-create stock from a geometry flag. */
export function validateTippedTables(w:World){
 const scene=sceneOf(w)
 for(const [id,state] of Object.entries(w.geo?.changes??{}))if(state.tableTipped!==undefined){
  const owner=id.slice(0,id.lastIndexOf('/zone/')),f=scene&&floorOf(scene,scene.plans.get(owner)),v=f?.fixtures.find(x=>x.id===id),bins=v&&roots(w,v)
  if(state.tableTipped!==true||state.broken||state.open!==false||!f||!v||!canTipTable(f,v)||!bins||!bins[0].opened||bins[0].contents.length||bins.some(b=>b.open))throw Error('Повреждено состояние опрокинутого стола')
 }
}
