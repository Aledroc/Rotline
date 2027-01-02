import {circuitLoad,shedPower} from './inventory/power-priority.ts'
import {ridingBicycle,type Bicycle} from './worldgen/bicycle-state.ts'
import {prepareRoadStock} from './worldgen/road-stock.ts'
import {bicycleInteraction,driveBicycle,spawnBicycle} from './worldgen/bicycle-control.ts'
import type {GripTerrain} from './worldgen/vehicle-traction.ts'
import {vanClassSpec} from './worldgen/road-prototypes.ts'
import {prepareConvoy,type ConvoyRead} from './community/convoy.ts'
import {advanceCrateGrip,crateDoorwayFree,releaseCrateGrip} from './inventory/crate-carry.ts'
import {beltPrompt,beltToken,advanceVehicleBelt,cancelBeltWork,beltExitReason,type SeatBelt,type SeatBeltWork} from './worldgen/vehicle-belts.ts'
import {stopTowPairs} from './worldgen/towing.ts'
import {towFollower,type TowRead} from './worldgen/tow-state.ts'
import {liftedVehicle} from './worldgen/wheel-hardware-state.ts'
import {advanceVanExhaust,advanceRoadExhaust,emitRunningVehicleMotor} from './worldgen/vehicle-exhaust.ts'
import {advanceVanFuelLeak,advanceRoadFuelLeak} from './worldgen/fuel-line.ts'
import {advanceRoadFeed} from './worldgen/road-electrical.ts'
import {advanceVanFeed,vanFeedRead,vanFeedStalled,feedReason} from './worldgen/engine-feed.ts'
import {advanceVanHeadlights} from './worldgen/van-headlights.ts'
import {advanceRoadHeadlights} from './worldgen/road-headlights.ts'
import {advanceRoadOil} from './worldgen/road-oil.ts'
import {advanceRoadCooling} from './worldgen/road-cooling.ts'
import {roadServicePanelPrompt,quickRoadPanelOpenToken,quickRoadPanelCloseToken,anyRoadPanelToken} from './inventory/road-service-panel.ts'
import {advanceRoadElectrical} from './worldgen/road-electrical.ts'
import {bedAt} from './inventory/bedding-shape.ts'
import {vanHoodPrompt,quickHoodOpenToken,quickHoodCloseToken,anyHoodToken} from './inventory/van-hood.ts'
import {tentAt} from './inventory/tent-shape.ts'
import {vanDoorSeat} from './worldgen/van-seat-door.ts'
import {inAnyVehicle,inMobVehicle,initialMobVehicleOccupants,inVan,passengerSeat,vanSeatLabel,seatRevision,vanCount,type VanPassengers} from './worldgen/van-seats.ts'
import {advanceAid} from './survival/aid.ts'
import {revokeStretcherPermission} from './survival/stretcher.ts'
import {attach,collapse,endOfLife,followTurned,movable,releaseDrag} from './survival/lifecycle.ts'
import {canSprint,grip,metabolism,conditions,sheltered} from './survival/conditions.ts'
import {startRestSanitation} from './survival/rest-sanitation.ts'
import type {SimDetail} from './profiling/sim-detail.ts'
import {body,zones,vital,settlement,defaultRules,type Remains,type Rules} from './survival/model.ts'
import {wound,bleed} from './survival/trauma.ts'
import {emit,type Cue} from './sound/events.ts'
import {hear,type SoundStep} from './sound/propagation.ts'
import {scenarioCalendarStart} from './worldgen/solar.ts'
import {mappedClimateProfile} from './survival/geographic-climate.ts'
import {direction as infectedDirection,followingDeckRoute} from './infected/navigation.ts'
import {detect,createSenseRoster,infectedSightRange,createBacklitSight,type Sight} from './infected/perception.ts'
import {followStock,populate,releaseStock,type Origin} from './infected/origin.ts'
import {call,pace,takeRushWindup,finishRushMotion,type Form} from './infected/forms.ts'
import {bashHeardDoor} from './infected/barrier.ts'
import {advanceWindow,cancelWindow} from './infected/window-route.ts'
import {advanceGrasp,beginGrasp,clearGrasp,held,type Grasp} from './infected/grapple.ts'
import {falling,hitBody,type HitZone} from './infected/body.ts'
import {populationDeath,populationStep,preparePopulation,type GroupGoal,type Population} from './infected/population.ts'
import {search as searchLastSeen,reachedSound,searchHeard} from './infected/search.ts'
import {crowdGrid,crowdHeading,type CrowdGrid} from './infected/crowd.ts'
import {alertGroup} from './infected/alert.ts'
import {advanceStair,cancelStair} from './infected/stairs.ts'
import {soundRoute} from './infected/sound-route.ts'
import {advancePush,identifyMob,observeThreat,startPush} from './characters/defence.ts'
import {observe,recordTrace,type Insight,type Trace} from './characters/expertise.ts'
import {trackProgress} from './characters/motion.ts'
import {electrical} from './characters/work.ts'
import {character,capacityOf,level,practice} from './characters/growth.ts'
import {baseProfile} from './characters/creation.ts'
import {equipment,roles,type Role,type Profile} from './characters/catalog.ts'
import {advanceInventory,stopInventory,shortcut} from './inventory/commands.ts'
import {definition} from './inventory/catalog.ts'
import {footMotionSpeed,footSprintGate} from './characters/foot-speed.ts'
import {weaponInfo,loadWeapon,pistolReloadIssue} from './inventory/loadout.ts'
import {fillMagazine,loosePistolRounds,looseRounds,magazineSpare,packLoadedMagazine,pistolSpare} from './inventory/magazine.ts'
import {magazineSpec} from './inventory/magazine-spec.ts'
import {selectedReloadSource} from './inventory/reload-sources.ts'
import {drawReloadMagazine,extractReloadMagazine,reloadHand,stowReloadHand,supportHandAvailable} from './inventory/long-reload.ts'
import {shotClear,traceShot} from './combat/raycast.ts'
import {pelletDirections} from './combat/pellets.ts'
import {accuracy,recoilAfterShot,recoverRecoil} from './combat/accuracy.ts'
import {turnToward,aimTurnStep} from './combat/turning.ts'
import {advanceProjectiles,launchProjectile,type Projectile} from './combat/projectiles.ts'
import {startSwing,advanceSwing} from './combat/melee.ts'
import {attemptShot,firearm} from './combat/weapon-condition.ts'
import {children,line,rootOf,touch} from './inventory/ledger.ts'
import {caravan} from './inventory/market.ts'
import {decay,coldLoss} from './inventory/climate.ts'
import {advanceGenerator} from './inventory/generator.ts'
import {readyActor,initialize,balanceWeapon,spendRound,putCase,takeSite,installSource,recover,recoverOffline} from './inventory/state.ts'
import {carrying,grant,handover,personal,remove,notify} from './inventory/actors.ts'
import type {Equipment,Ledger,GroundItem} from './inventory/model.ts'
import {defaultRoomOption,roomPrompt,portalOptions,cancelRoomJob,workRoom,usableBed,nearbyFixtures,pumpOptions,type Option} from './interiors/actions.ts'
import {rememberAuthoredRest} from './interiors/rest-pose.ts'
import {contextId,type PrimaryTicket} from './interiors/context.ts'
import {type IndoorHero} from './interiors/model.ts'
import {weapon,beginReload,interrupt,advanceReload,stripWeapon} from './reload.ts'
import {campaign,mission,missionAction,updateCampaign,hour} from './campaign.ts'
import {prepareResident} from './community/resident.ts'
import {prepareFourthBed,rescueBedReserved,type RescuePublic} from './community/fourth-bed.ts'
import {regions,layout} from './regions.ts'
import {intersection} from './geometry.ts'
import {bindScene,carFits,onMap,change,doorwayFree,isOpen,nearbyDoor,planAt,sceneOf,setOpen,siteFor,traversable,newVisionMemo,
 type VisionMemo,type GeoState,type GeoSite,type Scene,type Position,type Landmark} from './worldgen/scene.ts'
import type {Track} from './worldgen/transport.ts'
import {moveInScene,movementTarget,movementHz,ordinaryWalk,runningSpeed} from './worldgen/locomotion.ts'
import {vanLocked,vanLockedPrompt} from './inventory/van-lock.ts'
import {nearVanHull,nearVanHood,nearVanRear,vanHasFuel,starterFailed,type VanStatus} from './worldgen/van-resources.ts'
import {advanceVanOil,oilFailure,oilStalled} from './worldgen/van-oil.ts'
import {advanceVanElectrical,batteryFailure,electricalStalled} from './worldgen/van-electrical.ts'
import {advanceVanCooling,vanHeatLocked} from './worldgen/van-cooling.ts'
import {advanceSeatSwaps,type SeatSwapRead} from './worldgen/seat-swap.ts'
import {boardVan,boardPassenger,passengerReason,driveVan,leaveVan,parkVan,vanExitPoint,vanCrankToken,vanCrankPrompt} from './worldgen/van-control.ts'
import {driveRoad,parkRoad,roadInteraction,spawnRoadVehicles,roadCrankToken,roadCrankPrompt} from './worldgen/road-control.ts'
import {roadSeat,roadStretcher,type RoadVehicle} from './worldgen/road-vehicle-state.ts'
import {roleName} from './worldgen/roles.ts'
import {stream} from './worldgen/spatial.ts'
import type {RegionStream} from './worldgen/sync.ts'
import data from './data.json' with {type:'json'}
export const cfg={version:20,hz:movementHz,walk:ordinaryWalk,run:runningSpeed,drive:12,reach:2.6,attack:12}
export type Point={x:number,y:number}
export const dist=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.y-b.y)
import {localNames,fieldSupplies} from './worldgen/scenario.ts'
export {names} from './worldgen/scenario.ts'
export const title=(id:string)=>data.catalog.find(i=>i.id===id)?.name??id
export {body,zones}
export {injure} from './survival/trauma.ts'
export function needs(){
 return {wake:0,alertness:100,energy:100,water:100,food:100,winded:false,rest:0,damage:0}
}
export function hero(role:string,build=baseProfile(roles.includes(role as Role)?role as Role:'mechanic'),now=0){
 const indoor:IndoorHero={accessKeys:[],job:undefined,notice:undefined}
 const carry:Equipment={panic:0,cleanliness:0,morale:60,fever:0,carry:{massG:0,hands:0,comfortG:16000}}
 return {...character(build,now),...carry,...indoor,x:900,y:915,level:0,track:undefined as Track|undefined,role,hp:100,body:body(),vital:vital(1,now),vehicleBelt:undefined as SeatBelt|undefined,vehicleBeltWork:undefined as SeatBeltWork|undefined,beltRevision:undefined as number|undefined,...needs(),bag:{drink_01:1,pantry_07:1,carry_01:1,tools_04:role==='mechanic'?1:0,med_01:role==='medic'?3:1} as Record<string,number>,...weapon(),cool:0,light:false,online:true,aiming:false,recoil:0,weaponYaw:-Math.PI/2,aimYaw:-Math.PI/2}
}
export type Mob=Position & {
 hp:number,cool:number,uid?:string,remains?:string,origin?:Origin,lootRoot?:string,populationGroup?:string,populationSlot?:number,remoteGoal?:GroupGoal,remoteConsumed?:number,form?:Form,appearanceForm?:Form,rushUntil?:number,rushReady?:number,rushWindupUntil?:number,rushWindupTick?:number,callAt?:number,callReady?:number,bashing?:boolean,doorAttack?:{id:string,hitAt:number},grasp?:Grasp,grab?:{target:string,locked:boolean,windupUntil?:number,arm?:0|1},arms?:[number,number],legs?:[number,number],fallUntil?:number,stagger?:number,heardSeq?:number,heard?:Position & {until:number,seq:number,gate?:string,cost?:number,loss?:number,nextLevel?:number,steps?:SoundStep[],finishPortal?:SoundStep},sight?:Sight,strike?:{start:number,target:string,x:number,y:number,hit:boolean}
}
export function fresh(){
 return {rules:defaultRules(''),settlement:settlement(),blood:undefined as (Position & {at:number})[]|undefined,fires:undefined as Position[]|undefined,nextMob:0,traces:[] as Trace[],insights:undefined as Insight|undefined,lost:{} as Record<string,Position>,store:undefined as Ledger|undefined,drops:[] as GroundItem[],exchange:0,offers:[] as {from:string,to:string,item:string,instance?:string,itemRev?:number,until:number,serial:number}[],campaign:campaign(),fourthBed:undefined as RescuePublic|undefined,convoy:undefined as ConvoyRead|undefined,seatSwap:undefined as SeatSwapRead|undefined,region:"",version:cfg.version,t:0,players:{} as Record<string,ReturnType<typeof hero>>,profileProofs:undefined as Record<string,string>|undefined,driver:'',roadVehicles:undefined as RoadVehicle[]|undefined,bicycle:undefined as Bicycle|undefined,towLinks:undefined as TowRead[]|undefined,vanPassengers:undefined as VanPassengers|undefined,vanSeatRevision:0,fixed:false,vehicleStatus:undefined as VanStatus|undefined,power:false,sent:false,caseTaken:false,stored:false,spoiled:false,cold:18000,charge:0,fridge:false,lamps:false,radio:false,
 geo:undefined as GeoState|undefined,population:undefined as Population|undefined,projectiles:[] as Projectile[],
 sites:data.sites.map((s,i):GeoSite=>({x:s.xM,y:s.yM,id:s.id,open:false,empty:false,...(i===1?{yaw:0,speed:0}:{})})),
 dead:[] as Remains[],
 noise:{x:0,y:0,end:0} as Position & {end:number},eventSerial:0,events:[] as Cue[],
 mobs:[[957,937],[981,951],[1006,959],[1020,964],[1078,992],[1094,985],[1100,993]].map(([x,y]):Mob=>({x,y,hp:100,cool:0}))}
}
export type World=ReturnType<typeof fresh>
export const door=(s:Landmark)=>s.door??({x:s.x,y:s.y-6})
export function inside(p:Position,s:Landmark,w?:World){
 if(s.plan&&w){
  const scene=sceneOf(w)
  return !!scene&&planAt(scene,p)?.id===s.plan
 }
 return Math.abs(p.x-s.x)<7&&Math.abs(p.y-s.y)<6
}
export function clear(w:World,p:Position,car=false,ray=false){
 if(w.geo){
  const scene=sceneOf(w)
  return !!scene&&traversable(scene,w,p,p,car?'car':ray?'vision':'walk')
 }
 if(p.x<860||p.x>1130||p.y<880||p.y>1040)return false
 return !w.sites.some((s,i)=>{
 if(i===1)return false
 let x=Math.abs(p.x-s.x),y=p.y-s.y,r=car?1.5:.32
 if(ray&&Math.abs(y)>5.67&&Math.abs(x-4)<1)return false
 return x<7+r&&Math.abs(y)<6+r&&(car||x>7-r||y>6-r||(y< -6+r&&(!s.open||x>1.3)))
 })
}
export function visible(w:World,a:Position,b:Position,windows=true,geometry?:VisionMemo){
 if((a.level??0)!==(b.level??0)||(a.track?.deck??0)!==(b.track?.deck??0))return false
 if(w.geo){
  const scene=sceneOf(w)
  return !!scene&&traversable(scene,w,a,b,windows?'vision':'hand','',geometry)
 }
 const n=Math.ceil(dist(a,b)*4)
 for(let i=1;i<n;i++)if(!clear(w,{x:a.x+(b.x-a.x)*i/n,y:a.y+(b.y-a.y)*i/n},false,windows))return false
 return true
}
export function move(w:World,p:Position,d:Point,speed:number,car=false,tiles?:RegionStream,cart=false){
 if(!d.x&&!d.y)return
 if(w.geo){
  const scene=sceneOf(w)
  if(scene)moveInScene(scene,w,p,d,speed,car,cart,tiles,undefined,cfg.hz)
  return
 }
 const {x,y}=movementTarget(p,d,speed,cfg.hz)
 if(clear(w,{x,y:p.y},car))p.x=x
 if(clear(w,{x:p.x,y},car))p.y=y
}
export const caseSpot=(w:World)=>sceneOf(w)?.map.case??({x:w.sites[4].x+3,y:w.sites[4].y})
export const serviceSpot=(w:World)=>sceneOf(w)?.map.service??w.sites[4]
export const loadWatts=circuitLoad
export const cooling=(w:World)=>w.power&&w.fridge&&w.charge>0
export const ready=(w:World)=>cooling(w)&&w.radio
export function target(w:World,id?:string){
 if(w.sent&&id){
 const g=mission(w,id),p=w.players[id],s=w.sites[g.i]
 if(g.i===-1){
   const room=w.sites.find((r,i)=>i!==1&&!r.open&&inside(g.p,r,w)&&!inside(p,r,w))
   if(room)return {...g,p:door(room)}
 }
 if(s&&g.i!==1&&!inside(p,s,w)&&!s.open)return {...g,p:door(s)}
 return g
 }
 let i=!w.sites[0].empty?0:!w.sites[2].empty?2:!w.fixed?1:!w.sites[3].empty?3:!w.sites[4].empty?4:0
 const player=id?w.players[id]:undefined
 if(i===4&&w.caseTaken&&(player?.bag.clinic_12||w.lost?.clinic_12))i=0
 if(i===0&&w.sites[0].empty&&!w.caseTaken&&(!player?.bag.power_05||Object.values(w.players).filter(a=>a.online).length===1))i=4
 let s=w.sites[i]
 const needed=i===1?'auto_01':i===0&&s.empty&&!w.power&&!player?.bag.clinic_12?'power_05':i===0&&w.caseTaken&&!w.stored&&w.power?'clinic_12':''
 const me=id?w.players[id]:undefined
 if(me){
 const room=w.sites.find((r,j)=>j!==1&&inside(me,r,w)&&r!==s)
 if(room&&!(needed&&w.lost?.[needed]&&!me.bag[needed]&&inside(w.lost[needed],room,w)))
  return {i:w.sites.indexOf(room),p:room.open?room.outside??{x:room.x,y:room.y-8}:door(room),text:'Выйти через дверь'}
 if(needed&&!me.bag[needed]){
 const left=w.lost?.[needed]
 if(left)return {i,p:left,text:'Забрать '+title(needed)+' · I → Рядом или Груз'}
 const locked=w.dead.find(b=>b.bag[needed]&&!movable(b))
 if(locked)return {i,p:locked,text:locked.down?'Помочь напарнику с грузом · H':locked.converted?'Груз у обращённого':locked.stretcher?'Груз на носилках · снять тело сзади':'Тело с грузом перемещают'}
 const pack=w.dead.find(b=>b.bag[needed])||Object.values(w.players).find(a=>!a.online&&a.bag[needed])
 if(pack)return {i,p:pack,text:'Забрать груз из рюкзака'}
 if(Object.values(w.players).some(a=>a.bag[needed]))return {i,p:s,text:'Груз у напарника'}
 }
 }
 
 if(i===4&&me&&inside(me,s,w)&&!w.sites[4].empty&&sceneOf(w)?.map.service)
  return {i,p:serviceSpot(w),text:'Сервисная тележка · технический узел'}
 if(i===4&&me&&inside(me,s,w)&&!w.caseTaken&&(s.empty||dist(me,caseSpot(w))<1.6))return {i,p:caseSpot(w),text:'Забрать термокейс'}
 if(i===0&&s.empty){
 const text=w.sent?w.spoiled?'Врач остался в больнице':'Врач в пути':me?.bag.clinic_12&&!me.bag.power_05?'Положить кейс в холодильник':!w.power?'Подключить блок':!w.charge?'Подзарядить блок':!ready(w)?'Включить холодильник и радио':!w.stored?'Доставить препараты':'Передать сигнал'
 return {i,p:(s.open||w.geo)&&me&&inside(me,s,w)?s:door(s),text}
 }
 return {i,p:i===1||(s.open&&(!me||inside(me,s,w)))||!!(w.geo&&me&&inside(me,s,w))?s:door(s),text:w.sent?'Врач на связи':w.power?'Передать сигнал':!w.sites[0].empty?'Взять ключ и приёмник':['Подключить блок','Починить фургон','Найти батарею','Забрать рацию','Забрать резервный блок'][i]}
}
// Одноразовые контейнеры переходят из ревизии 0 в 1 при опустошении.
function withinReach(w:World,p:Position,q:Position,reach=cfg.reach){
 return dist(p,q)<=(w.geo?Math.min(1.4,reach):reach)&&visible(w,p,q,false)
}
function extraChest(w:World,p:Position){
 const scene=sceneOf(w)
 if(!scene)return
 const plan=planAt(scene,p)
 if(!plan?.access||siteFor(w,plan.id)||w.geo!.changes[plan.id]?.empty||!withinReach(w,p,plan.access))return
 return plan
}
export function doorRequest(w:World,id:string){
 const p=w.players[id]
 if(inAnyVehicle(w,id))return
 const door=nearbyDoor(w,p)
 if(door&&w.geo)return {id:door.id,open:isOpen(w,door),rev:w.geo.changes[door.id]?.rev??0}
}
export function lootRequest(w:World,id:string){
 const p=w.players[id]
 if(inAnyVehicle(w,id))return
 if(w.geo&&nearbyDoor(w,p))return
 const s=w.sites.find((s,i)=>i!==1&&!s.empty&&withinReach(w,p,i===4?serviceSpot(w):s))??extraChest(w,p)
 if(!s||dist(p,caseSpot(w))<1.6&&!w.caseTaken)return
 if(w.dead.some(b=>movable(b)&&dist(p,b)<2&&visible(w,p,b,false))||
 Object.values(w.players).some(a=>!a.online&&Object.values(a.bag).some(Boolean)&&dist(a,p)<2&&visible(w,p,a,false)))return
 return {site:s.id,revision:0}
}
const profile=data.loot.find(l=>l.id==='secure_locker')!
export function locker(seed:string,tutorial=false){
 let state=2166136261
 for(const c of seed)state=Math.imul(state^c.charCodeAt(0),16777619)
 function random(){
 state=(state+0x6d2b79f5)|0
 let x=Math.imul(state^(state>>>15),state|1)
 x^=x+Math.imul(x^(x>>>7),x|61)
 return ((x^(x>>>14))>>>0)/4294967296
 }
 const result:string[]=[]
 if(random()>=data.secureLocker.fullStationProbability||random()>=profile.nonEmpty)return result
 const [min,max]=profile.draws
 const count=min+Math.floor(random()*(max-min+1))
 const weights=Object.entries(profile.weights).filter(([id])=>!tutorial||id!=='ranged_01')
 const total=weights.reduce((sum,[,weight])=>sum+Number(weight),0)
 for(let i=0;i<count;i++){
 let n=random()*total
 for(const [id,weight] of weights){
 n-=Number(weight)
 if(n<0){
 result.push(id==='ranged_01'&&result.includes(id)?data.secureLocker.duplicateReplacement:id)
 break
 }
 }
 }
 return result
}
/** Shared server-owned vehicle operation. Default E keeps its existing
 * priority; an explicitly selected V wheel ticket can address the van
 * without retargeting an unrelated E action. */
function vehicleInteraction(w:World,id:string,occupant:boolean):(PrimaryTicket & {run:()=>unknown})|undefined{
 const p=w.players[id],van=w.sites[1]
 if(!p||p.hp<=0||p.vital.drag)return
 const doorSeat=vanDoorSeat(w,p)
 if(occupant){
 if(inVan(w,id)){
  const seat=passengerSeat(w,id),rolling=seat!==undefined&&Math.abs(van.speed??0)>.05,belt=beltExitReason(w,id),exit=rolling||belt?undefined:vanExitPoint(w,id)
  return {context:contextId('exit-vehicle',van.id,seat??0,rolling,!!exit,...(belt?[belt]:[])),label:belt??(rolling?'Выход после остановки':exit?(seat===undefined&&vanHeatLocked(w)?'Выйти · дать мотору остыть':seat===undefined&&electricalStalled(w)?'Выйти · пропала зарядка':seat===undefined&&oilStalled(w)?'Выйти · проверьте масло':seat===undefined&&vanFeedStalled(w)?'Выйти · проверьте подачу и зажигание':'Выйти'):'Нет места для выхода'),reason:belt??(rolling?'Дождитесь полной остановки':exit?undefined:'Сначала остановитесь там, где есть свободный проход'),run:()=>leaveVan(w,id)}
 }
 if(w.geo&&w.driver&&!vanLocked(w)&&nearVanHull(w,p,1.1)&&visible(w,p,van,false)){
  const reason=doorSeat===0?'Место водителя занято':doorSeat===undefined?'Подойдите к пассажирской двери':passengerReason(w,id,doorSeat)
  return {context:contextId('board-passenger',van.id,seatRevision(w),doorSeat,reason),label:reason||'Сесть пассажиром · '+vanSeatLabel[doorSeat as 1|2],reason:reason||undefined,run:()=>{if(doorSeat===1||doorSeat===2)boardPassenger(w,id,doorSeat)}}
 }
  return
 }
 if(w.geo&&!w.driver&&towFollower(w,'van')&&nearVanHull(w,p,1.1)&&visible(w,p,van,false))return {context:contextId('van-towed',van.id,seatRevision(w)),label:'Фургон на буксире',reason:'Отсоедините трос через V',run:()=>{}}
 const lockedVan=vanLockedPrompt(w,id);if(lockedVan)return lockedVan
 if(w.geo&&!w.driver&&liftedVehicle(w)&&nearVanHull(w,p,1.1)&&visible(w,p,van,false))return {context:contextId('van-jack',van.id,liftedVehicle(w)),label:'Фургон на домкрате',reason:'Завершите работу через V',run:()=>{}}
 if(w.geo&&!w.driver&&(doorSeat===1||doorSeat===2)&&visible(w,p,van,false)){
  const reason=passengerReason(w,id,doorSeat)
  return {context:contextId('board-passenger',van.id,seatRevision(w),doorSeat,reason),label:reason||'Сесть пассажиром · '+vanSeatLabel[doorSeat],reason:reason||undefined,run:()=>boardPassenger(w,id,doorSeat)}
 }
 if(dist(p,van)<3.2&&!w.driver&&visible(w,p,van)){
 if(w.geo&&doorSeat!==0)return {context:contextId('driver-door',van.id,seatRevision(w)),label:'Подойдите к левой водительской двери',reason:'Место водителя доступно у передней левой двери',run:()=>{}}
 const repair=p.bag.auto_01&&p.bag.tools_04,hasFuel=vanHasFuel(w),fault=starterFailed(w),hot=vanHeatLocked(w)
 const battery=batteryFailure(w),ready=w.geo?!battery:w.fixed,replace=!ready&&!!repair,lube=oilFailure(w),feed=vanFeedRead(w).feedFault
 const problem=battery==='broken'?'АКБ разрушена':battery==='missing'?'Нет батареи':w.fixed?'АКБ разряжена':'Нужна батарея из мастерской'
 return {context:contextId('van',van.id,seatRevision(w),ready,!!repair,hasFuel,fault,hot,battery,lube,feed),label:ready?(hot?'Двигатель перегрет':lube==='oil'?'Нет давления масла':lube==='engine'?'Двигатель повреждён':fault?'Двигатель не схватывает':feed?feedReason(feed):hasFuel?'Сесть за руль':'Нет топлива · заправьте фургон'):replace?'Установить батарею':problem,
  reason:ready&&hot?'Дайте мотору остыть · проверьте охлаждение':ready&&lube?'Проверьте смазку и ресурс мотора в капоте':ready&&fault?'Щелчок под капотом · удерживайте E для осмотра':ready&&feed?'Осмотрите свечи и насос под капотом':ready&&!hasFuel?'Нет топлива · используйте ёмкость с бензином':!ready&&!replace?(w.geo?'Осмотрите капот · зарядите или замените АКБ':problem):undefined,run:()=>{
 if(ready){if(hasFuel)boardVan(w,id)}
 else if(replace){readyActor(w,id);installSource(w,id,'auto_01')}
 }}}
}
export function quickVehicleInteraction(w:World,id:string){
 if(ridingBicycle(w,id))return bicycleInteraction(w,id)
 const a=roadInteraction(w,id)??vehicleInteraction(w,id,true)??vehicleInteraction(w,id,false)
 return a?{...a,context:contextId('quick-vehicle',a.context)}:undefined
}
const quickVehicleToken=(value:unknown)=>typeof value==='string'&&value.startsWith('["quick-vehicle",')
function chosenInteraction(w:World,id:string,token:unknown){
 if(ridingBicycle(w,id))return bicycleInteraction(w,id)
 if(beltToken(token))return beltPrompt(w,id)
 if(roadCrankToken(token))return roadCrankPrompt(w,id)
 if(vanCrankToken(token))return vanCrankPrompt(w,id)
 if(quickRoadPanelOpenToken(token))return roadServicePanelPrompt(w,id,true)
 if(quickRoadPanelCloseToken(token))return roadServicePanelPrompt(w,id,false)
 if(quickHoodOpenToken(token))return vanHoodPrompt(w,id,true,false)
 if(quickHoodCloseToken(token))return vanHoodPrompt(w,id,true,true)
 return quickVehicleToken(token)?quickVehicleInteraction(w,id):interaction(w,id)
}
export function interaction(w:World,id:string,options?:Option[]):(PrimaryTicket & {run:()=>unknown})|undefined{
 const p=w.players[id],van=w.sites[1]
 if(p.hp<=0||p.vital.drag)return
 if(ridingBicycle(w,id))return bicycleInteraction(w,id)
 if(p.vital.crateGrip)return {context:contextId('crate-release',p.vital.crateGrip.root,p.vital.crateGrip.side),label:'Отпустить ящик',run:()=>releaseCrateGrip(w,id)}
 if(p.packing)return {context:contextId('cancel-inventory',p.packing.start,p.packing.label),label:'Прервать действие',run:()=>stopInventory(w,id)}
 if(p.job)return {context:contextId('cancel-room',p.job.subject,p.job.op,p.job.start,p.job.rev),label:'Прервать действие',run:()=>cancelRoomJob(w,p)}
 const ownBike=bicycleInteraction(w,id);if(ownBike&&!inAnyVehicle(w,id))return ownBike
 const occupant=roadInteraction(w,id)??vehicleInteraction(w,id,true)
 if(occupant)return occupant
 const departed=Object.entries(w.players).find(([,a])=>!a.online&&Object.values(a.bag).some(Boolean)&&dist(a,p)<2&&visible(w,p,a,false))
 if(departed)return {context:contextId('recover-offline',departed[0]),label:'Забрать вещи ушедшего героя',run:()=>{
  readyActor(w,id)
  const [holder,offline]=departed
  const mag=offline.magDef??'ammo_08'
  if(magazineSpec(mag)&&(offline.inserted||offline.hand>=0))
   packLoadedMagazine(w.store!,holder,mag,offline.hand>=0?offline.hand:offline.ammo-Number(offline.chamber))
  stripWeapon(offline);recoverOffline(w,id,holder)
 }}
 const body=w.dead.find(b=>movable(b)&&dist(p,b)<2&&visible(w,p,b,false))
 if(body)return {context:contextId('recover-body',body.root,body.record,body.x,body.y,body.level),label:'Поднять рюкзак',run:()=>{readyActor(w,id);recover(w,id,body)}}
 if(w.geo){
  const entry=nearbyDoor(w,p)
  if(entry){
   if(w.geo.interiors){
    const choices=options?options.filter(o=>o.subject===entry.id):portalOptions(w,id,entry)
    return roomPrompt(w,id,choices.find(o=>!o.manual)??choices[0])
   }
   const open=isOpen(w,entry)
   return {context:contextId('portal',entry.id,open,w.geo.changes[entry.id]?.rev??0),label:open?'Закрыть дверь':'Открыть дверь',run:()=>{
    if(isOpen(w,entry)!==open||open&&(!doorwayFree(entry,[...Object.values(w.players),...w.mobs])||!crateDoorwayFree(w,entry)))return
    setOpen(w,entry,!open)
   }}
  }
  // The shared plan cache uses the same access point and revision as lootRequest.
  // In a furnished interior the immediate room action takes precedence.
  const plan=extraChest(w,p)
  if(plan&&(!w.geo.interiors||!defaultRoomOption(w,id,options)))return {context:contextId('search-plan',plan.id,w.geo.changes[plan.id]?.rev??0),label:'Обыскать • '+roleName(plan.uses[0]?.kind),run:()=>{
   if(w.geo!.changes[plan.id]?.empty)return
   change(w,plan.id,{empty:true})
   readyActor(w,id)
   const roll=stream(w.store!.seed,'supplies',plan.id)()
   const kind=plan.uses[0]?.kind
   grant(w,id,['ward','clinic','pharmacy'].includes(kind)?'med_01':kind==='car_repair'?'tools_04':roll<.5?'drink_01':'pantry_07',1)
  }}
 }
 for(const [i,s] of w.sites.entries()){
 if(i===1)continue
 if(!w.geo&&dist(p,door(s))<2.35)return {context:contextId('legacy-door',s.id,s.open),label:s.open?'Закрыть дверь':'Открыть дверь',run:()=>{
 if(s.open&&[...Object.values(w.players),...w.mobs].some(a=>Math.abs(a.x-s.x)<1.7&&Math.abs(a.y-s.y+6)<.4))return
 s.open=!s.open}}
 if(i===4&&!w.caseTaken&&withinReach(w,p,caseSpot(w),1.6))return {context:contextId('case',s.id),label:'Взять термокейс • холод на 6 ч',run:()=>{
 if(w.caseTaken)return
 readyActor(w,id);takeSite(w,id,4,true)
 }}
 if(!withinReach(w,p,i===4?serviceSpot(w):s))continue
 if(i===4&&!s.empty)return {context:contextId('reserve',s.id),label:'Взять резервный блок • 9 кг',run:()=>{if(s.empty)return;readyActor(w,id);takeSite(w,id,4)}}
 if(i>=5&&!s.empty)return {context:contextId('search-site',s.id),label:w.geo?.interiors?"Обыскать запас объекта":"Обыскать дом",run:()=>{if(s.empty)return;readyActor(w,id);s.empty=true;grant(w,id,i%2?"drink_01":"pantry_07",1)}}
 if(!s.empty)return {context:contextId('search-site',s.id),label:(w.geo?.interiors?'Обыскать запас задания · ':'Обыскать • ')+localNames(w)[i],run:()=>{if(s.empty)return
  readyActor(w,id)
  if(takeSite(w,id,i)&&i===3&&!w.geo?.interiors)
   for(const item of locker(w.store!.seed+'|police',true))grant(w,id,item,1)}}
 if(!i){
 if(!w.power&&p.bag.power_05)return {context:contextId('install-block',s.id),label:'Подключить блок • 600 Вт·ч',run:()=>{readyActor(w,id);installSource(w,id,'power_05')}}
 if(!w.stored&&p.bag.clinic_12)return {context:contextId('store-case',s.id),label:'Убрать кейс в холодильник',run:()=>{
 readyActor(w,id);putCase(w,id)
 }}
 if(w.power&&!w.charge)return {context:contextId('emergency-power',s.id),label:'Аварийная подзарядка • 60 Вт·ч',run:()=>{w.charge=60}}
 if(!w.sent&&w.stored&&ready(w))return {context:contextId('send-signal',s.id),label:'Выйти в эфир',run:()=>{w.sent=true}}
 }
 }
 const job=missionAction(w,id)
 if(job){
  const goal=mission(w,id).p
  if(visible(w,p,goal,false))return {...job,context:contextId('campaign',job.label,goal.x,goal.y,(goal as Position).level)}
 }
 if(w.geo?.interiors){
  const pump=(options??pumpOptions(w,id)).find(v=>v.subject.startsWith('fuel/')&&v.op==='fuel-inspect')
  if(pump)return roomPrompt(w,id,pump)
 }
 if(w.geo&&!w.driver&&towFollower(w,'van')&&nearVanHull(w,p,1.1)&&visible(w,p,van,false))return {context:contextId('van-towed',van.id,seatRevision(w)),label:'Фургон на буксире',reason:'Отсоедините трос через V',run:()=>{}}
 const lockedVan=vanLockedPrompt(w,id);if(lockedVan)return lockedVan
 if(w.geo&&p.online&&nearVanRear(w,p)&&visible(w,p,van,false)){
 return {context:contextId('van-cargo',van.id),label:'Багажник · грузовой отсек',run:()=>{}}
 }
 const hood=vanHoodPrompt(w,id);if(hood)return hood
 const parked=vehicleInteraction(w,id,false)
 if(parked)return parked
 if(w.geo?.interiors)return roomPrompt(w,id,defaultRoomOption(w,id,options))
}
/** Optional new-client E intent: compare with the authoritative current
 * primary before invoking action(). Never execute a client-supplied target. */
export function matchesPrimaryContext(w:World,id:string,token:unknown){
 const p=w.players[id]
 if(typeof token!=='string'||token.length>2048||!p?.online||p.hp<=0||p.vital.down||p.vital.deceased||
    p.vital.job||p.vital.drag||p.wake||p.push||p.swing||p.packing||p.job||p.vehicleBeltWork||p.reloading||p.clearJam||
    p.cycleWeapon||p.singleLoad||p.longReload||p.magPrep||
    w.mobs.some(m=>m.grasp?.target===id||m.grab?.target===id))return false
 const a=chosenInteraction(w,id,token)
 return !!a&&a.context===token&&!a.reason&&!a.intent
}
export function canGive(w:World,from:string,to:string,item:string){
 const a=w.players[from],b=w.players[to]
 if(!a?.online||!b?.online||a===b||a.hp<=0||b.hp<=0||a.vital.crateGrip||b.vital.crateGrip||a.vital.job||b.vital.job||a.wake||b.wake||a.packing||b.packing||inAnyVehicle(w,from)||inAnyVehicle(w,to)||ridingBicycle(w,from)||ridingBicycle(w,to)||
 !(a.bag[item]>0)||dist(a,b)>2.5||!visible(w,a,b,false))return false
 if(['ranged_01','ammo_01','ammo_08'].includes(item)&&(a.reloading||a.progress||item==='ranged_01'&&(a.inserted||a.ammo)))return false
 if(['clinic_05','clinic_06','clinic_12'].includes(item))return false
 readyActor(w,from);readyActor(w,to)
 return handover(w,from,to,item,true)
}
export function give(w:World,id:string,item:string){
 const to=Object.keys(w.players).filter(k=>canGive(w,id,k,item))
 .sort((a,b)=>dist(w.players[id],w.players[a])-dist(w.players[id],w.players[b]))[0]
 if(!to)return
 w.offers=w.offers.filter(o=>o.from!==id&&o.to!==to)
 const instance=carrying(w.store!,id,item)!
 w.offers.push({from:id,to,item,instance:instance.id,itemRev:instance.rev,until:w.t+300,serial:++w.exchange})
}
export function answer(w:World,id:string,serial:number,accept:boolean){
 const o=w.offers.find(o=>o.to===id&&o.serial===serial)
 if(!o)return false
 w.offers=w.offers.filter(x=>x!==o)
 if(!accept||o.until<=w.t||!canGive(w,o.from,id,o.item))return false
 if(!o.instance||w.store!.items[o.instance]?.rev!==o.itemRev)return false
 return handover(w,o.from,id,o.item,false,o.instance)
}
export function bed(w:World){return sceneOf(w)?.map.cot??{x:w.sites[0].x+3,y:w.sites[0].y+3}}
export function canSleep(w:World,p:Hero){
 const portable=bedAt(w,p),site=portable?!rescueBedReserved(w,portable.id)&&dist(p,portable)<=.4&&!Object.values(w.players).some(other=>other!==p&&other.online&&other.wake>0&&bedAt(w,other)?.id===portable.id)&&(sheltered(w,p)||conditions(w).rain<.35):withinReach(w,p,bed(w),2.4)||!!usableBed(w,p)||!!tentAt(w,p)
 return p.hp>0&&!p.vital.drag&&!p.vital.crateGrip&&site&&!p.body.some(b=>b.loss)&&p.food>5&&p.water>5&&
 !w.mobs.some(z=>dist(z,p)<10&&visible(w,z,p))&&!w.campaign.carrier
}
export function beginSleep(w:World,id:string,subject?:string|false){
 const p=w.players[id];if(!p||!canSleep(w,p))return false
 // Positive native cot receipt only: preserve the old sleep eligibility and
 // portable precedence. Explicit portable/tent actions never acquire a cot.
 const eligible=subject!==false&&!bedAt(w,p)?nearbyFixtures(w,p).filter(v=>v.kind==='cot'&&
  (!v.binding||v.binding==='bed'&&withinReach(w,p,bed(w),2.4))&&!rescueBedReserved(w,v.id)):undefined
 const cot=typeof subject==='string'?eligible?.find(v=>v.id===subject):eligible?.[0]
 p.wake=w.t+4*hour;rememberAuthoredRest(p,cot);startRestSanitation(w,p);return true
}
export function action(w:World,id:string,key:string,aim:Point,head=false,zone?:HitZone,random=Math.random,reloadChoice?:unknown,expectedContext?:unknown){
 const p=readyActor(w,id)
 if(key==='Escape'&&cancelBeltWork(w,id))return
 // Recheck after the inventory's authoritative normalization, before a
 // key can cancel a job or execute any newly available primary.
 if(key==='KeyE'&&expectedContext!==undefined&&!matchesPrimaryContext(w,id,expectedContext))return false
 if(ridingBicycle(w,id)){if(key==='KeyE'&&p.hp>0)bicycleInteraction(w,id)?.run();return}
 if(p.vital.crateGrip){if(key==='Escape'||key==='KeyE')releaseCrateGrip(w,id);return}
 // Passengers read the map, but cannot move, shoot, loot or operate the
 // roadside world through the closed cabin. E is the sole boarding exit.
 if(passengerSeat(w,id)!==undefined||roadSeat(w,id)){
  if(key==='KeyE'&&p.hp>0){chosenInteraction(w,id,expectedContext)?.run();if(!inAnyVehicle(w,id))emit(w,{x:p.x,y:p.y,level:p.level,track:p.track,t:w.t,type:'use',action:'vehicle-exit',radius:3})}
  return
 }
 // Space is continuous service braking only for a seated driver; never
 // dispatch a push from the original campaign cab.
 if(key==='Space'&&inAnyVehicle(w,id))return
 if(p.vital.job){delete p.vital.job;p.vital.revision++;if(key!=='hit')return}
 if(p.hp<=0)return
 if(p.swing){if(key==='Escape')delete p.swing;return}
 if(p.clearJam){delete p.clearJam;if(key==='KeyR'||key==='Escape')return}
 if(p.cycleWeapon){delete p.cycleWeapon;if(key==='KeyR'||key==='Escape')return}
 if(p.singleLoad){delete p.singleLoad;if(key==='KeyR'||key==='Escape')return}
 if(p.longReload){delete p.longReload;if(key==='KeyR'||key==='Escape')return}
 if(p.magPrep){delete p.magPrep;if(key==='KeyR'||key==='Escape')return}
 if(p.vital.drag){if(key==='Escape'||key==='KeyE')releaseDrag(w,p);return}
 if(p.wake){p.wake=0;return}
 if(p.push){if(key==='Escape')delete p.push;return}
 if(p.packing){stopInventory(w,id);if(key!=='hit')return}
 if(p.job){cancelRoomJob(w,p);if(key!=='hit')return}
 if(key==='Escape')return
 if(p.reloading){
 if(key==='KeyR'||key==='hit')interrupt(p)
 if(key!=='hit')return
 }
 if(key==='KeyL'){observe(w,id);return}
 if(key==='KeyT'&&beginSleep(w,id)){emit(w,{x:p.x,y:p.y,level:p.level,track:p.track,t:w.t,type:'use',action:'rest',radius:2});return}
 function sound(type:string,pos:Point=p,radius?:number,action?:string){emit(w,{x:pos.x,y:pos.y,type,t:w.t,level:p.level,...(pos===p&&p.track?{track:p.track}:{}),radius,...(action?{action}:{})})}
 if(key==='KeyE'){const a=chosenInteraction(w,id,expectedContext);if(a){const seated=inAnyVehicle(w,id);a.run();if(!('intent' in a)&&!anyHoodToken(a.context)&&!anyRoadPanelToken(a.context)&&!roadCrankToken(a.context)&&!vanCrankToken(a.context)&&!beltToken(a.context)){const after=inAnyVehicle(w,id);sound('use',p,seated!==after?3:undefined,seated!==after?(after?'vehicle-enter':'vehicle-exit'):undefined)}}}
 if(w.power&&withinReach(w,p,w.sites[0])){
 const c=w.campaign
 if((key==='Digit4'||key==='Digit5')&&w.sent&&!c.won&&!c.carrier&&!c.cargo&&c.uptime>=4*hour&&!c.scheduled)
 c.scheduled=w.t+(key==='Digit4'?hour/4:hour)
 if(key==='Digit1'){w.fridge=!w.fridge;electrical(w,id,'fridge');sound('use',p,undefined,'chill')}
 if(key==='Digit3'){w.lamps=!w.lamps;electrical(w,id,'lamps');sound('use',p,undefined,'light')}
 if(key==='Digit2'){w.radio=!w.radio;electrical(w,id,'radio');sound('use',p,undefined,'listen')}
 }
 if(w.geo){
  if(key==='KeyF'){shortcut(w,id,['power_13','power_14','power_12','utility_05']);return}
  if(key==='KeyV'){shortcut(w,id,['drink_01','drink_02','camp_06','drink_11']);return}
  if(key==='KeyB'){shortcut(w,id,['pantry_07']);return}
  if(key==='KeyH'){shortcut(w,id,['med_01','med_14','med_12']);return}
 }
 if(key==='KeyF')p.light=!p.light
 if(key==='KeyV'&&p.water<=99&&p.bag.drink_01){
 if(remove(w,id,'drink_01')){p.water=Math.min(100,p.water+20);sound('use',p,undefined,'drink')}
 }
 if(key==='KeyB'&&p.food<=99&&p.bag.pantry_07){
 if(remove(w,id,'pantry_07')){p.food=Math.min(100,p.food+15);sound('use',p,undefined,'eat')}
 }
 if(key==='KeyH'&&p.bag.med_01){
 const zone=p.body.reduce((a,b)=>a.loss>=b.loss?a:b)
 if(zone.loss&&remove(w,id,'med_01')){zone.bandaged=true;zone.loss=0;zone.remaining=0;sound('use',p,undefined,'dress')}
 }
 if(p.cool)return
 if(key==='Space'){startPush(w,id,aim);return}
 if(key==='KeyG'){const l=Math.min(1,14/(Math.hypot(aim.x,aim.y)||1))
 const q={x:p.x+aim.x*l,y:p.y+aim.y*l,level:p.level,track:p.track}
 if(clear(w,q)&&visible(w,p,q,false)){w.noise={...q,end:w.t+120};sound('noise',q);p.cool=20}}
 const heldTools=key==='KeyR'||key==='hit'?children(w.store!,personal(w.store!,id,'hands')):[]
 const heldGuns=heldTools.filter(v=>definition(v.definitionId).tag==='ranged')
 const selected=p.gunId??(p.ammo>0?carrying(w.store!,id,'ranged_01')?.id:undefined)
 const wrongGun=heldGuns.length>0&&!!selected&&!heldGuns.some(v=>v.id===selected)
 if(key==='KeyR'){
  const chosen=reloadChoice===undefined?undefined:selectedReloadSource(w,id,reloadChoice)
  if(reloadChoice!==undefined&&!chosen){notify(w,id,'Источник изменился · выберите снова');return}
  if(chosen&&(p.progress||p.reloading||p.ammo>0&&!p.chamber)){notify(w,id,'Сначала завершите подготовку оружия · R');return}
  if(wrongGun){notify(w,id,'Другое оружие заряжено · сначала разрядите его');return}
  const stuck=firearm(w,id)
  if(chosen&&(stuck?.jammed||stuck?.needsCycle&&p.ammo>0)){notify(w,id,'Сначала подготовьте оружие · R');return}
  if(stuck?.jammed&&stuck.durability>0){
   p.clearJam={gun:stuck.id,until:w.t+30,hp:p.hp}
   emit(w,{x:p.x,y:p.y,level:p.level,type:'use',action:'load',radius:4,t:w.t})
   return
  }
  if(stuck?.needsCycle&&stuck.durability>0&&p.ammo>0){
   p.cycleWeapon={gun:stuck.id,until:w.t+12,hp:p.hp}
   delete p.notice
   return
  }
  if(stuck&&['ranged_02','ranged_03','ranged_04','ranged_06'].includes(stuck.definitionId)&&stuck.durability>0&&!(p.ammo>0&&!p.chamber)){
   const s=w.store!,spec=weaponInfo(w,id)
   if(p.ammo>=spec.capacity){notify(w,id,'Оружие заряжено');return}
   const clip=stuck.definitionId==='ranged_06'?magazineSpare(w,id,'ammo_11',true):undefined
   const source=chosen??(clip?.magRounds?clip:looseRounds(s,id,spec.round)[0])
   if(!source){notify(w,id,'Нет подходящих боеприпасов');return}
   const kind=source.definitionId==='ammo_11'?'clip':'round'
   p.singleLoad={gun:stuck.id,source:source.id,gunRev:stuck.rev,sourceRev:source.rev,hp:p.hp,start:w.t,until:w.t+Math.ceil(cfg.hz*(kind==='clip' ? .9 : .5)),kind}
   delete p.notice
   return
  }
  if(stuck&&['ranged_05','ranged_07','ranged_08'].includes(stuck.definitionId)&&stuck.durability>0&&p.ammo>0&&!p.chamber&&p.inserted){
   if(!supportHandAvailable(w,id)){notify(w,id,'NEED_HANDS');return}
   const loaded=personal(w.store!,id,'loaded'),mag=children(w.store!,loaded).find(v=>v.definitionId===weaponInfo(w,id).mag)
   if(mag){
    const start=w.t-Math.round(cfg.hz*1.35)
    p.longReload={gun:stuck.id,source:mag.id,gunRev:stuck.rev,sourceRev:mag.rev,hp:p.hp,start,until:start+Math.ceil(cfg.hz*2.05),committed:true,removed:true,stowed:true,drawn:true}
    delete p.notice
    return
   }
  }
  if(stuck&&['ranged_05','ranged_07','ranged_08'].includes(stuck.definitionId)&&stuck.durability>0&&!(p.ammo>0&&!p.chamber)){
   const spec=weaponInfo(w,id),mag=chosen??magazineSpare(w,id,spec.mag,true)
   if(mag?.definitionId===spec.mag&&!(mag.magRounds??0)){
    if(!supportHandAvailable(w,id)){notify(w,id,'NEED_HANDS');return}
    if(!looseRounds(w.store!,id,spec.round).length){notify(w,id,'Нет подходящих боеприпасов');return}
    p.magPrep={gun:stuck.id,source:mag.id,gunRev:stuck.rev,sourceRev:mag.rev,hp:p.hp,start:w.t,until:w.t+Math.ceil(cfg.hz*.5)}
    delete p.notice
    return
   }
   if(mag?.definitionId===spec.mag&&(mag.magRounds??0)>0){
    if(!supportHandAvailable(w,id)){notify(w,id,'NEED_HANDS');return}
    const hand=reloadHand(w,id)
    if(hand.contents.length&&(p.inserted||hand.contents[0]!==mag.id)){
     const code=stowReloadHand(w,id)
     if(code){notify(w,id,code);return}
    }
    const drawn=mag.parent===hand.id
    const start=w.t-Math.round(cfg.hz*(p.inserted?0:drawn?1:.75))
    p.longReload={gun:stuck.id,source:mag.id,gunRev:stuck.rev,sourceRev:mag.rev,hp:p.hp,start,until:start+Math.ceil(cfg.hz*2.05),committed:false,removed:!p.inserted,stowed:!p.inserted,drawn}
    delete p.notice
    return
   }
  }
  if(stuck&&['ranged_05','ranged_07','ranged_08'].includes(stuck.definitionId)&&stuck.durability>0&&!(p.ammo>0&&!p.chamber)){
   notify(w,id,'Нужен совместимый запасной магазин');return
  }
  if(p.gunId&&w.store?.items[p.gunId]?.definitionId!=='ranged_01'){
   const code=loadWeapon(w,id,chosen)
   if(code)notify(w,id,code)
   else delete p.notice
  }else{
   const problem=firearm(w,id)?.durability===0?'Оружие сломано':pistolReloadIssue(w,id)
   if(problem)notify(w,id,problem)
   else{
    if(!p.gunId){const gun=firearm(w,id);if(gun)p.gunId=gun.id}
    if(!p.progress&&!(!p.chamber&&p.inserted&&p.ammo))p.reloadMag=(chosen??pistolSpare(w,id))?.id
    beginReload(p,p.reloadMag?w.store!.items[p.reloadMag]?.magRounds??0:0,loosePistolRounds(w.store!,id).reduce((n,v)=>n+v.count,0))
    if(p.reloading)delete p.notice
   }
  }
  return
 }
 if(key==='hit'){
 if(aim.x||aim.y){
  const intended=Math.atan2(aim.y,aim.x)
  if(p.aiming)p.aimYaw=intended
  else p.weaponYaw=p.motion.yaw=intended
 }
 if(heldGuns.length>0&&(!p.ammo||!p.chamber||wrongGun)){
  emit(w,{x:p.x,y:p.y,level:p.level,type:'use',action:'load',radius:4,t:w.t})
  notify(w,id,wrongGun?'Другое оружие заряжено · сначала разрядите его':firearm(w,id)?.needsCycle?'Требуется передёрнуть затвор · R':'Пустой патронник · R зарядить');p.cool=5;return
 }
 const melee=!heldGuns.length?heldTools.find(v=>definition(v.definitionId).tag==='melee'):undefined
 if(melee){startSwing(w,id,melee,aim,zone??'torso');return}
 if(firearm(w,id)?.needsCycle){notify(w,id,'Требуется передёрнуть затвор · R');p.cool=5;return}
 if(p.progress&&!p.chamber)return
 const gun=p.ammo>0&&p.chamber,spec=weaponInfo(w,id)
 const fireAim=p.aiming?{x:Math.cos(p.weaponYaw),y:Math.sin(p.weaponYaw)}:aim
 if(gun){
 const length=Math.hypot(aim.x,aim.y)
 if(!length)return
 const muzzle={x:p.x+.85*fireAim.x/(Math.hypot(fireAim.x,fireAim.y)||1),y:p.y+.85*fireAim.y/(Math.hypot(fireAim.x,fireAim.y)||1),level:p.level,track:p.track}
 if(!shotClear(w,p,muzzle,spec.round==='ammo_06'||spec.round==='ammo_07'))return
 const condition=attemptShot(w,id)
 if(condition!=='ok'){
  emit(w,{x:p.x,y:p.y,level:p.level,type:'use',action:'load',radius:4,t:w.t})
  notify(w,id,condition==='jammed'?'Задержка оружия · R устранить':'Оружие сломано')
  p.cool=5;return
 }
 if(!spendRound(w,id))return
 p.ammo--
 const fired=firearm(w,id)
 if(p.ammo>0&&fired&&['ranged_04','ranged_06'].includes(fired.definitionId)){
  fired.needsCycle=true;touch(w.store!,fired);p.chamber=false
 }else p.chamber=p.ammo>0
 w.noise={x:p.x,y:p.y,end:w.t+50,level:p.level}}
 sound(gun?'shot':'hit',p,gun?spec.noise:7);p.cool=gun?Math.ceil(spec.cooldownMs/50*(level(p,'shooting')>=7?.86:1)):level(p,'melee')>=3?9:11
 const length=Math.hypot(aim.x,aim.y)||1
 const ray=(m:Point)=>{
 const dx=m.x-p.x,dy=m.y-p.y
 return dx*aim.x+dy*aim.y>0&&Math.abs(dx*aim.y-dy*aim.x)/length<=((head||zone==='head')?.18:.36)
 }
 if(gun){
  const directions=pelletDirections(fireAim,accuracy(p,spec.spread),spec.pellets,random)
  p.recoil=recoilAfterShot(p.recoil??0,spec.spread)
  if(spec.round==='ammo_06'||spec.round==='ammo_07'){
   launchProjectile(w,id,directions[0],spec.round==='ammo_06'?'arrow':'bolt',spec.damage,spec.range,head||zone==='head',zone??(head?'head':'torso'))
   return
  }
  const impacts=new Map<Mob,number>()
  for(const direction of directions){
   const shot=traceShot(w,id,direction,spec.range*3,head||zone==='head'),z=shot.target
   if(!z)continue
   const range=dist(p,z)
   const falloff=range<=spec.range?1:range<=spec.range*2?1-.45*(range-spec.range)/spec.range:.35
   impacts.set(z,(impacts.get(z)??0)+spec.damage/spec.pellets*falloff*shot.multiplier)
  }
  for(const [z,damage] of impacts){
   practice(w,id,{skill:'shooting',op:'hit',object:identifyMob(w,z),source:'Попадание'})
   hitBody(w,z,damage,zone??(head?'head':'torso'))
   if(z.hp<=0){releaseStock(w,z);populationDeath(w,z)}
  }
  if(impacts.size){w.mobs=w.mobs.filter(m=>m.hp>0);if([...impacts.keys()].some(z=>z.remains))followTurned(w)}
  return
 }
 const z=w.mobs.filter(m=>dist(m,p)<2.4&&(!zone||ray(m))&&visible(w,p,m,false)).sort((a,b)=>dist(p,a)-dist(p,b))[0]
 if(!z)return
 if(z.strike?.target===id&&!z.strike.hit&&w.t-z.strike.start<12){
  z.strike=undefined;z.cool=9
  practice(w,id,{skill:'melee',op:'parry',object:identifyMob(w,z),source:'Отражение удара'})
 }
 hitBody(w,z,34,zone??'torso')
 if(z.hp<=0){releaseStock(w,z);populationDeath(w,z)}
 w.mobs=w.mobs.filter(m=>m.hp>0)
 if(z.remains)followTurned(w)
 }}
export type Input=Point & {run:boolean,slow:boolean,quiet?:boolean,resist?:boolean,autoResist?:boolean,viewRadius?:number,nativeLivingView?:boolean,tiles?:RegionStream}
type Hero=ReturnType<typeof hero>
export function stepRoom(w:World,inputs:Map<string,Input>,detail?:SimDetail){
 if(!inputs.size)return
 const scale=!w.geo?20:inputs.size===1?12:8
 for(let i=0;i<scale;i++){
 const asleep=[...inputs.keys()].every(id=>w.players[id].wake>0)
 const preparing=w.campaign.uptime<4*hour
 const powered=w.charge>0,spoiled=w.spoiled
 tick(w,inputs,detail)
 if(!asleep||Object.values(w.players).some(p=>p.vital.down))return
 if((powered&&!w.charge)||spoiled!==w.spoiled||preparing&&w.campaign.uptime===4*hour||w.campaign.scheduled===w.t){
 for(const id of inputs.keys())w.players[id].wake=0
 return
 }
 if([...inputs.keys()].some(id=>!w.players[id].wake))return
 }
}
export function tick(w:World,inputs:Map<string,Input>,detail?:SimDetail){
 const prepareStart=detail?performance.now():0,prepareRev=detail?w.store?.rev??0:0
 const supplied=w.geo&&w.store?.equipment.power_15?advanceGenerator(w,w.power?loadWatts(w):0):false
 if(w.power&&!supplied){
 shedPower(w)
 w.charge-=loadWatts(w)/(3000*.9)
 if(w.charge<1e-8)w.charge=0
 }
 if(w.caseTaken&&!w.spoiled&&!w.sent&&!(w.stored&&cooling(w))){
  w.cold=Math.max(0,w.cold-coldLoss(w))
  if(w.cold===0)w.spoiled=true
 }
 w.t++
 const serviceRev=detail?w.store?.rev??0:0
 if(w.geo&&w.store&&w.t%20===0){advanceVanExhaust(w);const fuelEmpty=advanceVanFuelLeak(w),feed=advanceVanFeed(w),overheat=advanceVanCooling(w),electrical=advanceVanElectrical(w),oil=advanceVanOil(w),lights=advanceVanHeadlights(w);if(fuelEmpty||feed||overheat||electrical||oil||lights)parkVan(w);for(const v of w.roadVehicles??[]){advanceRoadExhaust(w,v);const fuelEmpty=advanceRoadFuelLeak(v),feed=advanceRoadFeed(w,v),hot=advanceRoadCooling(w,v),oil=advanceRoadOil(w,v),electrical=v.driver&&advanceRoadElectrical(w,v),lights=advanceRoadHeadlights(w,v);if(fuelEmpty||feed||hot||oil||electrical||lights)parkRoad(v)}}
 if(detail)detail.ledgerVehicleServiceRevAdds+=(w.store?.rev??0)-serviceRev
 advanceProjectiles(w)
 if(w.store&&w.t%20===0){const decayStart=detail?performance.now():0;decay(w);caravan(w);if(detail)detail.inventoryDecay+=performance.now()-decayStart}
 if(w.offers.length)w.offers=w.offers.filter(o=>o.until>w.t&&canGive(w,o.from,o.to,o.item))
 const campaignStart=detail?performance.now():0
 updateCampaign(w);w.events=w.events.filter(e=>w.t-e.t<8);emitRunningVehicleMotor(w)
 if(detail)detail.campaign+=performance.now()-campaignStart
 if(detail){detail.prepare+=performance.now()-prepareStart;detail.ledgerPrepareRevAdds+=(w.store?.rev??0)-prepareRev}
 const playerStart=detail?performance.now():0,playersRev=detail?w.store?.rev??0:0
 let beltJobs:string[]|undefined,cabinAidJobs:{id:string,moving:boolean}[]|undefined
 for(const [id,d] of inputs){
 const p=w.players[id],bike=ridingBicycle(w,id),road=roadSeat(w,id),car=w.driver===id||road?.seat===0,passenger=passengerSeat(w,id)!==undefined||!!road&&road.seat>0
 if(p.vehicleBeltWork)(beltJobs??=[]).push(id)
 if(p.vital.deceased||!p.online)continue
 if(p.hp<=0){
  if(!p.vital.down)collapse(w,id)
  const {x,y}=p
  if(!roadStretcher(w,id)){move(w,p,d,.25,false,d.tiles);trackProgress(w,id,x,y,false,false,true);if(x!==p.x||y!==p.y)revokeStretcherPermission(w,id)}else {p.motion.pace=0;p.aiming=false}
  if(p.vital.job)advanceAid(w,id,!!(d.x||d.y))
  continue
 }
 if(p.cool)p.cool--
 p.recoil=recoverRecoil(p.recoil??0)
 if(p.clearJam){
  const job=p.clearJam,gun=firearm(w,id)
  if(d.x||d.y||p.hp<job.hp||gun?.id!==job.gun||!gun.jammed)delete p.clearJam
  else if(w.t>=job.until){
   delete gun.jammed;touch(w.store!,gun);delete p.clearJam
   if(p.notice?.text==='Задержка оружия · R устранить')delete p.notice
  }
 }
 if(p.cycleWeapon){
  const job=p.cycleWeapon,gun=firearm(w,id)
  if(d.x||d.y||p.hp<job.hp||gun?.id!==job.gun||!gun.needsCycle||!p.ammo)delete p.cycleWeapon
  else if(w.t>=job.until){
   delete gun.needsCycle;touch(w.store!,gun);p.chamber=true;delete p.cycleWeapon
   emit(w,{x:p.x,y:p.y,level:p.level,type:'use',action:'load',radius:4,t:w.t})
  }
 }
 if(p.singleLoad){
  const job=p.singleLoad,s=w.store!,gun=firearm(w,id),source=s.items[job.source]
  if(d.x||d.y||p.hp<job.hp||gun?.id!==job.gun||gun.rev!==job.gunRev||!source||source.rev!==job.sourceRev||rootOf(s,source).owner!==id||line(s,source).some(v=>'sealed' in v&&v.sealed))delete p.singleLoad
  else if(w.t>=job.until){
   delete p.singleLoad
   const code=loadWeapon(w,id,source)
   if(code)notify(w,id,code)
   else emit(w,{x:p.x,y:p.y,level:p.level,type:'use',action:'load',radius:4,t:w.t})
  }
 }
 if(p.magPrep){
  const job=p.magPrep,s=w.store!,gun=firearm(w,id),mag=s.items[job.source]
  if(d.x||d.y||p.hp<job.hp||gun?.id!==job.gun||gun.rev!==job.gunRev||!mag||mag.rev!==job.sourceRev||rootOf(s,mag).owner!==id||line(s,mag).some(v=>'sealed' in v&&v.sealed)||!supportHandAvailable(w,id))delete p.magPrep
  else if(w.t>=job.until){
   const code=fillMagazine(w,id,mag,1),spec=magazineSpec(mag.definitionId)!
   if(code){delete p.magPrep;notify(w,id,code)}
   else if((mag.magRounds??0)>=spec.capacity||!looseRounds(s,id,spec.round).length){
    delete p.magPrep
    action(w,id,'KeyR',{x:0,y:0},false,undefined,Math.random,{id:mag.id,rev:mag.rev,gun:gun.id,gunRev:gun.rev})
   }else{
    job.sourceRev=mag.rev;job.start=w.t;job.until=w.t+Math.ceil(cfg.hz*.5)
   }
  }
 }
 if(p.longReload){
  const job=p.longReload,s=w.store!,gun=firearm(w,id),source=s.items[job.source],elapsed=(w.t-job.start)/cfg.hz
  const invalid=!job.committed&&(!source||source.rev!==job.sourceRev||rootOf(s,source).owner!==id||line(s,source).some(v=>'sealed' in v&&v.sealed)||gun?.rev!==job.gunRev)
  if(d.x||d.y||p.hp<job.hp||gun?.id!==job.gun||invalid||!supportHandAvailable(w,id))delete p.longReload
  else if(!job.removed&&elapsed>=.45){
   const code=extractReloadMagazine(w,id,weaponInfo(w,id).mag)
   if(code){delete p.longReload;notify(w,id,code)}else job.removed=true
  }else if(!job.stowed&&elapsed>=.75){
   const code=stowReloadHand(w,id)
   if(code){delete p.longReload;notify(w,id,code)}else job.stowed=true
  }else if(!job.drawn&&elapsed>=1){
   const code=drawReloadMagazine(w,id,job.source)
   if(code){delete p.longReload;notify(w,id,code)}
   else{job.drawn=true;job.sourceRev=s.items[job.source].rev}
  }else if(!job.committed&&elapsed>=1.35){
   const chamber=p.chamber
   delete p.longReload
   const code=loadWeapon(w,id,source)
   if(code)notify(w,id,code)
   else{
    if(!chamber&&p.ammo>0)p.chamber=false
    job.committed=true;p.longReload=job
    emit(w,{x:p.x,y:p.y,level:p.level,type:'use',action:'load',radius:4,t:w.t})
   }
  }else if(job.committed){
   if(elapsed>=1.68&&p.ammo>0&&!p.chamber){
    p.chamber=true
    emit(w,{x:p.x,y:p.y,level:p.level,type:'use',action:'load',radius:4,t:w.t})
   }
   if(w.t>=job.until)delete p.longReload
  }
 }
 if(p.perkToast&&w.t>=p.perkToast.until)delete p.perkToast
 if(d.run&&(d.x||d.y))interrupt(p)
 if(p.reloading){
  readyActor(w,id)
  const previous=p.progress,oldHand=p.hand,reserve=p.reloadMag?w.store!.items[p.reloadMag]?.magRounds??0:0
  if(advanceReload(p,1000/cfg.hz,reserve,loosePistolRounds(w.store!,id).reduce((n,v)=>n+v.count,0)))emit(w,{x:p.x,y:p.y,level:p.level,type:'use',action:'load',t:w.t})
  if([450,750,1000,1350].some(at=>previous<at&&p.progress>=at))balanceWeapon(w,id,previous,oldHand)
 }
 if(p.notice&&p.notice.until<=w.t)delete p.notice
 const gripPlayerStart=detail?performance.now():0
 grip(w,id)
 if(detail)detail.playerGrip+=performance.now()-gripPlayerStart
 const bleedStart=detail?performance.now():0
 bleed(w,id)
 if(detail)detail.playerBleed+=performance.now()-bleedStart
 if(p.hp<=0){collapse(w,id);continue}
 const leg=Math.max(...p.body.slice(6).map(z=>z.trauma))
 if(p.wake&&(d.x||d.y||!canSleep(w,p)))p.wake=0
 p.carry.comfortG=capacityOf(p)
 const ratio=p.carry.massG/p.carry.comfortG
 p.motion.quiet=!bike&&!passenger&&!!d.quiet
 if(passenger){p.aiming=false;p.motion.pace=0}
 if(p.vital.crateGrip)p.aiming=false
 const sprint=footSprintGate(p,d,ratio,leg,p.aiming)&&!bike&&!car&&!passenger&&canSprint(p,w.t)
 const speed=footMotionSpeed(p,d,sprint,ratio,leg,w.t,cfg.walk,cfg.run)
 const {x,y}=p
 const playerMoveStart=detail?performance.now():0,vehicleMoveRev=detail&&car?w.store?.rev??0:0
 let vanFuelTerrain:GripTerrain|undefined,pedalling=false
 // move() itself immediately returns for zero input; do not scan the mob
 // list for a possible locked grasp unless movement can actually occur.
 if(bike)pedalling=driveBicycle(w,id,d,d.tiles,cfg.hz)
 else if(p.vital.crateGrip)advanceCrateGrip(w,id,d,speed)
 else if(road?.seat===0){
  if(held(w,id))parkRoad(road.vehicle);else driveRoad(w,id,road.vehicle,d,d.tiles,cfg.hz)
 }else if(car&&w.geo){
  if(d.x||d.y||w.sites[1].speed||w.sites[1].wheelAngle){if(held(w,id))parkVan(w);else vanFuelTerrain=driveVan(w,id,d,d.tiles,vanClassSpec(w).speed,cfg.hz)}
 }else if(!passenger&&(d.x||d.y)&&!held(w,id))move(w,p,d,car?cfg.drive:speed,car,d.tiles,p.carry.cart)
 const moving=!car&&!passenger&&(p.x!==x||p.y!==y)
 if(!bike&&!passenger)trackProgress(w,id,x,y,car,sprint,d.slow&&!p.vital.crateGrip,vanFuelTerrain)
 if(detail){detail.playerMove+=performance.now()-playerMoveStart;if(car)detail.ledgerVehicleMoveRevAdds+=(w.store?.rev??0)-vehicleMoveRev}
 if(!bike&&p.aiming&&!p.swing&&!p.push&&!car){
  p.weaponYaw=turnToward(p.weaponYaw??p.motion.yaw,p.aimYaw??p.motion.yaw,aimTurnStep(p.alertness))
  p.motion.yaw=p.weaponYaw
 }
 if(p.swing){p.motion.yaw=p.swing.angle;advanceSwing(w,id)}
 if(p.push)advancePush(w,id)
 if(!p.aiming||p.swing||p.push||car)p.weaponYaw=p.motion.yaw
 if(p.packing)advanceInventory(w,id,moving||!!(d.x||d.y))
 if(p.job)workRoom(w,id,moving||!!(d.x||d.y))
 if(p.vital.job){const interrupted=moving||!!(d.x||d.y);if(p.vital.job.cabin)(cabinAidJobs??=[]).push({id,moving:interrupted});else advanceAid(w,id,interrupted)}
 if(p.lightUntil&&p.lightUntil<=w.t){
  p.light=false;delete p.lightUntil
  if(p.torchId&&w.store?.items[p.torchId]){w.store.items[p.torchId].active=false;delete p.torchId}
 }
 if(p.mark&&p.mark.until<=w.t)delete p.mark
 const metabolismStart=detail?performance.now():0
 metabolism(w,id,moving,moving&&sprint,pedalling)
 if(detail)detail.metabolism+=performance.now()-metabolismStart
 if(p.wake&&w.t>=p.wake)p.wake=0
 if(p.hp<=0){collapse(w,id);continue}
 if(p.vital.drag){
  const b=w.dead.find(q=>q.carrier===id)
  if(b)attach(w,b,p)
  else delete p.vital.drag
 }
 if(car&&!w.geo)Object.assign(w.sites[1],{x:p.x,y:p.y,track:p.track})
 }
 stopTowPairs(w)
 if(beltJobs)for(const id of beltJobs)advanceVehicleBelt(w,id)
 if(cabinAidJobs)for(const job of cabinAidJobs)advanceAid(w,job.id,job.moving)
 if(detail){detail.players+=performance.now()-playerStart;detail.ledgerPlayersRevAdds+=(w.store?.rev??0)-playersRev}
 const mobStart=detail?performance.now():0,mobsRev=detail?w.store?.rev??0:0
 // The synchronous mob loop cannot add or remove a player; keep ordered actor references.
 // HP/online/driver conditions are still read for every body after each attack.
 const playerEntries=Object.entries(w.players)
 // A bounded pass-local negative membership proof, not a persistent vehicle
 // index. Boarding can only happen before this synchronous loop; strike and
 // grasp check live occupancy and collapse may remove it (never add it).
 const initialOccupants=playerEntries.length>=8&&w.mobs.length>=8&&(w.roadVehicles?.length??0)>=4?initialMobVehicleOccupants(w):undefined
 const senseRoster=w.geo?createSenseRoster(playerEntries):undefined
 const visionScene=w.geo&&typeof process!=='undefined'&&process.env.ROTLINE_VISION_EXACT!=='0'?sceneOf(w):undefined
 const visionGeometry=visionScene?newVisionMemo(visionScene,playerEntries.map(([,p])=>p),process.env.ROTLINE_VISION_TIGHT_RAY!=='0'):undefined
 const sightRange=w.geo?infectedSightRange(w):undefined
 const backlit=typeof sightRange==='number'?createBacklitSight(w,sightRange):undefined
 let crowd:CrowdGrid|undefined
 for(const z of w.mobs){
 // Consume only an already existing warning receipt. Any early decision
 // (lost path, attack, fall, stagger, grasp, portal) leaves it cancelled.
 const priorRushWindup=z.rushWindupUntil!==undefined||z.rushWindupTick!==undefined?takeRushWindup(w,z):undefined
 const stockStart=detail?performance.now():0
 if(z.lootRoot)followStock(w,z)
 if(detail)detail.stock+=performance.now()-stockStart
 if(z.cool)z.cool--
 const hearingStart=detail?performance.now():0
 for(const event of w.events){
  if(event.seq<=(z.heardSeq??0))continue
  z.heardSeq=event.seq
  if(event.emitter&&event.emitter===z.uid)continue
  const arrival=hear(w,event,z,true)
  if(arrival){
   z.heard={...arrival,until:w.t+160,seq:event.seq}
   if(z.sight?.soundSearch)delete z.sight.soundSearch
  }
 }
 if(detail)detail.mobHearing+=performance.now()-hearingStart
 if(falling(w,z)){cancelStair(z);cancelWindow(z);continue}
 if(z.stagger&&w.t<z.stagger){cancelStair(z);cancelWindow(z);clearGrasp(w,z);continue}
 const gripStart=detail?performance.now():0
 const grasping=advanceGrasp(w,z,inputs)||z.stagger&&w.t<z.stagger
 if(detail)detail.mobGrasp+=performance.now()-gripStart
 if(grasping){cancelStair(z);cancelWindow(z);continue}
 if(z.callAt&&w.t>=z.callAt)call(w,z,false)
 if(z.strike){
 cancelStair(z);cancelWindow(z)
 const a=z.strike,elapsed=(w.t-a.start)/cfg.hz
 const victim=w.players[a.target]
 if(elapsed<1.23){
 if(!a.hit&&elapsed>=.42&&elapsed<.58&&victim?.online&&victim.hp>0&&!inAnyVehicle(w,a.target)&&dist(z,victim)<=1.25&&visible(w,z,victim,false)){
 const dx=victim.x-z.x,dy=victim.y-z.y
 if(dx*a.x+dy*a.y>=Math.cos(32.5*Math.PI/180)*Math.hypot(dx,dy)){
 a.hit=true
 wound(w,a.target,z.form==='crawling'?6+(w.t%6):(w.t+w.mobs.indexOf(z))%zones.length,cfg.attack,w.t%3===0?'cut':'scratch')
 emit(w,{x:victim.x,y:victim.y,level:victim.level,t:w.t,type:'hurt'})
 if(victim.hp<=0)collapse(w,a.target)
 else{
  grip(w,a.target)
  if(w.geo&&stream(w.store?.seed??w.region,'grasp',identifyMob(w,z),w.t)()<.5)beginGrasp(w,z,a.target)
 }
 }
 }
 continue
 }
 z.strike=undefined
 }
 const perceptionStart=detail?performance.now():0
 let focus=w.geo?detect(w,z,playerEntries,senseRoster,visionGeometry,sightRange,initialOccupants,backlit):undefined
 if(!w.geo){
  let nearest=13
  for(const [id,a] of playerEntries){
   if(!a.online||a.hp<=0||inMobVehicle(w,id,initialOccupants))continue
   const d=dist(a,z)
   if(d<nearest&&visible(w,z,a)){nearest=d;focus=id}
  }
 }
 if(detail)detail.mobPerception+=performance.now()-perceptionStart
 const p=focus?w.players[focus]:undefined
 const passageStart=detail?performance.now():0
 if(p){cancelStair(z);call(w,z,true);alertGroup(w,z)}
 if(advanceWindow(w,z,p)){if(detail)detail.mobPassage+=performance.now()-passageStart;cancelStair(z);continue}
 if(!p&&bashHeardDoor(w,z)){if(detail)detail.mobPassage+=performance.now()-passageStart;cancelStair(z);continue}
 if(p)delete z.doorAttack
 if(!p&&advanceStair(w,z)){if(detail)detail.mobPassage+=performance.now()-passageStart;continue}
 const passage=!p?soundRoute(w,z):undefined
 if(detail)detail.mobPassage+=performance.now()-passageStart
 if(passage?.advanced)continue
 if(!p&&!passage?.point&&w.geo)reachedSound(w,z)
 const remembered=z.heard&&z.heard.until>w.t&&(z.heard.seq!==z.sight?.investigatedSeq||z.heard.gate||z.heard.steps||z.heard.finishPortal||z.heard.nextLevel!==undefined)&&(dist(z,z.heard)>.85||((z.level??0)===(z.heard.level??0)&&(z.track?.deck??0)!==(z.heard.track?.deck??0)))?z.heard:undefined
 const legacy=!w.geo&&w.noise.end>w.t&&(w.noise.level??0)===(z.level??0)&&dist(w.noise,z)<28?w.noise:undefined
 const search=!p&&!remembered&&w.geo?(searchLastSeen(w,z)??(!passage?.point?searchHeard(w,z):undefined)):undefined
 const q=w.geo?p??passage?.point??remembered??search:legacy??p
 const threatStart=detail?performance.now():0
 observeThreat(w,z,q===p?focus:undefined,playerEntries,initialOccupants)
 if(detail)detail.mobThreat+=performance.now()-threatStart
 if(!q)continue
 if(q===p&&!z.cool&&!z.arms?.every(damage=>damage>=45)&&dist(z,p)<=1.25&&visible(w,z,p,false)){
 const dx=p.x-z.x,dy=p.y-z.y,len=Math.hypot(dx,dy)
 z.strike={start:w.t,target:focus!,x:len?dx/len:1,y:len?dy/len:0,hit:false}
 }else if(dist(z,q)>(passage?.point===q ? .16 : .85)||((z.level??0)===(q.level??0)&&(z.track?.deck??0)!==(q.track?.deck??0))){
  const beforeX=z.x,beforeY=z.y
  const oldRush=priorRushWindup===w.t&&z.form==='fresh'?{until:z.rushUntil,ready:z.rushReady}:undefined
  const pathStart=detail?performance.now():0
  const heading=infectedDirection(w,z,q)
  if(heading){
   // Build once, only when ordinary movement needs the local neighborhood.
   // Physical window/stair/door routes, tracked lanes and single bodies retain
   // the original heading; dynamic crowd spacing never changes their state.
   const separate=w.geo&&w.mobs.length>1&&!z.track&&!followingDeckRoute(z)&&!passage?.point&&!(z.heard?.gate&&z.heard.until>w.t)
   if(separate)crowd??=crowdGrid(w.mobs)
   // A visible target can still be reached by the real deck navigator. Do
   // not announce a new rush on its connector/track route; current active
   // timers retain their exact prior pace inside pace().
   const eligibleChase=!!p&&(z.form!=='fresh'||!z.track&&!followingDeckRoute(z)&&!passage?.point)
   move(w,z,separate&&crowd?crowdHeading(w,crowd,z,heading):heading,pace(w,z,eligibleChase,priorRushWindup))
  }
  if(detail)detail.mobMove+=performance.now()-pathStart
  const stockStart=detail?performance.now():0
  if(z.lootRoot)followStock(w,z)
  if(detail)detail.stock+=performance.now()-stockStart
  const moved=Math.hypot(z.x-beforeX,z.y-beforeY)
  if(moved<=.001&&(z.rushWindupUntil!==undefined||oldRush))finishRushMotion(w,z,moved,oldRush)
  if(z.sight&&moved>.001)z.sight.yaw=Math.atan2(z.y-beforeY,z.x-beforeX)
  if(w.t%20===0&&moved>.02)recordTrace(w,z)
 }
 }
 if(detail){detail.mobs+=performance.now()-mobStart;detail.ledgerMobsRevAdds+=(w.store?.rev??0)-mobsRev}
 const populationStart=detail?performance.now():0,populationRev=detail?w.store?.rev??0:0
 populationStep(w,inputs)
 if(detail){detail.population+=performance.now()-populationStart;detail.ledgerPopulationRevAdds+=(w.store?.rev??0)-populationRev}
 const lifeStart=detail?performance.now():0,lifecycleRev=detail?w.store?.rev??0:0
 endOfLife(w);advanceSeatSwaps(w)
 if(detail){detail.lifecycle+=performance.now()-lifeStart;detail.ledgerLifecycleRevAdds+=(w.store?.rev??0)-lifecycleRev}
}



// Дома занимают 14 × 12 м. Резервируем ещё по 3 м по периметру.
export function checkLots(w:World){
 if(w.geo){
  const scene=sceneOf(w)
  if(!scene||scene.map.places.some((s,i)=>i!==1&&(!s.plan||s.plan!==w.sites[i]?.plan||dist(s,w.sites[i])>.01)))
   throw Error('Привязки зданий изменились')
  return
 }
 const lots=w.sites.filter((_,i)=>i!==1).map(s=>({...s,left:s.x-10,right:s.x+10,bottom:s.y-9,top:s.y+9}))
 for(const [i,a] of lots.entries()){
 if(!Number.isFinite(a.x+a.y)||a.x<870||a.x>1120||a.y<890||a.y>1030)throw Error('Дом за границей участка')
 for(const b of lots.slice(i+1)){
 if(intersection(a,b))throw Error('Пересечение участков')
 }
 }
}
export function spawnHero(w:World,role:string,index=0,build?:Profile){
 const draft=build??baseProfile(roles.includes(role as Role)?role as Role:'mechanic',index)
 const p=hero(draft.role,draft,w.t)
 p.carry.comfortG=capacityOf(p)
 if(build||w.geo)p.bag=equipment(draft)
 const scene=sceneOf(w)
 if(scene){
  if(draft.role==='courier'){
   const closest=scene.map.roads.slice().sort((a,b)=>dist(a.a,scene.map.spawn[0])-dist(b.a,scene.map.spawn[0]))
   p.book.streets=[...new Set(closest.filter(r=>r.foot).map(r=>r.way))].slice(0,2)
  }
  const supplied=fieldSupplies(scene.map.header.terrain)
  if(supplied.guard_10)delete p.bag.guard_12
  for(const [k,n] of Object.entries(supplied))p.bag[k]=Math.max(n,p.bag[k]??0)
  return Object.assign(p,scene.map.spawn[index%scene.map.spawn.length])
 }
 p.x=w.sites[0].x;p.y=w.sites[0].y-5
 return p
}
export function district(key:string,scene?:Scene,rules?:Rules){
 const w=fresh()
 w.rules=rules??defaultRules(key)
 if(scene){
  const {header:h,places}=scene.map
  if(key!==h.id)throw Error('Неизвестный регион')
  const climateProfile=mappedClimateProfile(h)
  w.geo={version:h.version,interiors:scene.interiorVersion,id:key,seed:h.seed,source:h.source,changes:{},blocked:[],...(climateProfile?{climateProfile}:{}),...(h.terrain==='training'?{}:{calendarStart:scenarioCalendarStart})}
  w.region=key
  bindScene(w,scene)
  places.forEach((s,i)=>Object.assign(w.sites[i],s))
  spawnRoadVehicles(w,scene)
  for(const [j,z] of w.mobs.entries()){
   const q=places[2+j%3].outside!
   const random=stream(h.seed,'population',String(j))
   let at=q
   for(let n=0;n<16;n++){
    const candidate={x:q.x+(random()-.5)*16,y:q.y+(random()-.5)*16}
    if(clear(w,candidate)&&!planAt(scene,candidate)&&dist(candidate,scene.map.spawn[0])>18){at=candidate;break}
   }
   Object.assign(z,{x:at.x,y:at.y})
  }
  checkLots(w)
  initialize(w)
  const startingPlaces=new Map(w.mobs.map((mob,j)=>[mob,2+j%3]))
  if(rules)preparePopulation(w)
  w.mobs.forEach(z=>populate(w,z,startingPlaces.get(z)!))
  prepareResident(w)
  prepareFourthBed(w)
  if(rules){prepareConvoy(w);prepareRoadStock(w);spawnBicycle(w,scene)} // explicit fresh-room path only; no retrofit of old saves
  return w
 }
 if(!key){checkLots(w);return w}
 let seed=123
 for(const c of key)seed=(Math.imul(seed,31)+c.charCodeAt(0))>>>0
 function pick(n:number){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor(seed/4294967296*n)}
 w.region=key
 if(regions[key]){
 const places=layout(regions[key])
 places.forEach(({x,y,id},i)=>{
 if(i<5)Object.assign(w.sites[i],{x,y})
 else w.sites.push({x,y,id:'osm/way/'+id,empty:false,open:false})
 })
 }else{
 const xs=[900,926,952,978,1004,1030,1056,1082,1108]
 const ys=[920,948,976,1004]
 const slots=ys.flatMap(y=>xs.map(x=>({x,y})))
 const used=[0,1,2+pick(3),14+pick(3),25+pick(2)+9*pick(2)]
 for(const i of [2,3,4])Object.assign(w.sites[i],slots[used[i]])
 Object.assign(w.sites[1],{x:913,y:907})
 for(const [j,pos] of slots.entries()){
 if(used.includes(j)||pick(100)<40)continue
 w.sites.push({...pos,id:'house'+j,empty:false,open:false})
 }
 }
 w.mobs.forEach((m,j)=>{
 const s=w.sites[2+Math.min(2,Math.floor(j/2))]
 m.x=s.x+(j%3-1)*4;m.y=s.y-9-j%2
 })
 checkLots(w)
 return w
}




