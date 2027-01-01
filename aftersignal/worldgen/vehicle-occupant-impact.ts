import type {World} from '../sim.ts'
import type {Position,Scene} from './scene.ts'
import type {VanPose} from './van-dynamics.ts'
import {vanPhysics} from './van-dynamics.ts'
import {roadBounds,hullOverlap,localVehiclePoint,roadSeats,type RoadVehicle} from './road-vehicle-state.ts'
import {roadDoor,roadDoorBlocksHull,roadDoorPanel} from './road-door-geometry.ts'
import {orientedBox,edges,inShape,segmentDistance2,axis,leftNormal,distance2,type Edge} from './shape.ts'
import {around,type XY} from './spatial.ts'
import {belted,beltDamageFactor} from './vehicle-belts.ts'
import {wound} from '../survival/trauma.ts'
import {notify} from '../inventory/actors.ts'
type Extent={halfLength:number,halfWidth:number}
const radius=(b:Extent)=>Math.hypot(b.halfLength,b.halfWidth)+.30
const direction=(p:{yaw?:number})=>({x:Math.cos(p.yaw??0),y:Math.sin(p.yaw??0)})
function actualVelocity(from:VanPose,to:VanPose){const x=to.x-from.x,y=to.y-from.y,len=Math.hypot(x,y),speed=Math.abs(to.speed);return len>1e-8?{x:x/len*speed,y:y/len*speed}:{x:Math.cos(to.yaw)*to.speed,y:Math.sin(to.yaw)*to.speed}}
export function normalLossOnSegment(v:XY,a:XY,b:XY){if(Math.hypot(a.x-b.x,a.y-b.y)<1e-8)return 0;const n=leftNormal(axis(a,b));return Math.abs(v.x*n.x+v.y*n.y)}
function hitsOutline(a:XY,b:XY,hull:ReturnType<typeof orientedBox>,outline:Edge[]){return inShape(a,hull)||inShape(b,hull)||outline.some(e=>segmentDistance2(e.a,e.b,a,b)<.09*.09+1e-9)}
/** Only invoked after the original swept guard confirmed a real solid
 * collision at this exact pose. Query the same actual wall/facade/pump
 * geometry; no arbitrary full-speed fallback and no geometry work on a
 * free-motion tick. A tangential edge contact is not a frontal impact. */
export function solidOccupantLoss(scene:Scene,from:VanPose,to:VanPose,bounds:Extent){
 if(Math.abs(to.speed)<=6)return 0
 const v=actualVelocity(from,to),hull=orientedBox(to,direction(to),bounds.halfLength,bounds.halfWidth),outline=edges(hull),area=around(to,radius(bounds));let loss=0
 const contact=(a:XY,b:XY)=>{if(hitsOutline(a,b,hull,outline))loss=Math.max(loss,normalLossOnSegment(v,a,b))}
 for(const wall of scene.walls.query(area))if(wall.level===0)contact(wall.a,wall.b)
 // The building footprint can block a car even if an old facade has a
 // missing segment. Use the actual boundary rather than invent a normal.
 for(const plan of scene.index.query(area))if(plan.level===0)for(const e of edges(plan.shape))contact(e.a,e.b)
 for(const pump of scene.fuel.query(area))if(inShape(pump,hull)||outline.some(e=>distance2(pump,e.a,e.b)<.27*.27)){
  const q=localVehiclePoint(to,pump),f=direction(to),side=leftNormal(f),dx=bounds.halfLength-Math.abs(q.x),dy=bounds.halfWidth-Math.abs(q.y),n=dx<=dy?f:side
  loss=Math.max(loss,Math.abs(v.x*n.x+v.y*n.y))
 }
 return Math.min(Math.abs(to.speed),loss)
}
/** Contact axis from the existing OBB separating-axis geometry; the axis
 * with the smallest penetration is the local collision normal. The actual
 * guard stops the moving body; no fabricated impulse/passenger trauma in
 * a parked counterpart whose velocity did not change in this model. */
export function hullOccupantLoss(from:VanPose,to:VanPose,a:Extent,b:Position&{yaw?:number},bounds:Extent){
 if(Math.abs(to.speed)<=6||!hullOverlap(to,a,b,bounds))return 0
 const af=direction(to),as=leftNormal(af),bf=direction(b),bs=leftNormal(bf),v=actualVelocity(from,to),x=b.x-to.x,y=b.y-to.y
 let best=Infinity,loss=0
 for(const n of [af,as,bf,bs]){const project=(q:XY)=>Math.abs(q.x*n.x+q.y*n.y),p=a.halfLength*project(af)+a.halfWidth*project(as)+bounds.halfLength*project(bf)+bounds.halfWidth*project(bs)+.09-Math.abs(x*n.x+y*n.y)
  if(p<best-1e-8){best=p;loss=Math.abs(v.x*n.x+v.y*n.y)}else if(Math.abs(p-best)<1e-8)loss=Math.max(loss,Math.abs(v.x*n.x+v.y*n.y))
 }
 return Math.min(Math.abs(to.speed),loss)
}
export function vehicleOccupantLoss(w:World,id:string,from:VanPose,to:VanPose,bounds:Extent,exclude?:string){
 if(Math.abs(to.speed)<=6)return 0
 let loss=0
 if(id!=='van'&&exclude!=='van')loss=hullOccupantLoss(from,to,bounds,w.sites[1],vanPhysics)
 for(const b of w.roadVehicles??[]){if(b.id===id||b.id===exclude)continue
  if(hullOverlap(to,bounds,b,roadBounds(b)))loss=Math.max(loss,hullOccupantLoss(from,to,bounds,b,roadBounds(b)))
  else if(b.openDoors?.length&&roadDoorBlocksHull(b,to,bounds)){
   const vel=actualVelocity(from,to),hull=orientedBox(to,direction(to),bounds.halfLength,bounds.halfWidth),outline=edges(hull)
   for(const slot of b.openDoors){const door=roadDoor(b.kind,slot);if(!door)continue;const p=roadDoorPanel(b,door);if(hitsOutline(p.a,p.b,hull,outline))loss=Math.max(loss,normalLossOnSegment(vel,p.a,p.b))}
  }
 }
 return Math.min(Math.abs(to.speed),loss)
}
/** GDD normal delta-v >6 m/s, genuine local bruises. The restraint's .4
 * multiplier is applied to every actual affected body zone, independent of
 * gear armour (deceleration is not an ordinary projectile strike). */
export function passengerImpactTrauma(loss:number,secured:boolean){
 if(!Number.isFinite(loss)||loss<=6)return {torso:0,head:0}
 const scale=secured?beltDamageFactor:1
 return {torso:Math.min(42,(loss-6)*4)*scale,head:Math.min(16,Math.max(0,loss-11)*2)*scale}
}
export function impactOccupants(w:World,v:RoadVehicle|undefined,loss:number){
 if(loss<=6||!Number.isFinite(loss))return
 const ids=v?roadSeats(v):[w.driver,w.vanPassengers?.[0]??'',w.vanPassengers?.[1]??'']
 for(const id of ids){const p=w.players[id];if(!id||!p?.online||p.hp<=0||p.vital.deceased)continue;const secured=belted(w,id),trauma=passengerImpactTrauma(loss,secured),before=p.hp
  // Bruise is the existing survival injury, with real zone episode/pain/
  // function, recovery and health, never invented virus exposure/bleeding.
  wound(w,id,1,trauma.torso,'bruise',1);if(trauma.head&&p.hp>0)wound(w,id,0,trauma.head,'bruise',1)
  notify(w,id,'Столкновение · травма '+Math.round((before-p.hp)*10)/10+' · '+(secured?'ремень снизил урон на 60%':'ремень не пристёгнут'),7)
 }
}
