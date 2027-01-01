import type {Plan,Scene} from '../worldgen/scene.ts'
import {distance,type XY} from '../worldgen/spatial.ts'
import {offset} from '../worldgen/shape.ts'
import {designsFor} from './design.ts'
import {divide,partition} from './rooms.ts'
import {joinFacade} from './junctions.ts'
import {attachEquipment,furnish,furnishPartitioned} from './furniture.ts'
import {partitioned,partitionScope} from './partitioned.ts'
import {centre,local,mid,inBox,world} from './geometry.ts'
import {disconnected,logicalAccess,pass} from './navigation.ts'
import {INTERIOR_VERSION,FACADE_INTERIOR_VERSION,CONTIGUOUS_POLICE_INTERIOR_VERSION,POLICE_INTERIOR_VERSION,CLINICAL_INTERIOR_VERSION,CONNECTED_INTERIOR_VERSION,connectedInteriorVersion,clinicalInterior,policeInterior,contiguousPolice,COMPACT_INTERIOR_VERSION,compactInteriorVersion,SEMANTIC_INTERIOR_VERSION,OPEN_INTERIOR_VERSION,LEGACY_INTERIOR_VERSION} from './model.ts'
import {openProgram} from './open-program.ts'
import {floorCoverage} from './coverage.ts'
import {facadeAprons,zoneContains} from './facade-aprons.ts'
import {width,depth} from './geometry.ts'
import type {Design,Interior,SiteContext,Trace,Zone} from './model.ts'

function draft(d:Design,attempt:number,errors:Trace[]):Interior{
 const p=d.plan
 const hall:Zone={id:p.id+'/hall',kind:'hall',label:d.reference?'Коридор':contiguousPolice(d)?'Служебные переходы':d.program.entrance,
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
export function validationError(f:Interior,extendedClinical=false):Trace|undefined{
 const attempt=f.attempt
 if(!f.goals.some(g=>g.type==='entry'||g.type==='landing'))return {attempt,cause:'Нет выхода'}
 if(!logicalAccess(f).ok)return {attempt,cause:'Цепочка замков'}
 for(const cart of [false,true]){
  const lost=disconnected(f,cart,extendedClinical)
  if(lost)return {attempt,cause:cart?'Тележка не пройдёт':'Недоступная точка',at:lost.id}
 }
}
export function trial(d:Design,attempt:number,errors:Trace[]=[]){
 const f=draft(d,attempt,errors)
 const fail=(cause:string,at?:string)=>({f,error:{attempt,cause,at} as Trace|undefined})
 const equipment=attachEquipment(d,f)
 if(equipment)return fail(equipment)
 const rooms=divide(d,f,attempt),hall=f.zones[0],clinical=clinicalInterior(d),police=policeInterior(d)
 const open=hall.openKind&&openProgram(d.program)
 const v4=compactInteriorVersion(d.interiorVersion)&&open&&open.style==='domestic'
 if(v4&&d.plan.area>=62&&(!rooms.some(r=>r.kind==='bedroom')||!rooms.some(r=>r.kind==='kitchen')||!rooms.some(r=>r.kind==='bath')))return fail('Не помещаются основные жилые комнаты')
 if(police&&(attempt===8||contiguousPolice(d)&&d.program.uses.some(t=>['convenience','shop','supermarket'].includes(t.kind))&&!rooms.some(r=>r.kind==='groceries'&&r.open)||d.program.uses.some(t=>!rooms.some(r=>r.ref===t.ref))||(['duty','office','archive','changing','property','dispatch','break','bath',...(d.program.secure?['vault']:[]),...(contiguousPolice(d)?['interview','briefing']:[])]).some(k=>!rooms.some(r=>r.kind===k))))return fail('Неполный функциональный участок')
 if(clinical&&(attempt===8||rooms.length<Math.min(d.program.rooms.length,Math.max(3,Math.floor(d.plan.area/45)))))return fail('Неполное клиническое отделение')
 if(!rooms.length&&attempt<8&&(!open||open.rooms.length&&d.plan.area>=32&&attempt<5))return fail('Нет места для комнат')
 if(open&&open.style==='domestic'&&d.plan.area>=62&&rooms.length<2&&attempt<3)return fail('Мало жилых комнат')
 partition(d,f,rooms)
 const furniture=furnish(d,f)
 if(furniture)return fail(furniture)
 if(v4){
  const required={bedroom:'cot',kitchen:'table',bath:'sink',study:'desk',dining:'table',living:'table'}
  for(const z of f.zones.slice(1)){
   const object=required[z.kind as keyof typeof required]
   if(object&&!f.fixtures.some(v=>v.room===z.id&&v.kind===object))return fail('Не помещается основная мебель комнаты',z.id)
  }
 }
 if(clinical){
  const required={ward:'cot',exam:'couch',treatment:'trolley',medical:'pharmacy',post:'radio',sterile:'tray',bath:'sink',service:'maintenance',linen:'roll',reception:'till',waiting:'bench',break:'table'}
  for(const z of f.zones.slice(1)){
   const object=required[z.kind as keyof typeof required]
   if(object&&!f.fixtures.some(v=>v.room===z.id&&v.kind===object)||z.kind==='break'&&!f.fixtures.some(v=>v.room===z.id&&(v.kind==='chair'||v.kind==='couch')))return fail('Не помещается основная клиническая мебель',z.id)
  }
  if(d.program.uses.length&&f.unplaced.length)return fail('Не размещён арендатор клиники')
 }
 if(police){
  const required={duty:'duty',office:'desk',archive:'files',changing:'locker',property:'locker',dispatch:'radio',break:'table',bath:'sink',vault:'lockbox',counter:'till',groceries:'shelf',waiting:'bench',stock:'shelf',study:'desk',interview:'table',briefing:'table',intake:'desk',staff:'locker',records:'desk',evidence:'locker',service:'maintenance',server:'fuse',court:'bench'}
  for(const z of f.zones.slice(1)){
   const object=required[z.kind as keyof typeof required]
   if(object&&!f.fixtures.some(v=>v.room===z.id&&v.kind===object))return fail('Не помещается основная мебель участка',z.id)
  }
  if(f.unplaced.length)return fail('Не размещён арендатор участка')
 }
 if(open&&d.program.uses.length&&f.unplaced.length)return fail('Не размещён арендатор')
 if(open){
  const b=d.outline.bounds,relative=[{x:centre(b).x,y:b.bottom+(b.top-b.bottom)*.3},...f.goals.filter(g=>g.type==='entry'||g.type==='landing').map(g=>g.local),...f.fixtures.filter(v=>v.room===hall.id).map(v=>local(f.frame,v.stand))]
  const q=relative.find(p=>!f.zones.slice(1).some(z=>inBox(p,z.bounds))&&pass(f,p,p))
  if(q)hall.centre=world(f.frame,q,f.level)
 }
 if(d.reference&&f.zones.length!==9)return fail('Неполный учебный корпус')
 joinFacade(d.plan,f)
 if(contiguousPolice(d))facadeAprons(f)
 for(const path of d.reserved){
  if(path.r<=.56&&path.a!==path.b&&f.goals.some(g=>g.type==='reserved'&&g.local===path.a)&&
   !pass(f,path.a,path.b,path.r>.5?.45:.32))return fail('Перекрыта доставка')
 }
 const error=validationError(f,clinical)
 if(error)return {f,error}
 if((connectedInteriorVersion(d.interiorVersion)&&v4&&!d.reference)||clinicalInterior(d)||police){
  const orphan=floorCoverage(f).pockets[0]
  if(orphan)return fail('Недоступный свободный участок пола',orphan.zone+'/'+orphan.area.toFixed(2))
 }
 return {f,error:undefined}
}
export type Result={plan:Plan,floor?:Interior,errors:Trace[]}
function generateFloor(d:Design):Result{
 const errors:Trace[]=[]
 if(!d.plan.usable||(!d.plan.entry&&!d.shafts.length))
  return {plan:d.plan,errors:[{attempt:0,cause:'Нет безопасного входа'}]}
 const b=d.outline.bounds,irregular=contiguousPolice(d)&&d.plan.area/Math.max(1,width(b)*depth(b))<.65
 for(const attempt of irregular?[7,0,1,2,3,4,5,6,8]:[0,1,2,3,4,5,6,7,8]){
  const {f,error}=trial(d,attempt,errors)
  if(error){errors.push(error);continue}
  return {plan:d.plan,floor:f,errors}
 }
 return {plan:d.plan,errors}
}
/** Publish a floor only with a valid return path. Prune links to a rejected wing. */
function architectureTrial(d:Design,attempt:number,errors:Trace[]):Result{
 const f=draft(d,attempt,errors),fail=(cause:string,at?:string):Result=>({plan:d.plan,errors:[...errors,{attempt,cause,at}]})
 const equipment=attachEquipment(d,f);if(equipment)return fail(equipment)
 const architecture=partitioned(d,f,attempt);if(architecture)return fail(architecture)
 const furniture=furnishPartitioned(d,f);if(furniture)return fail(furniture)
 // V10 only; real native facade joins keep portal geometry valid.
 joinFacade(d.plan,f)
 for(const pane of d.plan.walls.filter(e=>e.kind==='window')){const remaining=(f.facade??d.plan.walls).filter(e=>e.kind==='window'&&e.id===pane.id).reduce((n,e)=>n+distance(e.a,e.b),0);if(remaining<Math.min(.45,distance(pane.a,pane.b)*.6))return fail('Перегородка закрывает настоящее окно',pane.id)}
 const error=validationError(f,true);if(error)return fail(error.cause,error.at)
 const coverage=floorCoverage(f);if(coverage.pockets.length)return fail('Недоступная область',coverage.pockets[0].area.toFixed(2))
 return {plan:d.plan,floor:f,errors}
}
export function prepareBuilding(plans:Plan[],ctx:SiteContext):Result[]{
 if(ctx.interiorVersion===INTERIOR_VERSION&&!ctx.training){
  const oldContext={...ctx,interiorVersion:FACADE_INTERIOR_VERSION} as SiteContext,designs=designsFor(plans,oldContext)
  // Don't generate an expensive packed plan before a successful V10 floor.
  // For a mixed/unsupported family or any rejected native stage, fall back
  // as a whole family to the exact V9 result, preserving stairs and stock.
  if(!designs.length||designs.some(d=>!partitionScope(d)||!d.plan.usable||!d.plan.entry&&!d.shafts.length))return prepareBuilding(plans,oldContext)
  const next:Result[]=[],failed:Trace[]=[]
  for(const d of designs){let errors:Trace[]=[],accepted:Result|undefined
   for(const attempt of [0,1,2,3,4,5]){const r=architectureTrial(d,attempt,errors);if(r.floor){accepted=r;break}errors=r.errors}
   if(!accepted){failed.push(...errors);return prepareBuilding(plans,oldContext).map(r=>r.plan.id===d.plan.id?{...r,errors:[...r.errors,...failed]}:r)}
   next.push(accepted)
  }
  const reached=new Set(next.filter(r=>r.plan.entry).map(r=>r.plan.id));let changed=true
  while(changed){changed=false;for(const r of next){if(reached.has(r.plan.id))continue;if(r.floor!.fixtures.some(v=>v.link?.some(id=>reached.has(id)))){reached.add(r.plan.id);changed=true}}}
  if(reached.size!==next.length||next.some(r=>r.floor!.fixtures.some(v=>v.link&&(v.link.length<2||v.link.some(id=>!reached.has(id))))))return prepareBuilding(plans,oldContext)
  return next
 }
 // V9 adds only room ownership to existing, accepted V8 geometry. No
 // altered layout attempts, routes, furniture, stock or fallback selection.
 if(ctx.interiorVersion===FACADE_INTERIOR_VERSION&&!ctx.training){
  const previous=prepareBuilding(plans,{...ctx,interiorVersion:CONTIGUOUS_POLICE_INTERIOR_VERSION})
  for(const r of previous)if(r.floor)applyFacadeOwnership(r.floor,r.plan)
  return previous
 }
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
 // A previous playable stair stack must not be lost because its new
 // rear-wing layout fails on this irregular footprint. Try legacy as a
 // whole stack so individual storeys never mix incompatible stair frames.
 if((compactInteriorVersion(ctx.interiorVersion)||ctx.interiorVersion===SEMANTIC_INTERIOR_VERSION||ctx.interiorVersion===OPEN_INTERIOR_VERSION&&designs.some(d=>openProgram(d.program)))&&!ctx.training&&results.some(r=>r.plan.usable&&(!r.floor||compactInteriorVersion(ctx.interiorVersion)&&r.floor.simplified&&designs.some(d=>d.plan.id===r.plan.id&&openProgram(d.program)?.style==='domestic')))){
  const legacy=prepareBuilding(plans,{...ctx,interiorVersion:ctx.interiorVersion===CONTIGUOUS_POLICE_INTERIOR_VERSION?POLICE_INTERIOR_VERSION:ctx.interiorVersion===POLICE_INTERIOR_VERSION?CLINICAL_INTERIOR_VERSION:ctx.interiorVersion===CLINICAL_INTERIOR_VERSION?CONNECTED_INTERIOR_VERSION:ctx.interiorVersion===CONNECTED_INTERIOR_VERSION?COMPACT_INTERIOR_VERSION:ctx.interiorVersion===COMPACT_INTERIOR_VERSION?SEMANTIC_INTERIOR_VERSION:ctx.interiorVersion===SEMANTIC_INTERIOR_VERSION?OPEN_INTERIOR_VERSION:LEGACY_INTERIOR_VERSION})
  const present=new Set(results.filter(r=>r.floor).map(r=>r.plan.id))
  if(legacy.some(r=>r.floor&&(!present.has(r.plan.id)||compactInteriorVersion(ctx.interiorVersion)&&results.some(v=>v.plan.id===r.plan.id&&v.floor?.simplified)&&!r.floor.simplified))){for(const r of legacy)if(r.floor)r.floor.legacyFallback=true;return legacy}
 }
 return results
}
function applyFacadeOwnership(f:Interior,p:Plan){
 // Contiguous large police already has the exact V8 approved aprons;
 // leave its historical result byte-identical. No alteration to old
 // fallback/reference geometry, where room membership may be intentional.
 if(f.reference||f.legacyFallback||p.area>=300&&f.program.kind==='police')return
 facadeAprons(f,true)
}
export function zoneAt(f:Interior,p:XY){
 const q=local(f.frame,p)
 return f.zones.find(z=>z.kind!=='hall'&&zoneContains(z,q))??f.zones[0]
}
type LayoutMap={groups:Map<string,Plan[]>,results:Map<string,Result>,context:SiteContext,designs:Map<string,Design>}
const prepared=new WeakMap<Scene,LayoutMap>()
export function layoutMap(scene:Scene){
 const old=prepared.get(scene)
 if(old&&old.context.interiorVersion===scene.interiorVersion)return old
 const groups=new Map<string,Plan[]>()
 const {map:m}=scene
 for(const p of m.plans){
  const family=groups.get(p.building)
  if(family)family.push(p)
  else groups.set(p.building,[p])
 }
 const ctx:SiteContext={seed:m.header.seed??'district',home:m.places?.[0]?.plan,clinic:m.places?.[4]?.plan,
  cot:m.cot,case:m.case,spawn:m.spawn,training:m.header.terrain==='training',interiorVersion:scene.interiorVersion,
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
  if(p.layout&&plans.every(q=>q.layout&&q.layout.attempt>=0&&q.layout.attempt<=8)){
   if(!state.designs.has(p.id))for(const d of designsFor(plans,state.context))state.designs.set(d.plan.id,d)
   // Version 1 receipts are still exact only for v2 families whose geometry
   // never uses any open program or reoriented shaft. The changed families
   // must be generated and validated, never reuse old attempt assumptions.
   const unchanged=scene.interiorVersion===OPEN_INTERIOR_VERSION&&plans.every(q=>!openProgram(state.designs.get(q.id)!.program))
   if(plans.every(q=>q.layout!.version===scene.interiorVersion||unchanged&&q.layout!.version===LEGACY_INTERIOR_VERSION)){
    const d=state.designs.get(p.id)!,result=trial(d,p.layout.attempt)
    if(!result.error){if(scene.interiorVersion===INTERIOR_VERSION)applyFacadeOwnership(result.f,p);const value={plan:p,errors:result.f.errors,floor:result.f};state.results.set(p.id,value);return value}
   }
  }
  for(const entry of prepareBuilding(plans,state.context))state.results.set(entry.plan.id,entry)
 }
 return state.results.get(p.id)!
}
export function floorOf(scene:Scene,p?:Plan){
 if(p)return inspectLayout(scene,p).floor
}
