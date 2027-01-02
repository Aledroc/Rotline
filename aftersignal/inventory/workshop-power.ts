import type {World} from '../sim.ts'
import type {CraftPlan} from './recipes.ts'
import type {Revision,Root,Thing} from './model.ts'
import type {Fixture} from '../interiors/model.ts'
import {nearbyFixtures} from '../interiors/actions.ts'
import {geometryRevision,sceneOf,traversable,type Position} from '../worldgen/scene.ts'
import {distance} from '../worldgen/spatial.ts'
import {workTime} from '../characters/growth.ts'
import {solarCapacityWh} from './solar-panel-state.ts'
import {touch} from './ledger.ts'

import {workshopWatts,workshopBaseMs,workshopWhPerTick,type WorkshopPowerView} from './workshop-power-state.ts'
type Connection={bench:Fixture,source:Thing,root:Root}
type PowerPlan={connection:Connection,itemRev:number,rootRev:number,origin:Position,where:Position,geometry:number,startCharge:number,expected:number,required:number,paid:number,last:number,dirty:boolean}
const jobs=new WeakMap<CraftPlan,PowerPlan>()
const ref=({id,rev}:Revision):Revision=>({id,rev})
const missingBench='Нужен доступный верстак',missingBlock='Поставьте свободный резервный блок на пол у верстака',busy='Верстак или резервный блок занят',interrupted='Питание верстака прервано',low='Недостаточно заряда для всей работы'
function blockAt(w:World,v:Thing|undefined,r:Root){
 return !!v&&v.definitionId==='power_05'&&v.parent===r.id&&r.contents.includes(v.id)&&v.count===1&&v.durability>0&&
  Number.isFinite(v.charge)&&v.charge>=0&&v.charge<=solarCapacityWh&&!v.active&&!v.bound&&!v.keyOwner&&!v.sealed&&!v.contents.length&&
  r.kind==='ground'&&!r.owner&&!r.unavailable&&!r.object&&!r.solar&&!r.rain&&r.bedYaw===undefined&&r.tentYaw===undefined&&!!r.where&&!r.where.track&&
  w.store?.equipment.power_05!==v.id
}
function reserved(w:World,id:string,bench:Fixture,source:Thing){
 return Object.entries(w.players).some(([key,p])=>{if(key===id||!p.packing?.craft)return false;const plan=jobs.get(p.packing.craft);return !!plan&&(plan.connection.bench.id===bench.id||plan.connection.source.id===source.id)})
}
function reachable(w:World,id:string,bench:Fixture,r:Root){
 const p=w.players[id],s=sceneOf(w),where=r.where
 return !!s&&!!where&&!p.track&&!where.track&&(where.level??0)===p.level&&bench.level===p.level&&
  !w.geo?.changes[bench.id]?.broken&&distance(p,bench.face)<=1.4&&distance(p,where)<=1.4&&distance(bench.stand,where)<=.95&&
  ((p.x-bench.face.x)*(bench.face.x-bench.centre.x)+(p.y-bench.face.y)*(bench.face.y-bench.centre.y))>=-.001&&
  traversable(s,w,p,bench.face,'hand',bench.id)&&traversable(s,w,p,where,'hand')&&traversable(s,w,bench.stand,where,'hand')
}
/** Only direct accessible ground stock, from the existing per-screen
 * reachables projection; no world scan. The server picks the same stable
 * source at start, but the caller must carry the actual source/root refs. */
function choice(w:World,id:string,roots:readonly Root[],allowed:Set<string>,ms:number){
 const s=w.store!,p=w.players[id],ticks=Math.ceil(ms/50),wh=ticks*workshopWhPerTick,view:WorkshopPowerView={ms:ticks*50,wh,watts:workshopWatts}
 if(!w.geo?.interiors||p.track)return {view:{...view,reason:missingBench}}
 const blocks=roots.filter(r=>r.kind==='ground'&&!r.owner&&r.where).flatMap(root=>root.contents.flatMap(key=>{
  const source=s.items[key];return allowed.has(key)&&blockAt(w,source,root)?[{source,root}]:[]
 })).sort((a,b)=>a.source.id.localeCompare(b.source.id,'en'))
 if(!blocks.length)return {view:{...view,reason:missingBlock}}
 const benches=nearbyFixtures(w,p).filter(v=>v.kind==='workbench')
 if(!benches.length)return {view:{...view,reason:missingBench}}
 let best:Connection|undefined,blocked=false
 for(const bench of benches)for(const {source,root} of blocks){
  if(!reachable(w,id,bench,root))continue
  if(reserved(w,id,bench,source)){blocked=true;continue}
  const connection={bench,source,root}
  if(source.charge>=wh)return {view:{...view,charge:source.charge,source:ref(source),root:ref(root)},connection}
  if(!best||source.charge>best.source.charge)best=connection
 }
 return best?{view:{...view,charge:best.source.charge,source:ref(best.source),root:ref(best.root),reason:low}}:{view:{...view,reason:blocked?busy:missingBlock}}
}
export function workshopPowerView(w:World,id:string,roots:readonly Root[],allowed:Set<string>,ms=workTime(w.players[id],'mechanics',workshopBaseMs)):WorkshopPowerView|undefined{
 // No new private packet fields for ordinary screens without an eligible
 // actual ground block. The powerless recipe has an honest default reason.
 if(!w.geo?.interiors||!roots.some(r=>r.kind==='ground'&&r.contents.some(key=>blockAt(w,w.store!.items[key],r))))return
 return choice(w,id,roots,allowed,ms).view
}
export function reserveWorkshopPower(w:World,id:string,roots:readonly Root[],allowed:Set<string>,ms:number,plan:CraftPlan,source:Revision|undefined,root:Revision|undefined){
 const selected=choice(w,id,roots,allowed,ms),connection=selected.connection
 if(!connection)return selected.view.reason??missingBlock
 if(!source||!root||source.id!==connection.source.id||source.rev!==connection.source.rev||root.id!==connection.root.id||root.rev!==connection.root.rev)return 'STALE_CONTAINER'
 const p=w.players[id];jobs.set(plan,{connection,itemRev:source.rev,rootRev:root.rev,origin:{x:p.x,y:p.y,level:p.level},where:{...connection.root.where!},geometry:geometryRevision(w),startCharge:connection.source.charge,expected:connection.source.charge,required:Math.ceil(ms/50),paid:0,last:w.t,dirty:false})
 return ''
}
function current(w:World,a:PowerPlan){
 const {source,root}=a.connection,s=w.store!
 return s.items[source.id]===source&&s.roots[root.id]===root&&blockAt(w,source,root)&&source.rev===a.itemRev&&root.rev===a.rootRev&&
  source.charge===a.expected&&root.where!.x===a.where.x&&root.where!.y===a.where.y&&root.where!.level===a.where.level
}
/** An actual legal removal request may unplug only its same currently
 * connected physical source. The caller first validates all refs, access
 * and capacity; no polling or stale refresh for arbitrary requests. */
export function activeWorkshopOwner(w:World,source:Thing,root:Root){
 for(const [id,p] of Object.entries(w.players)){
  const a=p.packing?.craft&&jobs.get(p.packing.craft)
  if(a&&a.connection.source===source&&a.connection.root===root&&current(w,a))return id
 }
}
function flush(w:World,a:PowerPlan){
 if(a.dirty&&current(w,a)){
  const {source,root}=a.connection;touch(w.store!,source);a.itemRev=source.rev;a.rootRev=root.rev;a.dirty=false
 }
}
/** Debit actual elapsed eligible work, once per existing inventory advance.
 * A missed tick or invalid physical connection cancels; no catch-up on
 * invalid movement, no cloned item, no material consumption until finish. */
export function advanceWorkshopPower(w:World,id:string,plan:CraftPlan){
 const a=jobs.get(plan),p=w.players[id]
 if(!a||!current(w,a)||w.geo?.changes[a.connection.bench.id]?.broken||p.track||p.level!==a.origin.level)return interrupted
 const {source,root,bench}=a.connection,geometry=geometryRevision(w)
 if(geometry!==a.geometry||a.origin.x!==p.x||a.origin.y!==p.y){
  if(!reachable(w,id,bench,root))return interrupted
  a.geometry=geometry;a.origin={x:p.x,y:p.y,level:p.level}
 }
 const delta=w.t-a.last
 if(delta===0)return ''
 if(delta!==1||a.paid>=a.required)return interrupted
 const next=a.startCharge-(a.paid+1)*workshopWhPerTick
 if(next<0)return low
 const old=source.charge;source.charge=Math.max(0,next);a.expected=source.charge;a.paid++;a.last=w.t;a.dirty=true
 if(Math.floor(old)!==Math.floor(source.charge)||a.paid===a.required)flush(w,a)
 return ''
}
export function completedWorkshopPower(w:World,plan:CraftPlan){
 const a=jobs.get(plan);return !!a&&a.paid===a.required&&current(w,a)
}
export function releaseWorkshopPower(w:World,plan:CraftPlan){
 const a=jobs.get(plan);if(!a)return
 // If another legal action moved/revised the block, that action already
 // committed its actual charge. Never touch or debit the new owner again.
 flush(w,a);jobs.delete(plan)
}
