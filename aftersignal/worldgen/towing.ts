import {bicycleBlocksHull} from './bicycle-state.ts'
import type {World,Point} from '../sim.ts'
import {visible} from '../sim.ts'
import {sceneOf,carObstruction,onMap,traversable,type Scene,type Position} from './scene.ts'
import {nextSurface,streetsOf} from './transport.ts'
import {canAdvance,type RegionStream} from './sync.ts'
import {normalizeYaw,vanFitsLane,type VanPose} from './van-dynamics.ts'
import {hullOverlap,localVehiclePoint,sameDeck} from './road-vehicle-state.ts'
import {roadDoorBlocksHull,roadDoor,roadDoorPanel} from './road-door-geometry.ts'
import {segmentDistance2} from './shape.ts'
import {towBodies,towBody,towFor,towLeader,towFollower,towHitch,towOccupied,towDriver,towPose,towBodyCondition,towClosed,towSpeedCap,towGapMin,towGapMax,type TowBody,type TowRead} from './tow-state.ts'
import {liftedVehicle} from './wheel-hardware-state.ts'
import {inAnyVehicle,seatRevision} from './van-seats.ts'
import {vanHoodGeneration} from '../inventory/van-hood.ts'
import {lockGeneration} from '../inventory/van-lock.ts'
import {contextId} from '../interiors/context.ts'
import {notify} from '../inventory/actors.ts'
import {accumulateRoadWheelWear,flushRoadWheelWear} from './road-wheels.ts'
import {accumulateWheelWear,flushWheelWear} from './van-wheels.ts'
import {roughVehicleSurface,accumulateShockTravel,roadPayload,vanPayload,shockKey,flushShockWear} from './vehicle-suspension.ts'
import {stressWornTyres} from './tyre-pressure.ts'
import {wearFlatHardware} from './wheel-hardware.ts'
const distance=(a:Position,b:Position)=>Math.hypot(a.x-b.x,a.y-b.y)
const angleLimit=Math.PI/3
const pointReach=1.65
const vehicleRadius=(b:TowBody)=>Math.hypot(b.physics.halfLength,b.physics.halfWidth)+.09
const layer=(p:Position)=>p.track?.deck??0
const scenery=(a:Position,b:Position)=>sameDeck(a,b)&&!!a.track===!!b.track
/** Exact segment vs oriented actual rectangular body, no ray allocations
 * for normal untowed vehicles. */
export function cableHitsHull(a:Position,b:Position,pose:Position&{yaw?:number},bounds:{halfLength:number,halfWidth:number}){
 if(!sameDeck(a,pose)||!sameDeck(b,pose))return false
 const p=localVehiclePoint(pose,a),q=localVehiclePoint(pose,b);let lo=0,hi=1
 for(const [x,y,half] of [[p.x,q.x,bounds.halfLength+.045],[p.y,q.y,bounds.halfWidth+.045]]){
  const d=y-x;if(Math.abs(d)<1e-8){if(Math.abs(x)>half)return false;continue}
  const i=(-half-x)/d,j=(half-x)/d;lo=Math.max(lo,Math.min(i,j));hi=Math.min(hi,Math.max(i,j));if(lo>hi)return false
 }return true
}
function cableFree(w:World,scene:Scene,a:Position,b:Position,others:readonly TowBody[]){
 if(!scenery(a,b)||!traversable(scene,w,a,b,'hand'))return false
 for(const v of others){if(cableHitsHull(a,b,v.pose,v.physics))return false
  if(v.road&&sameDeck(a,v.pose))for(const slot of v.road.openDoors??[]){const d=roadDoor(v.road.kind,slot);if(d){const panel=roadDoorPanel(v.road,d);if(segmentDistance2(a,b,panel.a,panel.b)<.08*.08)return false}}
 }return true
}
export function otherCableBlocks(w:World,id:string,pose:Position&{yaw?:number},bounds:{halfLength:number,halfWidth:number}){
 const all=w.store?.tows;if(!all)return false
 for(const link of Object.values(all)){if(link.leader===id||link.follower===id)continue
  const lead=towBody(w,link.leader),follow=towBody(w,link.follower);if(lead&&follow&&cableHitsHull(towHitch(lead,'rear'),towHitch(follow,'front'),pose,bounds))return true
 }return false
}
function cableAngle(a:Position,b:Position,leaderYaw:number,followerYaw:number){
 const heading=Math.atan2(a.y-b.y,a.x-b.x)
 return Math.abs(normalizeYaw(heading-leaderYaw))<=angleLimit&&Math.abs(normalizeYaw(heading-followerYaw))<=angleLimit
}
function supportOkay(w:World,b:TowBody){return !liftedVehicle(w,b.road)&&towBodyCondition(w,b)>=20&&towClosed(w,b)}
function canCoupleBody(w:World,b:TowBody){return supportOkay(w,b)&&!towFor(w,b.id)&&towOccupied(w,b)===0&&Math.abs(b.pose.speed??0)<=.05}
export type TowCandidate={leader:TowBody,follower:TowBody,a:Position,b:Position,length:number,score:number,option:string}
const revision=(w:World,b:TowBody)=>b.road?String(b.road.revision):[seatRevision(w),lockGeneration(w),vanHoodGeneration(w)].join('.')
const token=(w:World,a:TowBody,b:TowBody,length:number)=>contextId('tow-couple',a.id,b.id,revision(w,a),revision(w,b),Math.round(length*1000))
export const towCoupleOption=(v:unknown)=>typeof v==='string'&&v.startsWith('["tow-couple",')
function atHook(w:World,id:string,q:Position){const p=w.players[id];return !!p&&distance(p,q)<=pointReach&&sameDeck(p,q)&&visible(w,p,q,false)}
/** Work only at both actual bumper attachment points, on a clear gap.
 * This is a rare contextual query, never all-pairs during the normal tick. */
export function towCandidate(w:World,id:string):TowCandidate|undefined{
 const p=w.players[id],scene=sceneOf(w);if(!w.geo||!scene||!p?.online||p.hp<=0||p.vital.down||p.vital.deceased||p.carry.cart||inAnyVehicle(w,id))return
 const bodies=towBodies(w),local=bodies.filter(b=>distance(b.pose,p)<=b.physics.halfLength+pointReach+1&&canCoupleBody(w,b))
 let best:TowCandidate|undefined
 for(const leader of local){const a=towHitch(leader,'rear');if(!atHook(w,id,a))continue
  for(const follower of local){if(follower.id===leader.id||!scenery(leader.pose,follower.pose)||hullOverlap(leader.pose,leader.physics,follower.pose,follower.physics))continue
   const b=towHitch(follower,'front'),length=distance(a,b);if(length<towGapMin||length>towGapMax||!atHook(w,id,b)||!cableAngle(a,b,normalizeYaw(leader.pose.yaw),normalizeYaw(follower.pose.yaw)))continue
   if(!cableFree(w,scene,a,b,bodies.filter(v=>v!==leader&&v!==follower)))continue
   const score=distance(p,a)+distance(p,b),option=token(w,leader,follower,length)
   if(!best||score<best.score-1e-6||Math.abs(score-best.score)<1e-6&&option<best.option)best={leader,follower,a,b,length,score,option}
  }
 }
 return best
}
export function towNear(w:World,id:string){const p=w.players[id];if(!p?.online||p.hp<=0||p.vital.down||p.vital.deceased||inAnyVehicle(w,id))return
 const links=w.store?Object.values(w.store.tows??{}):w.towLinks??[]
 return links.flatMap(link=>{const lead=towBody(w,link.leader),follow=towBody(w,link.follower);if(!lead||!follow)return [];const a=towHitch(lead,'rear'),b=towHitch(follow,'front');return atHook(w,id,a)||atHook(w,id,b)?[{link,lead,follow,point:distance(p,a)<distance(p,b)?a:b}]:[]}).sort((a,b)=>distance(p,a.point)-distance(p,b.point)||a.link.leader.localeCompare(b.link.leader))[0]
}
export function towDetachReason(w:World,id:string,link:TowRead){
 const q=towNear(w,id),p=w.players[id];if(!q||q.link.leader!==link.leader||q.link.follower!==link.follower||q.link.generation!==link.generation||!p)return 'Подойдите к этому тросу'
 if(Math.abs(q.lead.pose.speed??0)>.05||Math.abs(q.follow.pose.speed??0)>.05)return 'Сначала остановите обе машины'
 if(p.carry.hands>1)return 'Освободите руку'
}
/** A pair never partially crosses a streamed/unavailable or raised
 * transition. Same ground or already supported same deck only. */
function fitFollower(w:World,scene:Scene,body:TowBody,from:VanPose,to:VanPose,tiles?:RegionStream):VanPose|undefined{
 if(tiles&&!canAdvance(tiles,to,vehicleRadius(body)))return
 const track=nextSurface(scene,w,from,to,true,body.physics.halfWidth)
 if(track===null||!!track!==!!from.track||(track?.deck??0)!==layer(from))return
 if(track){const lane=streetsOf(scene).byLane.get(track.lane);if(!lane||!onMap(scene,to,vehicleRadius(body))||!vanFitsLane(to,lane,body.physics))return}
 else if(carObstruction(scene,to,{x:Math.cos(to.yaw),y:Math.sin(to.yaw)},body.physics.halfLength,body.physics.halfWidth))return
 if(bicycleBlocksHull(w,{...to,track},body.physics))return
 return {...to,level:from.level??0,track}
}
function collideOther(body:TowBody,pose:VanPose,others:readonly TowBody[]){return others.some(q=>hullOverlap(pose,body.physics,q.pose,q.physics)||!!q.road&&roadDoorBlocksHull(q.road,pose,body.physics))}
const nlerp=(a:VanPose,b:VanPose,t:number):VanPose=>({...a,x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,yaw:normalizeYaw(a.yaw+normalizeYaw(b.yaw-a.yaw)*t),speed:b.speed})
export type TowMotion={link:TowRead,follow:TowBody,ready:boolean,step:(from:VanPose,to:VanPose)=>boolean,finish:(speed:number)=>void}
function notice(w:World,id:string,message:string){const p=w.players[id];if(p&&(p.notice?.text!==message||p.notice.until<=w.t))notify(w,id,message,3)}
/** Actual paired swept move. Leader's existing guard calls step *after*
 * validating its own sampled hull. A candidate follower path and rope are
 * checked against static geometry, other bodies, partner hull, both deck
 * and tile states before committing either movement for this substep.
 * Normal untowed vehicles never enter this code. */
export function beginTowMotion(w:World,id:string,actor:string,tiles:RegionStream|undefined,hz:number):TowMotion|undefined{
 const link=towFor(w,id);if(!link||link.leader!==id)return
 const scene=sceneOf(w),lead=towBody(w,id),follow=towBody(w,link.follower)
 if(!scene||!lead||!follow)return
 const others=towBodies(w).filter(v=>v.id!==id&&v.id!==follow.id),s=w.store
 let current=towPose(follow),travel=0,blocked=false
 const previousSpeed=current.speed
 const initialA=towHitch(lead,'rear'),initialB=towHitch(follow,'front')
 const ready=!!s&&supportOkay(w,lead)&&supportOkay(w,follow)&&towOccupied(w,follow)===0&&scenery(lead.pose,follow.pose)&&distance(initialA,initialB)<=link.length+.035&&cableAngle(initialA,initialB,normalizeYaw(lead.pose.yaw),current.yaw)&&cableFree(w,scene,initialA,initialB,others)
 if(!ready){blocked=true;notice(w,actor,'Буксировка недоступна · проверьте сцепку, двери и домкрат');follow.pose.speed=0}
 return {link,follow,ready,step(from,to){
  if(!ready||blocked)return false
  const fail=()=>{blocked=true;notice(w,actor,'Буксировка остановлена · препятствие, угол или покрытие');return false}
  if(to.speed<-.001||!scenery(from,to)||!scenery(to,current))return fail()
  const a=towHitch(lead,'rear',to),b=towHitch(follow,'front',current),d=distance(a,b)
  let target=current
  // No force/fake motion while the existing cable still has slack.
  if(d>link.length+1e-7){
   const dx=(a.x-b.x)/d,dy=(a.y-b.y)/d,leadMove=distance(from,to)
   const want=normalizeYaw(Math.atan2(a.y-current.y,a.x-current.x)),maxTurn=Math.min(.09,Math.max(.002,leadMove/follow.physics.minTurnRadius*1.6))
   const delta=Math.max(-maxTurn,Math.min(maxTurn,normalizeYaw(want-current.yaw))),yaw=normalizeYaw(current.yaw+delta),nose=follow.physics.halfLength+.075
   target={...current,x:a.x-dx*link.length-Math.cos(yaw)*nose,y:a.y-dy*link.length-Math.sin(yaw)*nose,yaw,speed:Math.max(0,to.speed)}
  }
  const moved=distance(current,target),turn=normalizeYaw(target.yaw-current.yaw),count=Math.max(1,Math.ceil((moved+vehicleRadius(follow)*Math.abs(turn))/follow.physics.sweep))
  if(moved>lead.physics.sweep+follow.physics.sweep+.001||travel+moved>towSpeedCap/hz+.004||count>5)return fail()
  const start=current;let last=start
  for(let n=1;n<=count;n++){
   const j=n/count,proposal=nlerp(start,target,j),leader=nlerp(from,to,j),safe=fitFollower(w,scene,follow,last,proposal,tiles)
   if(!safe||!scenery(leader,safe)||hullOverlap(leader,lead.physics,safe,follow.physics)||collideOther(follow,safe,others)||otherCableBlocks(w,follow.id,safe,follow.physics))return fail()
   const rear=towHitch(lead,'rear',leader),nose=towHitch(follow,'front',safe)
   if(distance(rear,nose)>link.length+.035||!cableAngle(rear,nose,leader.yaw,safe.yaw)||!cableFree(w,scene,rear,nose,others))return fail()
   last=safe
  }
  // Both bodies' sampled poses are now valid; the existing leader kernel
  // will accept this guard and commit its matching pose. No partial move.
  current=last;travel+=moved;Object.assign(follow.pose,last);return true
 },finish(speed){
  if(!s)return
  follow.pose.speed=blocked||speed<.001?0:Math.min(towSpeedCap,travel*hz)
  if(travel>0){
   if(follow.road){const v=follow.road;accumulateRoadWheelWear(w,v,travel);accumulateShockTravel(w,v,s.roadShocks?.[v.id],shockKey(v.id),travel,roughVehicleSurface(scene,v),roadPayload(w,v));stressWornTyres(w,scene,v,travel,v);wearFlatHardware(w,v,travel,v)}
   else {const v=follow.pose,wear=travel/1000,maintained=s.van.service>0;s.van.service=Math.max(0,s.van.service-wear);accumulateWheelWear(s,wear*(maintained?.6:1));accumulateShockTravel(w,v,s.van.shocks,'van/installed',travel,roughVehicleSurface(scene,v),vanPayload(w));stressWornTyres(w,scene,v,travel);wearFlatHardware(w,v,travel)}
  }
  if(!follow.pose.speed&&(previousSpeed>0||travel>0)){if(follow.road){flushRoadWheelWear(w,follow.road);flushShockWear(s,s.roadShocks?.[follow.id],shockKey(follow.id))}else{flushWheelWear(s);flushShockWear(s,s.van.shocks,'van/installed')}}
 }}
}
export function towInput(d:Point,yaw:number,active:boolean):Point{
 if(!active||!d.x&&!d.y)return d
 return Math.abs(normalizeYaw(Math.atan2(d.y,d.x)-yaw))>Math.PI*.60?{x:0,y:0}:d
}
export function stopTowPairs(w:World){
 const s=w.store;if(!s?.tows)return
 for(const link of Object.values(s.tows)){const lead=towBody(w,link.leader),follow=towBody(w,link.follower);if(!lead||!follow||!towDriver(w,lead)||Math.abs(lead.pose.speed??0)<.001){
  if(!follow||!(follow.pose.speed??0))continue;follow.pose.speed=0
  if(follow.road){flushRoadWheelWear(w,follow.road);flushShockWear(s,s.roadShocks?.[follow.id],shockKey(follow.id))}
  else{flushWheelWear(s);flushShockWear(s,s.van.shocks,'van/installed')}
 }}
}
/** Do not silently drop half a saved pair or recreate its physical cable. */
export function validateTowWorld(w:World,scene:Scene|undefined){
 const links=w.store?.tows;if(!links)return
 if(!scene||!w.geo)throw Error('Буксировка без района')
 const bodies=towBodies(w)
 for(const a of Object.values(links)){const lead=bodies.find(b=>b.id===a.leader),follow=bodies.find(b=>b.id===a.follower)
  if(!lead||!follow||!scenery(lead.pose,follow.pose)||hullOverlap(lead.pose,lead.physics,follow.pose,follow.physics)||towOccupied(w,follow))throw Error('Повреждена связка автомобилей '+a.leader)
  const l=towHitch(lead,'rear'),r=towHitch(follow,'front')
  if(distance(l,r)>a.length+.04)throw Error('Сохранённый трос превышает допустимую длину')
  // A later closed door or parked obstacle may legitimately obstruct a
  // stationary saved cable. Retain the physical pair and let the movement
  // guard require clearance or an explicit detach; never destroy the save.
 }
}
