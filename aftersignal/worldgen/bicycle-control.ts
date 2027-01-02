import {held} from '../infected/grapple.ts'
import {contextId,type PrimaryTicket} from '../interiors/context.ts'
import {addRoot} from '../inventory/ledger.ts'
import {setLid} from '../inventory/climate.ts'
import {visible,type World,type Point} from '../sim.ts'
import {around,distance} from './spatial.ts'
import {nearest} from './shape.ts'
import {carObstruction,onMap,sceneOf,traversable,type Position,type Scene} from './scene.ts'
import {nextSurface} from './transport.ts'
import {canAdvance,type RegionStream} from './sync.ts'
import {advanceVan,normalizeYaw,vanPhysics,type VanPose} from './van-dynamics.ts'
import {usesGddVehicleClasses} from './road-prototypes.ts'
import {hullOverlap,localVehiclePoint,roadBounds,roadHullContains,roadSeat} from './road-vehicle-state.ts'
import {roadDoorBlocksHull,roadDoorBlocksMove} from './road-door-geometry.ts'
import {inAnyVehicle} from './van-seats.ts'
import {bicycleId,bicycleCargo,bicycleCapacity,bicyclePhysics,bicycleSpeed,ridingBicycle,type Bicycle} from './bicycle-state.ts'
export const bicycleRadius=Math.hypot(bicyclePhysics.halfLength,bicyclePhysics.halfWidth)+.09
const position=(q:Position)=>({x:q.x,y:q.y,level:0 as const,track:undefined})
const at=(q:Bicycle,x:number,y:number):Position=>({x:q.x+Math.cos(q.yaw)*x-Math.sin(q.yaw)*y,y:q.y+Math.sin(q.yaw)*x+Math.cos(q.yaw)*y,level:0})
/** The small native sweep uses the SAME actual solid/terrain and vehicle
 * hull checks as motor vehicles. Foot traversal and no deck/plan enforce
 * the first playable outdoor mode; no guessed road or raised transition. */
export function bicycleSurface(w:World,scene:Scene,from:VanPose,to:VanPose,tiles?:RegionStream){
 if((from.level??0)!==0||from.track||(to.level??0)!==0||to.track||tiles&&!canAdvance(tiles,to,bicycleRadius)||nextSurface(scene,w,from,to,false)!==undefined||!traversable(scene,w,from,to,'walk')||carObstruction(scene,to,{x:Math.cos(to.yaw),y:Math.sin(to.yaw)},bicyclePhysics.halfLength,bicyclePhysics.halfWidth)||hullOverlap(to,bicyclePhysics,w.sites[1],vanPhysics)||(w.roadVehicles??[]).some(v=>hullOverlap(to,bicyclePhysics,v,roadBounds(v))||roadDoorBlocksHull(v,to,bicyclePhysics)))return
 return {level:0}
}
function sidePoint(w:World,scene:Scene,b:Bicycle,id?:string,preferred=1){
 for(const sign of [preferred,-preferred])for(const x of [0,-.28,.28])for(const y of [.86,1.08]){
  const q=at(b,x,y*sign)
  if(!onMap(scene,q,.41)||nextSurface(scene,w,b,q,false)!==undefined||!traversable(scene,w,b,q,'walk')||!traversable(scene,w,q,q,'walk')||hullOverlap({...q,yaw:0},{halfLength:.32,halfWidth:.32},w.sites[1],vanPhysics)||(w.roadVehicles??[]).some(v=>roadHullContains(v,q)||roadDoorBlocksMove(v,b,q,.32))||Object.entries(w.players).some(([key,p])=>key!==id&&p.online&&!p.vital.deceased&&(p.level??0)===0&&!p.track&&distance(p,q)<.52))continue
  return q
 }
}
/** Only explicit new mapped worlds; old saved worlds do not get new goods
 * or rearranged motor bodies merely from opening an old save. */
export function spawnBicycle(w:World,scene:Scene){
 if(!usesGddVehicleClasses(w)||w.bicycle||!w.store)return
 const origin=scene.map.spawn[0]??w.sites[0],choices:{b:Bicycle,score:number}[]=[],roads=scene.roads.query(around(origin,110)).filter(r=>r.foot&&!r.bridge&&!r.tunnel&&!r.link&&!r.level&&r.width>=2&&!/motorway|trunk/.test(r.kind)&&distance(r.a,r.b)>=4).map(r=>({r,q:nearest(origin,r)})).sort((a,b)=>distance(a.q,origin)-distance(b.q,origin)||a.r.id.localeCompare(b.r.id))
 for(const {r,q} of roads.slice(0,40)){
  const yaw=Math.atan2(r.b.y-r.a.y,r.b.x-r.a.x),cx=Math.cos(yaw),sy=Math.sin(yaw),side=Math.min(1.7,r.width*.35)
  for(const x of [0,2,-2,4,-4])for(const y of [side,-side]){
   const b:Bicycle={id:bicycleId,x:q.x+cx*x-sy*y,y:q.y+sy*x+cx*y,level:0,yaw:normalizeYaw(yaw),speed:0,rider:'',revision:0}
   const score=distance(b,origin);if(score<4||score>100||!bicycleSurface(w,scene,b,b)||!sidePoint(w,scene,b)||![-1,1].some(sign=>[.5,1,1.5].every(m=>bicycleSurface(w,scene,b,{...b,x:b.x+cx*m*sign,y:b.y+sy*m*sign}))))continue
   choices.push({b,score})
  }
  if(choices.length>=12)break
 }
 choices.sort((a,b)=>a.score-b.score||a.b.x-b.b.x||a.b.y-b.b.y)
 if(!choices[0])return
 w.bicycle=choices[0].b;addRoot(w.store,bicycleCargo,'vehicle','Велосипед · корзина',{...bicycleCapacity,searchMs:400,tableVersion:2,profile:'bicycle',opened:true,open:false})
}
export function bicycleApproach(w:World,id:string,b=w.bicycle){
 const p=w.players[id];if(!b||!p?.online||p.hp<=0||p.vital.down||p.vital.deceased||p.track||(p.level??0)!==0||inAnyVehicle(w,id)||ridingBicycle(w,id))return false
 const q=localVehiclePoint(b,p);return Math.abs(q.x)<=.83&&Math.abs(q.y)>=.58&&Math.abs(q.y)<=1.32&&visible(w,p,b,false)
}
export function bicycleBayApproach(w:World,id:string){const b=w.bicycle;return !!b&&!b.rider&&!b.speed&&bicycleApproach(w,id,b)}
function boardReason(w:World,id:string,b:Bicycle){
 const p=w.players[id];if(!bicycleApproach(w,id,b))return 'Подойдите сбоку к велосипеду'
 if(b.rider)return 'Велосипед занят'
 if(b.speed||!p||p.vital.drag||p.vital.crateGrip||p.vital.job||p.job||p.packing||p.reloading||p.clearJam||p.cycleWeapon||p.singleLoad||p.longReload||p.magPrep||p.push||p.swing||p.wake||p.carry.cart||p.carry.hands||w.campaign.carrier===id||held(w,id))return 'Освободите руки и завершите действие'
 if(Math.max(...p.body.slice(6).map(v=>v.trauma))>=45)return 'Повреждение ноги · нельзя крутить педали'
 const scene=sceneOf(w);if(!scene||!bicycleSurface(w,scene,b,b)||!traversable(scene,w,p,b,'walk'))return 'Нет свободного места для посадки'
 return ''
}
export function parkBicycle(w:World,id?:string){const b=w.bicycle;if(!b||id!==undefined&&b.rider!==id)return;b.speed=0;const p=w.players[b.rider];if(p)p.motion.pace=0}
export function leaveBicycle(w:World,id:string,forced=false){
 const b=w.bicycle,p=w.players[id],scene=sceneOf(w);if(!b||b.rider!==id||!p||!scene||!forced&&b.speed>.05)return false
 const q=sidePoint(w,scene,b,id);if(!q&&!forced)return false
 // Forced lifecycle release never teleports out of the known legal body.
 // If all side points are blocked, same physical centre remains on ground.
 parkBicycle(w,id);b.rider='';b.revision++;Object.assign(p,position(q??b));p.motion.pace=0;p.motion.quiet=false;return true
}
export function bicycleInteraction(w:World,id:string):(PrimaryTicket&{run:()=>unknown})|undefined{
 const b=w.bicycle,p=w.players[id];if(!b||!p)return
 if(b.rider===id){const scene=sceneOf(w),reason=b.speed>.05?'Дождитесь полной остановки':!scene||!sidePoint(w,scene,b,id)?'Нет свободного места сбоку':undefined,rev=b.revision
  return {context:contextId('bike-exit',b.id,rev,reason),label:reason??'Сойти с велосипеда',reason,run:()=>b===w.bicycle&&b.revision===rev&&leaveBicycle(w,id)}
 }
 if(!bicycleApproach(w,id,b))return
 const reason=boardReason(w,id,b)||undefined,rev=b.revision
 return {context:contextId('bike-board',b.id,rev,reason),label:'Сесть на велосипед',reason,detail:'Сесть на велосипед · 1 место · корзина 30 л / 25 кг',run:()=>{
  if(w.bicycle!==b||b.revision!==rev||boardReason(w,id,b))return false
  const cargo=w.store?.roots[bicycleCargo];if(!cargo)return false
  setLid(w,cargo,false);b.rider=id;b.revision++;Object.assign(p,position(b));p.aiming=false;p.motion.yaw=b.yaw;p.motion.pace=0;p.motion.crouch=0;p.motion.quiet=false;return true
 }}
}
/** The same actual ground sweep, target speed, coast and brake for server
 * ticks or disposable short presentation poses. Conditions/permission and
 * energy mutation remain with the authoritative caller. */
export function advanceBicyclePose(w:World,scene:Scene,from:VanPose,d:Point&{resist?:boolean},pedalling:boolean,winded:boolean,tiles?:RegionStream,hz=20){
 return advanceVan(from,pedalling?d:{x:0,y:0},(a,c)=>bicycleSurface(w,scene,a,c,tiles),bicycleSpeed,hz,1,undefined,bicyclePhysics,{accel:1,brake:1,steer:1,targetSpeed:winded?.55:1},undefined,!!d.resist,true,true)
}
/** No fictitious engine, fuel or ordinary sprint/footsteps. Actual successful
 * pedal travel alone consumes the separate existing energy metabolism path. */
export function driveBicycle(w:World,id:string,d:Point&{resist?:boolean},tiles?:RegionStream,hz=20){
 const b=w.bicycle,p=w.players[id],scene=sceneOf(w);if(!b||b.rider!==id||!p||!scene)return false
 if(held(w,id)){parkBicycle(w,id);return false}
 const pedalling=!!(d.x||d.y)&&!d.resist&&p.energy>1&&p.water>0&&Math.max(...p.body.slice(6).map(v=>v.trauma))<45
 const from={...b},q=advanceBicyclePose(w,scene,b,d,pedalling,p.winded,tiles,hz),metres=distance(from,q)
 Object.assign(b,position(q),{yaw:q.yaw,speed:q.speed});Object.assign(p,position(b));p.aiming=false;p.motion.yaw=b.yaw;p.motion.pace=metres*hz;p.motion.crouch=0;p.motion.quiet=false
 if(metres>0&&pedalling)p.motion.step=(p.motion.step+metres/1.7)%1
 return metres>1e-6&&pedalling
}
export function validateBicycle(w:World,scene?:Scene){
 const b=w.bicycle,root=w.store?.roots[bicycleCargo]
 if(!b){if(root)throw Error('Корзина без велосипеда');return}
 const keys=Object.keys(b),p=b.rider?w.players[b.rider]:undefined
 if(!scene||!usesGddVehicleClasses(w)||!w.store||!root||b.id!==bicycleId||keys.some(k=>!['id','x','y','level','yaw','speed','rider','revision','track'].includes(k))||b.level!==0||b.track||!Number.isFinite(b.x)||!Number.isFinite(b.y)||!Number.isFinite(b.yaw)||Math.abs(b.yaw)>Math.PI+.001||!Number.isFinite(b.speed)||b.speed<0||b.speed>bicycleSpeed+.001||typeof b.rider!=='string'||!Number.isSafeInteger(b.revision)||b.revision<0||!b.rider&&b.speed!==0||b.rider&&(!p||p.hp<=0||p.vital.down||p.vital.deceased||p.track||(p.level??0)!==0||p.x!==b.x||p.y!==b.y||inAnyVehicle(w,b.rider))||root.kind!=='vehicle'||root.owner||root.where||root.capacityMl!==bicycleCapacity.capacityMl||root.maxLoadG!==bicycleCapacity.maxLoadG||root.lengthMm!==bicycleCapacity.lengthMm||root.tableVersion!==2||root.profile!=='bicycle'||root.opened!==true||typeof root.open!=='boolean'||(b.rider&&root.open)||root.unavailable||root.legacyCargo||root.cargoBlocked||!bicycleSurface(w,scene,b,b) )throw Error('Повреждён велосипед или его корзина')
 if(b.rider)leaveBicycle(w,b.rider,true);else parkBicycle(w)
}
