import {clear,move,type World} from '../sim.ts'
import type {GeoWorld,Scene,Position} from '../worldgen/scene.ts'
import {traversable} from '../worldgen/scene.ts'
import {inAnyVehicle} from '../worldgen/van-seats.ts'
import {roadHullContains} from '../worldgen/road-vehicle-state.ts'
import {roadDoorBlocksMove} from '../worldgen/road-door-geometry.ts'
import {movementHz,runningSpeed,moveInScene} from '../worldgen/locomotion.ts'
import {around,cells,distance} from '../worldgen/spatial.ts'
import {armPain} from '../survival/model.ts'
import {footMotionSpeed,footSprintGate} from '../characters/foot-speed.ts'
import type {MotionPoint} from './local-prediction.ts'
import {continuousLead,type FootControl} from './continuous-prediction.ts'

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
/** Eligibility uses only the actual published local actor and real loaded
 * collision geometry. No per-tick server grant or guessed inventory state. */
export function publicFootEligible(w:World,id:string){
 const p=w.players[id],leg=p?Math.max(...p.body.slice(6).map(z=>z.trauma)):Infinity
 return !!(p&&p.online&&p.hp>1&&!p.vital.deceased&&!p.vital.down&&!p.wake&&!p.track&&!inAnyVehicle(w,id)&&
 !p.vital.crateGrip&&(!p.vital.drag||!!publicDragRemains(w,id))&&p.vital.pressure===undefined&&!p.vital.syndrome&&!p.job&&!p.packing&&!p.vital.job&&!p.vehicleBeltWork&&
 !p.reloading&&!p.weaponLoad&&p.weaponFault!=='clearing'&&p.weaponCycle!=='cycling'&&!p.push&&!p.swing&&
 (!p.carry.cart||!!w.geo&&(p.level??0)===0&&typeof p.carry.cartCondition==='number'&&Number.isFinite(p.carry.cartCondition)&&p.carry.cartCondition>=0&&p.carry.cartCondition<=100)&&p.water>0&&p.carry.comfortG>0&&Number.isFinite(p.food)&&Number.isFinite(leg)&&
 Number.isFinite(p.carry.massG)&&Number.isFinite(p.carry.comfortG)&&p.carry.massG>=0&&armPain(p)<70&&
 p.body.every(z=>Number.isFinite(z.loss)&&Number.isFinite(z.trauma))&&!(leg>=45&&(p.support??0)>w.t)&&
 !w.mobs.some(z=>z.grab?.target===id||z.grasp?.target===id))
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
export function previewFoot(scene:Scene,w:GeoWorld,base:MotionPoint,from:MotionPoint,control:FootControl,dt:number,speed:number,cart=false):MotionPoint|undefined{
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
 if(cart&&(base.level??0)!==0||!ready(scene,base,to,cart?.56:.41)||from.track||(from.level??0)!==(to.level??0))return false
 const a:Position={x:from.x,y:from.y,level:from.level??0},b:Position={x:to.x,y:to.y,level:to.level??0}
 const radius=cart?.55:.32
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
