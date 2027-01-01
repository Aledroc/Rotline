import {damageWheelHardware} from './wheel-hardware.ts'
import type {World} from '../sim.ts'
import type {Thing} from '../inventory/model.ts'
import {touch} from '../inventory/ledger.ts'
import {wheelSlots,wheelAt,syncWheelCondition,weakestWheelCondition,vanWheelAxles,type WheelSlot} from './van-wheels.ts'
import {roadWheelPart,syncRoadWheelCondition} from './road-wheels.ts'
import {roadBounds,type RoadVehicle} from './road-vehicle-state.ts'
import {roadWheelAxles,roadWheelSize} from './road-prototypes.ts'
import {vanPhysics,normalizeYaw,type VanPose} from './van-dynamics.ts'
import {carObstruction,type Scene,type Position} from './scene.ts'
import {roadGroundSurface,isSoftRoad} from './vehicle-tread-surface.ts'
import {setTyrePressure,tyrePressure,tyreStressLimit} from './tyre-pressure-state.ts'
import {emit} from '../sound/events.ts'

function mounted(w:World,v:RoadVehicle|undefined,slot:WheelSlot){const s=w.store;if(!s)return;return v?roadWheelPart(s,v,slot):wheelAt(s,slot)}
function sync(w:World,v:RoadVehicle|undefined){const s=w.store;if(!s)return;if(v)syncRoadWheelCondition(s,v);else syncWheelCondition(s)}
export function tyreContact(p:Position&{yaw?:number},slot:WheelSlot,v?:RoadVehicle){
 const ax=v?roadWheelAxles(v.kind):vanWheelAxles,b=v?roadBounds(v):vanPhysics,side=slot.endsWith('l')?1:-1,x=ax[slot.startsWith('f')?1:0],y=side*(b.halfWidth-.115),yaw=normalizeYaw(p.yaw),c=Math.cos(yaw),s=Math.sin(yaw)
 return {x:p.x+x*c-y*s,y:p.y+x*s+y*c,level:p.level,track:p.track}
}
function puncture(w:World,p:Thing,contact:Position){const s=w.store;if(!s||p.durability<=0||p.tyrePunctured)return false
 p.tyrePunctured=true;delete p.tyreStress;setTyrePressure(p,Math.min(65,tyrePressure(p)));touch(s,p);emit(w,{...contact,t:w.t,type:'tyrePuncture',radius:8});return true
}
/** Only an already-blocked STATIC solid swept pose, actual local wheel
 * contacts. Bumper/terrain/other car impact cannot invent a puncture. */
export function impactTyreCorners(w:World,scene:Scene,pose:VanPose|undefined,v?:RoadVehicle){
 if(!pose||Math.abs(pose.speed)<4||pose.track)return
 const yaw=normalizeYaw(pose.yaw),dir={x:Math.cos(yaw),y:Math.sin(yaw)},size=v?roadWheelSize(v.kind):w.store?.van.tyre??'M',length=size==='L'?.39:size==='S'?.28:.34;let changed=false
 for(const slot of wheelSlots){const p=mounted(w,v,slot);if(!p)continue;const q=tyreContact(pose,slot,v);if(carObstruction(scene,q,dir,length,.15)==='solid'){damageWheelHardware(w,v,slot,pose.speed);if(puncture(w,p,q))changed=true}}if(changed)sync(w,v)
}
/** No arbitrary random rolls: a very worn (<=20%) actual tyre gathers stress
 * only on actual rough contact over actual travelled metres. Sample a local
 * tyre position after every half metre, only on vehicles with worn rubber. */
const travel=new WeakMap<object,number>()
export function stressWornTyres(w:World,scene:Scene,pose:Position&{yaw?:number},metres:number,v?:RoadVehicle){
 const s=w.store;if(!s)return
 const min=v?s.roadWheels?.[v.id]?.min:weakestWheelCondition(s)
 if(min===undefined||min>20||pose.track){travel.delete(pose);return}
 if(metres<=0||!Number.isFinite(metres))return
 const accumulated=(travel.get(pose)??0)+metres;if(accumulated<.5){travel.set(pose,accumulated);return}travel.delete(pose);let changed=false
 for(const slot of wheelSlots){const p=mounted(w,v,slot);if(!p||p.durability<=0||p.durability>20||p.tyrePunctured)continue
  const q=tyreContact(pose,slot,v),ground=roadGroundSurface(scene,q);if(ground!==undefined&&!isSoftRoad(ground))continue
  const n=(p.tyreStress??0)+accumulated;if(n>=tyreStressLimit){if(puncture(w,p,q))changed=true}else p.tyreStress=n
 }if(changed)sync(w,v)
}
/** Called from the existing once-second physical item climate pass. Works
 * while parked and for removed/dropped tyres; no additional ledger traversal,
 * no offline elapsed-time drain, no packets for a stable zero-pressure tyre. */
export function leakTyrePressure(w:World,p:Thing){
 const s=w.store;if(!s||!p.tyrePunctured||tyrePressure(p)<=0)return
 setTyrePressure(p,tyrePressure(p)-5);touch(s,p)
 if(p.parent==='van/installed'&&wheelSlots.some(k=>wheelAt(s,k)===p))sync(w,undefined)
 else if(p.parent.endsWith('/wheel-installed')){const id=p.parent.slice(0,-'/wheel-installed'.length),v=w.roadVehicles?.find(x=>x.id===id);if(v&&wheelSlots.some(k=>roadWheelPart(s,v,k)===p))sync(w,v)}
}
