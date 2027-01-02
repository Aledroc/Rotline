import {validatePowerPriority} from './inventory/power-priority.ts'
import {validateTippedTables} from './interiors/table-work.ts'
import {validateBicycle} from './worldgen/bicycle-control.ts'
import {validateConvoy} from './community/convoy.ts'
import {validateBaseClaimWorld} from './inventory/base-claim.ts'
import {validateWindowStocks} from './interiors/window-stock.ts'
import {towFollower} from './worldgen/tow-state.ts'
import {validateTowWorld} from './worldgen/towing.ts'
import {liftedVehicle} from './worldgen/wheel-hardware-state.ts'
import {restoreRoadVehicles} from './worldgen/road-control.ts'
import {type VanPassengers} from './worldgen/van-seats.ts'
import {validateLives,disconnect} from './survival/lifecycle.ts'
import {leaveVan,parkVan} from './worldgen/van-control.ts'
import {validWheelAngle,validSideSpeed} from './worldgen/van-dynamics.ts'
import {usesGddVehicleClasses} from './worldgen/road-prototypes.ts'
import {validatePopulation} from './infected/population.ts'
import {vital,settlement,defaultRules,parseRules} from './survival/model.ts'
import {functionOf} from './survival/trauma.ts'
import {checkCharacter,oldCharacter} from './characters/growth.ts'
import {restoreInventory} from './inventory/state.ts'
import {weapon} from './reload.ts'
import {campaign,dropCargo} from './campaign.ts'
import {prepareResident} from './community/resident.ts'
import {prepareFourthBed} from './community/fourth-bed.ts'
import {cfg,body,needs,checkLots,type World} from './sim.ts'
import {validateProfileProofs} from './network/profile-auth.ts'
import {LEGACY_INTERIOR_VERSION,validInteriorVersion} from './interiors/model.ts'
import {world} from './interiors/geometry.ts'
import {validCalendarStart} from './worldgen/solar.ts'
import {matchesClimateProfile} from './survival/geographic-climate.ts'
import {distance} from './worldgen/spatial.ts'
import {bindScene,planAt,floorAt,traversable,type Scene,type Position} from './worldgen/scene.ts'

/** Apply the chain on a detached copy. Failure never mutates the source object. */
export function migrate(raw:World,target=cfg.version){
const w=structuredClone(raw)
if(!Array.isArray(w.sites)||w.sites.length<5||!w.players||!Array.isArray(w.mobs))throw Error('Повреждён мир')
w.exchange??=0;w.offers=[]
if(w.version===1){
 Object.assign(w,{version:2,caseTaken:w.sites[4].empty,stored:w.sent,spoiled:false,cold:18000,charge:w.power?600:0,fridge:w.power,radio:w.power})
 if(w.sent)for(const p of [...Object.values(w.players),...w.dead])for(const k of ['clinic_05','clinic_06','clinic_12'])delete p.bag[k]
}
if(w.version===2){
 for(const p of Object.values(w.players))Object.assign(p,needs())
 w.version=3
}
if(w.version===3){
 for(const p of Object.values(w.players))p.body=body()
 w.version=4
}
if(w.version===4){w.campaign=campaign();w.version=5}
if(w.version===5){for(const z of w.mobs)z.hp=Math.ceil(z.hp*100/3);w.version=6}
if(w.version===6){
 for(const p of Object.values(w.players)){
 const ammo=p.ammo
 const inserted=!!ammo&&!!p.bag.ammo_08
 if(inserted)p.bag.ammo_08--
 Object.assign(p,weapon(),{ammo,chamber:ammo>0,inserted})
 }
 w.version=7
}
if(w.version===7){
 // Старый общий резерв не имел владельца. Возвращаем его на склад.
 const legacy=w.campaign as typeof w.campaign & {reserve?:boolean}
 delete legacy.reserve
 legacy.reserveUsed=false
 w.version=8
}
if(w.version===8&&target>=9){
 // v8 stored gameplay positions, not map polygons. Keep these coordinates and legacy layout.
 for(const p of Object.values(w.players))p.level=0
 w.version=9
}
if(w.version===9&&target>=10){
 for(const p of Object.values(w.players))p.accessKeys??=[]
 for(const body of [...w.dead,...w.mobs])body.level??=0
 if(w.geo)w.geo.interiors=LEGACY_INTERIOR_VERSION
 w.version=10
}
if(w.version===10&&target>=11){
 delete w.store
 w.drops=[]
 for(const p of Object.values(w.players)){
  p.carry={massG:0,hands:0,comfortG:16000}
  delete p.packing
 }
 w.version=11
}
if(w.version===11&&target>=12){
 for(const [index,p] of Object.values(w.players).entries()){
  Object.assign(p,oldCharacter(p.role,index,w.t))
  p.role=p.profile.role
 }
 w.nextMob??=0
 w.eventSerial??=0
 for(const cue of w.events)cue.seq??=++w.eventSerial
 w.lost??={}
 w.traces??=[]
 w.version=12
}
if(w.version===12&&target>=13){
 w.rules=defaultRules(w.region)
 w.settlement=settlement()
 for(const p of Object.values(w.players)){
  p.vital=vital(1,w.t)
  p.morale??=60;p.cleanliness??=0;p.panic??=0;p.fever??=0
  for(const z of p.body){
   z.episode??=0;z.treated??=false
   if(z.loss)z.kind=z.loss<=.03?'graze':z.loss<=.18?'cut':'deep'
   if(z.trauma){z.recovery=z.trauma/144000;z.healedAt=w.t+144000}
   functionOf(z)
  }
  for(const book of p.knowledge??[])if(!w.settlement.knowledge.includes(book))w.settlement.knowledge.push(book)
 }
 w.version=13
}
if(w.version===13&&target>=14){
 // Existing worlds retain their current population. New worlds opt into the reserve.
 w.version=14
}
if(w.version===14&&target>=15){
 // Individual distant-hearing memory is private in v15. Refuse downgrades
 // to older servers that could otherwise disclose or discard that state.
 w.version=15
}
if(w.version===15&&target>=16){
 // v16 retains the audible next floor privately. Older snapshots have no
 // such memory and must not invent a staircase or change their population.
 w.version=16
}
if(w.version===16&&target>=17){
 // Old memories keep only the opening actually saved at the time. Never
 // invent intermediate portals or a route to the original sound source.
 w.version=17
}
if(w.version===17&&target>=18){
 // Keep v17 memories intact; new cross-floor chains arise only from new sounds.
 w.version=18
}
if(w.version===18&&target>=19){
 // Keep v18 groups and unresolved shared signals unchanged. New worlds use
 // individual pending positions; no past event or location is fabricated.
 w.version=19
}
if(w.version===19&&target>=20)w.version=20
if(w.version!==target)throw Error('Несовместимый мир')
return w
}

/** Only an old position actually occupied by a new divider or furniture can move.
 * Keep it on the same floor and prefer a clear position in the same part of the building. */
function fitExisting(w:World,scene:Scene,actor:Position){
 if(actor.track||traversable(scene,w,actor,actor))return
 const plan=planAt(scene,actor),floor=floorAt(w,actor)
 if(!plan)return
 if(!floor){
  // Old narrow shells without a validated floor stay traversable for their previous occupants.
  ;(w.geo!.legacyHalls??=[]).push(plan.id)
  return
 }
 const free=(p:Position)=>planAt(scene,p)?.id===plan.id&&traversable(scene,w,p,p)
 for(let r=.125;r<2;r+=.125){
  for(let n=0;n<24;n++){
   const q={x:actor.x+Math.cos(Math.PI*n/12)*r,y:actor.y+Math.sin(Math.PI*n/12)*r,level:actor.level??0}
   if(free(q)){Object.assign(actor,q);return}
  }
 }
 const point=floor.goals.map(g=>world(floor.frame,g.local,floor.level)).filter(free)
  .sort((a,b)=>distance(actor,a)-distance(actor,b))[0]
 if(!point)throw Error('Не найдена безопасная точка возврата на этаже')
 Object.assign(actor,point)
}

export function restore(raw:World,key:string,scene?:Scene){
const w=migrate(raw)
validateProfileProofs(w.profileProofs)
w.projectiles??=[]
if(!parseRules(w.rules?.mode,w.rules?.spread)||!w.settlement)throw Error('Повреждены правила сохранения')
if((w.region??'')!==key||!!scene!==!!w.geo)throw Error('Сохранение относится к другому плану')
if(scene){
 if(!validInteriorVersion(w.geo!.interiors))throw Error('Версия интерьера не поддерживается')
 if(w.geo!.calendarStart!==undefined&&(!validCalendarStart(w.geo!.calendarStart)||scene.map.header.terrain==='training'))throw Error('Повреждена дата игрового календаря')
 if(w.geo!.climateProfile!==undefined&&(!validCalendarStart(w.geo!.calendarStart)||!matchesClimateProfile(w.geo!.climateProfile,scene.map.header)))throw Error('Повреждён профиль игрового климата')
 scene=bindScene(w,scene)
 for(const [id,patch] of Object.entries(w.geo!.changes)){
  validatePowerPriority(w,scene,id,patch)
  if(patch.windowBoards!==undefined&&(!Number.isInteger(patch.windowBoards)||patch.windowBoards<0||patch.windowBoards>80))throw Error('Повреждено укрепление окна')
  if(patch.stoveUntil!==undefined&&(!Number.isSafeInteger(patch.stoveUntil)||patch.stoveUntil<0||patch.stoveUntil>w.t+6000))throw Error('Повреждён срок работы кухонной печи')
 }
 if(raw.version<10)for(const p of [...Object.values(w.players),...w.dead,...w.mobs])fitExisting(w,scene,p)
 prepareResident(w)
}
for(const p of Object.values(w.players)){delete p.vital.crateGrip;checkCharacter(p,p.role);p.motion.pace=0;p.aiming=false;p.recoil??=0;p.weaponYaw??=p.motion.yaw;p.aimYaw=p.weaponYaw;p.online=false;p.wake=0;delete p.job;delete p.push;delete p.clearJam;delete p.cycleWeapon;delete p.singleLoad;delete p.longReload;delete p.magPrep;delete p.swing;p.alertness??=100}
dropCargo(w,w.campaign.carrier)
// Historic ground vans had no vehicle orientation. Preserve +X (a saved
// raised lane gets its own bearing); a
// crash/reconnect never resumes velocity or keeps a disconnected driver.
w.vanSeatRevision=Number.isSafeInteger(w.vanSeatRevision)&&w.vanSeatRevision>=0?w.vanSeatRevision:0
validateBicycle(w,scene)
const legacySedans=restoreRoadVehicles(w,scene)
if(towFollower(w,'van')&&(w.driver||w.vanPassengers?.some(Boolean)))throw Error('Пассажиры в буксируемом фургоне')
if(w.store&&liftedVehicle(w)&&(w.driver||w.vanPassengers?.some(Boolean)||Math.abs(w.sites[1].speed??0)>.05))throw Error('Фургон на домкрате не может двигаться')
const originalVan=w.sites[1]
if(originalVan.wheelAngle!==undefined&&(!usesGddVehicleClasses(w)||!validWheelAngle(originalVan.wheelAngle))||
 originalVan.sideSpeed!==undefined&&(!usesGddVehicleClasses(w)||!validWheelAngle(originalVan.wheelAngle)||!validSideSpeed(originalVan.sideSpeed,originalVan.speed)))throw Error('Некорректное движение фургона')
parkVan(w)
if(w.driver)leaveVan(w,w.driver,true)
w.driver=''
// Releases passenger seats without reboarding or restoring momentum. Legacy
// saves have no passenger field. Invalid/duplicate IDs never reserve a seat.
const seats=Array.isArray(w.vanPassengers)?w.vanPassengers:[]
const passengers:VanPassengers=[typeof seats[0]==='string'&&Object.hasOwn(w.players,seats[0])?seats[0]:'',typeof seats[1]==='string'&&seats[1]!==seats[0]&&Object.hasOwn(w.players,seats[1])?seats[1]:'']
w.vanPassengers=passengers
for(const id of [...passengers])if(id)leaveVan(w,id,true)
w.lamps??=false
w.region??=''
checkLots(w)
validateConvoy(w)
restoreInventory(w,legacySedans)
validateTippedTables(w)
delete w.fourthBed;delete w.seatSwap;delete w.convoy
prepareFourthBed(w)
validateBaseClaimWorld(w,scene)
validateWindowStocks(w)
validateTowWorld(w,scene)
validatePopulation(w)
validateLives(w)
for(const id of Object.keys(w.players))disconnect(w,id)
return w
}
