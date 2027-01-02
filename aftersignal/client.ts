import {ownBikeBasis,previewBicycle,bicycleCorrectionSafe,type BikeVisualPose} from './network/preview-bicycle.ts'
import {bicyclePhysics,bicycleSpeed,ridingBicycle} from './worldgen/bicycle-state.ts'
import {paintBicycle} from './worldgen/bicycle-art.ts'
import {roadClassPrototype,vanClassSpec,usesGddVehicleClasses} from './worldgen/road-prototypes.ts'
import {crateDrop,crateRaised} from './inventory/crate-carry.ts'
import {belted,beltedAt} from './worldgen/vehicle-belts.ts'
import {towFor,towBody,towHitch} from './worldgen/tow-state.ts'
import {liftedVehicle} from './worldgen/wheel-hardware-state.ts'
import {vanHeadlightRead,vanHeadlightPoint} from './worldgen/van-headlights.ts'
import {roadDoor,roadDoorPanel} from './worldgen/road-door-geometry.ts'
import {vehicleActorCompositor,vehicleActorLayer,addVehicleActorMask,type VehicleActorLayer} from './vehicle-actor-depth.ts'
import {anyRoadPanelToken} from './inventory/road-service-panel.ts'
import {roadCargoPoint} from './inventory/road-cargo.ts'
import {roadSeat,roadStretcher,roadSeatOccupants,hasStretcherPatient,roadRunning,roadVehicleLabel,roadBounds,roadPrototype,roadSeats,roadAvailableSeatCount,sameDeck} from './worldgen/road-vehicle-state.ts'
import {nearRoadVehicle} from './worldgen/road-control.ts'
import {bedAt,bedSpecs} from './inventory/bedding-shape.ts'
import {paintBedding,paintBedSleeper} from './inventory/bedding-art.ts'
import {partyPanel} from './hud/party.ts'
import {readLanding} from './worldgen/landing.ts'
import {mapPanel} from './hud/map-panel.ts'
import {fieldHud,type FieldPanel} from './hud/field.ts'
import {vehicleWheel} from './hud/vehicle-wheel.ts'
import {quickOptions,type QuickPage} from './hud/quick-actions.ts'
import {nearVanHood} from './worldgen/van-resources.ts'
import {inAnyVehicle,inVan,vanSeat,passengerSeat,vanCount,vanCapacity,vanSeatShort,seatOccupant,type VanSeat} from './worldgen/van-seats.ts'
import {controlHelp} from './controls-help.ts'
import {inputBindings} from './input/bindings.ts'
import {heldRepeatEpoch} from './input/held-repeat.ts'
import {trainingCoach} from './tutorial/coach.ts'
import {newId} from './uuid.ts'
import {snapshotReader} from './network/snapshots.ts'
import {poseSnapshotReader} from './network/pose-snapshots.ts'
import {columnSnapshotReader} from './network/column-snapshots.ts'
import {RecoveryPlan,ReceiveWatch} from './network/recovery.ts'
import {deviceProof,safeProofTransport,type ProfileAccess} from './network/profile-proof.ts'
import type {CorpseVisual} from './infected/corpses.ts'
import {gameRules} from './survival/rules.ts'
import {healthPanel} from './survival/panel.ts'
import {lossRate} from './survival/trauma.ts'
import {newCues} from './sound/events.ts'
import {uiAudio,uiStorage,uiVoiceBudget,type UiCue} from './sound/ui.ts'
import {contacts} from './sound/contact.ts'
import {sceneSfx} from './sound/scene-sfx.ts'
import {ambientAudio} from './sound/ambient.ts'
import {ambientReader} from './sound/ambient-world.ts'
import {ambienceMenu} from './sound/ambient-menu.ts'
import {ambientLoopBudget} from './sound/ambient-model.ts'
import {editor} from './characters/editor.ts'
import {journal} from './characters/journal.ts'
import {jobs,defaultLook} from './characters/catalog.ts'
import {cameraTurn,paintPerson,nativeGripTargets,legLimpMask,type Pose as HeroArtPose} from './characters/rig.ts'
import {residentAt,residentActivity,residentWork,residentSpeed} from './community/resident.ts'
import {rescueActivity,rescueSpeed} from './community/fourth-bed.ts'
import {inventoryPanel} from './inventory/panel.ts'
import {roadWorkshopPanel} from './hud/road-workshop.ts'
import {roadElectricalReach} from './inventory/road-electrical-service.ts'
import {vanWorkshopPanel} from './hud/van-workshop.ts'
import {vanHoodPrompt,vanHoodOpen,vanHoodGeneration,vanHoodToken,anyHoodToken} from './inventory/van-hood.ts'
import {canOpenVanWorkshop} from './inventory/van-workshop-view.ts'
import {reloadMenu} from './inventory/reload-menu.ts'
import {drawDrop} from './inventory/sprites.ts'
import {paintStorage} from './inventory/storage-art.ts'
import {paintRainBucket,paintLargeRain,largeRainArtBounds} from './inventory/rain-art.ts'
import {paintSolarPanel,solarArtBounds} from './inventory/solar-art.ts'
import {paintTent} from './inventory/tent-art.ts'
import {campCorners} from './inventory/camp-claim-shape.ts'
import {tentAt,underTent,tentL,tentB,tentHeight,type TentPose} from './inventory/tent-shape.ts'
import {paintInstalledGenerator} from './inventory/generator-art.ts'
import {generatorPublic} from './inventory/generator-state.ts'
import {paintRoadVehicle,paintVehicle,vanBounds,vehicleTyreContact} from './worldgen/vehicle-art.ts'
import {roadSteamAmount,vanSteamAmount,paintVehicleSteam} from './worldgen/vehicle-steam.ts'
import {frontDepthPoint,clipVehicleBehindExteriors,occupiedVehicleReveal} from './district-cut.ts'
import {worldRoofDepth,actorRoofProjection,spriteRoofProjection,boxRoofProjection,maskAt} from './district-roof-depth.ts'
import {wallCutEase} from './district-wall-ease.ts'
import {knownRoomMemory} from './interiors/room-memory.ts'
import {vehicleSteering,wheelSteerLook} from './worldgen/vehicle-steering-art.ts'
import {vehicleTreads,type TreadPose} from './worldgen/vehicle-treads.ts'
import {groundTreadSurface} from './worldgen/vehicle-tread-surface.ts'
import type {ExteriorLayer} from './district-stack.ts'
import {paintFuelPump} from './worldgen/fuel-art.ts'
import {nearbyFuelStations,stationStock} from './worldgen/fuel-sites.ts'
import {fuelLitres,reachablePumps} from './inventory/fuel-station.ts'
import {roomMenu} from './interiors/menu.ts'
import {roomOptions,fieldRoomOptions,exactIntentOf,type Intent} from './interiors/actions.ts'
import {samePrimary,roomPhase,contextId,type PrimaryTicket} from './interiors/context.ts'
import {contextPrompt} from './interiors/context-prompt.ts'
import {zoneAt} from './interiors/layout.ts'
import {floorAt,planAt,traversable} from './worldgen/scene.ts'
import {visualHistory,type VisualEntity,type VisualPoint,type VisualMotion} from './network/visual-history.ts'
import {fieldCameraZoom} from './hud/field-camera-zoom.ts'
import {localPrediction,type MotionGrant} from './network/local-prediction.ts'
import {previewWalk} from './network/preview-walk.ts'
import {continuousPrediction} from './network/continuous-prediction.ts'
import {roadPrediction} from './network/road-prediction.ts'
import {ownRoadBasis,previewRoad,roadCorrectionSafe} from './network/preview-road.ts'
import type {RoadMotionBasis} from './network/road-driver-basis.ts'
import type {VanPose} from './worldgen/van-dynamics.ts'
import {previewFoot,footCorrectionSafe,publicFootEligible,publicFootGrasp,type FootGraspMode,publicDragRemains,localFootKinematics,previewProceduralFoot,proceduralCorrectionSafe} from './network/preview-foot.ts'
import {planMap,guideTo} from './interiors/map.ts'
import {localNames} from './worldgen/scenario.ts'
import {reloadLabel} from './reload.ts'
import {serviceNames} from './campaign.ts'
import {regions,roadDistance} from './regions.ts'
import {identify,known,OSM,TRAINING} from './worldgen/catalog.ts'
import {bindScene,type Scene,type Plan} from './worldgen/scene.ts'
import {decodeTiles,receiveTiles} from './worldgen/sync.ts'
import {gameMap,mapView,mapProjection,mapHitAt,zoomMapAt,panMapBy} from './cartography.ts'
import {drawDistrict,type CotSleeper} from './district-view.ts'
import {objectiveDefault} from './hud/objective.ts'
import {weatherSampler} from './survival/weather.ts'
import {makePrecipitation,underRoofDrop} from './worldgen/weather-render.ts'
import {makeAmbientLight,ambientDarkness,type Beam} from './worldgen/daylight.ts'
import {solarSampler} from './worldgen/solar.ts'
import {roadHeadlightRead,roadLampSides,roadHeadlightStrength} from './worldgen/road-headlights.ts'
import {makeRoadHeadlightArt,makeVehicleHeadlightArt} from './worldgen/road-headlight-art.ts'
import {makeFlashlightArt} from './worldgen/flashlight-art.ts'
import {livingViewCone,inLivingView,type LivingViewCone} from './infected/view-cone.ts'
import {outlinePath,orientedBox} from './worldgen/shape.ts'
import {corners,world as interiorWorld} from './interiors/geometry.ts'
import {infectedRenderer,activeSpriteTouchesViewport,type GripContact} from './infected/art.ts'
import {shotClear} from './combat/raycast.ts'
import type {HitZone} from './infected/body.ts'
// Explicit archive keys include the empty string. New profiles start on a bundled real map even offline.
const previousHero=sessionStorage.player||localStorage.getItem('after-'+new URLSearchParams(location.search).get('player'))
if(localStorage.getItem('district')===null&&!previousHero)localStorage.setItem('district',OSM[0].map.id)
let selected=()=>localStorage.getItem('district')??''
import {Matrix} from 'pixi.js'
import {bed,canSleep,zones,lootRequest,doorRequest,cooling,ready,caseSpot,loadWatts,dist,interaction,target,title,inside,door,visible,type World,type Point} from './sim.ts'
const $=(id:string)=>document.getElementById(id)!
$('sources').onclick=()=>($('credits') as HTMLDialogElement).showModal()
const saved=selected()
$('choose').textContent=saved?'◎  '+(localStorage.getItem('districtLabel')||(saved===TRAINING?'Зелёная лампа':'')||known(saved)?.name||regions[saved]?.name||saved)+'  ·  Сменить район':'◎  Выбрать место на Земле'
if(readLanding(localStorage,saved))$('choose').textContent+=' · '+readLanding(localStorage,saved)!.label
if(saved)$('info').textContent=(saved===TRAINING?'Учебный район · два этажа':known(saved)?'Снимок '+known(saved)?.date:identify(saved)?.dynamic?'Реальный район OSM':identify(saved)?'Предварительная модель':'Архивный район')+' · Совместный мир'
$('choose').onclick=async()=>{
 const button=$('choose') as HTMLButtonElement
 button.disabled=true
 try{
  const {globe}=await import('./globe.ts')
  globe()
  button.disabled=false;button.click()
 }catch{
  button.disabled=false
  $('info').textContent='Локальный атлас недоступен. Повторите загрузку или войдите в выбранный мир.'
 }
}
const canvas=document.querySelector('canvas')!,c=canvas.getContext('2d')!
function textSize(large:boolean){
 document.body.classList.toggle('large',large)
 localStorage.setItem('large',String(large))
 $('scale').textContent=large?'Аа 160%':'Аа 100%'
}
textSize(localStorage.getItem('large')==='true')
$('scale').onclick=()=>textSize(!document.body.classList.contains('large'))
const slot=new URLSearchParams(location.search).get('player')
const id=slot?(localStorage['after-'+slot]??=newId()):(sessionStorage.player??=newId())
const bindings=inputBindings(id,localStorage)
const skySample=weatherSampler(),solarSky=solarSampler(),precipitation=makePrecipitation(),paintAmbient=makeAmbientLight(),vehicleHeadlightArt=makeVehicleHeadlightArt(),roadHeadlightArt=makeRoadHeadlightArt(vehicleHeadlightArt),flashlightArt=makeFlashlightArt()
let w:World&{roomCapacity?:number,inputAck?:number,motionGrant?:MotionGrant,roadMotion?:RoadMotionBasis},ws:WebSocket,ac:AudioContext,angle=0,bag=false,zoom=21
const fieldZoom=fieldCameraZoom(zoom)
const fieldViewRadius=()=>Math.SQRT2*Math.hypot(innerWidth/2,innerHeight)/fieldZoom.conservative+5
let mouse={x:0,y:0},aiming=false,lastAimSent=0
let controlSeq=0,lastControlPacket:object|undefined
let choice=0
let conflictUntil=0,boundaryUntil=0
let scene:Scene|undefined
let conflictText=''
let showMap=false,showFloor=false
const visuals=visualHistory()
const presentationProfile=new URLSearchParams(location.search)
const heroLimpWitness=presentationProfile.get('heroLimp')==='1'
const roomMemory=knownRoomMemory(localStorage)
const frontWallEase=wallCutEase(),wallMotionWitness=presentationProfile.get('wallCutMotion')==='1'
const legacyPhaseCache=presentationProfile.has('profile')&&presentationProfile.get('phaseCache')==='legacy'
const legacyActiveViewport=presentationProfile.has('profile')&&presentationProfile.get('viewportCull')==='legacy'
const infectedArt=infectedRenderer(!presentationProfile.has('profile')||presentationProfile.get('tilePool')!=='0',presentationProfile.has('profile'),!legacyPhaseCache)
const vehicleActorArt=vehicleActorCompositor(undefined,presentationProfile.has('profile'))
let corpseVisuals:CorpseVisual[]=[]
const corpseEnabled=new URLSearchParams(location.search).get('corpses')!=='0'
const flowEnabled=new URLSearchParams(location.search).get('flow')==='1'
const predictionEnabled=presentationProfile.get('prediction')!=='0'
// The previous grant-limited visual mode is an explicit compatibility
// comparison only. Normal play predicts locally without asking the server
// for an extra per-tick expensive certificate.
const grantPrediction=predictionEnabled&&presentationProfile.get('prediction')==='grant'
const interestEnabled=new URLSearchParams(location.search).get('aoi')==='1'
const poseEnabled=presentationProfile.get('pose')==='1'&&!flowEnabled&&!interestEnabled
const columnsEnabled=presentationProfile.get('columns')==='1'&&!poseEnabled&&!flowEnabled&&!interestEnabled
const predictor=localPrediction(),immediate=continuousPrediction()
const roadPredictor=roadPrediction(),roadPredictionEnabled=predictionEnabled&&!grantPrediction
let roadContext:ReturnType<typeof ownRoadBasis>|ReturnType<typeof ownBikeBasis>,localRoadPose:VanPose|undefined,localRoadPainted=false
const shownRoadProof=()=>localRoadPainted?localRoadPose:undefined
const localPredictor=grantPrediction?predictor:immediate
const steerArt=vehicleSteering(),treadArt=vehicleTreads()
let motionSerial=0,localFootMode:string|undefined,localDragBody:World['dead'][number]|undefined
let localGraspMode:FootGraspMode={mode:'none'}
let pictureAt=0,visualFrame=0,lastPaintAt=-Infinity,lastPaintCost=0,hudDirty=false,forcePaint=false,localVisualMotion:VisualMotion|undefined
let shownOrigin:Point|undefined
const clinicLook={...defaultLook,build:0,face:1,hair:3,beard:0,skin:3,hairColor:5,topColor:5,pantsColor:4}
const clinicClothes={coat:'clinic_10',shirt:'wear_02',pants:'wear_12',feet:'guard_12'}
const residentLook={...defaultLook,build:2,face:2,hair:0,beard:2,skin:2,hairColor:5,topColor:6,pantsColor:2}
const residentClothes={coat:'wear_07',shirt:'wear_02',pants:'wear_12',feet:'guard_10'}
const rescueLook={...defaultLook,build:1,face:1,hair:2,beard:0,skin:3,hairColor:2,topColor:4,pantsColor:4},rescueClothes={coat:'wear_06',shirt:'wear_03',pants:'wear_11',feet:'guard_10'}
const convoyLook={...defaultLook,build:1,face:2,hair:1,beard:1,skin:2,hairColor:3,topColor:5,pantsColor:3},convoyClothes={coat:'wear_07',shirt:'wear_03',pants:'wear_12',feet:'guard_10'}
let visibleCache=new WeakMap<object,boolean>()
let shownInfectedYaw:number|undefined
// The same actual painted reach is used by masks and UI hit parts. A new
// snapshot changes object identity; a new frame discards every old anchor.
let gripFrame=new WeakMap<World['mobs'][number],GripContact>(),gripFrameCamera=NaN,gripFrameZoom=NaN
let routeFrame:{goal:ReturnType<typeof target>,names:ReturnType<typeof localNames>,f:ReturnType<typeof floorAt>,course:ReturnType<typeof guideTo>|undefined}|undefined
function visualVisible(q:Point){
 const value=visibleCache.get(q)
 if(value!==undefined)return value
 const result=visible(w,w.players[id],q);visibleCache.set(q,result);return result
}
/** The camera rotation is not a turn of the survivor. Local on-foot
 * presentation can use the actual already displayed yaw, but the origin
 * and every LOS remain the latest confirmed authoritative actor. Cabin
 * occupants preserve their previous visibility until their own review. */
function ownInfectedCone(p:World['players'][string],yaw=p.motion.yaw){return inAnyVehicle(w,id)?undefined:livingViewCone(p,yaw,aiming)}
function livingInfectedVisible(q:World['mobs'][number],cone:LivingViewCone|undefined){return (!cone||inLivingView(cone,q))&&visualVisible(q)}
function canPredictLocal(){
 return predictionEnabled&&!!w&&!inAnyVehicle(w,id)&&!ridingBicycle(w,id)&&(grantPrediction?!!scene?.warm:!w.geo||!!scene?.warm)&&!document.hidden&&(!grantPrediction||!aiming)&&!bag&&!showMap&&
   !actions.visible()&&!reloadChoices.visible()&&!quickWheel.shown()&&!workshopShown()&&!pack.interactionActive()&&!health.shown()&&!career.shown()
}
function canPredictRoad(){
 return roadPredictionEnabled&&!!scene?.warm&&!!roadContext&&!document.hidden&&!bag&&!showMap&&!actions.visible()&&!reloadChoices.visible()&&!quickWheel.shown()&&!workshopShown()&&!pack.interactionActive()&&!health.shown()&&!career.shown()&&!party.shown()&&!help.shown()&&!ambience.shown()
}
function renderPoint(q:VisualPoint){
 const view=visuals.pose(q,pictureAt,q===w.players[id]&&aiming)
 if(roadContext&&(q===w.players[id]||q===roadContext.car)&&canPredictRoad()){
  const ctx=roadContext,bike='bike' in ctx
  const pose=bike?roadPredictor.pose(pictureAt,(from,control,ms)=>previewBicycle(scene!,w,ctx.car,ctx.basis,from,control,ms),(from,to)=>bicycleCorrectionSafe(scene!,w,ctx.car,ctx.basis,from,to)):roadPredictor.pose(pictureAt,(from,control,ms)=>previewRoad(scene!,w,ctx.car,ctx.basis,from,control,ms),(from,to)=>roadCorrectionSafe(scene!,w,ctx.car,ctx.basis,from,to))
  if(pose){localRoadPose=pose;return {x:pose.x,y:pose.y,motion:{yaw:pose.yaw,step:bike?(pose as BikeVisualPose).pedal??w.players[id].motion.step:0,pace:Math.abs(pose.speed),crouch:0}}}
 }
 if(q!==w.players[id]||!predictionEnabled)return view
 const confirmed=visuals.pose(q,pictureAt,true)
 // A real locked grasp is an authority stop, not a buffered/predicted escape.
 if(!grantPrediction&&localGraspMode.mode==='blocked')return confirmed
 if(!canPredictLocal())return view
 if(grantPrediction){
  const position=predictor.pose(pictureAt,(from,control,ms)=>previewWalk(scene!,w,q,from,control,ms))
  return position?{x:position.x,y:position.y,motion:confirmed.motion}:view
 }
 const position=immediate.pose(pictureAt,(from,control,ms)=>{
  const kinematics=localFootKinematics(w,id,control)
  if(!kinematics)return
  const p=w.geo?previewFoot(scene!,w,q,from,control,ms,kinematics.speed,!!w.players[id].carry.cart):previewProceduralFoot(w,q,from,control,ms,kinematics.speed)
  return p&&{...p,sprint:kinematics.sprint}
 },(from,to)=>w.geo?footCorrectionSafe(scene!,w,q,from,to,!!w.players[id].carry.cart):proceduralCorrectionSafe(w,q,from,to))
 if(position){localVisualMotion=position.motion;return position}
 return view
}
function resetPresentation(){
 shownInfectedYaw=undefined;gripFrame=new WeakMap();localGraspMode={mode:'none'}
 if(visualFrame)cancelAnimationFrame(visualFrame)
 fieldZoom.cancel();frontWallEase.reset()
 pendingHood=undefined;localFootMode=undefined;localDragBody=undefined;visualFrame=0;hudDirty=forcePaint=false;localVisualMotion=undefined;visuals.reset();infectedArt.reset();steerArt.reset();treadArt.reset();localPredictor.invalidate();roadPredictor.invalidate();roadContext=undefined;localRoadPose=undefined;routeFrame=undefined;shownOrigin=undefined;lastPaintAt=-Infinity
 visibleCache=new WeakMap()
}
function captureVisual(){
 const p=w.players[id],rad=Math.ceil((innerWidth+innerHeight*2)/zoom/4)+12
 const items:VisualEntity[]=[];localDragBody=undefined;roadContext=undefined;localGraspMode=publicFootGrasp(w,id);visibleCache=new WeakMap()
 infectedArt.observeCorpses(corpseVisuals,w.t)
 infectedArt.observe(w.mobs,w.t)
 if(document.hidden||showMap){visuals.reset();steerArt.reset();treadArt.suspend(w.t);localPredictor.invalidate();roadPredictor.invalidate();return}
 const nearby=(q:VisualPoint)=>dist(p,q)<rad&&(p.level??0)===(q.level??0)&&(p.track?.deck??0)===(q.track?.deck??0)
 for(const [key,a] of Object.entries(w.players))if(key===id||a.online&&nearby(a)&&visualVisible(a)){
  const bike=ridingBicycle(w,key),car=inAnyVehicle(w,key),road=roadSeat(w,key)
  items.push({key:'p:'+key,entity:a,local:key===id,kind:car||bike?'vehicle':a.carry?.cart?'cart':'walk',maxSpeed:bike?bicycleSpeed:car?(road?roadClassPrototype(w,road.vehicle.kind).speed:vanClassSpec(w).speed):6,
   identity:[a.vital.life,!!a.vital.down,a.vital.deceased,a.online,bike?'bicycle/'+w.bicycle!.revision:road?road.vehicle.id+'/'+road.seat:vanSeat(w,key)].join('/'),motion:a.motion,allowExtra:!car&&!bike&&!a.vital.down&&!a.vital.deceased&&!a.vital.drag})
 }
 const infectedCone=ownInfectedCone(p),capturedInfected=profile?[] as string[]:undefined
 for(const m of w.mobs){const key=m.uid??m.remains
  if(key&&nearby(m)&&livingInfectedVisible(m,infectedCone)){items.push({key:'z:'+key,entity:m,kind:'mob',maxSpeed:3.6,identity:[m.form,m.fallUntil!==undefined,!!m.grab].join('/'),allowExtra:!m.fallUntil&&!m.grab&&!m.strike});capturedInfected?.push(key)}
 }
 if(profile){performance.mark('rotline.infectedCapture',{detail:{tick:w.t,yaw:p.motion.yaw,aiming,ids:capturedInfected}});if(performance.getEntriesByName('rotline.infectedCapture').length>256)performance.clearMarks('rotline.infectedCapture')}
 const resident=residentAt(w)
 if(resident&&nearby(resident)&&visualVisible(resident))items.push({key:'resident:'+resident.home,entity:resident,
  kind:'walk',maxSpeed:residentSpeed,identity:resident.home,motion:resident.motion,allowExtra:false})
 const rescue=w.fourthBed;if(rescue&&rescue.phase!=='riding'&&nearby(rescue)&&visualVisible(rescue))items.push({key:'fourth-bed',entity:rescue,kind:'walk',maxSpeed:rescueSpeed,identity:'fourth-bed',motion:rescue.motion,allowExtra:false})
 const bike=w.bicycle;if(bike&&!bike.rider&&nearby(bike))items.push({key:bike.id,entity:bike,kind:'vehicle',maxSpeed:bicycleSpeed,identity:String(bike.revision),motion:{yaw:bike.yaw,step:0,pace:0,crouch:0}})
 const van=w.sites[1];if(van&&(inVan(w,id)||nearby(van)))items.push({key:'van',entity:van,kind:'vehicle',local:w.driver===id,maxSpeed:vanClassSpec(w).speed,identity:w.driver,
  motion:{yaw:van.yaw??0,step:0,pace:Math.abs(van.speed??0),crouch:0}})
 for(const v of w.roadVehicles??[])if(roadSeat(w,id)?.vehicle===v||nearby(v))items.push({key:v.id,entity:v,kind:'vehicle',local:v.driver===id,maxSpeed:roadClassPrototype(w,v.kind).speed,identity:v.driver,motion:{yaw:v.yaw,step:0,pace:Math.abs(v.speed),crouch:0}})
 const steering:TreadPose[]=[]
 if(van&&(inVan(w,id)||nearby(van)))steering.push({key:'van',x:van.x,y:van.y,yaw:van.yaw??0,speed:van.speed??0,level:van.level??0,deck:van.track?.deck??0,driver:w.driver,maxSpeed:vanClassSpec(w).speed,tyre:vehicleTyreContact('van')})
 for(const v of w.roadVehicles??[])if(roadSeat(w,id)?.vehicle===v||nearby(v))steering.push({key:v.id,x:v.x,y:v.y,yaw:v.yaw,speed:v.speed,level:v.level??0,deck:v.track?.deck??0,driver:v.driver,maxSpeed:roadClassPrototype(w,v.kind).speed,maxYawRate:roadPrototype(v.kind).physics.maxYawRate,tyre:vehicleTyreContact(v.kind)})
 const weather=skySample(w.t,w.region,w.geo?.seed,w.geo?.climateProfile,w.geo?.calendarStart),treadScene=scene
 treadArt.update(steerArt,steering,w.t,q=>treadScene?groundTreadSurface(treadScene,q,weather):undefined)
 // A door/topology change invalidates every interpolation segment in this view.
 const doors=Object.entries(w.geo?.changes??{}).filter(([,v])=>v.open!==undefined||v.broken!==undefined||v.windowBoards!==undefined).map(([k,v])=>[k,v.open??false,v.broken??false,!!v.windowBoards]).sort((a,b)=>String(a[0]).localeCompare(String(b[0])))
 const topology=JSON.stringify([w.region,w.version,w.geo?.blocked??[],w.sites.map(s=>s.open),doors])
 const capturedAt=performance.now()
 visuals.capture(items,capturedAt,topology,(a,b,spec,extra)=>{
  // Van and raised road physics have no client-authoritative swept test;
  // interpolate confirmed endpoints only, never extrapolate them.
  if(!scene||!w.geo||spec.kind==='vehicle'||a.track||b.track)return !extra
  return traversable(scene,w,a,b,spec.kind==='cart'?'cart':'walk')
 })
 if(roadPredictionEnabled){
  roadContext=ownRoadBasis(w,id,scene,w.roadMotion)??ownBikeBasis(w,id,scene,localGraspMode)
  roadPredictor.accept(roadContext?{basis:roadContext.basis,serial:motionSerial,life:p.vital.life,topology}:undefined,w.inputAck,capturedAt)
 }
 if(predictionEnabled){
  const authority={point:p,tick:w.t,ack:w.inputAck,serial:motionSerial,life:p.vital.life,topology}
  if(grantPrediction)predictor.accept(authority,w.motionGrant,capturedAt)
  else {
   // Attach/drop and identity/condition changes fence old held input.
   // The confirmed physical root, not a local guess, selects drag mode.
   const mode=(ridingBicycle(w,id)?'|bike':'')+(p.carry.cart?'|cart:'+p.carry.cartCondition:'')+(p.vital.drag?'|drag:'+p.vital.drag:'')
   if(localFootMode!==undefined&&localFootMode!==mode)immediate.suspend(capturedAt)
   localFootMode=mode
   const eligible=(!w.geo||!!scene?.warm)&&publicFootEligible(w,id,scene,localGraspMode)
   if(eligible&&p.vital.drag)localDragBody=publicDragRemains(w,id)
   immediate.accept({...authority,topology:topology+mode,eligible,pendingGrasp:localGraspMode.key,motion:p.motion},capturedAt)
  }
 }
}
const actions=roomMenu($('actions'),submitRoomIntent,bindings.hints)
const usePrompt=contextPrompt($('use'),submitContext,openContextMenu,()=>send('Escape'),()=>bindings.label('KeyE'),bindings.hints)
const coach=trainingCoach(id,$('hud'),$('kit'),()=>{aiming=false;keys.clear();send()},bindings)
const pack=inventoryPanel(packet=>{if(ws?.readyState===1){coach.request(packet);ws.send(JSON.stringify(packet))}},()=>bindings.physical('KeyI'),bindings.hints,()=>w&&id?reachablePumps(w,id):[],()=>{aiming=false;keys.clear();send()},bindings.sectionCodes)
const vanWorkshop=vanWorkshopPanel(packet=>{if(ws?.readyState===1)ws.send(JSON.stringify(packet))},(type,from,fields)=>pack.quick(type,from,fields),op=>{
 if(!w||!canOpenVanWorkshop(w,id))return false
 const option=roomOptions(w,id).find(v=>v.op===op&&!v.reason)
 if(!option)return false
 submitRoomIntent(exactIntentOf(option));return true
})
const roadWorkshop=roadWorkshopPanel(packet=>{if(ws?.readyState===1)ws.send(JSON.stringify(packet))},(type,from,fields)=>pack.quick(type,from,fields),bindings.hints)
const workshopShown=()=>vanWorkshop.shown()||roadWorkshop.shown()
function closeWorkshops(cancel=false){if(vanWorkshop.shown())vanWorkshop.close(cancel);if(roadWorkshop.shown())roadWorkshop.close(cancel)}
function openRoadWorkshop(vehicle:string,revision:number){
 if(!w||contextBusy(w.players[id])||$('hud').hidden||document.hidden||workshopShown()||health.shown()||career.shown())return
 const road=nearRoadVehicle(w,id);if(!road||road.id!==vehicle||road.revision!==revision||!road.serviceOpen||!roadElectricalReach(w,id,road))return
 if(pack.shown())pack.close()
 aiming=false;actions.close();reloadChoices.close();bag=false;showMap=showFloor=false;keys.clear();send()
 pack.dock(false,w.players[id].hp)
 if(roadWorkshop.open(w,id,vehicle,revision)){uiPlay('open',true);draw()}
}
function openVanCargo(){
 if(!w||contextBusy(w.players[id])||$('hud').hidden||document.hidden||pack.fieldBlocked())return
 if(pack.shown())pack.close(false)
 aiming=false;actions.close();reloadChoices.close();bag=false;showMap=showFloor=false;keys.clear();send()
 if(workshopShown())closeWorkshops(true)
 if(health.shown()||career.shown())return
 pack.open(w.players[id].hp,2);uiPlay('open',true);draw()
}
let pendingHood:{generation:number,until:number}|undefined
function openVanWorkshop(ticket?:PrimaryTicket){
 if(!w||!canOpenVanWorkshop(w,id)||contextBusy(w.players[id])||$('hud').hidden||document.hidden)return
 if(workshopShown())return
 aiming=false;actions.close();reloadChoices.close();bag=false;showMap=showFloor=false;keys.clear();send()
 if(pack.shown())pack.close()
 if(health.shown()||career.shown())return
 if(!vanHoodOpen(w)){const request=ticket??vanHoodPrompt(w,id,true);if(!request||pendingHood)return;pendingHood={generation:vanHoodGeneration(w)+1,until:w.t+80};send('KeyE',request);return}
 pendingHood=undefined;vanWorkshop.open(w.players[id].hp,usesGddVehicleClasses(w));uiPlay('open',true);draw()
}
let roadQuickPage:QuickPage|undefined
const quickWheel=vehicleWheel(snapshot=>{
 const p=w?.players[id]
 if(!p?.online||p.hp<=0||p.vital.down||p.vital.deceased||contextBusy(p)||w.mobs.some(z=>z.grab?.target===id)||document.hidden)return
 return quickOptions(w,id,snapshot,nearVanHood(w,p),roadQuickPage)
},open=>{if(!open)roadQuickPage=undefined;if(ws?.readyState===1)ws.send(JSON.stringify({type:'Inventory',open}))},action=>{
 if(ws?.readyState!==1||!w||document.hidden)return
 if(action.kind==='road-workshop'){openRoadWorkshop(action.vehicle,action.revision);return}
 if(action.kind==='road-service-page'){roadQuickPage=action.page;return}
 if(action.kind==='vehicle'){send('KeyE',action.ticket);return}
 if(action.kind==='room'){submitRoomIntent(action.intent);return}
 if(action.kind==='item'){if(!pack.quick(action.type,action.from,action.fields))contextFeedback('Действие уже выполняется');return}
 if(action.kind==='hood'){openVanWorkshop(action.ticket);return}
 if(action.kind==='cargo'){openVanCargo();return}
},()=>bindings.physical('KeyV'),()=>bindings.label('KeyV'),bindings.hints)
function openQuickWheel(){
 const p=w?.players[id]
 if(!p?.online||p.hp<=0||p.vital.down||p.vital.deceased||contextBusy(p)||workshopShown()||showMap||document.hidden||document.querySelector('dialog[open]'))return
 if(pack.shown())pack.close(false)
 aiming=false;keys.clear();actions.close();reloadChoices.close();bag=false;send()
 pack.dock(false,p.hp)
 if(quickWheel.open())uiPlay('open',true)
 draw()
}
const reloadChoices=reloadMenu($('reloadChoices'),()=>{if(ws?.readyState===1)ws.send(JSON.stringify({type:'ReloadOptions'}))},source=>{if(ws?.readyState===1)ws.send(JSON.stringify({x:0,y:0,key:'KeyR',reloadSource:source}))})
const keys=new Set<string>(),turns=new Map<string,number>()
const heldMovement=new Set(['KeyW','KeyA','KeyS','KeyD','ShiftLeft','KeyC','KeyZ'])
const heldRepeats=heldRepeatEpoch(heldMovement)
const roster=editor(id,()=>selected(),()=>{
 ac??=new AudioContext();ac.resume();return ac
},bindings.sectionCodes)
const career=journal(packet=>{if(ws?.readyState===1)ws.send(JSON.stringify(packet))},()=>bindings.physical('KeyJ'),bindings.sectionCodes)
const rules=gameRules(()=>selected())
const health=healthPanel(id,packet=>{if(ws?.readyState===1)ws.send(JSON.stringify(packet))},roster.successor,()=>bindings.physical('KeyH'),()=>bindings.label('KeyH'),bindings.hints,bindings.sectionCodes)
let uiFx:ReturnType<typeof uiAudio>|undefined,uiEnabled=true
try{uiEnabled=localStorage.getItem(uiStorage)!=='1'}catch{}
const uiMute=$('uiSoundMute') as HTMLInputElement;uiMute.checked=!uiEnabled
uiMute.onchange=()=>{uiEnabled=!uiMute.checked;try{localStorage.setItem(uiStorage,uiEnabled?'0':'1')}catch{}uiFx?.settings(uiEnabled)}
function uiPlay(cue:UiCue,gesture=false){
 if(!uiEnabled||document.hidden)return
 if(!ac){if(!gesture)return;ac=new AudioContext()}
 uiFx??=uiAudio(ac,uiEnabled)
 if(ac.state==='running')uiFx.play(cue)
 else if(gesture)void ac.resume().then(()=>{if(uiEnabled&&!document.hidden)uiFx?.play(cue)}).catch(()=>{})
}
// Native trusted click covers buttons/tabs/checkboxes, never hover or repeated
// movement events. Keyboard-only modal actions below have equivalent feedback.
document.addEventListener('click',event=>{
 if(!event.isTrusted||!(event.target instanceof Element))return
 const button=event.target.closest('button:not(:disabled), input[type=checkbox], select')
 if(button&&button!==uiMute)uiPlay('tap',true)
},true)
window.addEventListener('pagehide',()=>uiFx?.close())
let activeAtmosphere:ReturnType<typeof ambientAudio>|undefined
const ambience=ambienceMenu(prefs=>activeAtmosphere?.settings(prefs))
function toggleAmbience(){
 quickWheel.close()
 if(ambience.shown()){ambience.close();return}
 if(document.querySelector('dialog[open]'))return
 aiming=false;keys.clear();actions.close();reloadChoices.close();send()
 ambience.open()
}
$('ambienceStart').onclick=toggleAmbience
$('ambienceHud').onclick=toggleAmbience
function openHealth(tab:'wounds'|'stats'='wounds',reading?:string){
 quickWheel.close()
 if(!w||ws?.readyState!==1||$('hud').hidden)return
 aiming=false;actions.close();reloadChoices.close();bag=false;showFloor=showMap=false;keys.clear();send()
 if(workshopShown())closeWorkshops(true)
 if(pack.shown())pack.reset()
 if(career.shown())career.close()
 health.open(tab,reading)
}
$('injuryHint').onclick=()=>openHealth()
const help=controlHelp($('openControls'),$('controlsWindow') as HTMLDialogElement,$('closeControls'),$('controlGroups'),()=>{aiming=false;actions.close();reloadChoices.close();keys.clear();send()},bindings,()=>{coach.refresh();pack.refreshBindings();if(w&&!$('hud').hidden)draw()})
// The clickable field belt and the remappable physical keys use the same
// actual panel transitions, including neutral input and clearing aim.
function openFieldPanel(panel:FieldPanel,healthTab:'wounds'|'stats'='wounds',reading?:string){
 quickWheel.close()
 if(!w||$('hud').hidden||document.hidden||document.querySelector('dialog[open]')||workshopShown()||pack.fieldBlocked()||career.shown())return
 if(pack.shown()&&panel!=='kit')pack.close(false)
 if(panel==='health'){uiPlay('open',true);openHealth(healthTab,reading);draw();return}
 if(panel==='group'){aiming=false;actions.close();reloadChoices.close();keys.clear();send();uiPlay('open',true);party.open();return}
 if(w.players[id].vital.deceased)return
 aiming=false;actions.close();reloadChoices.close();bag=false;keys.clear();if(panel==='map'&&!showMap)fieldZoom.cancel();send()
 if(panel==='map'){showMap=!showMap;showFloor=false}
 else {showFloor=showMap=false
  if(panel==='journal')career.open(w.t)
  else pack.open(w.players[id].hp)
 }
 uiPlay('open',true);draw()
}
const choosePartyRegion=(key:string)=>{
 localStorage.setItem('district',key);const label=known(key)?.name||(key===TRAINING?'Зелёная лампа':identify(key)?'Район группы':regions[key]?.name??'Мир группы')
 localStorage.setItem('districtLabel',label)
 $('choose').textContent='◎ '+label+' · Сменить район'
 $('info').textContent='Район группы выбран. Можно войти.'
 void rules.refresh()
}
const party=partyPanel(id,selected,()=>safeProofTransport(location.protocol,location.hostname)?deviceProof(id,localStorage,bytes=>crypto.getRandomValues(bytes)):undefined,
 choosePartyRegion,()=>!!ws&&ws.readyState===1&&!$('hud').hidden,packet=>{if(ws?.readyState===1)ws.send(JSON.stringify(packet))},key=>known(key)?.name||(key===TRAINING?'Зелёная лампа':identify(key)?'Район '+key.replace(/^osm-/,''):regions[key]?.name??key))
$('partyEntry').onclick=()=>party.open()
const field=fieldHud($('fieldVitals'),$('fieldNav'),bindings,openFieldPanel)
// The existing server accepts one route request per three simulation ticks.
 // Coalesce rapid map clicks locally rather than silently dropping the latest
 // choice. No change to the existing transport or server rate limit.
let mapTimer:number|undefined,lastRouteTick=-Infinity,lastRouteSocket:WebSocket|undefined
function cancelMapRequest(){if(mapTimer!==undefined)window.clearTimeout(mapTimer);mapTimer=undefined}
function routeRequest(target:number,mode:string,avoid?:string){
 cancelMapRequest();const socket=ws,deadline=performance.now()+2500
 if(lastRouteSocket!==socket){lastRouteTick=-Infinity;lastRouteSocket=socket}
 function sendLatest(){
  mapTimer=undefined
  if(!w||!showMap||socket!==ws||socket?.readyState!==1||performance.now()>deadline)return
  if(w.t-lastRouteTick<4){mapTimer=window.setTimeout(sendLatest,50);return}
  lastRouteTick=w.t;socket.send(JSON.stringify({type:'Route',target,mode,avoid}))
 }
 sendLatest()
}
const mapInterface=mapPanel(routeRequest,()=>{showMap=showFloor=false;cancelMapRequest();draw()},()=>{if(w&&floorAt(w,w.players[id])){showFloor=!showFloor;clearMapHover();draw()}},draw,cancelMapRequest,amount=>mapZoom(amount))
const recovery=new RecoveryPlan()
const claimProfile=$('claimProfile') as HTMLButtonElement,profileProtection=$('profileProtection')
let profileAccess:ProfileAccess|undefined
function showProfileAccess(access?:ProfileAccess,warning?:string){
 profileAccess=access
 profileProtection.hidden=false
 profileProtection.textContent=warning??(access?.state==='protected'?
  'Профиль района защищён ключом этого браузера. Не удаляйте локальные данные.':
  'Старый профиль без защиты. Публичный UUID сам по себе не подтверждает владельца.')
 $('leaveSession').title='Выйти в главное меню · '+(access?.state==='protected'?'профиль защищён':'старый режим доступа')
 claimProfile.hidden=!(access?.state==='legacy'&&access.mayClaim)
 claimProfile.disabled=false;claimProfile.textContent='Защитить старый профиль'
}
claimProfile.onclick=()=>{
 if(!profileAccess?.mayClaim||ws?.readyState!==1||$('hud').hidden)return
 // There was no prior authentication of this UUID. This is intentionally a
 // separate, host-enabled action; the server cannot prove the old owner.
 aiming=false;keys.clear();actions.close();reloadChoices.close();send()
 if(!window.confirm('Старый UUID был публичным: владение прежним героем не доказано. Привязка закроет вход без ключа этого браузера; потеря локальных данных лишит доступа. Привязать только если вы уверены в владельце?'))return
 claimProfile.disabled=true;claimProfile.textContent='Сохраняем ключ…'
 ws.send(JSON.stringify({type:'ProfileClaim',confirm:true}))
}
let retryTimer:number|undefined,finishSession:((code:number,refreshRules?:boolean)=>void)|undefined,pageLeaving=false
function lockSessionMenu(locked:boolean){
 for(const id of ['choose','customize','survivalRules','partyEntry'])$(id).toggleAttribute('inert',locked)
}
function showSessionMenu(code:number,refreshRules=code===1000||code===4005||code===4001){
 const enter=$('enter') as HTMLButtonElement
 enter.disabled=false;enter.textContent='Войти в мир  →'
 $('cancelReconnect').hidden=true;lockSessionMenu(false);claimProfile.hidden=true
 $('start').style.display='flex';$('hud').hidden=true;mapInterface.hide();$('osmCredit').hidden=true;$('injuryHint').hidden=true
 $('info').textContent=code===1000?'Сеанс завершён. Можно войти снова.':code===4005?'Проверьте условия мира. Их уже задал другой игрок.':code===4004?'Проверьте профессию и код сборки.':code===4006?(party.active()?'Нет безопасной достижимой точки рядом с группой. Попробуйте позже или покиньте группу в меню «Группа» для обычного входа.':'Нет безопасной свободной точки появления. Попробуйте позже.'):code===4001?'Герой уже в игре или достигнут предел сервера. Попробуйте позже.':
  code===4002?'Район не найден. Проверьте точку на суше.':
  code===4003?'Не удалось загрузить сохранение или снимок. Попробуйте позже.':code===4008?'Группа не готова: проверьте код и дождитесь друга в мире.':code===4007?'Ключ профиля района отсутствует или неверен. Используйте исходный браузер и HTTPS (или localhost); UUID не даёт доступ.':'Связь потеряна. Войдите снова.'
 if(refreshRules&&!pageLeaving&&!document.hidden)void rules.refresh()
}
function cancelSession(){
 const wasLive=ws?.readyState===1&&!$('hud').hidden
 recovery.cancel()
 if(retryTimer!==undefined){window.clearTimeout(retryTimer);retryTimer=undefined}
 const finish=finishSession
 if(finish)finish(1000,wasLive)
 else showSessionMenu(1000,false)
}
$('leaveSession').onclick=cancelSession
$('cancelReconnect').onclick=cancelSession
window.addEventListener('pagehide',()=>{
 // Navigation/exit opts out; a back-forward-cache page does not silently rejoin.
 pageLeaving=true
 if(finishSession||retryTimer!==undefined)cancelSession()
})
window.addEventListener('pageshow',()=>{pageLeaving=false})
$('enter').onclick=async()=>{
 const enter=$('enter') as HTMLButtonElement
 if(enter.disabled)return
 enter.disabled=true;enter.textContent='Готовим район…'
 const partyProblem=await party.beforeEntry();if(partyProblem||party.mismatch()){enter.disabled=false;enter.textContent='Войти в мир  →';$('info').textContent=partyProblem||'Группа находится в другом районе. Выберите её район или покиньте группу.';party.open(false);return}
 if(location.protocol&&!rules.ready()&&!await rules.refresh()){
  enter.disabled=false;enter.textContent='Войти в мир  →'
  $('info').textContent='Условия недоступны. Проверьте район и соединение.'
  return
 }
 const secure=safeProofTransport(location.protocol,location.hostname)
 const proof=secure?deviceProof(id,localStorage,bytes=>crypto.getRandomValues(bytes)):undefined
 if(secure&&!proof){enter.disabled=false;enter.textContent='Войти в мир  →';$('info').textContent='Локальный ключ профиля повреждён или не сохраняется. Восстановите данные исходного браузера; новый ключ поверх старого не создан.';return}
 if(!secure&&location.protocol==='http:'&&!window.confirm('HTTP без шифрования: ключ не будет передан, доступ только в старом режиме. Для защиты нового профиля откройте HTTPS. Продолжить без защиты?')){enter.disabled=false;enter.textContent='Войти в мир  →';return}
 profileAccess=undefined;claimProfile.hidden=true;profileProtection.hidden=true
 if(!secure)showProfileAccess(undefined,'HTTP без шифрования: ключ не передаётся, только старый режим доступа.')
 const region=selected(),epoch=recovery.begin(),landing=readLanding(localStorage,region)
 // Capture the exact world/profile once. A retry never changes region, role or
 // permissions and never resends an old action/receipt/held input.
 const url=(location.protocol==='https:'?'wss://':'ws://')+location.host+'/play?region='+encodeURIComponent(region)+'&id='+id+'&build='+roster.code()+rules.query()+'&control=2&snapshot=1&livingView=1'+(poseEnabled?'&pose=1':'')+(columnsEnabled?'&columns=1':'')+(flowEnabled?'&flow=1':'')+(grantPrediction?'&motion=1':'')+(roadPredictionEnabled?'&roadMotion=1':'')+(interestEnabled?'&aoi=1':'')+(corpseEnabled?'&corpses=1':'')+(proof?'&auth=1':'')+(party.active()?'&party=1':'')+(landing?'&landing='+encodeURIComponent(landing.id):'')
 connectSession(url,region,epoch,proof)
}
// Do not accept clicks until module initialization has installed the handler.
$('enter').removeAttribute('disabled')
function connectSession(url:string,region:string,epoch:number,proof?:string){
 if(!recovery.active(epoch))return
 profileAccess=undefined;claimProfile.hidden=true
 const enter=$('enter') as HTMLButtonElement
 enter.disabled=true;enter.textContent=recovery.established(epoch)?'Восстанавливаем связь…':'Входим в мир…'
 $('cancelReconnect').textContent=recovery.established(epoch)?'Отменить повторный вход':'Отменить вход'
 $('cancelReconnect').hidden=false;lockSessionMenu(true)
 keys.clear();heldRepeats.reset();aiming=false;actions.close();bag=false;showMap=showFloor=false;scene=undefined;mapView.zoom=region===TRAINING?6:1;mapView.x=mapView.y=0;mapView.directions=undefined;mapView.hover=undefined
 $('hud').classList.remove('mapOpen')
 ac??=new AudioContext();ac.resume()
 const stream=newCues(),fx=contacts(ac,32-2-ambientLoopBudget-uiVoiceBudget),localSfx=sceneSfx(ac,(w,key,ang,cue)=>fx.play(w,key,ang,cue))
 const atmosphere=ambientAudio(ac,ambience.prefs()),listen=ambientReader()
 activeAtmosphere=atmosphere
 const motor=ac.createOscillator(),volume=ac.createGain()
 let welcomed=0,finished=false,hiddenFrameAck=-1
 motor.frequency.value=64
 volume.gain.value=0
 motor.connect(volume).connect(ac.destination)
 motor.start()
 controlSeq=0;lastControlPacket=undefined;corpseVisuals=[];resetPresentation();localPredictor.reset();roadPredictor.reset();motionSerial=0
 party.resetChat();ws=new WebSocket(url)
 const socket=ws,watch=new ReceiveWatch(performance.now())
 if(proof)socket.onopen=()=>{if(!finished&&ws===socket&&recovery.active(epoch))socket.send(JSON.stringify({type:'ProfileProof',token:proof}))}
 const uiReceipts=new Set<string>()
 const snapshots=(columnsEnabled?columnSnapshotReader:poseEnabled?poseSnapshotReader:snapshotReader)(()=>{if(!finished&&socket.readyState===1)socket.send(JSON.stringify({type:'SnapshotRefresh'}))})
 const heartbeat=window.setInterval(()=>{
  if(finished||ws!==socket)return
  if(watch.pulse(performance.now(),document.hidden,recovery.established(epoch)?12000:30000)){finish(4000);return}
  if(socket.readyState===1&&!document.hidden&&socket.bufferedAmount===0&&lastControlPacket)sendControl(lastControlPacket)
 },100)
 function finish(code:number,refreshRules?:boolean){
  if(finished)return
  finished=true;window.clearInterval(heartbeat)
  if(socket.readyState<2)try{socket.close(code===1000?1000:4000,code===1000?'Leaving':'Receive timeout')}catch{}
  motor.stop();volume.disconnect();localSfx.close();fx.close();atmosphere.close()
  if(activeAtmosphere===atmosphere)activeAtmosphere=undefined
  if(ws!==socket)return
  party.resetChat();ambience.close()
  finishSession=undefined
  claimProfile.hidden=true
  coach.disconnect()
  // Existing queued/held actions and prediction never cross transports. The
  // server's close path decides whether a previously sent action committed.
  keys.clear();heldRepeats.reset();aiming=false;lastControlPacket=undefined;corpseVisuals=[];resetPresentation();localPredictor.reset();roadPredictor.reset();motionSerial=0
  bag=false;showMap=showFloor=false;actions.close();usePrompt.clear();reloadChoices.close()
  quickWheel.close();help.hide();health.reset();roster.reset();career.close();closeWorkshops();pack.reset()
  $('start').style.display='flex';$('hud').hidden=true;mapInterface.hide();$('osmCredit').hidden=true;$('injuryHint').hidden=true
  const retry=recovery.lost(epoch,code)
  if(!retry){showSessionMenu(code,refreshRules);return}
  enter.disabled=true;enter.textContent='Восстанавливаем связь…'
  $('cancelReconnect').textContent='Отменить повторный вход';$('cancelReconnect').hidden=false;lockSessionMenu(true)
  $('info').textContent='Связь потеряна · повторный вход '+retry.attempt+'/'+retry.total+'. Состояние придёт с сервера.'
  retryTimer=window.setTimeout(()=>{
   retryTimer=undefined
   if(recovery.active(epoch))connectSession(url,region,epoch,proof)
  },retry.delay)
 }
 finishSession=finish
 ws.onmessage=e=>{
 if(finished||ws!==socket||!recovery.active(epoch))return
 watch.received(performance.now())
 const packet=JSON.parse(e.data)
 if(Object.hasOwn(packet,'party')||packet.partyNotice){party.receive(packet.party,packet.partyNotice);return}
 if(Object.hasOwn(packet,'partyChat')||packet.partyChatError){party.receiveChat(packet.partyChat,packet.partyChatError);return}
 if(packet.profileAccess){
  const access=packet.profileAccess as ProfileAccess
  if((access.state==='protected'||access.state==='legacy')&&typeof access.mayClaim==='boolean')showProfileAccess(access)
  return
 }
 if(Array.isArray(packet.corpseVisuals)){corpseVisuals=packet.corpseVisuals;return}
 if(packet.health){health.receive(packet.health,packet.viewSeq);coach.panel('health',health.shown());return}
 if(packet.sheet){career.receive(packet.sheet);coach.panel('journal',career.shown());return}
 if(packet.inventory){quickWheel.receive(packet.inventory);coach.inventory(packet.inventory,pack.shown());if(roadWorkshop.shown())roadWorkshop.receive(packet.inventory);else if(vanWorkshop.shown())vanWorkshop.receive(packet.inventory);else pack.receive(packet.inventory);return}
 if(packet.reloadSources){reloadChoices.receive(packet.reloadSources);return}
 if(packet.receipt){const r=packet.receipt;const key=String(r.commandId??r.id??'');if(!key||!uiReceipts.has(key)){if(key){uiReceipts.add(key);while(uiReceipts.size>64)uiReceipts.delete(uiReceipts.values().next().value!)};uiPlay(r.code==='OK'?'confirm':r.code==='INTERRUPTED'?'tap':'deny')}coach.receipt(r);vanWorkshop.receipt(r);roadWorkshop.receipt(r);pack.receipt(r);return}
 if(packet.tiles){
  motionSerial=packet.tiles.serial;localPredictor.invalidate();roadPredictor.invalidate();roadContext=undefined
  scene=receiveTiles(scene,decodeTiles(packet.tiles))
  ws.send(JSON.stringify({type:'MapReady',serial:packet.tiles.serial}))
  return
 }
 if(packet.boundary){localPredictor.suspend(performance.now());roadPredictor.suspend(performance.now());boundaryUntil=performance.now()+900;return}
 if(packet.directions){mapView.directions=packet.directions;return}
 if(packet.conflict){
  pendingHood=undefined;uiPlay('deny')
  localPredictor.suspend(performance.now());roadPredictor.suspend(performance.now())
  conflictUntil=performance.now()+2400
  conflictText=packet.conflict==='context'?'Действие изменилось · выберите снова':packet.conflict==='room'?'Действие отменено • состояние объекта изменилось':packet.conflict==='door'?'Дверь уже сдвинули':'Обыск отменён • содержимое уже изменилось'
  if(roadWorkshop.shown())roadWorkshop.fail(conflictText);else if(vanWorkshop.shown())vanWorkshop.fail(conflictText)
  return
 }
 const state=snapshots.read(packet)
 if(!state)return
 w=state as unknown as World&{roomCapacity?:number,inputAck?:number,motionGrant?:MotionGrant,roadMotion?:RoadMotionBasis}
 if(w.geo){
  if(!scene){ws.send(JSON.stringify({type:'MapRefresh'}));return}
  scene=bindScene(w,scene)
 }
 captureVisual()
 if(pendingHood){const request=pendingHood,g=vanHoodGeneration(w);if(vanHoodOpen(w)&&g===request.generation&&canOpenVanWorkshop(w,id)){pendingHood=undefined;openVanWorkshop()}else if(g>=request.generation||w.t>request.until||!canOpenVanWorkshop(w,id))pendingHood=undefined}
 if(flowEnabled&&document.hidden&&(hiddenFrameAck<0||w.t-hiddenFrameAck>=2)){hiddenFrameAck=w.t;socket.send(JSON.stringify({type:'FrameAck',frameAck:w.t}))}
 if(!welcomed){
  if(proof&&!profileAccess)showProfileAccess(undefined,'Сервер не подтвердил защиту профиля: возможен старый протокол.')
  recovery.confirm(epoch);$('cancelReconnect').hidden=true;lockSessionMenu(false)
 }
 $('start').style.display='none';$('hud').hidden=false
 const actor=w.players[id]
 coach.observe(w,scene)
 if(welcomed!==actor.vital.life){roster.sync(actor.profile);welcomed=actor.vital.life;send()}
 if(health.update(w))openHealth()
 const fresh=stream(w.events)
 const attacked=fresh.some(a=>a.type==='hurt'&&dist(a,actor)<.5&&a.level===actor.level)
 pack.update(actor.hp,w.t,attacked)
 if(attacked)quickWheel.close();else quickWheel.update()
 vanWorkshop.update(w,id,attacked);roadWorkshop.update(w,id,attacked)
 pack.dock(!quickWheel.shown()&&!workshopShown()&&!showMap&&!help.shown()&&!health.shown()&&!career.shown()&&!ambience.shown()&&!party.shown()&&!actor.vital.deceased,actor.hp,actor.carry.massG,actor.carry.comfortG)
 if(attacked)career.close()
 for(const a of fresh)fx.play(w,id,angle,a)
 localSfx.update(w,id,angle,performance.now(),document.hidden)
 const atmosphereState=listen(w,id,scene,skySample(w.t,w.region,w.geo?.seed,w.geo?.climateProfile,w.geo?.calendarStart),angle,performance.now())
 if(atmosphereState)atmosphere.update(atmosphereState)
 const proximity=Math.max(0,1-dist(w.players[id],w.sites[0])/10)
 volume.gain.setTargetAtTime(cooling(w)?.045*proximity:0,ac.currentTime,.12)
 draw()
 }
 ws.onclose=e=>finish(e.code)
}
const matrix=new Matrix()
function setProjectionMatrix(){
 const a=Math.PI*angle/2,cs=Math.cos(a),sn=Math.sin(a),k=zoom
 matrix.set(k*(cs+sn),k*(cs-sn)/2,k*(cs-sn),-k*(cs+sn)/2,0,0)
}
function vector(x:number,y:number){setProjectionMatrix();return matrix.applyInverse({x,y})}
function aimZone(cone=ownInfectedCone(w.players[id],shownInfectedYaw??w.players[id].motion.yaw)){
 setProjectionMatrix()
 const p=w.players[id]
 let best=Infinity,match:{x:number,y:number,zone:HitZone,dx:number,dy:number,r:number,viewX:number,viewY:number,uid?:string}|undefined
 for(const m of w.mobs){
 if(cone&&!inLivingView(cone,m))continue
 const x=m.x-p.x,y=m.y-p.y
 const pose=renderPoint(m),origin=shownOrigin??p
 if(cone&&!inLivingView(cone,m,pose.x,pose.y))continue
 const screen=matrix.apply({x:pose.x-origin.x,y:pose.y-origin.y})
 for(const part of infectedArt.parts(m,w.t,angle,gripFrameCamera===angle&&gripFrameZoom===zoom?gripFrame.get(m):undefined)){
 const delta=Math.hypot(mouse.x-innerWidth/2-screen.x-part.x*zoom,mouse.y-innerHeight/2-screen.y-part.y*zoom)/(part.r*zoom)
 if(delta<best&&delta<1&&visualVisible(m)){
 best=delta;match={x,y,zone:part.zone,dx:part.x,dy:part.y,r:part.r,viewX:pose.x,viewY:pose.y,uid:m.uid??m.remains}
 }
 }
 }
 return match
}
function inventory(){
 return Object.keys(w.players[id].bag).filter(k=>w.players[id].bag[k]>0)
}
function sendControl(packet:object){
 if(ws?.readyState!==1)return
 lastControlPacket=packet
 const seq=++controlSeq
 const now=performance.now(),changed=predictionEnabled&&localPredictor.record(seq,packet,now),roadChanged=roadPredictionEnabled&&roadPredictor.record(seq,packet,now)
 ws.send(JSON.stringify({...packet,inputSeq:seq,...(flowEnabled&&w?{frameAck:w.t}:{})}))
 if(changed||roadChanged&&!!roadContext)schedulePresentation(true)
}
function contextBusy(p:World['players'][string]){
 return !!(p.job||p.packing||p.vehicleBeltWork||p.vital.job||p.vital.drag||p.wake||p.push||p.swing||p.reloading||
  p.weaponLoad||p.weaponCycle==='cycling'||p.weaponFault==='clearing')
}
function readContext(){
 const p=w.players[id]
 const present=!!(p?.online&&p.hp>0&&!p.vital.down&&!p.vital.deceased&&!contextBusy(p)&&
  !w.mobs.some(z=>z.grab?.target===id)&&!quickWheel.shown()&&!showMap&&!document.hidden&&!workshopShown()&&!pack.fieldBlocked()&&!health.shown()&&!career.shown())
 const allowed=present&&!!w.geo?.interiors&&!ridingBicycle(w,id)&&(inAnyVehicle(w,id)||!p.track)
 // The same nearby list is reused for HUD primary/alternatives and open
 // menu. Do not separately recompute it for each row or render frame.
 const options=allowed?fieldRoomOptions(roomOptions(w,id)):[]
 const a=present?interaction(w,id,allowed?options:undefined):undefined
 const primary:PrimaryTicket|undefined=a?{context:a.context,label:a.label,intent:a.intent,detail:a.detail,
  reason:a.reason,seconds:a.seconds,noise:a.noise,hands:a.hands}:undefined
 return {allowed,options,primary}
}
function contextFeedback(text:string){
 conflictText=text;conflictUntil=performance.now()+2400
 if(w&&!$('hud').hidden)draw()
}
function submitRoomIntent(intent:Intent){
 if(ws?.readyState!==1||!w||$('hud').hidden||document.hidden)return
 if(predictionEnabled){localPredictor.suspend(performance.now());roadPredictor.suspend(performance.now());schedulePresentation(true)}
 ws.send(JSON.stringify({x:0,y:0,key:'RoomUse',intent}))
}
function showContextMenu(){
 aiming=false;reloadChoices.close();keys.clear();send();bag=false
 draw()
}
function openContextMenu(){
 if(ws?.readyState!==1||!w||$('hud').hidden||document.hidden||actions.visible())return
 const context=readContext()
 if(!context.allowed)return
 actions.open(showContextMenu,context.primary)
}
function submitContext(ticket:PrimaryTicket){
 if(ws?.readyState!==1||!w||$('hud').hidden||document.hidden||pack.fieldBlocked()||health.shown()||career.shown())return
 const current=readContext()
 // Never silently retarget an E tap to the next closest object after a
 // movement, co-op revision or availability change.
 if(!samePrimary(ticket,current.primary)){contextFeedback('Действие изменилось · выберите снова');return}
 if(ticket.reason){
  if(current.allowed&&current.options.length)openContextMenu()
  else contextFeedback(ticket.reason)
  return
 }
 if(ticket.context===contextId('van-cargo',w.sites[1].id)){openVanCargo();return}
 if(vanHoodToken(ticket.context)){openVanWorkshop(ticket);return}
 if(ticket.intent){submitRoomIntent(ticket.intent);return}
 send('KeyE',ticket)
}
function send(key='',ticket?:PrimaryTicket){
 if(ws?.readyState!==1||!w||$('hud').hidden)return
 if(key&&predictionEnabled){
  const now=performance.now();localPredictor.suspend(now)
  // Space remains a legacy discrete packet plus the continuous held
  // service brake. On the confirmed own road driver the server's action
  // is a no-op; don't discard the valid local brake basis before the
  // immediately following held-control packet. All other actions fence.
  if(key!=='Space'||!canPredictRoad())roadPredictor.suspend(now)
  schedulePresentation(true)
 }
 const held=(s:string)=>+keys.has(s)
 const zone=key==='hit'?aimZone():undefined
 const a=zone??(key?vector(mouse.x-innerWidth/2,mouse.y-innerHeight/2):vector(held('KeyD')-held('KeyA'),held('KeyS')-held('KeyW')))
 const look=(aiming?aimZone():undefined)??vector(mouse.x-innerWidth/2,mouse.y-innerHeight/2)
 const viewRadius=fieldViewRadius()
 const wheelVehicle=ticket?.context.startsWith('["quick-vehicle",')||anyHoodToken(ticket?.context)||anyRoadPanelToken(ticket?.context)
 const packet={x:a.x,y:a.y,key,context:key==='KeyE'?ticket?.context:undefined,item:key==='KeyP'?inventory()[choice]:undefined,serial:w.offers.find(o=>o.to===id)?.serial,head:zone?.zone==='head',hitZone:zone?.zone,door:key==='KeyE'&&ticket&&!wheelVehicle?doorRequest(w,id):undefined,loot:key==='KeyE'&&ticket&&!wheelVehicle?lootRequest(w,id):undefined,aiming,aimX:look.x,aimY:look.y,run:keys.has('ShiftLeft'),slow:keys.has('KeyC'),quiet:keys.has('KeyZ'),resist:keys.has('Space'),autoResist:localStorage.getItem('autoResist')==='true',viewRadius}
 if(key)ws.send(JSON.stringify(packet));else sendControl(packet)
}
window.addEventListener('rotline-resist-mode',()=>send())
window.addEventListener('resize',()=>{if(showMap)clearMapHover(false);if(w&&!$('hud').hidden)draw();send()})
onkeydown=e=>{
 const raw=e.code,code=bindings.canonical(raw)
 if(e.defaultPrevented)return
 if(raw==='F1'){quickWheel.close();e.preventDefault();if(!e.repeat&&w&&!$('hud').hidden&&!ambience.shown()){uiPlay('open',true);help.toggle()}return}
 if(quickWheel.shown()&&raw==='F4')quickWheel.close()
 if(quickWheel.shown()&&raw!=='F2'){if(quickWheel.key(e))e.preventDefault();return}
 if(help.shown()){if(raw==='F2'){e.preventDefault();textSize(!document.body.classList.contains('large'))}return}
 // Native Enter/Space activate a focused HUD action button exactly once.
 // Tab inside this region is real keyboard navigation, not bag toggling.
 if((mapInterface.owns(e.target)||field.owns(e.target)||usePrompt.owns(e.target)||help.owns(e.target)||coach.owns(e.target)||e.target===$('objectiveTrack')||e.target===$('leaveSession')||e.target===claimProfile||e.target===$('cancelReconnect')||e.target===$('ambienceStart')||e.target===$('ambienceHud'))&&['Enter','Space','Tab'].includes(raw)){
  if(e.repeat&&raw!=='Tab')e.preventDefault()
  return
 }
 if(workshopShown()){
  if(raw==='Escape'||code==='KeyE'){e.preventDefault();if(!e.repeat)closeWorkshops(true)}
  else if(!['Tab','Enter','Space','ArrowUp','ArrowDown'].includes(raw))e.preventDefault()
  return
 }
 if(e.repeat){
  // Native key repeat is not a new action. But an explicit UI transition
  // clears movement; the continuing physical hold must recover on its next
  // native repeat once gameplay is active again only if this physical key
  // had a fresh accepted press in the current focus/transport epoch.
  if(!code||!heldRepeats.mayResume(raw,code)||keys.has(code)||!w||$('hud').hidden||document.hidden||
   document.querySelector('dialog[open]')||showMap||actions.visible()||reloadChoices.visible()||
   career.shown()||health.shown()||help.shown()||e.ctrlKey||e.altKey||e.metaKey||
   pack.contextShown()||(pack.shown()&&document.activeElement instanceof HTMLElement&&['INPUT','SELECT','TEXTAREA'].includes(document.activeElement.tagName))||
   w.players[id].vital.deceased)return
  e.preventDefault();keys.add(code);send();return
 }
 if(raw==='F4'&&!e.altKey&&!e.ctrlKey&&!e.metaKey){e.preventDefault();uiPlay('open',true);toggleAmbience();return}
 if(party.shown()){if(raw==='Escape'){e.preventDefault();party.close()}return}
 if(ambience.shown()){if(raw==='Escape'){e.preventDefault();ambience.close()}return}
 if(raw==='F2'){e.preventDefault();textSize(!document.body.classList.contains('large'));return}
 if(!w||$('hud').hidden||document.hidden)return
 if(career.shown()){
  if(raw===bindings.physical('KeyJ')&&!e.ctrlKey&&!e.altKey&&!e.metaKey){e.preventDefault();career.close()}
  return
 }
 if(health.shown()){
  if(health.key(e)){uiPlay('tap',true);e.preventDefault()}
  return
 }
 if(code==='KeyV'&&!e.ctrlKey&&!e.altKey&&!e.metaKey&&!showMap&&!(document.activeElement instanceof HTMLElement&&['INPUT','SELECT','TEXTAREA'].includes(document.activeElement.tagName))){e.preventDefault();openQuickWheel();return}
 if(pack.shown()){
  if(!pack.contextShown()&&code&&heldMovement.has(code)&&!(code==='KeyZ'&&inAnyVehicle(w,id))&&!e.ctrlKey&&!e.altKey&&!e.metaKey&&!(document.activeElement instanceof HTMLElement&&['INPUT','SELECT','TEXTAREA'].includes(document.activeElement.tagName))&&!raw.startsWith('Arrow')){e.preventDefault();heldRepeats.fresh(raw,code);keys.add(code);send();return}
  if(pack.fieldBlocked()||raw==='Escape'&&!actions.visible()&&!reloadChoices.visible()||code==='KeyI'){if(pack.key(e)){uiPlay('tap',true);e.preventDefault()}return}
 }
 if(!code)return
 if(bindings.assigned(raw)&&!e.ctrlKey&&!e.altKey&&!e.metaKey)e.preventDefault()
 if(code==='KeyH'&&!e.altKey&&!e.ctrlKey&&!e.metaKey){
  e.preventDefault();openFieldPanel('health');return
 }
 if(w.players[id].vital.deceased||e.ctrlKey||e.metaKey||e.altKey&&code!=='AltLeft')return
 if(code==='KeyJ'&&!e.altKey&&!e.ctrlKey&&!e.metaKey){
  e.preventDefault();openFieldPanel('journal');return
 }
 if(code==='KeyI'&&!e.altKey&&!e.ctrlKey&&!e.metaKey){
  e.preventDefault();openFieldPanel('kit');return
 }
 if(reloadChoices.input(raw)){e.preventDefault();return}
 if(actions.input(raw===bindings.physical('KeyE')?'KeyE':raw==='KeyE'?'':raw,e.shiftKey)){e.preventDefault();if(!actions.visible())draw();return}
 if(code==='KeyZ'&&!showMap&&inAnyVehicle(w,id)){e.preventDefault();openContextMenu();return}
 if(code==='AltLeft'||code==='Space'){e.preventDefault()}
 if(code==='Tab'){
  e.preventDefault()
  if(showMap){
   if(floorAt(w,w.players[id]))showFloor=!showFloor
   draw()
   return
  }
  bag=!bag
 }
 if(code==='KeyR'&&!showMap){
  e.preventDefault();actions.close();reloadChoices.begin(()=>{aiming=false;actions.close();keys.clear();send();bag=false});return
 }
 if(code==='KeyE'&&!showMap){
  e.preventDefault();reloadChoices.close()
  const actor=w.players[id],context=readContext()
  if(context.allowed){
   actions.begin(context.primary,showContextMenu)
  }else if(actor.job||actor.packing||actor.vehicleBeltWork||actor.vital.job||actor.vital.drag||actor.wake){
   // Escape has the same existing cancel/release/wake semantics, but
   // cannot become a fresh E interaction if the job finished in transit.
   send('Escape')
  }else if(context.primary)submitContext(context.primary)
  return
 }
 if(bag&&['ArrowUp','ArrowDown'].includes(raw)){
 e.preventDefault()
 const size=inventory().length||1
 choice=(choice+(raw==='ArrowUp'?-1:1)+size)%size
 return
 }
 if(code==='KeyP'&&!bag)return
 if(code==='Escape'){
  if(aiming){aiming=false;send()}
  if(w.players[id].job||w.players[id].packing||w.players[id].vehicleBeltWork||w.players[id].vital.job||w.players[id].vital.drag||w.players[id].vital.crateGrip||w.players[id].weaponLoad||w.players[id].weaponCycle==='cycling'||w.players[id].weaponFault==='clearing')send('Escape')
  actions.close();bag=false;showMap=showFloor=false
 }
 if(code==='KeyM'){
  openFieldPanel('map');return
 }
 if(showMap){
  if(!showFloor&&scene&&ws.readyState===1){
   const dirs=mapView.directions
   if(raw==='KeyR'&&dirs?.path){
    e.preventDefault();const road=dirs.path.lanes[Math.floor(dirs.path.lanes.length/2)]
    routeRequest(dirs.target,dirs.mode,road)
   }
   if(raw==='Backspace'){e.preventDefault();mapInterface.reset()}
  }
  return
 }
 if(code==='Digit5'&&!w.sent){send('KeyH');return}
 if(code==='KeyQ')angle--
 if(code==='KeyX')angle++
 if(code==='KeyQ'||code==='KeyX')draw()
 if(actions.pending()&&['KeyP','KeyY','KeyN','Digit1','Digit2','Digit3','Digit4','Digit5','KeyT','KeyF','KeyG','KeyH','KeyV','KeyB','KeyL','Space'].includes(code))actions.cancelPending()
 heldRepeats.fresh(raw,code);keys.add(code)
 if(['KeyP','KeyY','KeyN','Digit1','Digit2','Digit3','Digit4','Digit5','KeyT','KeyE','KeyF','KeyR','KeyG','KeyH','KeyB','KeyL','Space'].includes(code)){send(code);if(code==='Space')send()}
 else send()
}
onkeyup=e=>{
 const code=bindings.canonical(e.code),held=!!code&&keys.has(code)
 heldRepeats.release(e.code)
 if(code)keys.delete(code)
 if(pack.shown()&&held){send();return}
 if(quickWheel.shown()||workshopShown()||help.shown()||pack.fieldBlocked()||career.shown()||health.shown()||ambience.shown()||party.shown())return
 if(code==='KeyE'){
  const tap=actions.release()
  if(tap?.value)submitContext(tap.value)
 }
 if(code==='KeyR'&&reloadChoices.release())send('KeyR')
 send()
}
onblur=()=>{fieldZoom.cancel();pendingHood=undefined;heldRepeats.reset();quickWheel.close();localPredictor.suspend(performance.now());roadPredictor.suspend(performance.now());aiming=false;actions.close();reloadChoices.close();keys.clear();send()}
document.addEventListener('visibilitychange',()=>{
 fieldZoom.cancel();pendingHood=undefined;heldRepeats.reset();quickWheel.close();localPredictor.suspend(performance.now());roadPredictor.suspend(performance.now());aiming=false;actions.close();reloadChoices.close();keys.clear();send()
 if(document.hidden){resetPresentation();ac?.suspend()}
 else {ac?.resume();if(w&&!$('hud').hidden){captureVisual();draw()}}
})
let mapDrag:{id:number,x:number,y:number,lastX:number,lastY:number,moved:boolean,touch:boolean}|undefined
let mapTouchKey=''
function mapActive(){return !!w&&!!scene&&showMap&&!showFloor&&!$('hud').hidden}
function clearMapHover(redraw=true){
 const changed=!!mapView.hover;mapView.hover=undefined;mapTouchKey='';canvas.classList.remove('mapHit');mapInterface.hover(undefined)
 if(changed&&redraw&&mapActive())draw()
}
function mapHoverAt(x:number,y:number,touch=false){
 if(!mapActive()||!scene)return
 const projection=mapProjection(innerWidth,innerHeight,w.players[id],scene.map.header.terrain==='training'),hit=mapHitAt(w,scene,projection,x,y)
 const changed=mapView.hover?.key!==hit?.key;mapView.hover=hit
 canvas.classList.toggle('mapHit',!!hit);mapInterface.hover(hit,x,y,touch)
 if(changed)draw()
 return hit
}
function mapZoom(amount:number,x?:number,y?:number){
 if(!mapActive()||!scene)return
 const map=mapProjection(innerWidth,innerHeight,w.players[id],scene.map.header.terrain==='training')
 zoomMapAt(amount,innerWidth,innerHeight,w.players[id],scene.map.header.terrain==='training',x??(map.left+map.right)/2,y??(map.top+map.bottom)/2)
 clearMapHover(false)
 if(x!==undefined&&y!==undefined)mapHoverAt(x,y)
 draw()
}
canvas.addEventListener('pointerdown',e=>{
 if(!mapActive()||e.button!==0||!e.isPrimary)return
 e.preventDefault();mapDrag={id:e.pointerId,x:e.clientX,y:e.clientY,lastX:e.clientX,lastY:e.clientY,moved:false,touch:e.pointerType==='touch'}
 canvas.setPointerCapture(e.pointerId)
})
canvas.addEventListener('pointermove',e=>{
 if(!mapActive()||!e.isPrimary)return
 if(mapDrag&&mapDrag.id===e.pointerId){
  if(!mapDrag.moved&&Math.hypot(e.clientX-mapDrag.x,e.clientY-mapDrag.y)>6){mapDrag.moved=true;clearMapHover(false);canvas.classList.add('mapDragging')}
  if(mapDrag.moved&&mapView.zoom>1&&scene){panMapBy(e.clientX-mapDrag.lastX,e.clientY-mapDrag.lastY,innerWidth,innerHeight,w.players[id],scene.map.header.terrain==='training');draw()}
  mapDrag.lastX=e.clientX;mapDrag.lastY=e.clientY
  return
 }
 if(e.pointerType!=='touch')mapHoverAt(e.clientX,e.clientY)
})
canvas.addEventListener('pointerup',e=>{
 if(!mapDrag||mapDrag.id!==e.pointerId)return
 const press=mapDrag;mapDrag=undefined;canvas.classList.remove('mapDragging')
 if(canvas.hasPointerCapture(e.pointerId))canvas.releasePointerCapture(e.pointerId)
 if(!mapActive())return
 if(press.moved){if(!press.touch)mapHoverAt(e.clientX,e.clientY);return}
 const hit=mapHoverAt(e.clientX,e.clientY,press.touch)
 if(!hit){mapTouchKey='';return}
 if(!press.touch||mapTouchKey===hit.key){mapInterface.choose(hit);mapTouchKey='';if(press.touch&&hit.target!==undefined)clearMapHover()}
 else mapTouchKey=hit.key
})
canvas.addEventListener('pointercancel',e=>{if(mapDrag?.id===e.pointerId){mapDrag=undefined;canvas.classList.remove('mapDragging');clearMapHover()}})
canvas.addEventListener('pointerleave',e=>{if(e.pointerType!=='touch'&&mapActive()&&!mapDrag)clearMapHover()})
canvas.onmousemove=e=>{
 mouse={x:e.clientX,y:e.clientY}
 if(showMap)return
 if(aiming&&performance.now()-lastAimSent>=50){lastAimSent=performance.now();send()}
}
canvas.oncontextmenu=e=>e.preventDefault()
canvas.onmousedown=e=>{
 mouse={x:e.clientX,y:e.clientY}
 if(document.hidden||showMap||quickWheel.shown()||workshopShown()||actions.visible()||reloadChoices.visible()||pack.fieldBlocked()||career.shown()||health.shown()||ambience.shown()||party.shown())return
 if(e.button===2){actions.cancelPending();e.preventDefault();aiming=true;send()}
 else if(e.button===0){actions.cancelPending();send('hit')}
}
window.addEventListener('mouseup',e=>{if(e.button===2&&aiming){aiming=false;send()}})
canvas.onwheel=e=>{
 if(showMap&&showFloor)return
 if(showMap){e.preventDefault();if(scene)mapZoom(e.deltaY,e.clientX,e.clientY);return}
 if(!w||$('hud').hidden)return
 e.preventDefault()
 if(!fieldZoom.wheel(e.deltaY,performance.now()))return
 // Before any expanded paint, advertise the maximum of rendered/target
 // world extents through the existing control packet, not every rAF.
 if(profile){performance.mark('rotline.cameraZoomStart',{detail:{from:zoom,target:fieldZoom.target,viewRadius:fieldViewRadius()}});if(performance.getEntriesByName('rotline.cameraZoomStart').length>3000)performance.clearMarks('rotline.cameraZoomStart')}
 send();draw()
}
function polygon(color:string,...points:number[][]){
 c.fillStyle=color;c.beginPath();for(const [x,y] of points)c.lineTo(x,y);c.closePath();c.fill()
}
function oval(x:number,y:number,r:number,h:number,color:string){
 c.fillStyle=color;c.beginPath();c.ellipse(x,y,r,h,0,0,7);c.fill()
}
const tags:{x:number,y:number,width:number,s:string,color:string}[]=[]
function label(x:number,y:number,s:string,color='#fff3d3'){
 c.font='bold 14px Arial';c.textAlign='center';const width=c.measureText(s).width+22
 if(Math.abs(x-innerWidth/2)<width/2+zoom*1.38&&y>innerHeight/2-zoom*2.7-15&&y<innerHeight/2+zoom*.75+18)return
 if(tags.some(t=>Math.abs(t.x-x)<(t.width+width)/2+4&&Math.abs(t.y-y)<30))return
 tags.push({x,y,width,s,color})
}
function paintLabels(){
 c.save()
 c.font='bold 14px Arial';c.textAlign='center'
 for(const {x,y,width,s,color} of tags){
  c.fillStyle='#101e21e8';c.fillRect(x-width/2,y-18,width,26);c.fillStyle=color;c.fillText(s,x,y)
 }
 c.restore()
}
const profile=presentationProfile.has('profile')
function localPresentationActive(now:number){return canPredictLocal()&&localPredictor.active(now)||canPredictRoad()&&roadPredictor.active(now)}
function presentationActive(now:number){return visuals.active(now)||localPresentationActive(now)||!showMap&&(fieldZoom.active||frontWallEase.active())}
function schedulePresentation(force=false){
 if(force)forcePaint=true
 if(visualFrame||document.hidden||$('hud').hidden||!hudDirty&&!forcePaint&&(showMap||!presentationActive(performance.now())))return
 visualFrame=requestAnimationFrame(now=>{
  visualFrame=0
  if(document.hidden||$('hud').hidden)return
  const local=!showMap&&(localPresentationActive(now)||fieldZoom.active||frontWallEase.active()),active=!showMap&&presentationActive(now)
  // One Canvas paint per actual animation frame. A fresh snapshot marks
  // HUD dirty, not a second immediate render. Held own input follows rAF
  // directly; remote-only visual updates retain the prior adaptive budget.
  const budget=local?0:Math.max(16,Math.min(50,lastPaintCost*1.45))
  if(hudDirty||forcePaint||now-lastPaintAt>=budget||!active){
   const update=hudDirty;hudDirty=forcePaint=false;paintPresentation(update)
  }
  schedulePresentation()
 })
}
function draw(){if(document.hidden)return;hudDirty=true;schedulePresentation(true)}
function paintPresentation(updateHud:boolean){
 const start=performance.now();pictureAt=start;localVisualMotion=undefined;localRoadPose=undefined;localRoadPainted=false
 const camera=showMap?undefined:fieldZoom.paint(start)
 if(camera)zoom=camera.zoom
 const paintedBefore=profile?infectedArt.activeStats().painted:0
 drawFrame(updateHud)
 lastPaintAt=start;lastPaintCost=Math.max(0,performance.now()-start)
 if(camera?.settled)send() // one final interest correction, never per-frame
 if(profile){
  if(camera?.changed||camera?.settled){performance.mark('rotline.cameraZoom',{detail:{zoom,target:fieldZoom.target,settled:camera.settled,viewRadius:fieldViewRadius(),angle}});if(performance.getEntriesByName('rotline.cameraZoom').length>3000)performance.clearMarks('rotline.cameraZoom')}
  performance.measure('rotline.draw',{start})
  const tag=updateHud?'rotline.snapshot':'rotline.visual'
  performance.measure(tag,{start})
  const infected=infectedArt.activeStats()
  performance.mark('rotline.infectedTiles',{detail:{...infected,drawn:infected.painted-paintedBefore}})
  if(performance.getEntriesByName('rotline.infectedTiles').length>3000)performance.clearMarks('rotline.infectedTiles')
  if(performance.getEntriesByName('rotline.infectedViewport').length>3000)performance.clearMarks('rotline.infectedViewport')
  const p=w.players[id]
  if(predictionEnabled&&shownOrigin&&(grantPrediction?!!w.motionGrant:!!localVisualMotion)&&Math.hypot(shownOrigin.x-p.x,shownOrigin.y-p.y)>.001){
   performance.mark('rotline.predicted',{detail:{x:shownOrigin.x,y:shownOrigin.y,authoritativeX:p.x,authoritativeY:p.y,ack:w.inputAck,seq:controlSeq,tick:w.t,motion:localVisualMotion,grant:!!w.motionGrant}})
   if(performance.getEntriesByName('rotline.predicted').length>3000)performance.clearMarks('rotline.predicted')
  }
  const paintedRoad=shownRoadProof()
  if(paintedRoad&&roadContext&&shownOrigin){
   const b=roadContext.basis,q=paintedRoad
   performance.mark('rotline.localRoadPose',{detail:{vehicle:b.vehicle,tick:w.t,ack:w.inputAck,seq:controlSeq,x:q.x,y:q.y,yaw:q.yaw,speed:q.speed,cameraX:shownOrigin.x,cameraY:shownOrigin.y,authoritativeX:b.pose.x,authoritativeY:b.pose.y,authoritativeYaw:b.pose.yaw,authoritativeSpeed:b.pose.speed,...(q.wheelAngle!==undefined?{wheelAngle:q.wheelAngle,authoritativeWheelAngle:b.pose.wheelAngle}:{}),...(q.sideSpeed!==undefined?{sideSpeed:q.sideSpeed,authoritativeSideSpeed:b.pose.sideSpeed}:{})}})
   if(performance.getEntriesByName('rotline.localRoadPose').length>3000)performance.clearMarks('rotline.localRoadPose')
  }
  if(!grantPrediction&&predictionEnabled&&shownOrigin&&localGraspMode.mode!=='none'){
   performance.mark('rotline.ownGraspPose',{detail:{mode:localGraspMode.mode,until:localGraspMode.until,tick:w.t,ack:w.inputAck,seq:controlSeq,x:shownOrigin.x,y:shownOrigin.y,authoritativeX:p.x,authoritativeY:p.y,predicted:!!localVisualMotion,motion:localVisualMotion??p.motion}})
   if(performance.getEntriesByName('rotline.ownGraspPose').length>3000)performance.clearMarks('rotline.ownGraspPose')
  }
  // Explicit native test-only observation of the actual painted camera and
  // selected authored floor, including authoritative stair jobs (not a grant).
  if(presentationProfile.get('floorMotion')==='1'&&!showMap&&shownOrigin){
   performance.mark('rotline.floorMotion',{detail:{tick:w.t,ack:w.inputAck,seq:controlSeq,level:p.level,paintedFloor:routeFrame?.f?.level,plan:routeFrame?.f?.id,x:shownOrigin.x,y:shownOrigin.y,authoritativeX:p.x,authoritativeY:p.y,job:p.job?.op,predicted:!!localVisualMotion}})
   if(performance.getEntriesByName('rotline.floorMotion').length>3000)performance.clearMarks('rotline.floorMotion')
  }
  if(!grantPrediction&&predictionEnabled&&shownOrigin&&localVisualMotion){
   performance.mark('rotline.localPose',{detail:{x:shownOrigin.x,y:shownOrigin.y,authoritativeX:p.x,authoritativeY:p.y,tick:w.t,ack:w.inputAck,seq:controlSeq,motion:localVisualMotion,track:p.track}})
   if(performance.getEntriesByName('rotline.localPose').length>3000)performance.clearMarks('rotline.localPose')
  }
  for(const name of ['rotline.draw',tag,'rotline.vehicleActorMask','rotline.occupiedVehicleGhost','rotline.districtPaint','rotline.dynamicPaint','rotline.environmentPaint','rotline.hudPrepare','rotline.hudPaint'])if(performance.getEntriesByName(name).length>3000)performance.clearMeasures(name)
 }
}
// Free survival keeps the optional story available without a permanent
// directive or route arrow. Training retains its guided default.
let objectiveRegion='',objectiveChoice=false
function trackObjective(){
 if(!w)return false
 if(objectiveRegion!==w.region){
  objectiveRegion=w.region
  const saved=localStorage.getItem('rotline.objective.'+w.region)
  objectiveChoice=objectiveDefault(w.region,w.rules.mode,saved)
 }
 return objectiveChoice
}
$('objectiveTrack').onclick=()=>{
 if(!w)return
 objectiveChoice=!trackObjective()
 localStorage.setItem('rotline.objective.'+w.region,objectiveChoice?'on':'off')
 routeFrame=undefined;draw()
}
function drawFrame(updateHud:boolean){
 gripFrame=new WeakMap();gripFrameCamera=angle;gripFrameZoom=zoom
 const p=w.players[id],W=innerWidth,H=innerHeight,k=zoom
 let muzzleBlocked=false,nearContext:ReturnType<typeof readContext>|undefined
 if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H}
 if(updateHud||!routeFrame){
  const hudStart=profile&&presentationProfile.has('renderBudget')?performance.now():undefined
  $('hud').classList.toggle('mapOpen',showMap)
  $('osmCredit').hidden=!(showMap&&(scene?.map.header.kind==='osm'||regions[w.region]))
  nearContext=readContext()
  actions.update(w,id,nearContext.options,nearContext.allowed)
  const goal=target(w,id),names=localNames(w),f=floorAt(w,p),course=f&&trackObjective()?guideTo(w,id,f,goal.p):undefined
  routeFrame={goal,names,f,course}
  if(hudStart!==undefined)performance.measure('rotline.hudPrepare',{start:hudStart})
 }
 const {goal,names,f,course}=routeFrame!
 tags.length=0
 if(showMap&&scene){
  frontWallEase.reset()
  canvas.classList.toggle('mapPointer',!showFloor)
  mapInterface.update(w,scene,id,showFloor&&!!f,bindings.label('KeyM'))
  if(showFloor&&f)planMap(c,w,id,scene,f,course,bindings.label('KeyM'))
  else gameMap(c,w,scene,id,trackObjective()?goal.i:-1)
  return
 }
 if(mapView.hover||mapDrag){if(mapDrag&&canvas.hasPointerCapture(mapDrag.id))canvas.releasePointerCapture(mapDrag.id);mapDrag=undefined;clearMapHover(false)}
 if(canvas.classList.contains('mapPointer'))canvas.classList.remove('mapPointer','mapDragging','mapHit')
 mapInterface.hide()
 const a=Math.PI*angle/2,cs=Math.cos(a),sn=Math.sin(a)
 matrix.set(k*(cs+sn),k*(cs-sn)/2,k*(cs-sn),-k*(cs+sn)/2,0,0)
 const camera=renderPoint(p)
 shownOrigin={x:camera.x,y:camera.y};shownInfectedYaw=camera.motion?.yaw??p.motion.yaw
 const infectedCone=ownInfectedCone(p,shownInfectedYaw)
 function xy(x:number,y:number,h=0){
 const v=matrix.apply({x:x-camera.x,y:y-camera.y});return [W/2+v.x,H/2+v.y-h*k]
 }
 function actorXY(q:VisualPoint,h=0){const v=renderPoint(q);return xy(v.x,v.y,h)}
 function floor(x:number,y:number,b:number,d:number,color:string,h=0){
 polygon(color,xy(x-b,y-d,h),xy(x+b,y-d,h),xy(x+b,y+d,h),xy(x-b,y+d,h))
 }
 function box(x:number,y:number,b:number,d:number,h:number,top:string,l:string,r:string){
 const u=Math.sign(matrix.b)*b,v=Math.sign(matrix.d)*d
 polygon(l,xy(x+u,y-v),xy(x+u,y+v),xy(x+u,y+v,h),xy(x+u,y-v,h))
 polygon(r,xy(x-u,y+v),xy(x+u,y+v),xy(x+u,y+v,h),xy(x-u,y+v,h))
 floor(x,y,b,d,top,h)
 }
 function glow(x:number,y:number,r:number,color:string){
 const g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,color);g.addColorStop(1,'transparent');c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2)
 }
 c.fillStyle='#41504a';c.fillRect(0,0,W,H)
 const rad=Math.ceil((W+H*2)/k/4)+3
 const rand=(x:number,y:number)=>Math.abs(Math.sin(x*128.3+y*71.7)*43758)%1
 const osm=regions[w.region]
 const blocksX=[913,965,1017,1069],blocksY=[906,934,962,990,1018]
 const objects:[number,()=>void][]=[],vehicleActorLayers:VehicleActorLayer[]=[]
 function queue(q:Point,f:()=>void){objects.push([actorXY(q)[1],f])}
 const groundDrops:typeof w.drops=[],mountedShelves=new Map<string,typeof w.drops>(),vehicleOccluders:ExteriorLayer[]=[]
 for(const drop of w.drops??[]){
  const wall=drop.storage?.wall
  if(!wall)groundDrops.push(drop)
  else if(dist(p,drop)<rad+3&&visible(w,p,drop,false)){const rows=mountedShelves.get(wall)??[];rows.push(drop);mountedShelves.set(wall,rows)}
 }
 // Genuine own cabin only. Use its same interpolated native pose and
 // ground hull, never create a cutout around a merely nearby parked car.
 const ownRoad=roadSeat(w,id)?.vehicle??(p.vital.down?roadStretcher(w,id):undefined),ownVehicle=ownRoad??(inVan(w,id)?w.sites[1]:undefined),ownBounds=ownRoad?roadBounds(ownRoad):vanBounds
 const reveal=scene&&ownVehicle?()=>{const q=renderPoint(ownVehicle),yaw=q.motion?.yaw??ownVehicle.yaw??0;return occupiedVehicleReveal(q,yaw,ownBounds.halfLength,ownBounds.halfWidth,ownBounds.height,xy,k)}:undefined
 // Only actual awake/standing art is replaced when the exact authorized
 // cot is queued by its own visible room. Preserve the old fallback if
 // another legacy sleeper shares that cot, or the real cot is not drawn.
 let cotSleepers:Map<string,CotSleeper>|undefined,queuedCots:Set<string>|undefined
 if(scene&&w.geo?.interiors)for(const [key,actor] of Object.entries(w.players)){
  if(!actor.sleepCot||!actor.wake||actor.vital.down||actor.vital.deceased||!actor.online||inAnyVehicle(w,key)||bedAt(w,actor)||cotSleepers?.has(actor.sleepCot)||!(key===id||visualVisible(actor)))continue
  cotSleepers??=new Map();queuedCots??=new Set();cotSleepers.set(actor.sleepCot,{key,look:actor.profile.look,gear:actor.clothing,call:key!==id||keys.has('AltLeft')?actor.profile.call:undefined,mask:key===id?undefined:(q,yaw,l,b,h,paint)=>roofDepth.draw(c,boxRoofProjection(q,yaw,l,b,h,xy),paint)})
 }
 const districtStart=profile?performance.now():0
 if(scene)drawDistrict(w,scene,id,{c,xy,k,rad,queue,box,label,glow,profile,roomMemory,wallTransition:{state:frontWallEase,quarter:angle,now:pictureAt,witness:wallMotionWitness},footObserver:!ownVehicle&&!p.track&&!p.vital.down&&!p.vital.deceased&&p.hp>0?camera:undefined,occupiedVehicleReveal:reveal,highlight:keys.has('AltLeft'),mountedShelves,vehicleOccluders,groundTreads:treadArt.paint,cotSleepers,queuedCots})
 else for(let x=Math.floor(p.x)-rad;x<p.x+rad;x++)for(let y=Math.floor(p.y)-rad;y<p.y+rad;y++){
 const [u,v]=xy(x,y)
 if(u< -100||u>W+100||v< -80||v>H+170)continue
 const n=rand(x,y),road=osm?roadDistance(w.region,x,y):w.region?Math.min(...blocksY.map(t=>Math.abs(y-t)),...blocksX.map(t=>Math.abs(x-t))):Math.abs(y-909-(x-900)*.4)
 if(road<5.5)floor(x,y,.51,.51,road>4.5?'#737568':n>.7?'#373f40':'#353d3e')
 else{
 if(n<.37)floor(x,y,.5,.5,n<.18?'#46554c':'#3e4c47')
 for(let j=0;j<3;j++)oval(u+(rand(x+j,y)-.5)*k,v+n*9-j*3,2.4,1,n>.5?'#69735a':'#303f39')
 if(n>.977&&road>7&&w.sites.every(s=>dist(s,{x,y})>11)){
 oval(u+10,v,k*1.7,k*.55,'#17272866')
 queue({x,y},()=>{
 c.globalAlpha=dist(p,{x,y})<4?.27:1
 box(x,y,.14,.14,2,'#645440','#382f2a','#45392c')
 for(let j=0;j<4;j++){
 const h=v-k*(1+j*.82),b=k*(1.55-j*.24)
 polygon('#1b3433',[u-b,h],[u,h-2*k],[u+b,h],[u,h+.38*k])
 polygon('#2e4940',[u-b,h],[u,h-2*k],[u-.3*b,h],[u,h+.38*k])
 }c.globalAlpha=1})
 }}
 }
 if(profile)performance.measure('rotline.districtPaint',{start:districtStart})
 const dynamicStart=profile?performance.now():0
 const roofDepth=worldRoofDepth(vehicleOccluders,xy,k)
 if(!w.region)for(let x=Math.floor((p.x-rad)/4)*4;x<p.x+rad;x+=4){
 const y=909+(x-900)*.4
 polygon('#b5a570',xy(x,y),xy(x+2,y+.8),xy(x+2,y+.94),xy(x,y+.14))
 }
 if(w.campaign.cargo&&!w.campaign.carrier){
 const b=w.campaign.cargo
 box(b.x,b.y,.65,.42,.7,'#ffd267','#9a532b','#d58d49')
 }
 // The real coupled pair uses the same interpolated vehicle poses as
 // their native bodies. Draw its one cable before dynamic bodies/actors.
 for(const link of w.towLinks??[]){const lead=towBody(w,link.leader),follow=towBody(w,link.follower);if(!lead||!follow||!sameDeck(lead.pose,p)||!sameDeck(follow.pose,p)||Math.min(dist(lead.pose,p),dist(follow.pose,p))>rad+12)continue
  const l=renderPoint(lead.pose),r=renderPoint(follow.pose),a=towHitch(lead,'rear',{...lead.pose,x:l.x,y:l.y,yaw:l.motion?.yaw??lead.pose.yaw}),b=towHitch(follow,'front',{...follow.pose,x:r.x,y:r.y,yaw:r.motion?.yaw??follow.pose.yaw})
  const [x,y]=xy(a.x,a.y,.20),[u,v]=xy(b.x,b.y,.20),slack=Math.max(0,link.length-Math.hypot(a.x-b.x,a.y-b.y)),[mx,my]=xy((a.x+b.x)/2,(a.y+b.y)/2,Math.max(.025,.16-slack*.16))
  c.save();c.lineCap='round';c.lineJoin='round';c.beginPath();c.moveTo(x,y);c.quadraticCurveTo(mx,my,u,v);c.strokeStyle='#25302c';c.lineWidth=Math.max(2,k*.105);c.stroke();c.strokeStyle='#bba274';c.lineWidth=Math.max(1,k*.052);c.stroke();c.restore()
 }
 const actualBike=w.bicycle,bikeActor=actualBike?.rider?w.players[actualBike.rider]:undefined
 if(actualBike&&sameDeck(actualBike,p)&&dist(actualBike,p)<rad+4&&(bikeActor===p||visualVisible(actualBike))){
  const pose=renderPoint(bikeActor??actualBike),[bx,by]=xy(pose.x,pose.y),yaw=pose.motion?.yaw??actualBike.yaw,turn=cameraTurn(yaw,angle,turns.get(actualBike.id)),self=bikeActor===p
  turns.set(actualBike.id,turn)
  const mounted=bikeActor?.online&&!bikeActor.vital.deceased&&bikeActor.hp>0,phase=mounted?(pose.motion?.step??bikeActor.motion.step):0
  const figure=mounted?survivorFigure(actualBike.rider,pose).figure:undefined
  const body=(g:CanvasRenderingContext2D)=>{paintBicycle(g,bx,by,k*1.225*1.75,turn,phase);if(figure&&bikeActor)paintPerson(g,bx,by,k*1.225*1.75,bikeActor.profile.look,bikeActor.clothing,figure)}
  const hull=orientedBox(pose,{x:Math.cos(yaw),y:Math.sin(yaw)},bicyclePhysics.halfLength,bicyclePhysics.halfWidth),front=frontDepthPoint(hull,xy)
  addVehicleActorMask(vehicleActorLayers,actualBike,bx,by,k*1.15,body)
  queue(front,()=>{if(roadContext?.car===actualBike&&localRoadPose)localRoadPainted=true;const paint=()=>{oval(bx,by,k*.9,k*.26,'#10191777');body(c)};const hidden=self?(paint(),false):roofDepth.draw(c,boxRoofProjection({...actualBike,x:pose.x,y:pose.y},yaw,bicyclePhysics.halfLength,bicyclePhysics.halfWidth,figure?1.8:1.10,xy),paint)
   if(!hidden&&(self||dist(p,actualBike)<4||keys.has('AltLeft')))label(bx,by-k*(figure?2.45:1.52),self?'Велосипед · '+Math.round(actualBike.speed*3.6)+' км/ч':mounted?bikeActor!.profile.call+' · велосипед':'Велосипед','#e3c28a')
   if(profile&&!hidden){if(performance.getEntriesByName('rotline.bicycle').length>3000)performance.clearMarks('rotline.bicycle');performance.mark('rotline.bicycle',{detail:{rider:actualBike.rider,turn,phase,speed:actualBike.speed,x:pose.x,y:pose.y,tick:w.t}})}
  })
 }
 const vanLightRead=w.geo?vanHeadlightRead(w):undefined,vanSite=w.sites[1]
 const vanLightPose=vanLightRead?.lit&&dist(vanSite,p)<=rad+20&&sameDeck(vanSite,p)?renderPoint(vanSite):undefined
 const headlightPoses: {vehicle:NonNullable<typeof w.roadVehicles>[number],read:ReturnType<typeof roadHeadlightRead>}[]=[]
 for(const v of w.roadVehicles??[]){
 if(dist(v,p)>rad+20||!sameDeck(v,p))continue
 const pose=renderPoint(v),{x,y}=pose,yaw=pose.motion?.yaw??v.yaw,headlights=roadHeadlightRead(w,v)
 if(headlights.lit)headlightPoses.push({vehicle:{...v,x,y,yaw},read:headlights})
 if(dist(v,p)>rad+12)continue
 const bounds=roadBounds(v),hull=orientedBox({x,y},{x:Math.cos(yaw),y:Math.sin(yaw)},bounds.halfLength,bounds.halfWidth),panels=v.openDoors?.map(slot=>roadDoorPanel({...v,x,y,yaw},roadDoor(v.kind,slot)!));let front=frontDepthPoint(hull,xy)
 if(panels)for(const q of panels)for(const a of [q.a,q.b])if(xy(a.x,a.y)[1]>xy(front.x,front.y)[1])front=a
 const localDepth=vehicleActorLayer(hull,{x,y,level:v.level,track:v.track},xy,k,bounds.halfLength,bounds.halfWidth,bounds.height,!!v.cargoOpen,!!v.serviceOpen,panels)
 vehicleActorLayers.push(localDepth)
 queue(front,()=>{
  const [vx,vy]=xy(x,y);c.save()
  const clipped=clipVehicleBehindExteriors(c,vehicleOccluders,xy,{x:vx,y:vy,frontDepth:xy(front.x,front.y)[1]},k)
  const occupants=Object.fromEntries(roadSeats(v).flatMap((key,seat)=>{const a=w.players[key];return a?.online&&!a.vital.deceased?[[seat,{look:a.profile.look,clothing:a.clothing,...(beltedAt(w,key,v.id,seat)?{belt:roadPrototype(v.kind).seats[seat].windowSide}:{})}]]:[]}))
  const rescued=w.fourthBed
  if(v.rescueSeat!==undefined&&rescued?.phase==='riding'&&rescued.ride?.vehicle===v.id&&rescued.ride.seat===v.rescueSeat&&sameDeck(v,rescued)&&visualVisible(rescued)){
   occupants[v.rescueSeat]={look:rescueLook,clothing:rescueClothes}
   if(profile){if(performance.getEntriesByName('rotline.rescueRide').length>3000)performance.clearMarks('rotline.rescueRide');performance.mark('rotline.rescueRide',{detail:{vehicle:v.id,seat:v.rescueSeat,tick:w.t}})}
  }
  const patient=v.stretcherPatient?w.players[v.stretcherPatient]:undefined,stretcher=hasStretcherPatient(v)?{occupied:true as const,...(patient?.vital.down&&!patient.vital.deceased?{patient:{look:patient.profile.look,clothing:patient.clothing}}:{})}:undefined
  if(roadContext?.car===v&&localRoadPose)localRoadPainted=true
  const wheelAngle=roadContext?.car===v&&localRoadPose?localRoadPose.wheelAngle:v.wheelAngle,steer=wheelSteerLook(wheelAngle,steerArt.look(v.id))
  vehicleActorArt.paint(c,localDepth,g=>paintRoadVehicle(g,vx,vy,k,angle,v.kind,{yaw,powered:roadRunning(v),condition:v.condition,burned:v.burned,bodyMudBand:v.bodyMudBand,cargoBlocked:v.cargoBlocked,rearFolded:!!v.rearFolded,cargoOpen:!!v.cargoOpen,serviceOpen:!!v.serviceOpen,wheelLooks:v.wheelLooks,radiatorFault:!!v.cooling?.radiatorFault,oilFilterFault:!!v.oil?.filterFault,windows:v.windows,frontGlass:v.frontGlass,rearGlass:v.rearGlass,headlights,openDoors:v.openDoors,steer,occupants,stretcher}))
  if(profile&&v.driver&&wheelAngle!==undefined){performance.mark('rotline.roadSteering',{detail:{vehicle:v.id,tick:w.t,wheelAngle,steer,yaw,bodyHidden:clipped.hidesBody}});if(performance.getEntriesByName('rotline.roadSteering').length>3000)performance.clearMarks('rotline.roadSteering')}
  // Translucent steam is not part of the physical vehicle/body mask. Keep
  // the existing actual exterior clip and native depth queue in force.
  const steam=roadSteamAmount(v.cooling)
  if(steam){const count=paintVehicleSteam(c,vx,vy,k,v.kind,yaw,angle,!!v.serviceOpen,steam,pictureAt/1000,v.id)
   if(profile&&count){performance.mark('rotline.coolingSteam',{detail:{id:v.id,kind:v.kind,amount:steam,count,tick:w.t,bodyHidden:clipped.hidesBody,angle}});if(performance.getEntriesByName('rotline.coolingSteam').length>3000)performance.clearMarks('rotline.coolingSteam')}
  }
  c.restore()
  const own=ownRoad===v,[u,z]=xy(x,y,roadBounds(v).height+.63)
  if((!clipped.hidesBody||own)&& (own||dist(p,v)<8||keys.has('AltLeft')))label(u,z,(own?(v.driver===id?'Водитель':v.stretcherPatient===id?'На носилках':'Пассажир')+' · '+Math.round(Math.abs(v.speed)*3.6)+' км/ч':roadVehicleLabel(v))+' · '+roadSeatOccupants(v)+'/'+roadAvailableSeatCount(v)+(hasStretcherPatient(v)?' · носилки заняты':''),'#ffc373')
 })
 }
 w.sites.forEach((s,i)=>{
 if(dist(s,p)>rad+12)return
 const vehiclePose=i===1?renderPoint(s):undefined,{x,y}=vehiclePose??s
 if(i===1){
 // A long vehicle is sorted by the actual camera-facing ground corner of
 // its oriented collision hull, not by the sprite centre or its roof.
 const yaw=vehiclePose?.motion?.yaw??s.yaw??0
 const hull=orientedBox({x,y},{x:Math.cos(yaw),y:Math.sin(yaw)},vanBounds.halfLength,vanBounds.halfWidth),front=frontDepthPoint(hull,xy),localDepth=vehicleActorLayer(hull,{x,y,level:s.level,track:s.track},xy,k,vanBounds.halfLength,vanBounds.halfWidth,vanBounds.height,!!w.vehicleStatus?.cargoOpen,!!w.vehicleStatus?.hoodOpen)
 vehicleActorLayers.push(localDepth)
 queue(front,()=>{
 const [vx,vy]=xy(x,y)
 c.save()
 const clipped=clipVehicleBehindExteriors(c,vehicleOccluders,xy,{x:vx,y:vy,frontDepth:xy(front.x,front.y)[1]},k)
 const occupants=Object.fromEntries(([0,1,2] as VanSeat[]).flatMap(seat=>{const actor=w.players[seatOccupant(w,seat)];return actor?.online&&!actor.vital.deceased?[[seat,{look:actor.profile.look,clothing:actor.clothing,...(beltedAt(w,seatOccupant(w,seat),'van',seat)?{belt:(seat===1?-1:1) as -1|1}:{})}]]:[]}))
 vehicleActorArt.paint(c,localDepth,g=>paintVehicle(g,vx,vy,k,angle,{powered:w.fixed,yaw,headlights:vanLightRead,cargoBlocked:w.vehicleStatus?.cargoBlocked,cargoOpen:w.vehicleStatus?.cargoOpen,hoodOpen:w.vehicleStatus?.hoodOpen,frontBody:w.vehicleStatus?.frontBody,bodyMudBand:w.vehicleStatus?.bodyMudBand,windows:w.vehicleStatus?.windows,wheelLooks:w.vehicleStatus?.wheelLooks,steer:wheelSteerLook(vanSite.wheelAngle,steerArt.look('van')),occupants}))
 const steam=vanSteamAmount(w.vehicleStatus)
 if(steam){const count=paintVehicleSteam(c,vx,vy,k,'van',yaw,angle,!!w.vehicleStatus?.hoodOpen,steam,pictureAt/1000,'van')
  if(profile&&count){performance.mark('rotline.coolingSteam',{detail:{id:'van',kind:'van',amount:steam,count,tick:w.t,bodyHidden:clipped.hidesBody,angle}});if(performance.getEntriesByName('rotline.coolingSteam').length>3000)performance.clearMarks('rotline.coolingSteam')}
 }
 c.restore()
 const [u,v]=xy(x,y,2.7),speed=s.speed??0
 const occupancy=w.geo?' · '+vanCount(w)+'/'+vanCapacity:''
 const vanLabel=w.fixed?(w.geo&&inVan(w,id)?(vanSeatShort[vanSeat(w,id)!])+' · '+(speed<-.1?'R ':'')+Math.round(Math.abs(speed)*3.6)+' км/ч'+occupancy:'Фургон'+occupancy):'Фургон • 0 В'
 if(!clipped.hidesBody||inVan(w,id)||dist(p,s)<3.2)label(u,v,vanLabel,'#ffc373')
 if(w.geo&&inVan(w,id)&&keys.has('AltLeft'))label(u,v-k*.55,([0,1,2] as VanSeat[]).map(seat=>vanSeatShort[seat]+': '+(w.players[seatOccupant(w,seat)]?.profile.call??'—')).join(' · '),'#dfd6b7')
 });return}
 if(scene)return
 const near=inside(p,s)||dist(p,door(s))<5||dist(p,s)<10
 floor(x,y,8,7,'#65685d')
 for(let j=-7;j<7;j++)for(let t=-6;t<6;t++)floor(x+j+.5,y+t+.5,.48,.48,(j+t)%2?'#8b8977':'#828171')
 const height=near?.38:3.3
 const wall=(x:number,y:number,b:number,d:number)=>box(x,y,b,d,height,'#dad0b6','#606760','#989583')
 wall(x,y+6,7,.16);wall(x-7,y,.16,6);wall(x+7,y,.16,6)
 for(const j of [-1,1])wall(x+j*4.2,y-6,2.8,.16)
 if(near)for(const side of [-1,1])for(const j of [-4,4]){
 box(x+j,y+side*6,1,.17,.42,'#94dae3','#436571','#6497a3')
 }
 if(i===0&&near)for(const j of [-4,4]){
 const [lx,ly]=xy(x+j,y,2)
 const lit=w.lamps&&w.charge>0
 if(lit)glow(lx,ly,95,'#ffe39288')
 oval(lx,ly,6,4,lit?'#fff5b0':'#504f49')
 }
 if(!s.open)box(x,y-6,1.35,.17,2.4,'#ffca78','#824429','#c97c46')
 else floor(x,y-6,1.28,.25,'#b0d797')
 if(!near){
 box(x,y,7.2,6.2,3.54,i<5?'#46585a':['#66564e','#536563','#585c66'][i%3],'#323f41','#394748')
 for(const offset of [-4,4]){
 const side=Math.sign(matrix.d),end=Math.sign(matrix.b)
 box(x+offset,y+side*6.23,1,.05,2.52,'#b3b19d','#24373b','#608080')
 box(x+offset,y+side*6.25,1.05,.08,1.12,'#b3b19d','#323f41','#394748')
 box(x+end*7.23,y+offset*.8,.05,1,2.52,'#b3b19d','#527078','#24373b')
 box(x+end*7.25,y+offset*.8,.08,1.05,1.12,'#b3b19d','#323f41','#394748')
 }
 for(let j=-7;j<7;j++)floor(x+j,y,.032,6.2,'#617071',3.56)
 box(x-3,y+1,1.2,.9,4.2,'#adad99','#67716c','#838a84')
 if(matrix.d<0)box(x,y-6.25,1.35,.13,2.55,'#ffc079','#985933','#ce8451')
 }else{
 for(const j of [-1,1])for(let t=0;t<3;t++)box(x+j*5.7,y+3-t*2,.55,.92,1.2,'#bbb69b','#535f58','#746e5f')
 box(x,y,1,.6,.87,s.empty?'#565d55':'#f6b865','#63513b','#88663b')
 if(!s.empty)floor(x,y,.12,.6,'#645742',.9)
 }
 if(i===4&&!w.caseTaken&&near){
 const k=caseSpot(w)
 box(k.x,k.y,.75,.48,.76,'#b3f6ef','#1c545d','#348998')
 box(k.x,k.y,.14,.49,.79,'#fffada','#ddd','#fff')
 }
 if(near){
 if(i===0){
 const cot=bed(w)
 box(cot.x,cot.y,1.18,.56,.52,'#68948f','#3a544c','#4f695d')
 box(cot.x+.78,cot.y,.26,.45,.65,'#efdfba','#ab9f83','#c5b99c')
 const [bx,by]=xy(cot.x,cot.y,1.2)
 label(bx,by,'T · Сон','#e5e3c9')
 box(x-4,y+4,.6,.55,1.75,'#efe8cd','#898d81','#b7bbaa')
 box(x-2,y+4,.9,.45,.9,'#77624f','#403932','#604e41')
 box(x-2,y+4,.5,.28,1.4,'#455254','#151e21','#263236')
 const [rx,ry]=xy(x-2,y+4,1.48)
 glow(rx,ry,48,ready(w)?'#77ff88':'#ffb35588')
 oval(rx,ry,4,3,ready(w)?'#88ff87':'#ffab50')
 for(let j=0;j<4;j++){
 box(x+3,y+1.6*j,.6,.7,1.26,'#dcdac6','#929888','#babda8')
 const [a,b]=xy(x+3,y+1.6*j,.68)
 oval(a-7,b,8,9,'#596867');oval(a-7,b,5,6,'#23393d')
 }
 }else if(i===4){
 for(let j=-1;j<2;j++){
 box(x+3*j,y+3,.92,1.6,.64,'#dfdfcd','#889f97','#697a77')
 floor(x+3*j,y+3.9,.76,.35,'#f8f2df',.66)
 floor(x+3*j,y+2.6,.8,.82,'#819d99',.67)
 }
 }else if(i===2){
 for(let j=0;j<4;j++)box(x-3+j*1.6,y+4,.67,.68,1.22,'#616764','#232729','#3c4243')
 }else for(let j=0;j<3;j++)box(x-3+j*2,y+4,.85,.58,2.1,'#778788','#425259','#56646a')
 }
 if(!near&&matrix.d>0)return
 const [m,n]=xy(x,y-6,.15);oval(m,n,5,3,s.open?'#7b816d':'#886c50')
 })
 // Permanent chalk belongs to the ground, beneath all queued actors and
 // props. Only same-level actual visible points in the private insight.
 for(const mark of w.insights?.memorials??[]){
  if(p.track||mark.track||!sameDeck(p,mark)||dist(p,mark)>rad+2||!visible(w,p,mark,false))continue
  const [x,y]=xy(mark.x,mark.y,.008),paint=()=>{
   c.save();c.lineCap='round';c.lineJoin='round'
   const stroke=(points:number[][])=>{c.beginPath();for(let i=0;i<points.length;i++){const [u,v]=xy(mark.x+points[i][0],mark.y+points[i][1],.008);if(i)c.lineTo(u,v);else c.moveTo(u,v)}c.stroke()}
   for(const [color,width] of [['#343c3377',.085],['#dfdcc6df',.045]] as const){c.strokeStyle=color;c.lineWidth=Math.max(1,k*width);stroke([[-.17,-.17],[.17,.17]]);stroke([[.17,-.17],[-.17,.17]]);stroke([[-.14,-.24],[.14,-.24]])}
   c.restore()
  }
  const overlap=roofDepth.mightOverlap({left:x-k*.45,right:x+k*.45,top:y-k*.32,bottom:y+k*.32})
  const hidden=overlap?roofDepth.draw(c,boxRoofProjection(mark,0,.24,.24,.015,xy),paint):(paint(),false)
  if(profile){if(performance.getEntriesByName('rotline.memorialMark').length>3000)performance.clearMarks('rotline.memorialMark');performance.mark('rotline.memorialMark',{detail:{x:mark.x,y:mark.y,level:mark.level,tick:w.t,hidden}})}
 }
 if(!health.privacy())for(const mark of w.blood??[]){
  const [x,y]=xy(mark.x,mark.y,.012)
  const r=k*.1
  oval(x,y,r*1.25,r*.65,'#8b392fa8');oval(x+r*1.55,y-r*.71,r*.48,r*.28,'#9b453bbd')
 }
 for(const source of w.fires??[]){
  const [x,y]=xy(source.x,source.y,.08)
  const size=k*(.42+.04*Math.sin(w.t*.9))
  glow(x,y,k*1.7,'#ffb16188');oval(x,y,k*.37,k*.18,'#5b3730')
  polygon('#ff963d',[x-k*.22,y],[x-k*.19,y-size],[x,y-size*.6],[x+k*.11,y-size*1.45],[x+k*.25,y])
  oval(x,y-size*.24,size*.24,size*.36,'#ffe693')
 }
 for(const drop of groundDrops){
  if(drop.camp){
   // The one protected physical kit represents four separate visible stakes.
   // Each has its actual position, native depth and opaque roof clipping.
   for(const q of campCorners(drop.camp))if(dist(p,q)<rad+2&&visible(w,p,q))queue(q,()=>{
    const [x,y]=xy(q.x,q.y),paint=()=>{oval(x,y,k*.12,k*.055,'#202e2777');box(q.x,q.y,.065,.065,.39,'#b49768','#665740','#88704e');box(q.x,q.y,.072,.072,.43,'#dcc18b','#9c8258','#b19666')}
    const near=roofDepth.mightOverlap({left:x-k*.4,right:x+k*.4,top:y-k,bottom:y+k*.2})
    const hidden=near?roofDepth.draw(c,boxRoofProjection(q,0,.08,.08,.44,xy),paint):(paint(),false)
    if(!hidden&&keys.has('AltLeft')&&dist(q,drop)<.01)label(x,y-k*.7,'Колышки лагеря · '+bindings.label('KeyI'),'#99e4c4')
   })
   continue
  }
  if(!visible(w,p,drop))continue
  queue(drop,()=>{
  const [x,y]=xy(drop.x,drop.y),bedding=drop.bedding&&bedSpecs[drop.bedding.kind],rain=largeRainArtBounds
  // Avoid allocating oriented shapes for the many drops nowhere near an opaque roof.
  const near=roofDepth.mightOverlap({left:x-3*k,right:x+3*k,top:y-3*k,bottom:y+2*k})
  const projected=!near?undefined:drop.bedding&&bedding?boxRoofProjection(drop,drop.bedding.yaw,bedding.l+.08,bedding.b+.07,bedding.h+.10,xy):
   drop.tentYaw!==undefined?boxRoofProjection(drop,drop.tentYaw,tentL+.10,tentB+.08,tentHeight,xy):
   drop.storage?.kind==='crate'?boxRoofProjection(drop,drop.storage.yaw,.41,.275,.415+crateRaised(drop),xy):
   drop.solar?boxRoofProjection(drop,drop.solar.yaw,solarArtBounds.halfLength,solarArtBounds.halfWidth,solarArtBounds.height,xy):
   drop.rainYaw!==undefined?boxRoofProjection(drop,drop.rainYaw,rain.halfLength,rain.halfWidth,rain.height,xy):
   drop.rain!==undefined?boxRoofProjection(drop,0,.18,.18,.255,xy):spriteRoofProjection(x,y,drop.cart?k*2:k*1.35)
  const paint=()=>{
   if(drop.bedding)paintBedding(c,{...drop,bedding:drop.bedding},xy)
   else if(drop.tentYaw!==undefined)paintTent(c,drop as typeof drop & TentPose,xy,underTent(drop as typeof drop & TentPose,p))
   else if(drop.storage)paintStorage(c,drop,xy)
   else if(drop.solar)paintSolarPanel(c,drop as typeof drop & {solar:NonNullable<typeof drop.solar>},xy)
   else if(drop.rainYaw!==undefined)paintLargeRain(c,drop,xy)
   else if(drop.rain!==undefined)paintRainBucket(c,drop,xy)
   else drawDrop(c,x,y,drop.meal==='stew'?'kitchen_06':drop.definitionId,drop.cart?k*2:k*1.35)
  }
  let hidden=false;if(projected)hidden=roofDepth.draw(c,projected,paint);else paint()
  if(!hidden&&keys.has('AltLeft'))label(x,y-k*1.6,(drop.bedding?'Разложенная постель':drop.tentYaw!==undefined?'Развёрнутая палатка':drop.rainYaw!==undefined?'Дождесборник · 80 л':drop.rain!==undefined?'Дождевое ведро':drop.meal==='stew'?'Овощная похлёбка':title(drop.definitionId))+' · '+bindings.label('KeyI'),'#99e4c4')
 })
 }
 if(scene)for(const station of nearbyFuelStations(scene,p,rad))if(visible(w,p,station))queue(station,()=>{
  const petrol=stationStock(w,station,'petrol'),diesel=stationStock(w,station,'diesel')
  paintFuelPump(c,station,xy,box,k,!petrol&&!diesel)
  if(dist(p,station)<4||keys.has('AltLeft')){
   const [x,y]=xy(station.x,station.y,1.7)
   label(x,y,'АЗС · '+[station.kinds.petrol?'Б '+fuelLitres(petrol):'',station.kinds.diesel?'Д '+fuelLitres(diesel):''].filter(Boolean).join(' · '),petrol||diesel?'#ddce9f':'#b5b0a1')
  }
 })
 const installedGenerator=generatorPublic(w)
 if(installedGenerator&&dist(p,installedGenerator.where)<rad&&visible(w,p,installedGenerator.where))queue(installedGenerator.where,()=>{
  const [x,y]=xy(installedGenerator.where.x,installedGenerator.where.y)
  paintInstalledGenerator(c,installedGenerator.where,xy,box,k,installedGenerator.running,w.t)
  if(dist(p,installedGenerator.where)<3.2||keys.has('AltLeft')){
   const fuel=(installedGenerator.fuelMl/1000).toFixed(1),state=installedGenerator.running?installedGenerator.outputW+' Вт':'выкл.'
   label(x,y-k*1.6,'Генератор · '+state+' · ≈'+fuel+' л · '+installedGenerator.condition+'%',installedGenerator.running?'#b8e3b2':'#dfd4b8')
  }
 })
 if(w.insights?.near&&keys.has('AltLeft')){
  const trail=w.insights.near,[x,y]=xy(trail.x,trail.y)
  glow(x,y,22,'#fde1a567')
  label(x,y-18,'L · Следы','#fad39a')
 }
 if(p.mark&&p.mark.until>w.t){
  const [x,y]=xy(p.mark.x,p.mark.y)
  glow(x,y,28,'#64e0c274');label(x,y-25,p.mark.label,'#99e4c4')
 }
 for(const b of [...w.dead,...Object.values(w.players).filter(a=>!a.online&&Object.values(a.bag).some(Boolean))])if(visible(w,p,b)){
  // Existing remains art only, attached to this frame's own legal local
  // carrier presentation. Actual body/root/visibility and all peer poses
  // remain the confirmed world; no detached body can follow the client.
  const carried=!!localVisualMotion&&b===localDragBody
  const pose=carried?{...b,x:camera.x,y:camera.y}:b
  const hidden=roofDepth.draw(c,boxRoofProjection(pose,0,.4,.36,.6,xy),()=>box(pose.x,pose.y,.4,.36,.6,'#c1a577','#765637','#927345'))
  if(profile&&carried){performance.mark('rotline.localDragPose',{detail:{root:localDragBody!.root,x:pose.x,y:pose.y,authoritativeX:b.x,authoritativeY:b.y,tick:w.t,hidden}});if(performance.getEntriesByName('rotline.localDragPose').length>3000)performance.clearMarks('rotline.localDragPose')}
 }
 // The remains are ground props, below every queued live actor/furniture.
 // They never enter Mob targeting, visual interpolation or collision data.
 for(const body of corpseVisuals)if(dist(p,body)<rad+2&&visualVisible(body)){
  const [x,y]=xy(body.x,body.y);roofDepth.draw(c,actorRoofProjection(x,y,k,true),()=>infectedArt.paintCorpse(c,body,x,y,k,w.t,angle,health.privacy()))
 }
 function survivorFigure(key:string,pose:ReturnType<typeof renderPoint>,commitTurn=false){
  const actor=w.players[key],m=pose.motion??actor.motion
  const carried=actor.vital.crateGrip&&crateDrop(w,actor.vital.crateGrip.root),face=carried?Math.atan2(carried.y-actor.y,carried.x-actor.x):m.yaw,bike=ridingBicycle(w,key),turn=cameraTurn(face,angle,turns.get(bike?w.bicycle!.id:key))
  if(commitTurn)turns.set(key,turn)
  const shove=actor.push,elapsed=shove?w.t-shove.start:0
  const thrust=shove?Math.max(0,elapsed<=4?elapsed/4:1-(elapsed-4)/(shove.duration-4)):0
  const swing=actor.swing,phase=swing?Math.max(0,w.t-swing.start):0
  const swingPose=swing?Math.max(0,Math.min(1,phase/swing.windup,(swing.duration-phase)/Math.max(1,swing.duration-swing.windup))):0
  const hold=thrust||carried||ridingBicycle(w,key)?undefined:swing?.weaponDef??(actor.carry.held==='home_05'?'home_05':actor.ammo?actor.carry.held?.startsWith('ranged_')?actor.carry.held:'ranged_01':actor.carry.held)
  const mask=legLimpMask(actor.body)
  const limp=mask&&m.pace>.025&&m.crouch===0&&actor.hp>0&&!actor.vital.down&&!actor.vital.deceased&&!actor.vital.drag&&!actor.vital.crateGrip&&!actor.carry.cart&&!actor.wake&&!actor.job&&!actor.packing&&!actor.vital.job&&!shove&&!swing&&!inAnyVehicle(w,key)&&!ridingBicycle(w,key)?mask:0
  const figure:HeroArtPose={
   turn,time:w.t*.05,step:m.step,walk:bike?0:Math.min(1,m.pace/1.65),crouch:bike?0:m.crouch,hold,...(limp?{limp}:{}),...(hold==='home_05'&&actor.carry.heldCrateFilled?{crateFilled:true as const}:{}),
   ...(ridingBicycle(w,key)?{bike:true as const}:{}),down:!!actor.vital.down,push:thrust,swing:swingPose,action:actor.job||actor.packing||actor.vital.job||carried?1:0,hurt:health.privacy()?[]:actor.body.flatMap((b,i)=>b.loss>0?[i]:[])
  }
  return {figure,turn,hold}
 }
 /** Existing actual locked target only. The anchors use precisely the
  * rendered native silhouette, and non-self anchors behind opaque roofs
  * or outside the current canvas are not candidates. No hidden target
  * data, no pending reach, no world mutation or extra actor scan. */
 function displayedGrip(z:World['mobs'][number],pose:ReturnType<typeof renderPoint>):GripContact|undefined{
  const g=z.grab,key=g?.target,actor=key&&w.players[key]
  if(!g?.locked||(g.arm!==0&&g.arm!==1)||!actor||!key||!actor.online||actor.hp<=0||actor.vital.deceased||actor.wake||actor.sleepCot||queuedCots?.has(key)||inAnyVehicle(w,key)||
   (z.arms?.[g.arm]??0)>=45||(z.level??0)!==(actor.level??0)||(z.track?.deck??0)!==(actor.track?.deck??0)||(z.track?.lane??'')!==(actor.track?.lane??'')||
   dist(z,actor)>1.251||!visible(w,z,actor,false)||key!==id&&!visualVisible(actor))return
  const target=renderPoint(actor),[tx,ty]=xy(target.x,target.y),dx=actor.x-z.x,dy=actor.y-z.y
  if(!Number.isFinite(tx+ty+dx+dy)||dx*dx+dy*dy<.0001)return
  const {figure}=survivorFigure(key,target),points=nativeGripTargets(actor.profile.look,actor.clothing,figure)
  const q=matrix.apply({x:target.x-pose.x,y:target.y-pose.y}),ground:[number,number]=[q.x*20/k,q.y*20/k]
  if(!ground.every(Number.isFinite))return
  const roofs=key===id?[]:roofDepth.masksFor(actorRoofProjection(tx,ty,k,!!actor.vital.down))
  const anchors=(values:[number,number][])=>values.filter(v=>{
   const x=tx+v[0]*k/20,y=ty+v[1]*k/20
   return x>=0&&x<=W&&y>=0&&y<=H&&!roofs.some(rings=>maskAt(rings,{x,y}))
  }).map(([x,y]):[number,number]=>[x+ground[0],y+ground[1]])
  const body=anchors(points.body),legs=anchors(points.legs)
  if(!body.length&&!legs.length)return
  return {arm:g.arm,yaw:Math.atan2(dy,dx),ground,body,legs}
 }
 function survivor(key:string){
  const actor=w.players[key],self=key===id,pose=renderPoint(actor)
  if(actor.vital.deceased||queuedCots?.has(key))return
  const [x,y]=xy(pose.x,pose.y)
  const resting=actor.wake&&!actor.vital.down?bedAt(w,actor):undefined
  if(resting){queue(resting,()=>{const paint=()=>paintBedSleeper(c,resting,xy,actor.profile.look,actor.clothing,w.t*.05);let hidden=false
   if(self)paint();else{const b=bedSpecs[resting.bedding.kind];hidden=roofDepth.draw(c,boxRoofProjection(resting,resting.bedding.yaw,b.l,b.b,b.h+.18,xy),paint)}
   if(!hidden&&(!self||keys.has('AltLeft')))label(x,y-k*.9,actor.profile.call+' · сон','#d3cba8')});return}
  const {figure,turn,hold}=survivorFigure(key,pose,true)
  const body=(g:CanvasRenderingContext2D)=>paintPerson(g,x,y,k*1.225*1.75,actor.profile.look,actor.clothing,figure)
  addVehicleActorMask(vehicleActorLayers,actor,x,y,k*1.05,body)
  queue(actor,()=>{
   const paint=()=>{
    c.save();c.lineWidth=1.5
    oval(x,y,k*.7,k*.28,'#10191788');c.strokeStyle=self?'#ffcb74':'#7bdfc4'
    c.beginPath();c.ellipse(x,y,k*.82,k*.36,0,0,7);c.stroke();body(c);c.restore()
   }
   let hidden=false
   // Own actor retains the exact existing ghost/cutaway visibility. Only
   // other bodies behind actual opaque roofs are physically occluded.
   if(self)paint();else hidden=roofDepth.draw(c,actorRoofProjection(x,y,k,!!actor.vital.down),paint)
   if(heroLimpWitness&&!hidden&&figure.walk>.02&&!actor.vital.down){if(performance.getEntriesByName('rotline.heroLimp').length>3000)performance.clearMarks('rotline.heroLimp');performance.mark('rotline.heroLimp',{detail:{key,turn,step:figure.step,walk:figure.walk,limp:figure.limp??0,tick:w.t}})}
   if(profile&&!hidden&&hold==='home_05'&&!actor.vital.down){if(performance.getEntriesByName('rotline.heldCrate').length>3000)performance.clearMarks('rotline.heldCrate');performance.mark('rotline.heldCrate',{detail:{key,turn,filled:!!actor.carry.heldCrateFilled,tick:w.t}})}
   if(!hidden&&actor.vital.down)label(x,y-k*1.45,'SOS · '+Math.ceil((actor.vital.down.until-w.t)/20)+' с','#ffc59f')
   else if(!hidden&&(!self||keys.has('AltLeft')))label(x,y-k*2.35,actor.profile.call,self?'#ffcc7c':'#a0ebd4')
  })
 }
 const clinic=w.campaign.clinic
 if(clinic&&!w.geo?.changes[clinic.cot]?.broken&&dist(p,clinic.where)<rad&&visualVisible(clinic.where)){
  const [x,y]=xy(clinic.where.x,clinic.where.y)
  const body=(g:CanvasRenderingContext2D)=>paintPerson(g,x,y,k*1.225*1.75,clinicLook,clinicClothes,{turn:cameraTurn(clinic.yaw,angle),time:w.t*.05,step:0,walk:0,crouch:0})
  addVehicleActorMask(vehicleActorLayers,clinic.where,x,y,k*.9,body)
  queue(clinic.where,()=>{
   const hidden=roofDepth.draw(c,actorRoofProjection(x,y,k),()=>{oval(x,y,k*.7,k*.28,'#10191788');body(c)})
   if(!hidden&&(dist(p,clinic.where)<4||keys.has('AltLeft'))){
    const ready=clinic.openedAt!==undefined&&clinic.water&&clinic.dressing
    label(x,y-k*2.35,'Лампа · '+(ready?'приём':'ждёт припасы'),ready?'#b9e3be':'#e2cb94')
    label(x,y-k*1.9,'Вода '+clinic.water+' · бинты '+clinic.dressing,'#d3d9cd')
   }
  })
 }
 const resident=residentAt(w)
 if(resident&&dist(p,resident)<rad&&visualVisible(resident)){
  const pose=renderPoint(resident),m=pose.motion??resident.motion,[x,y]=xy(pose.x,pose.y)
  const turn=cameraTurn(m.yaw,angle,turns.get('resident'));turns.set('resident',turn)
  const body=(g:CanvasRenderingContext2D)=>paintPerson(g,x,y,k*1.225*1.75,residentLook,residentClothes,{turn,time:w.t*.05,step:m.step,walk:Math.min(1,m.pace/1.65),crouch:m.crouch,activity:m.pace>.025?undefined:residentWork(resident,w.t)})
  addVehicleActorMask(vehicleActorLayers,resident,x,y,k*.9,body)
  queue(resident,()=>{
   const hidden=roofDepth.draw(c,actorRoofProjection(x,y,k),()=>{oval(x,y,k*.7,k*.28,'#10191788');body(c)})
   if(!hidden&&(dist(p,resident)<3.8||keys.has('AltLeft')))label(x,y-k*2.35,'Лев · '+(resident.talkUntil>w.t?'разговаривает':residentActivity(resident)),'#d7e6c6')
  })
 }
 const rescue=w.fourthBed
 if(rescue&&rescue.phase!=='riding'&&dist(p,rescue)<rad&&visualVisible(rescue)){
  const pose=renderPoint(rescue),m=pose.motion??rescue.motion,[x,y]=xy(pose.x,pose.y),turn=cameraTurn(m.yaw,angle,turns.get('fourth-bed'));turns.set('fourth-bed',turn)
  const body=(g:CanvasRenderingContext2D)=>paintPerson(g,x,y,k*1.225*1.75,rescueLook,rescueClothes,{turn,time:w.t*.05,step:m.step,walk:Math.min(1,m.pace/rescueSpeed),crouch:m.crouch})
  addVehicleActorMask(vehicleActorLayers,rescue,x,y,k*.9,body);queue(rescue,()=>{const hidden=roofDepth.draw(c,actorRoofProjection(x,y,k),()=>{oval(x,y,k*.7,k*.28,'#10191788');body(c)});if(!hidden&&(dist(p,rescue)<3.8||keys.has('AltLeft')))label(x,y-k*2.35,(rescue.found?'Искра':'Выживший')+' · '+rescueActivity(rescue),'#e1d3aa')})
 }
 const trader=w.convoy?.driver
 if(trader&&dist(p,trader)<rad&&visualVisible(trader)){
  const [x,y]=xy(trader.x,trader.y),turn=cameraTurn(trader.yaw,angle,turns.get('convoy-driver'));turns.set('convoy-driver',turn)
  const body=(g:CanvasRenderingContext2D)=>paintPerson(g,x,y,k*1.225*1.75,convoyLook,convoyClothes,{turn,time:w.t*.05,step:0,walk:0,crouch:0})
  addVehicleActorMask(vehicleActorLayers,trader,x,y,k*.9,body);queue(trader,()=>{const hidden=roofDepth.draw(c,actorRoofProjection(x,y,k),()=>{oval(x,y,k*.7,k*.28,'#10191788');body(c)});if(profile&&!hidden){if(performance.getEntriesByName('rotline.convoyDriver').length>3000)performance.clearMarks('rotline.convoyDriver');performance.mark('rotline.convoyDriver',{detail:{x:trader.x,y:trader.y,tick:w.t}})}})
 }
 let activeEligible=0,activeOffscreen=0,drawnInfected=profile?[] as string[]:undefined
 // Scene projection uses actual backing pixels. If a browser/context ever
 // supplies a different transform (e.g. DPR scaling), conservatively draw
 // the old path rather than assume CSS coordinates match the raster.
 const nativeViewport=typeof c.getTransform==='function'&&c.getTransform().isIdentity===true
 for(const z of w.mobs)if(dist(p,z)<rad&&livingInfectedVisible(z,infectedCone)){
  const pose=renderPoint(z)
  if(infectedCone&&!inLivingView(infectedCone,z,pose.x,pose.y))continue
  const [x,y]=xy(pose.x,pose.y)
  const outside=nativeViewport&&!activeSpriteTouchesViewport(x,y,k,c.canvas.width,c.canvas.height)
  if(profile){activeEligible++;activeOffscreen+=Number(outside)}
  // A wholly clipped native tile, shadow and caller ring have zero visible
  // pixels; their vehicle silhouette mask cannot affect the visible raster.
  // Never cull a partial overlap, observation/history, hit or AI state.
  if(outside&&!legacyActiveViewport)continue
  const uid=z.uid??z.remains;if(uid)drawnInfected?.push(uid)
  const grip=displayedGrip(z,pose);if(grip)gripFrame.set(z,grip)
  addVehicleActorMask(vehicleActorLayers,z,x,y,k*1.15,g=>infectedArt.paintMask(g,z,x,y,k,w.t,angle,health.privacy(),grip))
  queue(z,()=>roofDepth.draw(c,actorRoofProjection(x,y,k,z.form==='crawling'),()=>infectedArt.paint(c,z,x,y,k,w.t,angle,health.privacy(),grip)))
 }
 if(profile)performance.mark('rotline.infectedViewport',{detail:{eligible:activeEligible,offscreen:activeOffscreen,legacy:legacyActiveViewport}})
 for(const [key,a] of Object.entries(w.players))if(key!==id&&(a.online||a.vital.down)&&!inAnyVehicle(w,key)&&!ridingBicycle(w,key)&&visualVisible(a))survivor(key)
 if(!inAnyVehicle(w,id)&&!ridingBicycle(w,id)&&p.online)survivor(id)
 for(const hero of Object.values(w.players))if(hero.online&&hero.carry?.cart&&visualVisible(hero)){
  const [x,y]=actorXY(hero)
  queue(hero,()=>{const paint=()=>drawDrop(c,x-k,y+2,'carry_12',k*2);if(hero===p)paint();else roofDepth.draw(c,spriteRoofProjection(x-k,y+2,k*2),paint)})
 }
 objects.sort((a,b)=>a[0]-b[0]).forEach(o=>o[1]())
 if(profile)performance.measure('rotline.dynamicPaint',{start:dynamicStart})
 const environmentStart=profile?performance.now():0
 const sky=skySample(w.t,w.region,w.geo?.seed,w.geo?.climateProfile,w.geo?.calendarStart),solar=solarSky(w.t,scene?.map.header.lat,w.geo?.calendarStart)
 if(scene&&w.geo&&sky.precip>=.045)precipitation.paint(c,scene,w.geo.seed,camera,q=>underRoofDrop(scene!,q),
  !!planAt(scene,p)||inAnyVehicle(w,id)||!!(p.track&&p.track.deck<0)||!!p.level&&!p.track,sky,w.t,xy,k,q=>!!tentAt(w,q))
 // Tint the rendered world, not the HUD or labels. A real portable light
 // relieves darkness only in the currently visible indoor space; the existing
 // geometry/visibility authority is unchanged.
 const occupiedPlan=scene?planAt(scene,p):undefined
 const clipOccupied=occupiedPlan&&(f?((g:CanvasRenderingContext2D)=>{
  const z=zoneAt(f,p)
  outlinePath(g,occupiedPlan.shape,xy)
  const add=(bounds:typeof z.bounds)=>{const pts=corners(bounds).map(q=>interiorWorld(f.frame,q,f.level));pts.forEach((v,i)=>{const [sx,sy]=xy(v.x,v.y);if(i)g.lineTo(sx,sy);else g.moveTo(sx,sy)});g.closePath()}
  if(f.architecture&&z.regions){g.clip('evenodd');g.beginPath();for(const region of z.regions)add(region);g.clip('nonzero')}
  else if(z.kind==='hall'){for(const room of f.zones.slice(1))add(room.bounds);g.clip('evenodd')}
  else {g.clip('evenodd');g.beginPath();add(z.bounds);g.clip()}
 }):((g:CanvasRenderingContext2D)=>{outlinePath(g,occupiedPlan.shape,xy);g.clip('evenodd')}))
 const clipOutdoor=!occupiedPlan&&scene&&p.light?((g:CanvasRenderingContext2D)=>{
  // Outside, keep the illuminated ground outside closed building footprints.
  // The wall facing the player can still be lit at its base. No hidden room
  // is revealed by the visual effect.
  g.beginPath();g.rect(0,0,W,H)
  for(const plan of scene!.index.query({left:p.x-12,bottom:p.y-12,right:p.x+12,top:p.y+12})){
   if(plan.level!==p.level)continue
   for(const ring of plan.shape){ring.forEach(([x,y],i)=>{const [sx,sy]=xy(x,y);if(i)g.lineTo(sx,sy);else g.moveTo(sx,sy)});g.closePath()}
  }
  g.clip('evenodd')
 }):undefined
 const beams:Beam[]=[];if(scene&&ambientDarkness(w.t,sky.precip,solar)>.02){
 for(const q of headlightPoses)for(const side of roadLampSides){const beam=roadHeadlightArt(scene,w,q.vehicle,side,q.read,xy);if(beam)beams.push(beam)}
 if(vanLightPose&&vanLightRead)for(const side of roadLampSides){const yaw=vanLightPose.motion?.yaw??vanSite.yaw??0,origin=vanHeadlightPoint({...vanSite,x:vanLightPose.x,y:vanLightPose.y,yaw},side),beam=vehicleHeadlightArt(scene,w,'van/'+side,origin,yaw,roadHeadlightStrength(vanLightRead,side),xy);if(beam)beams.push(beam)}
 }
 // Only this mapped on-foot player's real active portable light receives
 // the new fan. Legacy/no-geo, cabin and deck light stay as before. Do not
 // brighten an unknown room or another opaque projected roof merely because
 // the floor ray lies behind it on screen.
 const directional=!!(scene&&w.geo?.interiors&&p.light&&(p as typeof p & {directionalLight?:true}).directionalLight===true&&!p.track&&!inAnyVehicle(w,id))
 let torch:ReturnType<typeof flashlightArt.project>
 if(directional&&scene&&ambientDarkness(w.t,sky.precip,solar)>.004){
  const start=profile?performance.now():0,pose={x:camera.x,y:camera.y,level:p.level},same=planAt(scene,pose)===occupiedPlan,origin=same?pose:p,yaw=same?(camera.motion?.yaw??p.motion.yaw):p.motion.yaw
  torch=flashlightArt.project(scene,w,origin,yaw,xy)
  if(torch){
   const pts=[torch.beam.origin,...torch.beam.ends],b={left:Math.min(...pts.map(q=>q[0])),right:Math.max(...pts.map(q=>q[0])),top:Math.min(...pts.map(q=>q[1])),bottom:Math.max(...pts.map(q=>q[1]))}
   const roofs=vehicleOccluders.filter(layer=>layer.top>0&&layer.roofs.length&&(!layer.screen||layer.screen.left<b.right&&layer.screen.right>b.left&&layer.screen.top<b.bottom&&layer.screen.bottom>b.top))
   if(roofs.reduce((n,layer)=>n+layer.roofs.length,0)>32)torch=undefined
   else if(roofs.length)torch.beam.clip=g=>{
    // Independent complements form a union, never cancel overlapping opaque roofs.
    for(const layer of roofs)for(const shape of layer.roofs){g.beginPath();g.rect(0,0,W,H);for(const ring of shape){ring.forEach(([x,y],i)=>{const [sx,sy]=xy(x,y,layer.top);if(i)g.lineTo(sx,sy);else g.moveTo(sx,sy)});g.closePath()}g.clip('evenodd')}
   }
  }
  if(profile){performance.measure('rotline.flashlight',{start,end:performance.now(),detail:torch?{tick:w.t,x:origin.x,y:origin.y,yaw:torch.yaw,centreReach:torch.centreReach,rays:torch.rays,wallCount:torch.wallCount,core:torch.core,peripheral:torch.peripheral,range:torch.range,basis:torch.beam.basis}:null});if(performance.getEntriesByName('rotline.flashlight').length>256)performance.clearMeasures('rotline.flashlight')}
 }
 paintAmbient(c,w.t,sky.precip,p.light&&!directional?{x:W/2,y:H/2,radius:k*8,clip:clipOccupied||clipOutdoor||undefined}:undefined,
  occupiedPlan&&occupiedPlan.id===w.sites[0].plan&&w.lamps&&w.charge>0?{clip:g=>{outlinePath(g,occupiedPlan.shape,xy);g.clip('evenodd')}}:undefined,beams,solar,torch?.beam)
 if(profile)performance.measure('rotline.environmentPaint',{start:environmentStart})
 paintLabels()
 for(const shot of w.projectiles??[]){
  if((shot.level??0)!==p.level||dist(p,shot)>45||!visible(w,p,shot))continue
  const [x,y]=xy(shot.x,shot.y,1.15),[tx,ty]=xy(shot.x-shot.dx*.45,shot.y-shot.dy*.45,1.15)
  c.save();c.strokeStyle=shot.kind==='arrow'?'#f2d69a':'#d7e5df';c.lineWidth=2
  c.beginPath();c.moveTo(tx,ty);c.lineTo(x,y);c.stroke();c.restore()
 }
 if((aiming||p.ammo>0)&&p.weaponSpread!==undefined){
  const look=aimZone(infectedCone)??vector(mouse.x-W/2,mouse.y-H/2),distance=Math.min(12,Math.hypot(look.x,look.y))
  if(distance>.1){
   const intended=Math.atan2(look.y,look.x),center=aiming?p.weaponYaw:intended,spread=p.weaponSpread*Math.PI/180
   const [sx,sy]=xy(p.x,p.y,1.15)
   c.save();c.strokeStyle='#ffdc8a99';c.lineWidth=1;c.beginPath()
   for(const a of [center-spread,center+spread]){
    const [ex,ey]=xy(p.x+Math.cos(a)*distance,p.y+Math.sin(a)*distance,1.15)
    c.moveTo(sx,sy);c.lineTo(ex,ey)
   }
   c.stroke()
   if(aiming){
    const muzzle={x:p.x+.85*Math.cos(center),y:p.y+.85*Math.sin(center),level:p.level,track:p.track}
    muzzleBlocked=!shotClear(w,p,muzzle,p.weaponAmmo==='ammo_06'||p.weaponAmmo==='ammo_07')
    const [ex,ey]=xy(p.x+Math.cos(center)*distance,p.y+Math.sin(center)*distance,1.15)
    c.fillStyle=muzzleBlocked?'#ff785f':'#ffdc8a';c.beginPath();c.arc(ex,ey,3,0,Math.PI*2);c.fill()
    c.strokeStyle='#fff0c8';c.beginPath();c.arc(mouse.x,mouse.y,5,0,Math.PI*2);c.stroke()
   }
   c.restore()
  }
 }
 const hit=aimZone(infectedCone)
 if(profile){performance.mark('rotline.infectedCone',{detail:{tick:w.t,yaw:shownInfectedYaw,aiming,angle,zoom:k,camera:{x:camera.x,y:camera.y},ids:drawnInfected,hover:hit?.uid??null}});if(performance.getEntriesByName('rotline.infectedCone').length>256)performance.clearMarks('rotline.infectedCone')}
 if(hit){
 const [x,y]=xy(hit.viewX,hit.viewY)
 const ax=x+hit.dx*zoom,ay=y+hit.dy*zoom
 c.save();c.beginPath();c.arc(ax,ay,zoom*hit.r,0,2*Math.PI);c.strokeStyle=hit.zone==='head'?'#ff785f':'#ffd879';c.lineWidth=2;c.stroke()
 c.fillStyle='#ffedc5';c.font='12px sans-serif';c.textAlign='left'
 c.fillText(hit.zone==='head'?'Голова':hit.zone==='torso'?'Торс':hit.zone.endsWith('Arm')?'Рука':'Нога',ax+zoom*hit.r+4,ay)
 c.restore()
 }
 // World sounds are audible and simulated, never drawn as expanding debug rings.
 const waypoint=course?.path[1]??course?.end??goal.p
 const [gx,gy]=xy(waypoint.x,waypoint.y),theta=Math.atan2(gy-H/2,gx-W/2)
 if(trackObjective()&&!w.campaign.won&&dist(p,goal.p)>1.3&&(!course?.stairs||dist(p,course.end)>.95)){
 c.save();c.translate(W/2,H/2);c.rotate(theta);const len=Math.min(109,Math.max(zoom*1.8,Math.hypot(gx-W/2,gy-H/2)))
 polygon('#ffc065',[len,0],[len-19,-9],[len-14,0],[len-19,9]);c.restore()
 }
 if(updateHud){
 const hudStart=profile&&presentationProfile.has('renderBudget')?performance.now():undefined
 const minutes=(1100+Math.floor(w.t/50))%1440
 const count=Object.values(w.players).filter(a=>a.online).length
 $('clockText').textContent=[Math.floor(minutes/60),minutes%60].map(n=>String(n).padStart(2,'0')).join(':')+(solar?' · '+solar.date+(solar.state==='polar-day'?' · Полярный день':solar.state==='polar-night'?' · Полярная ночь':''):'')+'   •   '+(w.roomCapacity?count+'/'+w.roomCapacity:'Игроков: '+count)
 field.update(p)
 const tracking=trackObjective(),track=$('objectiveTrack')
 track.setAttribute('aria-pressed',String(tracking));track.textContent=tracking?'Скрыть маршрут':'Показать задания'
 const taskInfo=$('taskInfo')
 const heading=document.createElement('b');heading.textContent=tracking?'87,4 МГц　/　ЗЕЛЁНАЯ ЛАМПА':'СВОБОДНОЕ ВЫЖИВАНИЕ'
 taskInfo.replaceChildren(heading)
 if(tracking)taskInfo.append('\n'+bindings.hints(goal.text)+'\n'+(w.sent?(w.spoiled?'«Партия нагрелась. Принимаю здесь».':'«Вижу вашу лампу. Уже иду».'):(names[goal.i]??"Дом")+' · '+Math.round(dist(p,goal.p))+' м'))
 const home=p.level===0&&dist(p,w.sites[0])<=2.6
 const watts=loadWatts(w)
 const injuries=p.body.map((z,i)=>z.trauma?zones[i]+' · '+z.wound+' · '+Math.ceil(z.trauma)+(z.bandaged?' · бинт':z.loss?' · −'+z.loss+'/с':''):'').filter(Boolean)
 const loss=lossRate(p)
 const status=[]
 const swap=w.seatSwap
 if(swap?.kind==='offer'&&swap.until>w.t){const name=w.players[swap.from===id?swap.to:swap.from]?.profile.call??'Пассажир';status.push(swap.from===id?'Обмен · ждём '+name+' · Z':name+' предлагает обмен · Z')}
 else if(swap?.kind==='result'&&swap.until>w.t)status.push(swap.text)
 const road=nearRoadVehicle(w,id);if(road){status.push(roadVehicleLabel(road)+' · '+(road.fuelMl/1000).toFixed(1)+' л · '+Math.round(Math.abs(road.speed)*3.6)+' км/ч · состояние '+road.condition+'%');if(road.driver===id)status.push('Пробел · тормоз');if(road.rearFolded)status.push('Задний ряд сложен · 2 места');if(road.payloadPct)status.push('Груз · '+road.payloadPct+'%');if(road.cargoBlocked)status.push('Отсек смят · −'+road.cargoBlocked+'% объёма · V сзади');if(liftedVehicle(w,road))status.push('На домкрате · завершите работу через V');const tr=towFor(w,road.id);if(tr)status.push(tr.leader===road.id?'Буксировка · до 15 км/ч вперёд':'На буксире · отсоедините трос через V');if(road.tyrePressureLow)status.push('Шина: низкое давление · V у колеса');if(road.shockWeak)status.push('Подвеска изношена · избегайте неровностей');if(road.exhaustNoise&&road.exhaustNoise>1)status.push('Глушитель · шум ×'+road.exhaustNoise.toFixed(1));if(road.fuelLeak)status.push('Топливная линия · течь даже на стоянке');if(road.brakeWeak)status.push('Износ тормозов · увеличен тормозной путь');if(road.heatLocked)status.push('Двигатель перегрет · дайте остыть');else if(road.cooling?.tempC!==undefined&&road.cooling.tempC>=100)status.push('Мотор ~'+road.cooling.tempC+' °C · перегрев');if(road.cooling?.fanFault)status.push('Вентилятор изношен · нагрев на малой скорости');if(road.electrical?.airWeak)status.push('Воздушный фильтр · тяга меньше, расход выше');if(road.cooling?.coolantLeak)status.push('Течь ОЖ');if(road.cooling?.lowCoolant)status.push('Мало охлаждающей жидкости');if(road.oilLocked||road.oil?.fault)status.push(road.oil?.fault==='engine'?'Двигатель изношен · требуется обслуживание':'Мотор заглох · мало масла');else if(road.oil?.lowPressure)status.push('Низкое давление масла');if(road.oil?.filterFault)status.push('Течь масла');if(road.feedLocked||road.electrical?.feedFault)status.push(road.electrical?.feedFault==='plugs'?'Нет зажигания · свечи':'Нет подачи топлива · насос');else if(road.electrical?.feedWeak)status.push('Свечи / насос изношены · тяга ограничена');if(road.windows){const all=Object.values(road.windows),broken=all.filter(x=>x?.condition===0).length,opened=all.filter(x=>x?.open&&x.condition>0).length,cracked=all.filter(x=>x&&x.condition>0&&x.condition<65&&!x.open).length;if(broken||opened||cracked)status.push('Стёкла · '+[broken?'разбито '+broken:'',opened?'открыто '+opened:'',cracked?'трещины '+cracked:''].filter(Boolean).join(' · '))}}
 if(w.vehicleStatus&&(inVan(w,id)||dist(p,w.sites[1])<3.2&&visible(w,p,w.sites[1]))){const van=w.vehicleStatus;status.push((inVan(w,id)?vanSeatShort[vanSeat(w,id)!]+' · Z места · ':'Фургон · ')+(van.fuelMl/1000).toFixed(1)+' л'+(van.low?' · низкий запас':'')+' · '+Math.round(Math.abs(w.sites[1].speed??0)*3.6)+' км/ч');if(w.driver===id)status.push('Пробел · тормоз');if(van.payloadPct)status.push('Груз · '+van.payloadPct+'%');if(van.cargoBlocked)status.push('Отсек смят · −'+van.cargoBlocked+'% объёма · V сзади');if(liftedVehicle(w))status.push('На домкрате · завершите работу через V');const tr=towFor(w,'van');if(tr)status.push(tr.leader==='van'?'Буксировка · до 15 км/ч вперёд':'На буксире · отсоедините трос через V');if(van.tyrePressureLow)status.push('Шина: низкое давление · V у колеса');if(van.shockWeak)status.push('Подвеска изношена · избегайте неровностей');if(van.exhaustNoise&&van.exhaustNoise>1)status.push('Глушитель · шум ×'+van.exhaustNoise.toFixed(1));if(van.fuelLeak)status.push('Топливная линия · течь даже на стоянке');if(van.tyre!==undefined&&van.tyre<35)status.push('Изношенные шины · '+van.tyre+'%');if(van.windows&&(van.windows.left.open||van.windows.right.open))status.push('Стёкла · '+[van.windows.left.open?(van.windows.left.condition===0?'левое разбито':'левое открыто'):'',van.windows.right.open?(van.windows.right.condition===0?'правое разбито':'правое открыто'):''].filter(Boolean).join(' · '));if(van.frontBody!==undefined&&van.frontBody<95)status.push('Повреждён кузов · '+van.frontBody+'%');if((van.brakeCondition??100)<65||(van.brakeRearCondition??100)<65)status.push('Износ тормозов · П '+(van.brakeCondition??100)+'% / З '+(van.brakeRearCondition??van.brakeCondition??100)+'%');if(van.oilLocked)status.push('Мотор заглох · проверьте смазку');else if(van.lowOilPressure)status.push('Низкое давление масла'+(van.oilLeak?' · течь':''));else if(van.oilLeak)status.push('Течь масла');if(van.feedLocked||van.feedFault)status.push(van.feedFault==='plugs'?'Нет зажигания · свечи':'Нет подачи топлива · насос');else if(van.feedWeak)status.push('Свечи / насос изношены · тяга ограничена');if(van.electricalLocked)status.push('Двигатель заглох · пропала зарядка');else if(van.batteryFault)status.push(van.batteryFault==='charge'?'АКБ · низкий заряд'+(van.charging?' · заряжается':''):van.batteryFault==='broken'?'АКБ разрушена':'Нет АКБ');else if(van.generatorFault&&inVan(w,id))status.push('Ремень повреждён · нет зарядки');if(van.fanFault)status.push('Вентилятор изношен · нагрев на малой скорости');if(van.airWeak)status.push('Воздушный фильтр · тяга меньше, расход выше');if(van.lowFluids&&!van.heatLocked&&!van.coolantLeak&&!van.lowOilPressure&&!van.oilLocked)status.push('Мало жидкостей · тяга ограничена');if(van.engineTempC!==undefined&&(inVan(w,id)||van.heatLocked||van.coolantLeak||van.engineTempC>=100))status.push('Мотор ~'+van.engineTempC+' °C'+(van.heatLocked?' · ЗАГЛОХ':van.engineTempC>=100?' · перегрев':'')+(van.coolantLeak?' · течь':'')+(van.heatLocked||van.coolantLeak?' · ОЖ '+(van.coolantMl/1000).toFixed(1)+' л':''))}
 if(w.geo&&(sky.precip>=.045||sky.tempC<6||sky.tempC>=30)){
  const air=(sky.tempC>=0?'+':'')+Math.round(sky.tempC)+' °C'
  status.push((sky.precip<.045?'Воздух':sky.snow?'Снег':sky.precip>.67?'Ливень':'Дождь')+' · '+air)
 }
 if(aiming&&p.weaponSpread!==undefined)status.push(muzzleBlocked?'Ствол упёрся · выстрел заблокирован':'Прицел · разброс ±'+p.weaponSpread.toFixed(1)+'°')
 if(p.weaponFault==='jammed')status.push('Задержка оружия · R устранить')
 if(p.weaponFault==='clearing')status.push('Устранение задержки · стойте на месте')
 if(p.weaponFault==='broken')status.push('Оружие сломано')
 if(p.weaponCycle==='needed')status.push('Передёрните затвор · R')
 if(p.weaponCycle==='cycling')status.push('Досылание · стойте на месте')
 if(p.weaponLoad){
  const load=p.weaponLoad,elapsed=(w.t-load.start)/20
  const label=load.kind==='clip'?'Зарядка обоймой':load.kind==='round'?'Вкладывание патрона':load.kind==='packing'?'Снаряжение магазина':elapsed<.45?'Подготовка магазина':elapsed<1.35?'Смена магазина':elapsed<1.7?'Досылание':'Подготовка оружия'
  status.push(label+' · стойте на месте')
 }
 if(w.mobs.some(z=>z.grab?.target===id))status.push(localStorage.getItem('autoResist')==='true'?'Захват · автоматическое сопротивление':'Захват · удерживайте пробел')
 if(p.vital.drag)status.push('Перенос тела · E оставить')
 if(p.vital.syndrome)status.push('◎ Синдром укуса · H')
 // Wetness and cold are now situational moodles.
 
 if(p.body.some(z=>z.complication))status.push('◆ Местное осложнение · H')
 if(p.vital.pressure!==undefined)status.push('Рука удерживает рану · H')
 if(p.perkToast)status.push(p.perkToast.text)
 if(performance.now()<boundaryUntil)status.push('Загрузка местности · остановка у границы')
 if(!w.sites[0].empty&&w.region.endsWith('~forest'))status.push('Вода на западе · дальний сигнал у радиопоста')
 if(!w.sites[0].empty&&w.region.endsWith('~polar'))status.push('Тёплый комплект в рюкзаке')
 if(!w.sites[0].empty&&w.region.endsWith('~island'))status.push('Местный рейс до причала')
 if(reloadLabel(p))status.push(reloadLabel(p))
 const request=w.offers.find(o=>o.to===id),sent=w.offers.find(o=>o.from===id)
 if(request)status.push('Вам предлагают '+title(request.item)+' · Y принять / N отказаться')
 if(sent)status.push('Предложено · '+title(sent.item))
 if(choice>=inventory().length)choice=0
 if(p.wake)status.push('Сон · '+(Object.values(w.players).every(a=>!a.online||a.wake)?'×'+(!w.geo?20:Object.values(w.players).filter(a=>a.online).length===1?12:8):'ждём группу')+' · T встать')
 else if(!p.level&&dist(p,bed(w))<=2.4)status.push(canSleep(w,p)?'T · Сон до 4 часов':'Сон недоступен · проверьте угрозы, раны, груз и припасы')
 if(w.sent&&tracking){
 const run=w.campaign
 $('taskInfo').textContent=(w.region.endsWith('~island')?'ДОСТАВКА К ПРИЧАЛУ · ':'ПЕРВЫЙ КОНВОЙ · ')+(run.won?'ДОСТАВЛЕНО':serviceNames(w).join(' / '))+'\n'+bindings.hints(goal.text)
 if(!run.antenna)status.push(w.spoiled?'Врач остаётся в больнице':'Врач в пути')
 else if(!run.won)status.push('Ответ мастерской · припасы '+run.supplies+'/3 · '+Math.round(dist(p,goal.p))+' м')
 if(run.carrier&&run.deadline)status.push('До срыва рейса '+Math.ceil((run.deadline-w.t)/50)+' игровых мин')
 if(run.partial)status.push('Спасено грузов · '+run.partial)
 if(run.won)status.push('Рейсов · '+run.attempts+' · свободная игра')
 }
 if(p.hp>0&&loss){
  const measure=p.role==='medic'||(w.insights?.skills[0]??0)>=3
  status.push('Кровотечение'+(measure?' −'+loss.toFixed(2)+'/с':'')+' · '+'H  Здоровье')
  if(measure)status.push('Без помощи около '+Math.ceil(p.hp/loss)+' с')
 }
 for(const hint of w.insights?.hints??[])status.push(hint)
 if(p.body.slice(6).some(z=>z.trauma>=45))status.push('Повреждение ноги · движение замедлено')
 if(performance.now()<conflictUntil)status.push(conflictText)
 if(p.track)status.push(p.track.deck<0?'Тоннель · '+p.track.deck:'Эстакада · +'+p.track.deck)
 if(tracking&&!w.sent&&w.caseTaken)status.push(w.spoiled?'Препараты нагрелись':w.stored&&w.fridge&&w.charge?'Препараты в холоде':'Холод • '+Math.ceil(w.cold/50)+' игровых мин')
 if(w.power&&(home||bag||!w.sent)){
 status.push('Блок '+Math.ceil(w.charge/6)+'% · '+watts+' Вт'+(watts?' · '+(w.charge*.9/watts).toFixed(1)+' ч':''))
 if(home)status.push('[1] Холод '+(w.fridge?'ВКЛ':'ВЫКЛ')+'  [2] Радио '+(w.radio?'ВКЛ':'ВЫКЛ')+'  [3] Свет '+(w.lamps?'ВКЛ':'ВЫКЛ'))
 }
 if(f){
  const place=document.createElement('span')
  place.className='place'
  place.textContent='Этаж '+(p.level+1)+' · '+zoneAt(f,p).label+(course?.stairs?' · к лестнице':'')
  $('taskInfo').append(place)
 }
 if(w.drops?.some(b=>dist(p,b)<1.4))status.push('I · Рядом есть вещи')
 
 if(w.bicycle&&(ridingBicycle(w,id)||dist(p,w.bicycle)<3&&visualVisible(w.bicycle))){status.push('Велосипед · '+Math.round(w.bicycle.speed*3.6)+' км/ч · корзина 30 л / 25 кг');if(ridingBicycle(w,id))status.push('Пробел · тормоз · E сойти после остановки')}
 if(inAnyVehicle(w,id))status.push(p.vehicleBeltWork?p.vehicleBeltWork.label:(belted(w,id)?'Ремень пристёгнут · V отстегнуть':'Ремень не пристёгнут · V'))
 if(p.carry?.held)status.push('В руках · '+title(p.carry.held)+' · '+p.carry.hands+'/2')
 if(p.carry?.support)status.push('Поддерживающая рука · '+title(p.carry.support))
 if(p.carry?.cart)status.push('Тележка · проход от 0,9 м')
 if(p.vital.crateGrip)status.push(p.vital.crateGrip.paired?'Ящик вдвоём · '+(p.vital.crateGrip.shareG/1000).toFixed(1)+' кг на вас · E отпустить':'Держите торец · ждём второго игрока · E отпустить')
 if(p.notice&&p.notice.until>w.t)status.push(p.notice.text)
 if(status.length)$('taskInfo').append((f?'':'\n')+bindings.hints(status.join('\n')))
 const near=nearContext??readContext(),busy=p.job??p.packing??p.vital.job??p.vehicleBeltWork
 $('use').classList.toggle('seated-context',inAnyVehicle(w,id))
 if(p.vital.down)usePrompt.message('H  Помощь · '+(roadStretcher(w,id)?'На носилках':'WASD ползти')+' · осталось '+Math.max(0,Math.ceil((p.vital.down.until-w.t)/20))+' с')
 else if(p.vital.deceased)usePrompt.message('H  Создать нового героя')
 else if(busy){
  const label=p.job?roomPhase(p.job.op):p.packing?.label??p.vital.job?.label??p.vehicleBeltWork?.label??'Действие'
  usePrompt.busy(label,(busy.until-w.t)/20,(w.t-busy.start)/Math.max(1,busy.until-busy.start))
 }else if(p.vital.drag)usePrompt.message('E · Оставить тело')
 else if(Object.values(w.players).some(a=>a.vital.down&&dist(a,p)<=1.4&&visible(w,p,a,false)))usePrompt.message('H  Спасти напарника')
 else if(road&&near.primary?.reason&&!actions.visible()&&roadCargoPoint(w,id,road))usePrompt.shortcut('V · '+roadPrototype(road.kind).cargo.label+' · быстрые действия',openQuickWheel)
 else usePrompt.context(near.primary,near.options.length,actions.visible())
 const stats='Бодрость '+Math.ceil(p.alertness)+'   Силы '+Math.ceil(p.energy)+'   Вода '+Math.ceil(p.water)+'   Сытость '+Math.ceil(p.food)
 const warnings=[
 p.alertness<10?'Недосып · бег рывками':'',
 p.winded?'Тяжёлое дыхание · отдых до 30': '',
 p.water<30?(p.water?'Силы восстанавливаются медленнее':'Обезвоживание −4 ♥/ч')+(p.bag.drink_01?' · V пить':' · нужна вода'):'',
 p.food<25?(p.food?'Труднее нести блок':'Голод −2 ♥/ч')+(p.bag.pantry_07?' · B есть':' · нужна еда'):''
 ].filter(Boolean)
 const readyLabel=p.weaponDef==='ranged_09'?(p.chamber?'стрела готова':'нет стрелы'):p.weaponDef==='ranged_10'?(p.chamber?'болт готов':'нет болта'):'патронник '+(p.chamber?'заряжен':'пуст')
 const gun=p.weaponDef?title(p.weaponDef)+'  '+p.ammo+' / '+(p.weaponReserve??p.bag[p.weaponAmmo??'']??0)+' · '+readyLabel:''
 $('bag').classList.toggle('expanded',bag)
 $('bag').textContent=bag? (jobs[p.profile.role].name+' · '+p.profile.call)+'  /  '+p.ammo+' в оружии\n'+stats+'\n'+bindings.hints(warnings.join('\n'))+'\n'+injuries.join('\n')+bindings.hints(w.geo?'\nV  Глоток 100 мл   ·   B  Галеты\n\n':'\nV  Вода +20   ·   B  Галеты +15\n\n')+'↑ ↓ выбор · P передать рядом\n'+inventory().map((key,i)=>(choice===i?'▶ ':'')+title(key)+' × '+p.bag[key]).join('\n'):[gun].filter(Boolean).join('\n')
 if(hudStart!==undefined)performance.measure('rotline.hudPaint',{start:hudStart})
 }
 if(showMap){
 c.textAlign='center';c.fillStyle='#f9ecba';c.font='bold 17px Arial';c.fillText(bindings.label('KeyM')+' · Закрыть карту'+(osm?'     © OpenStreetMap contributors · ODbL':''),W/2,H-20)
 const scale=Math.min(W/320,(H-55)/180,4)
 c.save();c.translate(W/2,H/2);c.scale(scale,scale)
 c.fillStyle='#0a1a1df5';c.fillRect(-145,-83,290,166)
 c.strokeStyle='#59635c';c.lineWidth=7;c.beginPath();if(osm){
 c.save();c.lineCap="round";c.beginPath();c.rect(-136,-68,272,145);c.clip()
 for(const r of osm.roads){
 c.beginPath();c.lineWidth=r.width;c.moveTo(r.x-995,958-r.y);c.lineTo(r.u-995,958-r.v);c.stroke()
 }
 c.restore();c.beginPath()
 }else if(w.region){
 for(const x of blocksX){c.moveTo(x-995,-77);c.lineTo(x-995,76)}
 for(const y of blocksY){c.moveTo(-137,958-y);c.lineTo(137,958-y)}
 }else{c.moveTo(-137,65);c.lineTo(137,-44.6)}
 c.stroke()
 c.font='bold 5px Arial';c.textAlign='center'
 c.fillStyle='#ffbf6a';c.fillText((osm?.name||w.region||'УЧЕБНЫЙ РАЙОН')+'    /    СЕВЕР ↑',0,-70)
 w.sites.forEach((s,i)=>{
 const x=s.x-995,y=958-s.y
 c.fillStyle=i===goal.i?'#ffbf6a':'#cbd4c8'
 c.fillRect(x-4,y-3,8,6)
 // Legacy fallback marker has no mapped footprint purpose metadata.
 })
 for(const a of Object.values(w.players))if(a.online)oval(a.x-995,958-a.y,2,2,a===p?'#ffd267':'#60edda')
 c.restore()
 }
}





