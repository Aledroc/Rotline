import {bicycleBlocksFoot,ridingBicycle} from '../worldgen/bicycle-state.ts'
import {clear,move,type World} from '../sim.ts'
import type {GeoWorld,Scene,Position} from '../worldgen/scene.ts'
import {onMap,traversable} from '../worldgen/scene.ts'
import {nextSurface,trackedLane} from '../worldgen/transport.ts'
import {distance2,fraction} from '../worldgen/shape.ts'
import {inAnyVehicle} from '../worldgen/van-seats.ts'
import {roadHullContains} from '../worldgen/road-vehicle-state.ts'
import {roadDoorBlocksMove} from '../worldgen/road-door-geometry.ts'
import {movementHz,runningSpeed,moveInScene} from '../worldgen/locomotion.ts'
import {around,cells,distance} from '../worldgen/spatial.ts'
import {armPain} from '../survival/model.ts'
import {footMotionSpeed,footSprintGate} from '../characters/foot-speed.ts'
import type {MotionPoint} from './local-prediction.ts'
import {continuousLead,motionTrack,type FootControl} from './continuous-prediction.ts'

/** Only an already confirmed, uniquely linked physical dead remain may
 * follow the local carrier presentation. The server attaches that same
 * root to the actor coordinates each step. An unknown/foreign/transition
 * record, a patient, a cart or a track must remain authority-only. */
export function publicDragRemains(w:World,id:string){
 const p=w.players[id],root=p?.vital.drag
 if(!w.geo||!p||typeof root!=='string'||!root||p.track||p.carry.cart||inAnyVehicle(w,id)||!Array.isArray(w.dead))return
 let found:World['dead'][number]|undefined
 for(const body of w.dead)if(body.root===root||body.carrier===id){
  if(found||body.root!==root||body.carrier!==id||body.down||body.converted||body.track||
   typeof body.record!=='string'||!body.record||!Number.isFinite(body.x)||!Number.isFinite(body.y)||
   body.x!==p.x||body.y!==p.y||(body.level??0)!==(p.level??0))return
  found=body
 }
 return found
}
/** The server immobilizes only an actually locked grasp. Pending public
 * windup is still ordinary physical walking; unknown/private-only/locked
 * state never grants local movement or assumes a successful escape. */
export type FootGraspMode={mode:'none'|'pending'|'blocked',key?:string,until?:number}
/** Reserve at least six actual simulation ticks (300ms) before the known
 * lock deadline: 150ms nominal remote delay, 100ms display lead and one
 * 50ms native tick. Unknown/late/multiple public observations stay exact.
 * The short display window is never treated as another .8s windup. */
export function publicFootGrasp(w:World,id:string):FootGraspMode{
 let pending:FootGraspMode|undefined
 for(const m of w.mobs){
  if(m.grasp?.target===id)return {mode:'blocked'} // raw, not a confirmed public presentation
  if(m.grab?.target!==id)continue
  const until=m.grab.windupUntil
  if(pending||m.grab.locked!==false||!Number.isFinite(m.hp)||m.hp<=0||typeof m.uid!=='string'||!m.uid||
    !Number.isSafeInteger(w.t)||typeof until!=='number'||!Number.isSafeInteger(until)||until-w.t<6||until-w.t>16)return {mode:'blocked'}
  pending={mode:'pending',key:m.uid+'/'+until,until}
 }
 return pending??{mode:'none'}
}
/** Eligibility uses only the actual published local actor and real loaded
 * collision geometry. No per-tick server grant or guessed inventory state. */
export function publicFootEligible(w:World,id:string,scene?:Scene,grasp=publicFootGrasp(w,id)){
 const p=w.players[id],leg=p?Math.max(...p.body.slice(6).map(z=>z.trauma)):Infinity
 return !!(p&&p.online&&p.hp>1&&!p.vital.deceased&&!p.vital.down&&!p.wake&&(!p.track||!!scene&&!!w.geo&&!p.carry.cart&&!p.vital.drag&&!!bridgeInterior(scene,w,p))&&!inAnyVehicle(w,id)&&!ridingBicycle(w,id)&&
 !p.vital.crateGrip&&(!p.vital.drag||!!publicDragRemains(w,id))&&p.vital.pressure===undefined&&!p.vital.syndrome&&!p.job&&!p.packing&&!p.vital.job&&!p.vehicleBeltWork&&
 !p.reloading&&!p.weaponLoad&&p.weaponFault!=='clearing'&&p.weaponCycle!=='cycling'&&!p.push&&!p.swing&&
 (!p.carry.cart||!!w.geo&&(p.level??0)===0&&typeof p.carry.cartCondition==='number'&&Number.isFinite(p.carry.cartCondition)&&p.carry.cartCondition>=0&&p.carry.cartCondition<=100)&&p.water>0&&p.carry.comfortG>0&&Number.isFinite(p.food)&&Number.isFinite(leg)&&
 Number.isFinite(p.carry.massG)&&Number.isFinite(p.carry.comfortG)&&p.carry.massG>=0&&armPain(p)<70&&
 p.body.every(z=>Number.isFinite(z.loss)&&Number.isFinite(z.trauma))&&!(leg>=45&&(p.support??0)>w.t)&&
 (grasp.mode==='none'||grasp.mode==='pending'&&!!w.geo&&!!scene?.warm&&(p.level??0)===0&&!p.track&&!p.carry.cart&&!p.vital.drag&&leg<45&&p.carry.massG<=p.carry.comfortG))
}
export function localFootKinematics(w:World,id:string,control:FootControl){
 const p=w.players[id],ratio=p.carry.massG/p.carry.comfortG,leg=Math.max(...p.body.slice(6).map(z=>z.trauma))
 const sprint=footSprintGate(p,control,ratio,leg,!!control.aiming)
 // The exhausted burst can mutate a timed private state; do not guess it.
 if(sprint&&p.alertness<10||leg>=45&&(p.support??0)>w.t)return
 return {speed:footMotionSpeed(p,control,sprint,ratio,leg,w.t),sprint}
}
export const localFootSpeed=(w:World,id:string,control:FootControl)=>localFootKinematics(w,id,control)?.speed
function ready(scene:Scene,base:MotionPoint,q:MotionPoint,pad=.41){
 return !!scene.warm&&!q.track&&(q.level??0)===(base.level??0)&&distance(base,q)<=continuousLead+.0001&&cells(around(q,pad)).every(c=>scene.warm!.has(c))
}
/** A native deck receipt is authoritative. Only the interior of a real
 * open pedestrian bridge (not a link/connector or tunnel) is predicted;
 * actual boarding/exiting/switching tracks still belongs to the server.
 * The native walk capsule is .32m and warm tile envelope .41m. */
const bridgeEndGuard=.45
function bridgeInterior(scene:Scene,w:GeoWorld,p:MotionPoint){
 const track=motionTrack(p.track)
 if(!track||!scene.warm||(p.level??0)!==0||!Number.isFinite(p.x)||!Number.isFinite(p.y))return
 const lane=trackedLane(scene,{x:p.x,y:p.y,level:0,track})
 if(!lane||!lane.bridge||lane.link||lane.tunnel||!lane.foot||lane.width<.64||
   w.geo?.blocked?.includes(lane.id)||w.geo?.blocked?.includes(lane.way)||!onMap(scene,p,.41))return
 const f=fraction(p,lane.a,lane.b),along=f*lane.meters
 if(along<bridgeEndGuard||lane.meters-along<bridgeEndGuard||distance2(p,lane.a,lane.b)>(lane.width/2-.32)**2+1e-8)return
 return lane
}
function bridgeReady(scene:Scene,w:GeoWorld,base:MotionPoint,q:MotionPoint){
 const a=motionTrack(base.track),b=motionTrack(q.track)
 return !!a&&!!b&&a.lane===b.lane&&a.deck===b.deck&&distance(base,q)<=continuousLead+.0001&&!!bridgeInterior(scene,w,q)
}
function previewBridge(scene:Scene,w:GeoWorld,base:MotionPoint,from:MotionPoint,control:FootControl,dt:number,speed:number){
 if(!bridgeReady(scene,w,base,from))return
 const track=motionTrack(from.track)!,next:Position={x:from.x,y:from.y,level:0,track}
 // Native nextSurface/rail/axis fallback and vehicle/door collisions. The
 // destination callback checks only the warmed tile envelope and lead;
 // do not reject a legal native axis fallback just because the desired ray hit a rail.
 moveInScene(scene,w,next,control,speed*dt*movementHz/1000,false,false,undefined,(q,pad)=>onMap(scene,q,pad)&&distance(base,q)<=continuousLead+.0001,movementHz)
 // A valid but as-yet unconfirmed connector/exit is a local STOP, not a
 // speculative track change or a snap back to an older server position.
 return bridgeReady(scene,w,base,next)?next:{x:from.x,y:from.y,level:0,track}
}
function bridgeCorrectionSafe(scene:Scene,w:GeoWorld,base:MotionPoint,from:MotionPoint,to:MotionPoint){
 if(!bridgeReady(scene,w,base,from)||!bridgeReady(scene,w,base,to))return false
 const track=motionTrack(from.track)!,n=Math.max(1,Math.ceil(distance(from,to)/.08))
 let prev:Position={x:from.x,y:from.y,level:0,track}
 for(let i=1;i<=n;i++){
  const q:Position={x:from.x+(to.x-from.x)*i/n,y:from.y+(to.y-from.y)*i/n,level:0,track}
  const actual=nextSurface(scene,w,prev,q,false)
  if(!actual||actual.lane!==track.lane||actual.deck!==track.deck||!bridgeReady(scene,w,base,q))return false
  if(w.roadVehicles?.some(v=>roadHullContains(v,q,.32)&&(!roadHullContains(v,prev,.32)||distance(q,v)<=distance(prev,v))||roadDoorBlocksMove(v,prev,q,.32)))return false
  prev=q
 }
 return true
}
export function previewFoot(scene:Scene,w:GeoWorld,base:MotionPoint,from:MotionPoint,control:FootControl,dt:number,speed:number,cart=false):MotionPoint|undefined{
 if(base.track){
  if(cart||!Number.isFinite(dt)||dt<0||dt>1000/movementHz||!Number.isFinite(speed)||speed<0||speed>runningSpeed)return
  return previewBridge(scene,w,base,from,control,dt,speed)
 }
 const warmPad=cart?.56:.41
 if(cart&&(base.level??0)!==0||!ready(scene,base,from,warmPad)||!Number.isFinite(dt)||dt<0||dt>1000/movementHz||!Number.isFinite(speed)||speed<0||speed>runningSpeed)return
 const p:Position={x:from.x,y:from.y,level:from.level??0},next={...p}
 // The native continuous capsule/axis fallback, scaled only for the
 // fractional display interval. No authoritative state, jobs or audio.
 // The cart uses the real wider server capsule and road-hull/door guard;
 // certify its entire warm envelope, not the narrower plain-foot radius.
 moveInScene(scene,w,next,control,speed*dt*movementHz/1000,false,cart,undefined,(q,pad)=>ready(scene,base,{...q,level:p.level},Math.max(pad,warmPad)),movementHz)
 if(next.track||!ready(scene,base,next,warmPad)||!traversable(scene,w,p,next,cart?'cart':'walk'))return
 return next
}
export function footCorrectionSafe(scene:Scene,w:GeoWorld,base:MotionPoint,from:MotionPoint,to:MotionPoint,cart=false){
 if(base.track)return !cart&&bridgeCorrectionSafe(scene,w,base,from,to)
 if(cart&&(base.level??0)!==0||!ready(scene,base,to,cart?.56:.41)||from.track||(from.level??0)!==(to.level??0))return false
 const a:Position={x:from.x,y:from.y,level:from.level??0},b:Position={x:to.x,y:to.y,level:to.level??0}
 const radius=cart?.55:.32
 if(bicycleBlocksFoot(w,a,b,radius))return false
 if(w.roadVehicles?.some(v=>roadHullContains(v,b,radius)&&(!roadHullContains(v,a,radius)||distance(b,v)<=distance(a,v))||roadDoorBlocksMove(v,a,b,radius)))return false
 return traversable(scene,w,a,b,cart?'cart':'walk')
}

/** Legacy/no-geo procedural field uses the exact existing server axis kernel,
 * not guessed map tiles. Only disposable coordinates, same public sites. */
const proceduralReady=(w:World,base:MotionPoint,q:MotionPoint)=>!w.geo&&!q.track&&!base.track&&
 (base.level??0)===0&&(q.level??0)===0&&distance(base,q)<=continuousLead+.0001&&Number.isFinite(q.x)&&Number.isFinite(q.y)
export function previewProceduralFoot(w:World,base:MotionPoint,from:MotionPoint,control:FootControl,dt:number,speed:number):MotionPoint|undefined{
 if(!proceduralReady(w,base,from)||!clear(w,{x:from.x,y:from.y,level:0})||!Number.isFinite(dt)||dt<0||dt>1000/movementHz||!Number.isFinite(speed)||speed<0||speed>runningSpeed)return
 const p:Position={x:from.x,y:from.y,level:0}
 move(w,p,control,speed*dt*movementHz/1000)
 // The speculative budget is a stop, never an invalidation/snap to authority.
 return proceduralReady(w,base,p)?p:{x:from.x,y:from.y,level:0}
}
export function proceduralCorrectionSafe(w:World,base:MotionPoint,from:MotionPoint,to:MotionPoint){
 if(!proceduralReady(w,base,from)||!proceduralReady(w,base,to))return false
 // A local visual correction must not cross a solid procedural wall even
 // when the two points themselves happened to be legal.
 const n=Math.max(1,Math.ceil(distance(from,to)/.08))
 for(let i=0;i<=n;i++)if(!clear(w,{x:from.x+(to.x-from.x)*i/n,y:from.y+(to.y-from.y)*i/n,level:0}))return false
 return true
}
