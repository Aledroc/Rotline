import {forageOffer,harvestForage} from '../inventory/forage.ts'
import {circuitWatts,priorityLines,priorityLabel,priorityBinding,powerPriority,mayConfigurePriority,priorityReason,priorityStatus,setPowerPriority,type PowerLine} from '../inventory/power-priority.ts'
import {canTipTable,tableOp,reserveTable,bindTableJob,finishTableJob} from './table-work.ts'
import {ridingBicycle} from '../worldgen/bicycle-state.ts'
import {roadClassCargoDimensions} from '../worldgen/road-prototypes.ts'
import {certifyConvoyArrival,convoyRead,convoySpeech,deliverConvoy,nearConvoyDriver} from '../community/convoy.ts'
import {crateDoorwayFree,crateDrop,crateGripReason,crateSide,gripCrate,nearCrateDrops,releaseCrateGrip} from '../inventory/crate-carry.ts'
import {roadDiagnosticGroups,roadDiagnosticTitle,roadDiagnosticInspect,roadDiagnosticMeasure,roadDiagnosticSubject,roadDiagnosticTarget,roadDiagnosticOp,reserveRoadDiagnostic,bindRoadDiagnostic,finishRoadDiagnostic} from '../inventory/road-diagnostics.ts'
import {roadElectricalPoint} from '../inventory/road-electrical-service.ts'
import {towNear,towDetachReason} from '../worldgen/towing.ts'
import {detachTow,legacyTowApproach,retrieveLegacyTow} from '../inventory/tow-service.ts'
import {hasLegacySpare,legacySpareReason,retrieveLegacySpare} from '../inventory/legacy-spare.ts'
import {reachableVanHeadlight,vanHeadlightSwitchReach,toggleVanHeadlights} from '../inventory/van-headlight-service.ts'
import {vanHeadlightRead,damageVanHeadlight} from '../worldgen/van-headlights.ts'
import {reachableRoadHeadlight,roadHeadlightSwitchReach,toggleRoadHeadlights} from '../inventory/road-headlight-service.ts'
import {roadHeadlightRead,roadHeadlightLabel,damageRoadHeadlight} from '../worldgen/road-headlights.ts'
import {reachableRoadRearGlass,removeRoadRearGlass} from '../inventory/road-rear-glass-service.ts'
import {roadRearGlassRead,roadRearGlassLabel,damageRoadRearGlass} from '../worldgen/road-rear-glass.ts'
import {reachableRoadFrontGlass,removeRoadFrontGlass} from '../inventory/road-front-glass-service.ts'
import {roadFrontGlassRead,roadFrontGlassLabel,damageRoadFrontGlass} from '../worldgen/road-front-glass.ts'
import {roadDoorReach,roadDoorReason,setRoadDoor} from '../inventory/road-door.ts'
import {roadDoorLabel,roadDoorOpen} from '../worldgen/road-door-geometry.ts'
import {roadLockReach,projectedRoadKey,setRoadLock,roadGlovePoint,roadGloveKey,closeRoadGlove} from '../inventory/road-lock.ts'
import {answerSeatSwap,offerSeatSwap,seatSwapFeedback,seatSwapFor,seatSwapReason} from '../worldgen/seat-swap.ts'
import {nearRoadVehicle,switchRoadSeat,switchRoadSeatReason} from '../worldgen/road-control.ts'
import {reachableRoadWindow} from '../inventory/road-window-service.ts'
import {roadWindowRead,roadWindowPoint,roadWindowLabel,damageRoadWindow,toggleRoadWindow} from '../worldgen/road-windows.ts'
import {roadCargoKey,roadCargoPoint,closeRoadCargo,wagonFoldRead,wagonFoldReason,setWagonRearFold} from '../inventory/road-cargo.ts'
import {nearRoadHull,roadSeat,roadSeatOccupant,rescueSeatOccupied,roadVehicleLabel,roadPrototype} from '../worldgen/road-vehicle-state.ts'
import {roadPumpReason,refuelParkedRoad} from '../inventory/fuel-station.ts'
import {inVan,vanSeat,seatOccupant,seatRevision,vanSeatLabel,type VanSeat} from '../worldgen/van-seats.ts'
import {switchVanSeat,switchVanSeatReason} from '../worldgen/van-control.ts'
import {wound} from '../survival/trauma.ts'
import {stretcherCorpseChoice,unloadStretcherCorpse} from '../survival/stretcher.ts'
import {armPain,freeHands} from '../survival/model.ts'
import {emit} from '../sound/events.ts'
import {electrical} from '../characters/work.ts'
import {level} from '../characters/growth.ts'
import {beginSleep,canSleep,type World} from '../sim.ts'
import {choiceKey} from './context.ts'
import {distance,byId} from '../worldgen/spatial.ts'
import {axis,offset,nearest,leftNormal,lerp} from '../worldgen/shape.ts'
import {change,doorwayFree,floorAt,isOpen,localWalls,planAt,pointOf,sceneOf,setOpen,traversable,windowBoardHealth,type Piece,type Position} from '../worldgen/scene.ts'
import {floorOf} from './layout.ts'
import {quickTake,activateHistory,fixtureLid,sections} from './supplies.ts'
import {readyActor} from '../inventory/state.ts'
import {generatorKey,generatorPublic} from '../inventory/generator-state.ts'
import {nearGenerator,switchGenerator,maintainGenerator,removeGenerator} from '../inventory/generator.ts'
import {remove,carrying,wear} from '../inventory/actors.ts'
import {palette} from './presets.ts'
import type {Fixture,Interior} from './model.ts'
import {freeHands as clinicHands} from '../survival/model.ts'
import {clinicKey,supplyKey,clinicCap,clinicSpeech,nearClinic,donateClinic,openClinic,type Supply} from '../community/clinic.ts'
import {residentAt,residentKey,nearResident,talkResident} from '../community/resident.ts'
import {rescueAt,fourthBedKey,nearFourthBed,fourthBedSpeech,followFourthBed,pauseFourthBed,rescueOptions,assignFourthBed,introduceFourthBed,rescueBedReserved,rescueWaterOffer,giveRescueWater,rescueTransportOffer,useRescueTransport} from '../community/fourth-bed.ts'
import {bindWindowJob,finishWindowJob,reserveWindow,windowOp,windowReason,windowStrength,boltGain,boardRecovery} from './window-work.ts'
import {kitchenStove,stoveTicks,stoveReason,stoveStatus,reserveStove,bindStoveJob,finishStove,extinguishStove} from '../inventory/stove.ts'
import {ordinaryFridge,mountColdPower,switchColdPower,removeColdPower} from '../inventory/refrigerator.ts'
import {medicalRoom,isMedicalStorage} from "../survival/medical-station.ts"
import {vanLocked,vanLockReach,lockGeneration,projectedVanKey,setVanLock} from '../inventory/van-lock.ts'
import {reachableVanWindow,inspectVanWindow,replaceSelectedVanWindow} from '../inventory/van-window-service.ts'
import {vanWindowRead,vanWindowLabel,vanWindowPoint,damageVanWindow,toggleVanWindow} from '../worldgen/van-windows.ts'
import {canReachVehicleBay,closeVehicleBay,vehicleBayApproach} from '../inventory/van-cargo.ts'
import {nearVanHull,nearVanRear} from '../worldgen/van-resources.ts'
import {inspectVanStartingGear,inspectVanCooling,inspectVanOil,inspectVanBrakes,inspectVanBody} from '../inventory/van-workshop.ts'
import {visible} from '../sim.ts'
import {stationStock,type FuelGrade} from '../worldgen/fuel-sites.ts'
import {reachablePumps,fuelName,fuelLitres,vanPumpReason,refuelParkedVan} from '../inventory/fuel-station.ts'

type Character=World['players'][string]
export type Intent={subject:string,op:string,rev:number,choice?:string}
export type Option=Intent & {
 label:string,object:string,seconds:number,noise:number,hands:0|1|2,tool?:string,reason?:string,
 point:Position,dist:number,manual?:boolean,execute:()=>void
}
type Extras=Partial<Pick<Option,'noise'|'hands'|'tool'|'reason'|'manual'>>
function choice(w:World,p:Character,v:{id:string},object:string,q:Position){
 const rev=w.geo?.changes[v.id]?.rev??0
 return (op:string,label:string,seconds:number,execute:()=>void,extra:Extras={}):Option=>({
  op,label,subject:v.id,object,point:q,dist:distance(p,q),rev,seconds,execute,noise:0,hands:1,...extra
 })
}
const note=(w:World,p:Character,text:string,seconds=4)=>{p.notice={text,until:w.t+seconds*20}}
function event(w:World,q:Position,type:string,noise=0,action?:string){
 const pos={x:q.x,y:q.y,level:q.level??0}
 emit(w,{...pos,t:w.t,type,radius:noise||undefined,...(action?{action}:{})})
 if(noise)w.noise={...pos,end:w.t+Math.max(14,noise*3)}
}
function ownerInside(w:World,p:Character,e:Piece){
 const s=sceneOf(w)!
 return planAt(s,p)?.id===e.owner
}
export function lockFor(w:World,p:Character,e:Piece){
 if(w.geo?.changes[e.id]?.unlocked)return
 if(e.key)return e.key
 const s=sceneOf(w)
 if(w.region==='training'&&e.owner===w.sites[0].plan&&!e.interior&&e.id!==s?.plans.get(e.owner)?.entry&&
  !ownerInside(w,p,e))return e.owner+'/latch'
}
export function canUnlock(p:Character,key?:string){
 return !key||p.accessKeys.includes(key)&&['pocket_01','pocket_03','pocket_04'].some(d=>p.bag[d]>0)
}
function lockOptions(w:World,p:Character,options:Option[],pick:ReturnType<typeof choice>,key:string,onOpen:()=>void){
 const has=canUnlock(p,key)
 if(!key.endsWith('/latch'))options.push(pick('unlock','Открыть ключом',.6,onOpen,{
  tool:'Ключ этого замка',reason:has?undefined:'Нужен ключ этого этажа и смены'
 }))
 options.push(pick('force','Открыть с шумом',p.bag.melee_01?4:8,()=>{
  onOpen()
  const actor=Object.keys(w.players).find(id=>w.players[id]===p)!
  const tool=carrying(w.store!,actor,'melee_01')
  if(tool)wear(w.store!,tool,2)
  event(w,p,'crack',26)
 },{noise:26,hands:2,manual:true,tool:p.bag.melee_01?'Монтировка':'Без инструмента дольше'}))
}
export function portalOptions(w:World,id:string,e:Piece){
 const p=w.players[id],s=sceneOf(w)!
 const q={...nearest(p,{a:lerp(e.a,e.b,.06),b:lerp(e.a,e.b,.94)}),level:e.level}
 const list:Option[]=[]
 if(e.level!==p.level||distance(q,p)>1.4||!traversable(s,w,p,q,'hand',e.id))return list
 const state=w.geo!.changes[e.id]??{}
 const target=e.interior?floorAt(w,p)?.zones.find(z=>z.id===(e as {room?:string}).room):undefined
 const object=e.kind==='door'?target?.label??'Дверь':e.kind==='window'?'Окно':e.kind==='glass'?'Стекло поста':e.interior?'Перегородка':'Несущая стена'
 const pick=choice(w,p,e,object,q)
 if(e.kind==='door'){
  const open=isOpen(w,e)
  const key=lockFor(w,p,e)
  const resident=residentAt(w),rescue=rescueAt(w)??w.fourthBed
  const canClose=doorwayFree(e,[...Object.values(w.players),...w.mobs,...(resident?[resident]:[]),...(rescue&&rescue.phase!=='riding'?[rescue]:[])])&&crateDoorwayFree(w,e)
  const toggle=()=>{
   if(!e.interior&&!open){
    const plan=s.plans.get(e.owner)!
    if(!floorOf(s,plan)&&!w.geo!.legacyHalls?.includes(plan.id)){
     note(w,p,'Функция известна, помещение не размещено');return
    }
   }
   if(!open&&!e.interior)activateHistory(w,e.owner)
   setOpen(w,e,!open)
   if(key||w.region==='training'&&e.owner===w.sites[0].plan)w.geo!.changes[e.id].unlocked=true
   if(e.id!==s.plans.get(e.owner)?.entry&&e.owner===w.sites[4].plan)event(w,q,'gate',17)
  }
  if(key&&!open)lockOptions(w,p,list,pick,key,toggle)
  else list.push(pick(open?'close':'open',open?'Закрыть дверь':'Открыть дверь',0,toggle,
   {reason:state.broken?'Сломана':open&&!canClose?'Проход занят':undefined,noise:open&&(level(p,'stealth')>=3||(w.insights?.skills[1]??0)>=3)?1:e.heavy?12:3,
    tool:state.strength?'Крепления · '+state.strength+' HP':p.role==='carpenter'?'Слабое крепление · можно укрепить':
     p.role==='keeper'?e.heavy?'Громкая · 12 м':'Тихая · 3 м':undefined}))
  if(!state.broken)list.push(pick('install-door-bolt','Установить засов',10,()=>{},{
   manual:true,hands:2,noise:12,tool:'Металлолом / засов / 4 шурупа · +'+boltGain(w,id,e)+' HP',reason:windowReason(w,id,e,'install-door-bolt')||undefined}))
 }else if(e.kind==='window'||e.kind==='glass'){
  if(e.kind==='window'&&!e.interior){
   const hp=windowBoardHealth(w,e)
   if(hp){
    const title='Укрепление · '+hp+'/'+windowStrength
    list.push(pick('inspect',title,0,()=>note(w,p,title),{hands:0}))
    list.push(pick('remove-window-boards','Снять доски',4,()=>{}, {manual:true,hands:2,noise:10,tool:'Молоток · возврат '+boardRecovery(w,id,e)+' из 2 досок'+(boardRecovery(w,id,e)===2?' · навык 7':''),reason:windowReason(w,id,e,'remove-window-boards')||undefined}))
    return list // no opening, smashing or climbing through an intact board layer
   }
   list.push(pick('board-window','Заколотить окно',9,()=>{}, {manual:true,hands:2,noise:20,tool:'2 доски рядом / 4 гвоздя / молоток',reason:windowReason(w,id,e,'board-window')||undefined}))
  }
  if(!state.broken&&!e.interior)list.push(pick('window',state.open?'Закрыть окно':'Открыть окно',.5,
   ()=>change(w,e.id,{open:!state.open}),{noise:2}))
  if(!state.broken)list.push(pick('smash','Разбить стекло',.6,()=>{
   change(w,e.id,{open:true,broken:true});event(w,q,'glass',32)
  },{noise:32,hands:2,manual:true}))
  if(!e.interior&&(state.open||state.broken)){
   const mid=pointOf(e),n=leftNormal(axis(e.a,e.b))
   const side=(p.x-mid.x)*n.x+(p.y-mid.y)*n.y>0?-1:1
   const dest={...offset(mid,n,.75*side),level:e.level}
   const ok=e.level===0&&traversable(s,w,p,dest,'walk',e.id)
   const shards=state.broken&&!state.cleaned
   if(shards)list.push(pick('clearGlass','Убрать осколки',3,()=>change(w,e.id,{cleaned:true}),{noise:4,hands:1,manual:true}))
   list.push(pick('climb','Перелезть',1.45,()=>{
    Object.assign(p,dest)
    if(shards)wound(w,id,3,7,p.clothing.gloves?'graze':'deep',.15)
   },{
    noise:6,hands:2,manual:true,tool:shards?p.clothing.gloves?'Осколки · ссадина':'Осколки · глубокая рана':undefined,
    reason:e.level?'Высокий этаж':!ok?'Нет площадки с другой стороны':undefined}))
  }
 }else if(e.kind!=='arch'){
  list.push(pick('inspect','Осмотреть',.25,()=>{
   note(w,p,e.interior?'Внутренняя перегородка · 10 см':e.shared?'Общая опора двух зданий · разбирать нельзя':'Несущая стена · 18 см · разбирать нельзя')
  },{hands:0,manual:true}))
 }
 return list
}
export function nearbyFixtures(w:World,p:Position,reach=1.4){
 const s=sceneOf(w),f=floorAt(w,p)
 if(!s||!f)return []
 return f.fixtures.filter(v=>!w.geo!.changes[v.id]?.broken&&distance(p,v.face)<=reach&&
  ((p.x-v.face.x)*(v.face.x-v.centre.x)+(p.y-v.face.y)*(v.face.y-v.centre.y))>=-.001&&
  traversable(s,w,p,v.face,'hand',v.id)).sort((a,b)=>distance(p,a.face)-distance(p,b.face)||byId(a,b))
}
export function usableBed(w:World,p:Position){
 return nearbyFixtures(w,p).find(v=>v.kind==='cot'&&!v.binding&&!rescueBedReserved(w,v.id))
}
function availableLink(w:World,p:Character,v:Fixture,other:string){
 const scene=sceneOf(w)!,plan=scene.plans.get(other)
 if(!plan||Math.abs(plan.level-p.level)!==1)return
 const exit=floorOf(scene,plan)?.fixtures.find(t=>t.link?.includes(v.owner)&&distance(t.stand,v.stand)<.01)
 if(!exit||!traversable(scene,w,exit.stand,exit.stand))return
 return exit.stand
}

/** The visible doctor has truthful dialogue and separate concurrent supply
 * submissions. Native timed E/hold actions preserve cancellation and revision. */
function clinicOptions(w:World,id:string):Option[]{
 const c=w.campaign.clinic,p=w.players[id],list:Option[]=[]
 if(!c||!nearClinic(w,id))return list
 const pick=choice(w,p,{id:clinicKey},'Фельдшер Лампа',c.where)
 list.push(pick('clinic-talk','Поговорить с Лампой',0,()=>note(w,p,clinicSpeech(w),8),{hands:0}))
 const add=(kind:Supply,label:string,definition:string,tool:string)=>{
  const submit=choice(w,p,{id:supplyKey(kind)},'Припасы Лампы',c.where)
  const reason=c[kind]>=clinicCap?'Запас уже полон':!clinicHands(p)?'Освободите руку':!p.bag[definition]?'Нужен предмет: '+tool:undefined
  list.push(submit('clinic-'+kind,label+' · '+c[kind]+'/'+clinicCap,1.5,()=>{const error=donateClinic(w,id,kind);if(error)note(w,p,error)},{manual:true,reason,tool}))
 }
 add('water','Передать воду','drink_01','Вода 500 мл')
 add('dressing','Передать бинт','med_01','Бинт')
 if(c.openedAt===undefined)list.push(pick('clinic-open','Открыть перевязочную',3,()=>{const error=openClinic(w,id);if(error)note(w,p,error)},{
  hands:0,manual:true,reason:!c.water||!c.dressing?'Сначала передайте воду и бинт':undefined
 }))
 return list
}
function fixtureOptions(w:World,id:string,f:Interior,v:Fixture){
 const p=w.players[id],list:Option[]=[]
 const state=w.geo!.changes[v.id]??{}
 const def=palette[v.kind]
 const pick=choice(w,p,v,v.name,v.face)
 if(priorityBinding(w,f,v)){
  const priority=powerPriority(w),configure=mayConfigurePriority(w,id),reason=priorityReason(w)
  if(priority||configure)list.push(pick('priority-info',priorityStatus(w),0,()=>note(w,p,priorityStatus(w),6),{hands:0,manual:true}))
  if(configure){
   const select=(line:PowerLine|undefined)=>()=>{const error=setPowerPriority(w,id,v.id,line);note(w,p,error||((line?'Приоритет: '+priorityLabel[line]+' · второстепенные отключаются при запасе меньше 1 игрового часа':'Приоритет снят · включайте линии вручную')),6)}
   for(const line of priorityLines)list.push(pick('priority-'+line,'Приоритет: '+priorityLabel[line]+' · '+circuitWatts[line]+' Вт',.5,select(line),{hands:0,manual:true,reason:reason||(priority===line?'Уже выбран':undefined),tool:'Низкий запас · отключение второстепенных, без автовключения'}))
   if(priority)list.push(pick('priority-off','Снять приоритет питания',.5,select(undefined),{hands:0,manual:true,reason}))
  }
 }
 if(canTipTable(f,v)){
  const reason=freeHands(p)<2?'Освободите обе руки':undefined
  if(state.tableTipped)return [pick('table-right','Поставить стол обратно',2,()=>{}, {noise:6,hands:2,manual:true,reason})]
  if(state.open)list.push(pick('table-overturn','Опрокинуть стол',2.5,()=>{}, {noise:12,hands:2,manual:true,reason}))
 }
 if(kitchenStove(f,v)){
  const on=stoveTicks(w,v.id)>0,stove=choice(w,p,v,'Кухонная печь',v.face)
  if(on)list.push(stove('stove-stop','Погасить печь',.8,()=>{const code=extinguishStove(w,id,v.id);if(code)note(w,p,code)}, {noise:2,manual:true,reason:stoveReason(w,id,v.id,false)||undefined}))
  else list.push(stove('stove-start','Запустить печь',2.5,()=>{}, {noise:2,hands:2,manual:true,tool:'1 доска на полу рядом · спички или зажигалка',reason:stoveReason(w,id,v.id,true)||undefined}))
  list.push(stove('stove-inspect','Осмотреть печь',0,()=>note(w,p,stoveStatus(w,v.id),5),{hands:0,manual:true}))
 }
 if(v.link){
  for(const plan of v.link){
   const dest=availableLink(w,p,v,plan)
   if(!dest)continue
   const up=dest.level!>p.level
   const near=distance(p,v.stand)<=.95
   list.push(pick(up?'up':'down',(up?'Подняться':'Спуститься')+' · этаж '+(dest.level!+1),1.2,()=>{
    Object.assign(p,dest)
    delete p.notice
   },{noise:4,hands:0,reason:!near?'Встаньте перед первой ступенью':w.campaign.carrier===id?'Оставьте груз':undefined}))
  }
  return list
 }
 if(v.key&&!state.unlocked){
  lockOptions(w,p,list,pick,v.key,()=>change(w,v.id,{unlocked:true,open:true}))
  return list
 }
 if(!v.binding&&((def.action==='store'||def.action==='work')||v.grants)){
  if(!state.empty){
   const slots=sections(v),index=Number.isSafeInteger(state.stockSection)&&state.stockSection!>=0&&state.stockSection!<slots.length?state.stockSection!:0
   // Keep the accepted first-E timing. A deeper section gets its actual
   // search duration, not a cheap repeated surface click.
   const label='Обыскать · '+v.name+(index?' · '+slots[index].name:'')
   list.push(pick('take',label,index?slots[index].ms/1000:v.kind==='lockbox'?2.4:1.2,
    ()=>quickTake(w,id,f,v,index),{noise:v.kind==='locker'?5:2}))
  }
  if(state.empty||state.open)list.push(pick('shut',(state.open?'Закрыть':'Открыть')+' · '+v.name+(state.empty?' · пусто':''),
   .25,()=>fixtureLid(w,v,!state.open),{noise:2,manual:state.empty}))
 }
 if(isMedicalStorage(v)&&medicalRoom(w,f,v.room))list.push(pick('medical-info','Помощь из общего запаса · H',0,()=>note(w,p,'I · откройте секцию; H · выберите пациента и рану. Расходники общие.',6),{hands:0,manual:true}))
 if(def.action==='read'||v.story||v.binding==='main'){
  const text=v.story??(v.binding==='main'?'Основной пост · ':'')+f.program.story
  list.push(pick('read',(def.action==='read'?'Прочитать · ':'Осмотреть · ')+v.name,.25,()=>{
   change(w,v.id,{read:true});note(w,p,text,5)
  },{hands:0,manual:def.action!=='read'||!!v.binding||!!state.read}))
 }
 if(def.action==='water'){
  const amount=state.water??3000
  list.push(pick('wash','Умыться · запас '+amount+' мл',1.25,()=>{
   const before=p.cleanliness??0;p.cleanliness=Math.max(0,before-25)
   p.alertness=Math.min(100,p.alertness+3)
   change(w,v.id,{water:amount-250})
   note(w,p,'Грязь · '+Math.round(before)+' → '+Math.round(p.cleanliness)+' · осталось '+(amount-250)+' мл технической воды')
  },{noise:3,reason:amount<250?'Вода закончилась':undefined}))
 }
 if(def.action==='power'){
  const main=w.sites[0].plan===f.id
  const on=main?w.lamps:state.lit
  list.push(pick('light',on?'Выключить свет':'Включить свет',.25,()=>{
   change(w,v.id,{lit:!on})
   if(main)w.lamps=!on
   else if(!on)remove(w,id,'power_01')
  },{noise:1,reason:main&&!w.charge?'Нужно подключить блок':!main&&!on&&!p.bag.power_01?'Нужна батарейка AA':undefined,
   tool:main?'Малый контур':'Батарейка AA'}))
 }
 if(def.action==='listen'){
  const main=w.sites[0].plan===f.id
  list.push(pick('listen',main?(w.radio?'Выключить радио':'Включить радио'):'Проверить эфир',.6,()=>{
   if(main){w.radio=!w.radio;electrical(w,id,'radio')}
   else note(w,p,w.sent?'«Вижу вашу лампу. Уже иду».':'87,4 МГц · сигнал у прачечной')
   change(w,v.id,{read:true})
  },{noise:5,reason:main&&!w.charge?'Нет питания':!main&&!p.bag.signal_01&&!p.bag.signal_02?'Нужен приёмник':undefined}))
 }
 if(ordinaryFridge(w,f,v)){
  const power=state.coldPower,act=(fn:()=>string)=>()=>{const error=fn();if(error)note(w,p,error)}
  if(!power)list.push(pick('mount-cold','Подключить резервный блок',2.5,act(()=>mountColdPower(w,id,v.id)),{
   manual:true,hands:2,tool:'Имеющийся резервный блок · 9 кг',reason:!p.bag.power_05?'Нужен резервный блок':undefined
  }))
  else{
   const status=power.on?'Работает · '+power.wh+' Вт·ч · '+power.watts+' Вт':'Выключен · '+power.wh+' Вт·ч'
   list.push(pick('inspect-cold',status,0,()=>note(w,p,status,5),{hands:0,manual:true}))
   list.push(pick('chill',power.on?'Выключить холодильник':'Включить холодильник',.45,act(()=>switchColdPower(w,id,v.id,!power.on)),{
    manual:true,hands:1,noise:1,reason:!power.on&&!power.wh?'Блок разряжен':!freeHands(p)?'Освободите руку':undefined
   }))
   list.push(pick('remove-cold','Снять резервный блок',2,act(()=>removeColdPower(w,id,v.id)),{manual:true,hands:1,
    reason:power.on?'Сначала выключите холодильник':!freeHands(p)?'Освободите руку':undefined
   }))
  }
 }
 if(v.kind==='cold'&&f.id===w.sites[0].plan){
  list.push(pick('chill',w.fridge?'Выключить холодильник':'Включить холодильник',.25,()=>{
   w.fridge=!w.fridge;electrical(w,id,'fridge');change(w,v.id,{lit:w.fridge})
  },{reason:w.charge?undefined:'Нет питания'}))
 }
 if(def.action==='screen'){
  const clear=!Object.values(w.players).some(a=>a.level===f.level&&distance(a,v.centre)<.98)
  list.push(pick('screen',state.open?'Раздвинуть ширму':'Сложить ширму',.5,
   ()=>change(w,v.id,{open:!state.open}),{noise:2,reason:state.open&&!clear?'Место занято':undefined}))
 }
 if(def.action==='sleep')list.push(pick('sleep','Спать до 4 часов',0,()=>{if(!rescueBedReserved(w,v.id))beginSleep(w,id,v.id)},{hands:0,reason:rescueBedReserved(w,v.id)?'Койка закреплена за Искрой':canSleep(w,p)?undefined:'Сон недоступен · проверьте угрозы, раны, груз и припасы'}))
 if(def.action==='rest'||def.action==='sleep'){
  list.push(pick('rest','Передохнуть',2,()=>{
   p.energy=Math.min(100,p.energy+15);note(w,p,'Силы восстановлены · '+Math.ceil(p.energy))
  },{hands:0,manual:def.action==='sleep',reason:p.energy>=100?'Силы полны':undefined}))
 }
 if(v.binding&&v.binding!=='main'){
  const detail=v.binding==='bed'?'T · Спать до 4 часов':v.binding==='service'?
   w.sites[4].empty?'Блок снят':'Резервный блок · 600 Вт·ч':w.caseTaken?'Кейс взят':'Термокейс с препаратами · 6 игровых часов'
  list.push(pick('inspect','Осмотреть · '+v.name,.25,()=>note(w,p,detail),{hands:0,manual:true}))
 }
 return list
}
/** Real base node uses the existing contextual timing/revision/cancel path.
 * Only public projection is read to offer choices on the client. */
function generatorOptions(w:World,id:string):Option[]{
 const g=generatorPublic(w),p=w.players[id],list:Option[]=[]
 if(!g||!nearGenerator(w,id))return list
 const pick=choice(w,p,{id:generatorKey},'Генератор',g.where)
 const act=(fn:()=>string)=>()=>{const error=fn();if(error)note(w,p,error)}
 const busy=!freeHands(p)?'Освободите руку':undefined
 const startReason=!w.power?'Подключите резервный блок':!g.fuelMl?'Нужен дизель':!g.condition?'Генератор неисправен':undefined
 list.push(pick(g.running?'generator-stop':'generator-start',g.running?'Остановить генератор':'Запустить генератор',.8,
  act(()=>switchGenerator(w,id,!g.running)),{noise:g.running?2:8,reason:busy||(g.running?undefined:startReason)}))
 if(!g.running){
  const reason=busy|| (g.condition>=g.ceiling?'Обслуживание не требуется':!p.bag.tools_04||!p.bag.salvage_16?'Нужны игровой ключ и смазка':undefined)
  list.push(pick('generator-service','Обслужить генератор',5,act(()=>maintainGenerator(w,id)),{noise:2,manual:true,reason,tool:'Ключ · смазка'}))
  list.push(pick('generator-remove','Снять генератор',2.5,act(()=>removeGenerator(w,id)),{noise:2,manual:true,
   reason:busy||(g.fuelMl?'Сначала израсходуйте остаток дизеля':undefined)}))
 }
 return list
}
export function pumpOptions(w:World,id:string):Option[]{
 const p=w.players[id],list:Option[]=[]
 for(const s of reachablePumps(w,id)){
  const pick=choice(w,p,s,'АЗС · игровая колонка',s)
  const stocks=(['petrol','diesel'] as FuelGrade[]).filter(g=>s.kinds[g]).map(g=>fuelName(g)+' '+fuelLitres(stationStock(w,s,g))).join(' · ')
  list.push(pick('fuel-inspect','Осмотреть колонку · '+stocks,0,()=>note(w,p,stocks+' · Наберите в тару через инвентарь'+(!s.kinds.known?' · игровой тип топлива':''),6),{hands:0}))
  if(s.kinds.petrol)list.push(pick('refuel','Заправить фургон · до 5 л',3,()=>{const error=refuelParkedVan(w,id,s);if(error)note(w,p,error)},{
   tool:'Бензин · '+fuelLitres(stationStock(w,s,'petrol'))+' осталось',noise:2,manual:true,reason:vanPumpReason(w,id,s)||undefined
  }))
  if(s.kinds.petrol)for(const v of w.roadVehicles??[])if(nearRoadHull(v,s,1.9))list.push(pick('road-refuel:'+v.id,'Заправить · '+roadVehicleLabel(v)+' · до 5 л',3,()=>{const error=refuelParkedRoad(w,id,s,v);if(error)note(w,p,error)},
   {tool:'Бензин · '+fuelLitres(stationStock(w,s,'petrol'))+' осталось',noise:2,manual:true,reason:roadPumpReason(w,id,s,v)||undefined}))

 }
 return list
}
export function roadCargoOptions(w:World,id:string){
 const p=w.players[id],list:Option[]=[]
 if(!p||!w.geo)return list
 for(const v of w.roadVehicles??[]){
  if(!v.cargoOpen)continue
  const q=roadCargoPoint(w,id,v);if(!q)continue
  const spec=roadPrototype(v.kind).cargo,key=roadCargoKey(v)
  const pick=choice(w,p,{id:'workshop/road-cargo/'+v.id+'/'+v.revision},roadVehicleLabel(v)+' · '+spec.label,q)
  list.push(pick('road-cargo-close:'+v.id,spec.bedEnd===undefined?'Закрыть грузовой отсек':'Завершить доступ к кузову',.5,()=>{if(canReachVehicleBay(w,id,key))closeRoadCargo(w,v)},{manual:true}))
  const corpse=stretcherCorpseChoice(w,id,v)
  if(corpse){const select=choice(w,p,{id:corpse.subject},'Носилки · '+roadVehicleLabel(v),q);list.push(select('stretcher-remains-unload','Снять тело с носилок',2,()=>{if(!unloadStretcherCorpse(w,id,v,corpse.subject))note(w,p,'Освободите безопасный выход сзади')},{manual:true,hands:2,reason:corpse.reason}))}
  const fold=wagonFoldRead(w,v)
  if(fold){const revision=v.revision,back=!!v.rearFolded,select=choice(w,p,{id:'workshop/wagon-fold/'+v.id+'/'+revision+'/'+fold.revision},'Задний ряд · '+roadVehicleLabel(v),q)
   list.push(select('wagon-rear-fold',back?'Разложить задний ряд':'Сложить задний ряд',1,()=>{const reason=setWagonRearFold(w,id,v,revision,fold.revision,!back);if(reason)note(w,p,reason)},{manual:true,hands:2,tool:(back?'4':'2')+' места · '+roadClassCargoDimensions(w,'wagon',!back).capacityMl/1000+' л · длина '+(back?'1,55':'2,20')+' м',reason:wagonFoldReason(w,id,v)||undefined}))
  }
 }
 return list
}
/** Real exact shared side door. The authoritative operation performs the
 * physical sweep at completion, not a costly speculative client tick. */
export function roadDoorOptions(w:World,id:string){
 const p=w.players[id],a=roadDoorReach(w,id);if(!p||!a)return []
 const {vehicle:v,door:d,point}=a,revision=v.revision,open=roadDoorOpen(v,d.slot),label=roadDoorLabel(d),pick=choice(w,p,{id:'workshop/road-door/'+v.id+'/'+d.slot+'/'+revision},roadVehicleLabel(v)+' · '+label,point)
 return [pick('road-door-toggle',(open?'Закрыть ':'Открыть ')+(d.mode==='slide'?'раздвижную дверь':'дверь'),d.mode==='slide'?.65:.45,()=>setRoadDoor(w,id,v,d.slot,revision,!open),{manual:true,reason:roadDoorReason(v,d)||undefined,tool:label})]
}
/** Shared lock and actual glove latch, selected by exact real car/door.
 * The open cargo bed is independent of the cab lock. No key is created here. */
export function roadLockOptions(w:World,id:string){
 const p=w.players[id],v=nearRoadVehicle(w,id);if(!p||!v)return []
 const at=roadLockReach(w,id,v);if(!at)return []
 const revision=v.revision,locked=!!v.locked,list:Option[]=[],pick=choice(w,p,{id:'workshop/road-lock/'+v.id+'/'+revision},roadVehicleLabel(v)+' · замки',at.point)
 if(at.handle)list.push(pick(locked?'road-unlock':'road-lock',locked?'Отпереть автомобиль ключом':'Запереть автомобиль ключом',.6,()=>setRoadLock(w,id,v,locked?'unlock':'lock',revision),{manual:true,reason:projectedRoadKey(w,id,v)?undefined:'Нужен ключ этого автомобиля',tool:'Ключ · '+roadVehicleLabel(v)}))
 if(locked&&at.pane&&roadWindowRead(w,v,at.pane).open)list.push(pick('road-unlock-breach','Открыть дверь через повреждённое / открытое стекло',1.2,()=>setRoadLock(w,id,v,'breach',revision),{manual:true,tool:roadWindowLabel(at.pane)}))
 const glove=roadGlovePoint(w,id,v)
 if(glove&&v.gloveOpen&&!locked){const close=choice(w,p,{id:'workshop/road-glove/'+v.id+'/'+revision},roadVehicleLabel(v)+' · Бардачок',glove);list.push(close('road-glove-close','Закрыть бардачок',.4,()=>{if(v.revision===revision&&canReachVehicleBay(w,id,roadGloveKey(v)))closeRoadGlove(w,v)},{manual:true}))}
 return list
}
/** Fixed laminated pane: no fake opening toggle. Break the real pane
 * progressively, or remove its exact intact/glazed donor with tools. */
export function roadFrontGlassOptions(w:World,id:string){
 const p=w.players[id],a=reachableRoadFrontGlass(w,id);if(!p||!a)return []
 const {vehicle:v,point}=a,at=roadFrontGlassRead(w,v),label=roadFrontGlassLabel(v.kind),revision=v.revision,pick=choice(w,p,{id:'workshop/road-front-glass/'+v.id+'/'+revision+'/'+at.generation},roadVehicleLabel(v)+' · '+label,point),list:Option[]=[]
 const current=()=>reachableRoadFrontGlass(w,id)?.vehicle===v&&v.revision===revision&&roadFrontGlassRead(w,v).generation===at.generation
 if(at.condition>0){list.push(pick('road-front-smash',at.condition>=65?'Повредить лобовое стекло':'Разбить лобовое стекло',.85,()=>{if(current())damageRoadFrontGlass(w,v,55)},{manual:true,hands:2,noise:26,reason:p.carry.hands>=2?'Освободите руки':p.vital.pressure!==undefined?'Рука занята · H':armPain(p)>=70?'Сильная травма руки':undefined,tool:label+' · '+at.condition+'%'}))
  list.push(pick('road-front-remove','Снять лобовое стекло',12,()=>{const reason=removeRoadFrontGlass(w,id,v,revision,at.generation);if(reason)note(w,p,reason)},{manual:true,hands:2,tool:'Отвёртка · гаечный ключ · тот же предмет будет на земле',reason:v.locked?'Автомобиль заперт':p.carry.hands?'Освободите обе руки':!p.bag.tools_02||!p.bag.tools_04?'Нужны отвёртка и гаечный ключ':undefined}))
 }
 return list
}
/** Actual driver switch and true separately reachable physical lamps. */
export function vanHeadlightOptions(w:World,id:string){
 const p=w.players[id];if(!p||!w.geo)return [];const r=vanHeadlightRead(w),revision=seatRevision(w),lock=lockGeneration(w),list:Option[]=[]
 if(vanHeadlightSwitchReach(w,id)){const pick=choice(w,p,{id:'workshop/van-light-switch/'+revision+'/'+lock+'/'+r.generation},'Фургон · Фары',p);list.push(pick('van-lights-switch',r.on?'Выключить фары':'Включить фары',0,()=>toggleVanHeadlights(w,id,revision,lock,r.generation,!r.on),{manual:true,hands:0,tool:r.on?'Фары используют АКБ даже на стоянке':'Две настоящие лампы · питание АКБ'}))}
 const a=reachableVanHeadlight(w,id);if(a&&r[a.side]>0){const {side,point}=a,label=roadHeadlightLabel(side),pick=choice(w,p,{id:'workshop/van-lamp/'+side+'/'+revision+'/'+lock+'/'+r.generation},'Фургон · '+label,point);list.push(pick('van-lamp-smash',side==='left'?'Разбить левую фару':'Разбить правую фару',.6,()=>{if(reachableVanHeadlight(w,id)?.side===side&&seatRevision(w)===revision&&lockGeneration(w)===lock&&vanHeadlightRead(w).generation===r.generation)damageVanHeadlight(w,side,100)},{manual:true,hands:2,noise:17,reason:p.carry.hands>=2?'Освободите руки':p.vital.pressure!==undefined?'Рука занята · H':armPain(p)>=70?'Сильная травма руки':undefined,tool:label+' · '+r[side]+'%'}))}
 return list
}
export function roadHeadlightOptions(w:World,id:string){
 const p=w.players[id],v=nearRoadVehicle(w,id);if(!p||!v)return [];const r=roadHeadlightRead(w,v),revision=v.revision,list:Option[]=[]
 if(roadHeadlightSwitchReach(w,id,v)){const pick=choice(w,p,{id:'workshop/road-light-switch/'+v.id+'/'+revision+'/'+r.generation},roadVehicleLabel(v)+' · Фары',p);list.push(pick('road-lights-switch',r.on?'Выключить фары':'Включить фары',0,()=>toggleRoadHeadlights(w,id,v,revision,r.generation,!r.on),{manual:true,hands:0,tool:r.on?'Фары используют АКБ даже на стоянке':'Две настоящие лампы · питание АКБ'}))}
 const a=reachableRoadHeadlight(w,id);if(a?.vehicle===v&&r[a.side]>0){const {side,point}=a,label=roadHeadlightLabel(side),pick=choice(w,p,{id:'workshop/road-lamp/'+v.id+'/'+side+'/'+revision+'/'+r.generation},roadVehicleLabel(v)+' · '+label,point);list.push(pick('road-lamp-smash',side==='left'?'Разбить левую фару':'Разбить правую фару',.6,()=>{const got=reachableRoadHeadlight(w,id);if(got?.vehicle===v&&got.side===side&&v.revision===revision&&roadHeadlightRead(w,v).generation===r.generation)damageRoadHeadlight(w,v,side,100)},{manual:true,hands:2,noise:17,reason:p.carry.hands>=2?'Освободите руки':p.vital.pressure!==undefined?'Рука занята · H':armPain(p)>=70?'Сильная травма руки':undefined,tool:label+' · '+r[side]+'%'}))}return list
}
/** Actual fixed rear glazing; cargo gate must be closed, each ambulance
 * door selects its own mounted pane. No opening toggle for fixed glass. */
export function roadRearGlassOptions(w:World,id:string){
 const p=w.players[id],a=reachableRoadRearGlass(w,id);if(!p||!a)return []
 const {vehicle:v,slot,point}=a,at=roadRearGlassRead(w,v,slot),label=roadRearGlassLabel(v.kind,slot),revision=v.revision,pick=choice(w,p,{id:'workshop/road-rear-glass/'+v.id+'/'+slot+'/'+revision+'/'+at.generation},roadVehicleLabel(v)+' · '+label,point),list:Option[]=[]
 const current=()=>{const r=reachableRoadRearGlass(w,id);return r?.vehicle===v&&r.slot===slot&&v.revision===revision&&roadRearGlassRead(w,v,slot).generation===at.generation}
 if(at.condition>0){list.push(pick('road-rear-smash','Разбить '+(slot==='center'?'заднее стекло':label.toLocaleLowerCase('ru')),.70,()=>{if(current())damageRoadRearGlass(w,v,slot,100)},{manual:true,hands:2,noise:26,reason:p.carry.hands>=2?'Освободите руки':p.vital.pressure!==undefined?'Рука занята · H':armPain(p)>=70?'Сильная травма руки':undefined,tool:label+' · '+at.condition+'%'}))
  list.push(pick('road-rear-remove','Снять '+(slot==='center'?'заднее стекло':label.toLocaleLowerCase('ru')),12,()=>{const reason=removeRoadRearGlass(w,id,v,slot,revision,at.generation);if(reason)note(w,p,reason)},{manual:true,hands:2,tool:label+' · отвёртка · ключ · тот же предмет будет на земле',reason:v.locked?'Автомобиль заперт':p.carry.hands?'Освободите обе руки':!p.bag.tools_02||!p.bag.tools_04?'Нужны отвёртка и гаечный ключ':undefined}))
 }return list
}
/** Actual selected passenger pane; own seat may operate its own window, not
 * another row or vehicle. Outside operations remain exact timed context. */
export function roadWindowOptions(w:World,id:string){
 const p=w.players[id],a=reachableRoadWindow(w,id);if(!p||!a)return []
 const {vehicle:v,slot,seated}=a,row=roadWindowRead(w,v,slot),label=roadWindowLabel(slot),point=roadWindowPoint(v,slot),revision=v.revision,pick=choice(w,p,{id:'workshop/road-glass/'+v.id+'/'+slot+'/'+revision+'/'+row.generation},roadVehicleLabel(v)+' · '+label,seated?p:point),list:Option[]=[]
 const current=()=>{const x=reachableRoadWindow(w,id);return x?.vehicle===v&&x.slot===slot&&x.seated===seated&&v.revision===revision&&roadWindowRead(w,v,slot).generation===row.generation}
 if(row.condition>0){list.push(pick('road-window-toggle',row.open?'Закрыть стекло':'Открыть стекло',seated?0:.5,()=>{if(current())toggleRoadWindow(w,v,slot)},{manual:true,hands:seated?0:1,reason:v.locked?'Автомобиль заперт':undefined,tool:label+' · '+row.condition+'%'}))
  if(!seated&&!row.open)list.push(pick('road-window-smash','Разбить стекло',.6,()=>{if(current())damageRoadWindow(w,v,slot,100)},{manual:true,hands:2,noise:26,reason:p.carry.hands>=2?'Освободите руки':p.vital.pressure!==undefined?'Рука занята · H':armPain(p)>=70?'Сильная травма руки':undefined,tool:label+' · '+row.condition+'%'}))}
 return list
}
export function towRoomOptions(w:World,id:string):Option[]{
 const p=w.players[id],rows:Option[]=[];if(!p)return rows
 const q=towNear(w,id)
 if(q){const a=q.link,pick=choice(w,p,{id:'workshop/tow/'+a.leader+'/'+a.follower+'/'+a.generation},q.lead.label+' → '+q.follow.label,q.point)
  rows.push(pick('tow-detach','Отсоединить буксирный трос',2,()=>{const reason=detachTow(w,id,a);if(reason)note(w,p,reason)},{manual:true,hands:1,tool:'Тот же физический трос на землю',reason:towDetachReason(w,id,a)}))}
 if(legacyTowApproach(w,id)){const van=w.sites[1],pick=choice(w,p,{id:'workshop/van-old-tow/'+seatRevision(w)},'Старый трос фургона',van)
  rows.push(pick('tow-legacy-retrieve','Снять старый буксирный трос',2,()=>{const reason=retrieveLegacyTow(w,id);note(w,p,reason||'Тот же физический трос оставлен на земле')},{manual:true,hands:1,tool:'Свободный старый трос · на землю',reason:p.carry.hands>=2?'Освободите руку':undefined}))}
 return rows
}
export function vanLegacySpareOptions(w:World,id:string):Option[]{
 const p=w.players[id],van=w.sites[1];if(!p||!hasLegacySpare(w)||!vehicleBayApproach(w,id,'van/trunk'))return []
 const generation=lockGeneration(w),seat=seatRevision(w),pick=choice(w,p,{id:'workshop/van-stored-spare/'+generation+'/'+seat},'Фургон · старая запаска M',van)
 return [pick('van-spare-retrieve','Снять запаску M с держателя',3,()=>{const reason=retrieveLegacySpare(w,id);note(w,p,reason||'Запаска M · та же физическая деталь оставлена на земле')},{manual:true,hands:2,tool:'Старая установленная запаска · на землю',reason:legacySpareReason(w,id)})]
}
/** A physical opened bonnet/cab-side service point, exactly this
 * vehicle revision. Ordinary 3s observations and one real 6s instrument
 * action; no exact readings from an inaccessible cabin or across a wall. */
export function roadDiagnosticOptions(w:World,id:string):Option[]{
 const p=w.players[id],v=p&&roadDiagnosticTarget(w,id);if(!v)return []
 const point=roadElectricalPoint(v),rows:Option[]=[]
 for(const g of roadDiagnosticGroups){const pick=choice(w,p,{id:roadDiagnosticSubject(v,g)},roadVehicleLabel(v)+' · '+roadDiagnosticTitle[g],point)
  rows.push(pick(roadDiagnosticInspect(g),'Осмотреть · '+roadDiagnosticTitle[g],3,()=>{}, {manual:true,hands:0,tool:'Без инструмента · диапазон состояния'}))
  if(g==='start')rows.push(pick(roadDiagnosticMeasure,'Измерить пусковую цепь',6,()=>{}, {manual:true,hands:1,tool:'Мультиметр · точные причины и заряд',reason:p.bag.tools_16?undefined:'Нужен мультиметр'}))
 }
 return rows
}
function swapOptions(w:World,id:string,vehicle:string,q:Position,label:string):Option[]{
 const r=seatSwapFor(w,id);if(r?.kind!=='offer'||r.vehicle!==vehicle)return []
 const p=w.players[id],other=w.players[r.from===id?r.to:r.from]?.profile.call??'Пассажир',pick=choice(w,p,{id:'vehicle/seat-swap/'+vehicle+'/'+r.revision+'/'+r.serial},'Обмен местами · '+label,q),tool=r.fromSeat===0||r.toSeat===0?'При согласии: реальный пуск −4% АКБ':'Только после согласия, без расхода АКБ'
 if(r.from===id)return [pick('seat-swap-cancel','Отменить запрос · '+other,0,()=>answerSeatSwap(w,id,r.serial,'cancel'),{hands:0,manual:true,tool:'Ответ ожидается · до 15 с'})]
 return [pick('seat-swap-accept','Принять обмен · '+other,0,()=>answerSeatSwap(w,id,r.serial,'accept'),{hands:0,manual:true,tool}),
  pick('seat-swap-decline','Отказаться · '+other,0,()=>answerSeatSwap(w,id,r.serial,'decline'),{hands:0,manual:true})]
}
function swapOfferOption(w:World,id:string,vehicle:string,from:number,seat:number,occupant:string,revision:number,title:string,name:string,label:string,q:Position):Option{
 const p=w.players[id],r=seatSwapFor(w,id),pick=choice(w,p,{id:'vehicle/seat-swap-offer/'+vehicle+'/'+revision+'/'+from+'/'+seat+'/'+occupant},label,q)
 return pick('seat-swap-offer-'+seat,'Предложить обмен · '+name+' · '+title,0,()=>offerSeatSwap(w,vehicle,id,from,occupant,seat,revision),{hands:0,manual:true,tool:from===0||seat===0?'Согласие 15 с · при обмене пуск −4% АКБ':'Согласие второго игрока · 15 с',reason:r?.kind==='offer'?'Сначала завершите запрос':seatSwapReason(w,vehicle,id,from,occupant,seat)||undefined})
}
function crateOptions(w:World,id:string){
 const p=w.players[id],g=p.vital.crateGrip,list:Option[]=[]
 if(g){const drop=crateDrop(w,g.root),pick=choice(w,p,{id:'workshop/crate-release/'+g.root+'/'+g.side},'Общий ящик · 65 л',drop??p)
  return [pick('crate-release','Отпустить ящик',0,()=>releaseCrateGrip(w,id),{hands:0})]
 }
 for(const drop of nearCrateDrops(w,p)){const look=drop.crate;if(!look)continue
  const side=crateSide(p,drop),rev=look.revision,pick=choice(w,p,{id:'workshop/crate/'+drop.id+'/'+rev+'/'+side},'Общий ящик · 65 л',drop)
  list.push(pick('crate-grip','Взяться за торец ящика',0,()=>{const reason=gripCrate(w,id,drop.id,rev,side);if(reason)note(w,p,reason)},{hands:2,manual:true,tool:(look.massG/1000).toFixed(1)+' кг · на двоих · по '+(Math.ceil(look.massG/2)/1000).toFixed(1)+' кг',reason:crateGripReason(w,id,drop,side)||undefined}))
 }
 return list
}
export function roomOptions(w:World,id:string){
 const p=w.players[id]
 if(!p||!w.geo?.interiors||!p.online||ridingBicycle(w,id))return []
 if(p.vital.crateGrip)return crateOptions(w,id)
 const road=roadSeat(w,id)
 if(road){
  const v=road.vehicle,from=road.seat,revision=v.revision,pick=choice(w,p,{id:'vehicle/road-seats/'+v.id+'/'+revision},'Места · '+roadVehicleLabel(v),v)
  return [...swapOptions(w,id,v.id,v,roadVehicleLabel(v)),...roadPrototype(v.kind).seats.map((spec,seat)=>{
   const occupant=roadSeatOccupant(v,seat),title=seat===0?'Водительское':spec.center?'Переднее среднее':spec.row===0?'Переднее правое':('Ряд '+(spec.row+1)+' · '+(spec.windowSide===1?'слева':'справа')),name=occupant?w.players[occupant]?.profile.call??'Занято':v.rearFolded&&seat>=2?'Сложено':'Свободно'
   if(rescueSeatOccupied(v,seat))return pick('road-seat-'+seat,title+' · '+(w.fourthBed?.ride?.vehicle===v.id&&w.fourthBed.ride.seat===seat||rescueAt(w)?.ride?.vehicle===v.id?'Искра':'Занято'),0,()=>{},{hands:0,manual:true,reason:'Место занято выжившим'})
   if(occupant&&occupant!==id)return swapOfferOption(w,id,v.id,from,seat,occupant,revision,title,name,'Места · '+roadVehicleLabel(v),v)
   return pick('road-seat-'+seat,title+' · '+name,0,()=>{if(!switchRoadSeat(w,id,v,from,seat,revision))note(w,p,'Место изменилось · выберите снова')},{hands:0,manual:true,reason:switchRoadSeatReason(w,id,v,from,seat)||undefined})
  }),...roadWindowOptions(w,id),...roadHeadlightOptions(w,id)]
 }
 if(inVan(w,id)){
  const generation=seatRevision(w),van=w.sites[1],pick=choice(w,p,{id:'vehicle/seats/'+generation},'Места фургона',van)
  return [...swapOptions(w,id,'van',van,'Фургон'),...([0,1,2] as VanSeat[]).map(seat=>{const occupant=seatOccupant(w,seat),name=occupant?w.players[occupant]?.profile.call??'Занято':'Свободно'
   if(occupant&&occupant!==id)return swapOfferOption(w,id,'van',vanSeat(w,id)!,seat,occupant,generation,vanSeatLabel[seat],name,'Места фургона',van)
   return pick('van-seat-'+seat,vanSeatLabel[seat]+' · '+name,0,()=>{if(!switchVanSeat(w,id,seat,generation))note(w,p,'Место изменилось · выберите снова')},{hands:0,manual:true,reason:switchVanSeatReason(w,id,seat)||undefined})
  }),...vanHeadlightOptions(w,id)]
 }
 if(p.track)return [...roadDiagnosticOptions(w,id),...roadCargoOptions(w,id),...roadWindowOptions(w,id),...roadFrontGlassOptions(w,id),...roadRearGlassOptions(w,id),...roadHeadlightOptions(w,id),...vanHeadlightOptions(w,id),...vanLegacySpareOptions(w,id),...towRoomOptions(w,id),...roadLockOptions(w,id),...roadDoorOptions(w,id)]
 const f=floorAt(w,p)
 const list=f?nearbyFixtures(w,p).flatMap(v=>fixtureOptions(w,id,f,v)):[]
 const forage=w.store?forageOffer(w,id):w.insights?.forage
 if(forage){const pick=choice(w,p,{id:forage.subject},'Природный участок',forage.point)
  list.push(pick('forage-gather',forage.label,forage.seconds,()=>note(w,p,harvestForage(w,id,forage.subject)),{manual:true,hands:1,reason:forage.reason,tool:forage.tool}))}
 list.push(...crateOptions(w,id),...clinicOptions(w,id),...roadDiagnosticOptions(w,id),...roadCargoOptions(w,id),...roadWindowOptions(w,id),...roadFrontGlassOptions(w,id),...roadRearGlassOptions(w,id),...roadHeadlightOptions(w,id),...vanHeadlightOptions(w,id),...vanLegacySpareOptions(w,id),...towRoomOptions(w,id),...roadLockOptions(w,id),...roadDoorOptions(w,id))
 const van=w.sites[1],pane=reachableVanWindow(w,id),locked=vanLocked(w),reach=vanLockReach(w,id)
 if(reach){
  const generation=lockGeneration(w),pick=choice(w,p,{id:'workshop/van-lock/'+generation},'Замки фургона',pane?vanWindowPoint(w,pane):van)
  list.push(pick(locked?'van-unlock':'van-lock',locked?'Отпереть фургон ключом':'Запереть фургон ключом',.6,()=>setVanLock(w,id,locked?'unlock':'lock',generation),{manual:true,tool:'Ключ этого фургона',reason:projectedVanKey(w,id)?undefined:'Нужен ключ фургона'}))
  if(locked&&pane&&vanWindowRead(w,pane).open)list.push(pick('van-unlock-breach','Открыть дверь через повреждённое / открытое стекло',1.2,()=>setVanLock(w,id,'breach',generation),{manual:true}))
 }
 if(pane){
  const row=vanWindowRead(w,pane),label=vanWindowLabel[pane],point=vanWindowPoint(w,pane),pick=choice(w,p,{id:'workshop/van-glass/'+pane+'/'+row.generation},label,point)
  list.push(pick('van-window-inspect',label+' · '+row.condition+'%',1,()=>inspectVanWindow(w,id,pane),{manual:true,hands:0}))
  if(row.condition>0){
   list.push(pick('van-window-toggle',row.open?'Закрыть стекло':'Открыть стекло',.5,()=>toggleVanWindow(w,pane),{manual:true,reason:locked?'Фургон заперт':undefined}))
   if(!row.open)list.push(pick('van-window-smash','Разбить стекло',.6,()=>damageVanWindow(w,pane,100),{manual:true,hands:2,noise:26}))
  }
  list.push(pick('van-window-replace','Заменить стекло',12,()=>replaceSelectedVanWindow(w,id,pane,row.generation),{manual:true,hands:1,tool:'Стекло двери · отвёртка · гаечный ключ',reason:locked?'Фургон заперт':p.bag.auto_20&&p.bag.tools_02&&p.bag.tools_04?undefined:'Нужны стекло, отвёртка и ключ'}))
 }
 if(!w.driver&&nearVanRear(w,p)&&visible(w,p,van,false)&&(w.store?w.store.roots['van/trunk']?.open:w.vehicleStatus?.cargoOpen)){
  const cargo=choice(w,p,{id:'workshop/van-cargo'},'Фургон · задние двери',van)
  list.push(cargo('van-trunk-close','Закрыть багажник',.5,()=>{if(canReachVehicleBay(w,id,'van/trunk'))closeVehicleBay(w,'van/trunk')},{manual:true}))
 }
 if(!locked&&!w.driver&&nearVanHull(w,p)&&visible(w,p,van,false)){
  const check=choice(w,p,{id:'workshop/van-start'},'Фургон · под капотом',van)
  list.push(check('van-inspect','Осмотреть пусковые узлы',3,()=>inspectVanStartingGear(w,id,false),{manual:true,tool:'Без инструмента · примерное состояние'}))
  list.push(check('van-measure','Измерить пусковую цепь',6,()=>inspectVanStartingGear(w,id,true),{manual:true,tool:'Мультиметр · точное измерение',reason:p.bag.tools_16?undefined:'Нужен мультиметр'}))
  list.push(check('van-cooling','Осмотреть систему охлаждения',3,()=>inspectVanCooling(w,id),{manual:true,tool:'Радиатор · запас ОЖ · следы течи'}))
  list.push(check('van-body','Осмотреть переднюю часть кузова',3,()=>inspectVanBody(w,id),{manual:true,tool:'Передняя панель · радиатор'}))
  list.push(check('van-brakes','Осмотреть тормоза',3,()=>inspectVanBrakes(w,id),{manual:true,tool:'Колодки · тормозное усилие'}))
  list.push(check('van-oil','Осмотреть систему смазки',3,()=>inspectVanOil(w,id),{manual:true,tool:'Ресурс мотора · масло · фильтр'}))
 }
 const resident=residentAt(w)
 if(resident&&nearResident(w,id)){
  const talk=choice(w,p,{id:residentKey},'Смотритель Лев',resident)
  list.push(talk('resident-talk','Поговорить с Львом',0,()=>{const speech=talkResident(w,id);if(speech)note(w,p,speech,8)},{hands:0}))
 }
 const durableRescue=rescueAt(w),rescue=durableRescue??w.fourthBed
 if(rescue&&nearFourthBed(w,id)){
  const r=rescue,rev=r.rev,pick=choice(w,p,{id:fourthBedKey+'/'+rev},'Искра · Четвёртая кровать',r),say=(f:()=>string)=>{const result=f();note(w,p,result||'Искра: Договорились.',8)}
  list.push(pick('fourth-talk','Поговорить с Искрой',0,()=>say(()=>fourthBedSpeech(w,id)),{hands:0}))
  if(r.phase==='settled'){
   const water=durableRescue?rescueWaterOffer(w,id,durableRescue):w.fourthBed?.water
   if(water){const give=choice(w,p,{id:water.subject},'Искра · вода',r)
    list.push(give('fourth-water','Передать питьевую воду · 500 мл',1.5,()=>say(()=>giveRescueWater(w,id,water.subject)),{manual:true,hands:1,tool:water.tool,reason:water.reason}))
   }
  }
  if(r.phase==='waiting'&&(durableRescue?durableRescue.found!==undefined:w.fourthBed?.found))list.push(pick('fourth-follow','Сопровождать Искру',0,()=>say(()=>followFourthBed(w,id,rev)),{hands:0,manual:true}))
  if(r.phase==='escorting'&&(durableRescue?durableRescue.leader===id:w.fourthBed?.ownEscort)){const options=durableRescue?rescueOptions(w,id)!:{bedWhy:w.fourthBed?.bedWhy,neighbor:w.fourthBed?.neighbor,neighborWhy:w.fourthBed?.neighborWhy};list.push(pick('fourth-bed','Предложить свободную койку',0,()=>say(()=>assignFourthBed(w,id,rev)),{hands:0,manual:true,reason:options.bedWhy||undefined}));list.push(pick('fourth-neighbor','Передать Искру Льву',0,()=>say(()=>introduceFourthBed(w,id,rev)),{hands:0,manual:true,reason:options.neighbor?undefined:options.neighborWhy||'Сопроводите к настоящему Льву в мастерскую'}));list.push(pick('fourth-pause','Попросить подождать',0,()=>say(()=>pauseFourthBed(w,id,rev)),{hands:0,manual:true}))}
  if(r.phase==='to-bed'&&(durableRescue?w.store?.baseClaims?.[durableRescue.target!.board]?.owner===id:w.fourthBed?.canPause))list.push(pick('fourth-pause','Отменить назначение койки',0,()=>say(()=>pauseFourthBed(w,id,rev)),{hands:0,manual:true}))
 }
 const transfer=durableRescue?rescueTransportOffer(w,id,durableRescue):w.fourthBed?.transport
 if(transfer){const pick=choice(w,p,{id:transfer.subject},'Искра · микроавтобус',transfer.point),board=transfer.kind==='board';list.push(pick(board?'fourth-ride-board':'fourth-ride-exit',board?'Предложить Искре заднее место':'Помочь Искре выйти',0,()=>note(w,p,useRescueTransport(w,id,transfer.subject),8),{hands:0,manual:true,tool:'Правая раздвижная дверь · '+(transfer.seat>=2?'место '+(transfer.seat+1):'свободное заднее место'),reason:transfer.reason}))}
 const convoy=w.campaign.convoy?convoyRead(w,id):w.convoy
 if(convoy?.driver&&nearConvoyDriver(w,id,convoy.driver)){
  const talk=choice(w,p,{id:'convoy/v17/driver'},'Водитель V17 · Хромая колонна',convoy.driver)
  list.push(talk('convoy-talk','Поговорить с водителем V17',0,()=>note(w,p,convoySpeech(w,id),8),{hands:0,manual:true}))
 }
 if(convoy?.arrival){const {point,offer}=convoy.arrival,arrive=choice(w,p,{id:offer.subject},'V17 · груз у мастерской',point)
  list.push(arrive('convoy-arrival',offer.label,1.5,()=>note(w,p,certifyConvoyArrival(w,id,offer.subject),8),{hands:0,manual:true,reason:offer.reason,tool:'Четыре исходные целые коробки · затем сдать лично'}))
 }
 if(convoy?.offer&&convoy.receiver){const offer=convoy.offer,deliver=choice(w,p,{id:offer.subject},'Мастерская · партия G4',convoy.receiver)
  list.push(deliver('convoy-deliver',offer.label,1.5,()=>note(w,p,deliverConvoy(w,id,offer.subject),8),{hands:0,manual:true,reason:offer.reason,tool:'Целая исходная коробка · в руках или на тележке'}))
 }
 for(const wall of localWalls(w,p))list.push(...portalOptions(w,id,wall))
 list.push(...generatorOptions(w,id),...pumpOptions(w,id))
 for(const v of list)if(v.hands===2&&!v.reason){
  if(p.vital.pressure!==undefined)v.reason='Рука занята · H'
  else if(armPain(p)>=70)v.reason='Сильная травма руки'
 }
 return list.sort((a,b)=>a.dist-b.dist||a.subject.localeCompare(b.subject,'en'))
}
export const intentOf=({subject,op,rev}:Intent):Intent=>({subject,op,rev})
export const exactIntentOf=(option:Option):Intent=>({...intentOf(option),choice:choiceKey(option)})
const selectedJobs=new WeakMap<object,string>()
function match(w:World,id:string,intent:Intent){
 return roomOptions(w,id).find(x=>x.subject===intent.subject&&x.op===intent.op&&x.rev===intent.rev&&(intent.choice===undefined||choiceKey(x)===intent.choice))
}
export function cancelRoomJob(w:World,p:Character,reason='Действие прервано'){
 if(!p.job)return
 delete p.job
 note(w,p,reason,2)
}
export function useRoom(w:World,id:string,intent:Intent){
 const p=w.players[id]
 if(!p?.online||ridingBicycle(w,id)||p.job||p.push||p.swing||p.vital.job||p.vital.drag||p.vital.crateGrip&&intent.op!=='crate-release'||p.packing||p.reloading||p.clearJam||p.wake||p.hp<=0)return false
 readyActor(w,id)
 const option=match(w,id,intent)
 if(!option)return false
 const privateSwap=option.op.startsWith('seat-swap-')
 if(option.reason){if(privateSwap)seatSwapFeedback(w,id,option.reason);else note(w,p,option.reason);return true}
 const window=windowOp(option.op)?localWalls(w,p).find(e=>e.id===option.subject&&e.kind===(option.op==='install-door-bolt'?'door':'window')):undefined
 const reservation=window&&windowOp(option.op)?reserveWindow(w,id,window,option.op):undefined
 if(windowOp(option.op)&&(!reservation||typeof reservation==='string')){note(w,p,typeof reservation==='string'?reservation:'Преграда недоступна');return true}
 const diagnosis=roadDiagnosticOp(option.op)?reserveRoadDiagnostic(w,id,option.op,option.subject):undefined
 if(typeof diagnosis==='string'){note(w,p,diagnosis);return true}
 const stovePlan=option.op==='stove-start'?reserveStove(w,id,option.subject):undefined
 if(typeof stovePlan==='string'){note(w,p,stovePlan);return true}
 const tablePlan=tableOp(option.op)?reserveTable(w,id,option.op,option.subject):undefined
 if(typeof tablePlan==='string'){note(w,p,tablePlan);return true}
 const {x,y,level}=p
 if(option.seconds){
  p.job={...intentOf(option),until:w.t+Math.ceil(option.seconds*20),start:w.t,origin:{x,y,level},damage:p.hp}
  if(intent.choice!==undefined)selectedJobs.set(p.job,intent.choice)
  if(reservation&&typeof reservation!=='string')bindWindowJob(p.job,reservation)
  if(stovePlan)bindStoveJob(p.job,stovePlan)
  if(tablePlan)bindTableJob(p.job,tablePlan)
  if(diagnosis)bindRoadDiagnostic(p.job,diagnosis)
  if(option.op==='force')event(w,p,'scrape',option.noise)
 }else{
  option.execute()
  if(!privateSwap)event(w,option.point,'use',option.noise,option.op==='window'?(option.label.startsWith('Закрыть')?'window-close':'window-open'):option.op)
 }
 return true
}
export function workRoom(w:World,id:string,moving:boolean){
 const p=w.players[id],job=p.job
 if(!job)return false
 if(moving||!p.online||p.hp<=0||p.hp<job.damage-.01||p.level!==job.origin.level||
    distance(p,job.origin)>.12||p.reloading||p.wake){cancelRoomJob(w,p);return true}
 if((w.geo!.changes[job.subject]?.rev??0)!==job.rev){
  cancelRoomJob(w,p,'Объект изменился · действие отменено');return true
 }
 if(job.op==='force'&&(w.t-job.start)%20===0)event(w,p,'scrape',26)
 if(w.t<job.until)return false
 const option=match(w,id,{...job,choice:selectedJobs.get(job)})
 if(!option||option.reason){cancelRoomJob(w,p,option?.reason??'До цели не дотянуться');return true}
 if(windowOp(job.op)){
  const result=finishWindowJob(w,id,job)
  if(result){cancelRoomJob(w,p,result);return true}
  delete p.job;event(w,option.point,'use',option.noise,option.op==='window'?(option.label.startsWith('Закрыть')?'window-close':'window-open'):option.op);return true
 }
 if(roadDiagnosticOp(job.op)){const code=finishRoadDiagnostic(w,id,job);if(code){cancelRoomJob(w,p,code);return true}delete p.job;event(w,option.point,'use',option.noise,option.op);return true}
 if(tableOp(job.op)){const code=finishTableJob(w,id,job);if(code){cancelRoomJob(w,p,code);return true}delete p.job;event(w,option.point,'use',option.noise,option.op);return true}
 if(job.op==='stove-start'){
  const code=finishStove(w,id,job)
  if(code){cancelRoomJob(w,p,code);return true}
  delete p.job;event(w,option.point,'use',option.noise,option.op);return true
 }
 delete p.job
 option.execute()
 event(w,option.point,'use',option.noise,option.op==='window'?(option.label.startsWith('Закрыть')?'window-close':'window-open'):option.op)
 return true
}
// The two-pane inventory owns ordinary searching and opening storage.
export const fieldRoomOptions=(options:Option[])=>options.filter(o=>o.op!=='take'&&!(o.op==='shut'&&o.label.startsWith('Открыть')))
export function defaultRoomOption(w:World,id:string,options=roomOptions(w,id)){
 options=fieldRoomOptions(options)
 return options.find(o=>!o.manual&&!o.reason)??options.find(o=>!o.manual)??options.find(o=>o.op==='force')
}
export function roomPrompt(w:World,id:string,option?:Option){
 const p=w.players[id]
 if(!option)return
 const details={context:choiceKey(option),detail:option.label,seconds:option.seconds,noise:option.noise,hands:option.hands}
 if(option.op==='force'||option.op==='unlock'&&option.reason)return {
  ...details,label:'Заперто · удерживайте E',reason:option.reason??'Нужен подходящий ключ. Выберите способ вскрытия.',
  run:()=>note(w,p,'Нужен подходящий ключ. Удерживайте E для шумного вскрытия.')}
 const label=option.reason??option.label
 return {...details,label,reason:option.reason,intent:exactIntentOf(option),run:()=>useRoom(w,id,exactIntentOf(option))}
}

