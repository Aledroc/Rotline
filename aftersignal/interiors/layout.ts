import type {Plan,Scene} from '../worldgen/scene.ts'
import {distance,type XY} from '../worldgen/spatial.ts'
import {offset} from '../worldgen/shape.ts'
import {designsFor} from './design.ts'
import {divide,partition} from './rooms.ts'
import {joinFacade} from './junctions.ts'
import {attachEquipment,furnish} from './furniture.ts'
import {local,mid,inBox} from './geometry.ts'
import {disconnected,logicalAccess,pass} from './navigation.ts'
import {INTERIOR_VERSION} from './model.ts'
import type {Design,Interior,SiteContext,Trace,Zone} from './model.ts'

function draft(d:Design,attempt:number,errors:Trace[]):Interior{
 const p=d.plan
 const hall:Zone={id:p.id+'/hall',kind:'hall',label:d.reference?'Коридор':d.program.entrance,
  floor:d.program.passage===1.2?'home':'public',bounds:d.outline.bounds,
  centre:{...p.anchor,level:p.level},story:d.program.story}
 const f:Interior={id:p.id,level:p.level,frame:d.frame,outline:d.outline,program:d.program,
  zones:[hall],walls:[],fixtures:[],goals:[],errors,unplaced:[],simplified:attempt===8,
  attempt,shaftIds:d.shafts.map(s=>s.id),reference:d.reference}
 for(const e of p.walls.filter(e=>e.kind==='arch'||e.kind==='door').sort((a,b)=>Number(b.id===p.entry)-Number(a.id===p.entry))){
  if(!e.normal)continue
  const q=local(d.frame,offset(mid(e),e.normal,.80))
  f.goals.push({id:e.id,local:q,type:'entry',cart:distance(e.a,e.b)>1.1})
 }
 for(const [k,q] of Object.entries(d.points))f.goals.push({id:p.id+'/reserved/'+k,local:q,type:'reserved',cart:k!=='bed'})
 d.spawn.forEach((v,i)=>f.goals.push({id:p.id+'/spawn/'+i,local:v,type:'reserved'}))
 return f
}
export function validationError(f:Interior):Trace|undefined{
 const attempt=f.attempt
 if(!f.goals.some(g=>g.type==='entry'||g.type==='landing'))return {attempt,cause:'Нет выхода'}
 if(!logicalAccess(f).ok)return {attempt,cause:'Цепочка замков'}
 for(const cart of [false,true]){
  const lost=disconnected(f,cart)
  if(lost)return {attempt,cause:cart?'Тележка не пройдёт':'Недоступная точка',at:lost.id}
 }
}
export function trial(d:Design,attempt:number,errors:Trace[]=[]){
 const f=draft(d,attempt,errors)
 const fail=(cause:string,at?:string)=>({f,error:{attempt,cause,at} as Trace|undefined})
 const equipment=attachEquipment(d,f)
 if(equipment)return fail(equipment)
 const rooms=divide(d,f,attempt)
 if(!rooms.length&&attempt<8)return fail('Нет места для комнат')
 partition(d,f,rooms)
 const furniture=furnish(d,f)
 if(furniture)return fail(furniture)
 if(d.reference&&f.zones.length!==9)return fail('Неполный учебный корпус')
 joinFacade(d.plan,f)
 for(const path of d.reserved){
  if(path.r<=.56&&path.a!==path.b&&f.goals.some(g=>g.type==='reserved'&&g.local===path.a)&&
   !pass(f,path.a,path.b,path.r>.5?.45:.32))return fail('Перекрыта доставка')
 }
 return {f,error:validationError(f)}
}
export type Result={plan:Plan,floor?:Interior,errors:Trace[]}
function generateFloor(d:Design):Result{
 const errors:Trace[]=[]
 if(!d.plan.usable||(!d.plan.entry&&!d.shafts.length))
  return {plan:d.plan,errors:[{attempt:0,cause:'Нет безопасного входа'}]}
 for(let attempt=0;attempt<=8;attempt++){
  const {f,error}=trial(d,attempt,errors)
  if(error){errors.push(error);continue}
  return {plan:d.plan,floor:f,errors}
 }
 return {plan:d.plan,errors}
}
/** Publish a floor only with a valid return path. Prune links to a rejected wing. */
export function prepareBuilding(plans:Plan[],ctx:SiteContext):Result[]{
 const designs=designsFor(plans,ctx)
 const results=designs.map(generateFloor)
 const accepted=new Set(results.filter(r=>r.floor&&r.plan.entry).map(r=>r.plan.id))
 for(const result of results){
  const f=result.floor
  if(!f||accepted.has(f.id))continue
  if(f.fixtures.some(v=>v.link?.some(id=>accepted.has(id))))accepted.add(f.id)
  else{
   result.errors.push({attempt:f.attempt,cause:'Нет лестницы к выходу'})
   delete result.floor
  }
 }
 for(const r of results)if(r.floor)for(const obj of r.floor.fixtures){
  if(!obj.link)continue
  obj.link=obj.link.filter(id=>accepted.has(id))
  if(obj.link.length<2){delete obj.link;obj.kind='notice';obj.name='Лестница закрыта'}
 }
 return results
}
export function zoneAt(f:Interior,p:XY){
 const q=local(f.frame,p)
 return f.zones.find(z=>z.kind!=='hall'&&inBox(q,z.bounds))??f.zones[0]
}
type LayoutMap={groups:Map<string,Plan[]>,results:Map<string,Result>,context:SiteContext,designs:Map<string,Design>}
const prepared=new WeakMap<Scene,LayoutMap>()
export function layoutMap(scene:Scene){
 const old=prepared.get(scene)
 if(old)return old
 const groups=new Map<string,Plan[]>()
 const {map:m}=scene
 for(const p of m.plans){
  const family=groups.get(p.building)
  if(family)family.push(p)
  else groups.set(p.building,[p])
 }
 const ctx:SiteContext={seed:m.header.seed??'district',home:m.places?.[0]?.plan,clinic:m.places?.[4]?.plan,
  cot:m.cot,case:m.case,spawn:m.spawn,training:m.header.terrain==='training',
  roles:new Map((m.places??[]).filter(s=>s.plan&&s.kind).map(s=>[s.plan!,s.kind!]))}
 const value={groups,results:new Map<string,Result>(),context:ctx,designs:new Map<string,Design>()}
 prepared.set(scene,value)
 return value
}
export function inspectLayout(scene:Scene,p:Plan){
 const state=layoutMap(scene)
 if(!state.results.has(p.id)){
  const plans=state.groups.get(p.building)!
  // Static packages record the first successful attempt only for complete, connected stacks.
  // Rebuild this one level and repeat ALL reachability checks on the exact imported shape.
  if(p.layout&&plans.every(q=>q.layout?.version===INTERIOR_VERSION&&q.layout.attempt>=0&&q.layout.attempt<=8)){
   if(!state.designs.has(p.id)){
    for(const d of designsFor(plans,state.context))state.designs.set(d.plan.id,d)
   }
   const d=state.designs.get(p.id)!
   const result=trial(d,p.layout.attempt)
   if(!result.error){
    const value={plan:p,errors:result.f.errors,floor:result.f}
    state.results.set(p.id,value)
    return value
   }
  }
  for(const entry of prepareBuilding(plans,state.context))state.results.set(entry.plan.id,entry)
 }
 return state.results.get(p.id)!
}
export function floorOf(scene:Scene,p?:Plan){
 if(p)return inspectLayout(scene,p).floor
}
