import {bodyMudBand} from '../worldgen/vehicle-mud.ts'
import {graspWindupTicks} from '../infected/grapple.ts'
import {roadMotionRead} from '../network/road-driver-basis.ts'
import {convoyRead} from '../community/convoy.ts'
import {wagonFoldRead} from './road-cargo.ts'
import {authoredRest} from '../interiors/rest-pose.ts'
import {seatSwapFor} from '../worldgen/seat-swap.ts'
import {rescueAt,rescuePublic} from '../community/fourth-bed.ts'
import {towPublic} from '../worldgen/tow-state.ts'
import {roadPayload,roadShockWeak} from '../worldgen/vehicle-suspension.ts'
import {roadExhaustFactor} from '../worldgen/vehicle-exhaust.ts'
import {fuelLineLeakRate} from '../worldgen/fuel-line.ts'
import {roadHeadlightPublic} from '../worldgen/road-headlights.ts'
import {roadRearGlassPublic} from '../worldgen/road-rear-glass.ts'
import {roadFrontGlassPublic} from '../worldgen/road-front-glass.ts'
import {roadWindowsRead} from '../worldgen/road-windows.ts'
import {roadOilRead} from '../worldgen/road-oil.ts'
import {roadCoolingRead} from '../worldgen/road-cooling.ts'
import {roadBrakeWeak} from '../worldgen/road-brakes.ts'
import {roadWheelLooks} from '../worldgen/road-wheels.ts'
import {roadElectricalRead} from '../worldgen/road-electrical.ts'
import {vanStatus} from '../worldgen/van-resources.ts'
import {audible} from '../sound/propagation.ts'
import type {MotionGrant} from '../network/local-prediction.ts'
import {fieldInsights} from '../characters/expertise.ts'
import {definition} from './catalog.ts'
import {owned} from './actors.ts'
import {rootOf} from './ledger.ts'
import {magazineSpec} from './magazine-spec.ts'
import {guns} from './loadout.ts'
import {accuracy} from '../combat/accuracy.ts'
import {dist,visible,type World} from '../sim.ts'
import type {Root} from './model.ts'

/** One shared frame, then per-client visibility, acknowledgments and private ledgers. */
export function commonState(w:World,groupOwnerRoots=true){
 // Capability digests are authoritative persistence only, never included in either legacy or compact frames.
 const {store,drops,players,offers,traces,insights,settlement,dead,events,noise,mobs,population,projectiles,profileProofs,roadVehicles,towLinks,campaign,fourthBed:_,seatSwap:__,convoy:___,...state}=w
 const {fourthBed:privateStory,convoy:privateConvoy,...publicCampaign}=campaign
 const entries=Object.entries(players),tow=towPublic(w)
 // This projection is read-only and synchronous. Group the existing roots
 // once, preserving insertion order, instead of scanning every corpse and
 // world container for every armed player's reserve count. No persistent
 // index, mutation tracking or new authority.
 let ownerRoots:Map<string,Root[]>|undefined,rootQueries=0
 function rootsFor(id:string){
  if(!groupOwnerRoots||!store||entries.length<8)return undefined
  // Only armed profiles ask for this projection. Avoid building any map in
  // an unarmed room, and use the exact legacy path for a few isolated queries.
  if(!ownerRoots){
   if(++rootQueries<4)return undefined
   ownerRoots=new Map()
   for(const root of Object.values(store.roots))if(typeof root.owner==='string'){
    const list=ownerRoots.get(root.owner)
    if(list)list.push(root);else ownerRoots.set(root.owner,[root])
   }
  }
  return ownerRoots.get(id)??[]
 }
 const roster=Object.fromEntries(entries.map(([k,p])=>{
  const {packing,notes,pinned,knowledge,gunId,reloadMag,clearJam,cycleWeapon,singleLoad,longReload,magPrep,swing,book,skills,vital,body,sleepCot:discardedRestMarker,directionalLight:discardedLightMarker,...hero}=p as typeof p & {directionalLight?:true}
  // A positive coarse presentation marker only for the actual active and
  // charged owned directional torch. A desk lamp, consumed glow stick,
  // legacy or unknown light retains the existing diffuse radial art.
  const lamp=p.light&&p.torchId?store?.items[p.torchId]:undefined
  const directionalLight=lamp?.active&&lamp.charge>0&&(lamp.definitionId==='power_13'||lamp.definitionId==='power_14')&&rootOf(store!,lamp)?.owner===k?true:undefined
  const hands=store?.roots['p/'+k+'/hands']
  const heldGun=hands?.contents.map(item=>store!.items[item]).find(item=>item&&definition(item.definitionId).tag==='ranged')
  const gun=gunId?store?.items[gunId]:heldGun
  const weaponFault=gun?.durability===0?'broken':gun?.jammed?(clearJam?'clearing':'jammed'):undefined
  const weaponCycle=gun?.needsCycle?(cycleWeapon?'cycling':'needed'):undefined
  const weaponDef=gun?.definitionId??(p.carry.held?.startsWith('ranged_')?p.carry.held:p.bag.ranged_01?'ranged_01':undefined)
  const weaponSpec=weaponDef?guns[definition(weaponDef).number-1]:undefined
  const weaponAmmo=weaponSpec?.round,weaponSpread=weaponSpec?accuracy(p,weaponSpec.spread):undefined
  const mag=weaponSpec&&magazineSpec(weaponSpec.mag)
  const weaponReserve=mag&&store?(p.bag[mag.round]??0)+owned(store,k,weaponSpec!.mag,rootsFor(k)).reduce((n,v)=>n+(v.magRounds??0),0):undefined
  const {exposures,jumps,drain,waterSampleTicks,hotMeal,down,job,syndrome,crateGrip,...status}=vital
  const symptom=syndrome&&w.t>=syndrome.symptoms?syndrome:undefined
  const health={...status,...(crateGrip?{crateGrip}:{}),syndrome:symptom,down:down?{at:down.at,until:down.until,signal:down.signal}:undefined,
   job:job?{label:job.label,start:job.start,until:job.until}:undefined}
  const sleepCot=authoredRest(w,p)
  return [k,{...hero,...(sleepCot?{sleepCot}:{}),...(directionalLight===true?{directionalLight:true as const}:{}),weaponLoad:singleLoad?{start:singleLoad.start,until:singleLoad.until,kind:singleLoad.kind}:longReload?{start:longReload.start,until:longReload.until,kind:'magazine'}:magPrep?{start:magPrep.start,until:magPrep.until,kind:'packing'}:undefined,weaponFault,weaponCycle,weaponDef,weaponAmmo,weaponSpread,weaponReserve,swing:swing?{start:swing.start,windup:swing.windup,duration:swing.duration,angle:swing.angle,weaponDef:store?.items[swing.weapon]?.definitionId}:undefined,clothing:down?.loadout.clothing??p.clothing,vital:health,
   body:body.map(({contaminated,healedAt,recovery,...z})=>z),
   packing:packing?{label:packing.label,start:packing.start,until:packing.until}:undefined}]
 }))
 const trades=offers.map(({instance,itemRev,...proposal})=>proposal)
 return {...state,campaign:publicCampaign,...(tow?.length?{towLinks:tow}:{}),...(roadVehicles?{roadVehicles:roadVehicles.map(v=>{const {stretcher,stretcherOccupied:oldStretcherOccupied,stretcherPatient:oldStretcherPatient,legacyFuelOverflow,bodyMud,bodyMudBand:oldBodyMudBand,fuelRemainder,fuelLine,fuelLeak,exhaustNoise,payloadPct,shockWeak,tyrePressureLow,cargoBlocked:oldCargoBlocked,cargoRevision:oldCargoRevision,rearFoldBlock:oldRearFoldBlock,electrical:_,wheelLooks:__,brakeWeak:___,cooling:____,oil:_____,windows:______,frontGlass:_______,rearGlass:________,headlights:_________,...state}=v,wear=roadElectricalRead(w,v),wheelLooks=roadWheelLooks(w,v),brakeWeak=roadBrakeWeak(w,v),cooling=roadCoolingRead(w,v),oil=roadOilRead(w,v),windows=roadWindowsRead(w,v),frontGlass=roadFrontGlassPublic(w,v),rearGlass=roadRearGlassPublic(w,v),headlights=roadHeadlightPublic(w,v),noiseFactor=roadExhaustFactor(w,v),load=Math.round(roadPayload(w,v)*100),cargoBlocked=store?.roots[v.id+'/cargo']?.cargoBlocked,fold=wagonFoldRead(w,v),mud=bodyMudBand(bodyMud);return {...state,...(stretcher?{stretcherOccupied:true as const,...(!stretcher.dead?{stretcherPatient:stretcher.actor}:{})}:{}),...(mud?{bodyMudBand:mud}:{}),...(cargoBlocked?{cargoBlocked}:{}),...(fold?{cargoRevision:fold.revision,...(fold.blocked?{rearFoldBlock:fold.blocked}:{})}:{}),...(load?{payloadPct:load}:{}),...(roadShockWeak(w,v)?{shockWeak:true}:{}),...((w.store?.roadWheels?.[v.id]?.pressureMin??100)<70?{tyrePressureLow:true}:{}),...(noiseFactor>1?{exhaustNoise:noiseFactor}:{}),...(fuelLineLeakRate(fuelLine)?{fuelLeak:true}:{}),...(wear?{electrical:wear}:{}),...(wheelLooks?{wheelLooks}:{}),...(brakeWeak?{brakeWeak}:{}),...(cooling?{cooling}:{}),...(oil?{oil}:{}),...(windows?{windows}:{}),...(frontGlass?{frontGlass}:{}),...(rearGlass?{rearGlass}:{}),...(headlights?{headlights}:{})}})}:{}),vehicleStatus:vanStatus(w),mobs:mobs.map(({heard,heardSeq,sight,lootRoot,populationGroup,populationSlot,remoteGoal,remoteConsumed,rushReady,rushWindupUntil,rushWindupTick,callReady,doorAttack,grasp,...mob})=>{const out={...mob,...(doorAttack?{bashing:true}:{}),...(grasp?{grab:{target:grasp.target,locked:grasp.lockedAt!==undefined,...(grasp.lockedAt!==undefined&&mob.hp>0&&(grasp.arm===0||grasp.arm===1)&&(mob.arms?.[grasp.arm]??0)<45&&players[grasp.target]?.online&&players[grasp.target].vital.life===grasp.life&&players[grasp.target].hp>0&&!players[grasp.target].vital.deceased&&(mob.level??0)===(players[grasp.target].level??0)&&(mob.track?.deck??0)===(players[grasp.target].track?.deck??0)&&dist(mob,players[grasp.target])<=1.25?{arm:grasp.arm}:{}),...(grasp.lockedAt===undefined&&Number.isSafeInteger(grasp.start)&&players[grasp.target]?.online&&players[grasp.target].vital.life===grasp.life&&players[grasp.target].hp>0?{windupUntil:grasp.start+graspWindupTicks}:{})}}:{})};if(!grasp&&(out.grab?.windupUntil!==undefined||out.grab?.arm!==undefined)){const {windupUntil:_,arm:__,...legacy}=out.grab!;out.grab=legacy}return mob.form==='fresh'&&rushWindupTick===w.t&&typeof rushWindupUntil==='number'&&rushWindupUntil>w.t?{...out,rushWindupUntil}:out}),noise:{x:0,y:0,end:0},settlement:{debt:settlement.debt},dead:dead.filter(b=>!b.down&&!b.converted&&!b.stretcher),players:roster,offers:trades}
}
/** Existing public serialization contract; unchanged ordinary/legacy bytes. */
export function commonFrame(w:World,groupOwnerRoots=true){return JSON.stringify(commonState(w,groupOwnerRoots)).slice(0,-1)}
export function worldFrame(w:World,id:string,base=commonFrame(w),ack?:number,roomCapacity?:number,motion?:MotionGrant){
 const actor=w.players[id],swap=seatSwapFor(w,id),convoy=convoyRead(w,id),roadMotion=roadMotionRead(w,id)
 const drops=w.drops.filter(b=>dist(actor,b)<=45&&visible(w,actor,b))
 const blood=w.settlement.blood.filter(b=>w.t-b.at<3000&&dist(actor,b)<=18&&visible(w,actor,b))
 const projectiles=w.projectiles.filter(q=>(q.level??0)===(actor.level??0)&&(q.track?.deck??0)===(actor.track?.deck??0)&&dist(actor,q)<=45&&visible(w,actor,q)).map(({recoverable,...q})=>q)
 const npc=rescueAt(w),rescue=npc&&dist(actor,npc)<=45&&visible(w,actor,npc)?rescuePublic(w,id,npc):undefined
 const fires=w.store?.spots?.filter(q=>q.kind==='fire'&&q.until>w.t&&dist(actor,q)<=24&&visible(w,actor,q))??[]
 return base+(swap?',"seatSwap":'+JSON.stringify(swap):'')+(rescue?',"fourthBed":'+JSON.stringify(rescue):'')+(convoy?',"convoy":'+JSON.stringify(convoy):'')+',"projectiles":'+JSON.stringify(projectiles)+',"events":'+JSON.stringify(audible(w,id))+',"fires":'+JSON.stringify(fires)+',"blood":'+JSON.stringify(blood)+',"insights":'+JSON.stringify(fieldInsights(w,id))+',"drops":'+JSON.stringify(drops)+(ack===undefined?'':',"inputAck":'+ack)+(roomCapacity===undefined?'':',"roomCapacity":'+roomCapacity)+(motion?',"motionGrant":'+JSON.stringify(motion):'')+(roadMotion?',"roadMotion":'+JSON.stringify(roadMotion):'')+'}'
}

