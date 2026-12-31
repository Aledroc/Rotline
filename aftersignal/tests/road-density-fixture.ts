import assert from 'node:assert/strict'
import {district,spawnHero,interaction,type World} from '../sim.ts'
import {readyActor} from '../inventory/state.ts'
import {roadDoorPoint,spawnRoadVehicles} from '../worldgen/road-control.ts'
import {hullOverlap,roadBounds,roadPrototype,type RoadVehicle,type RoadVehicleKind} from '../worldgen/road-vehicle-state.ts'
import {advanceVan,normalizeYaw,vanPhysics,type VanPose} from '../worldgen/van-dynamics.ts'
import {carObstruction,onMap,traversable,type Scene,type Position} from '../worldgen/scene.ts'
import {nextSurface} from '../worldgen/transport.ts'
import {buildScene} from '../worldgen/loader.ts'

export const distance=(a:Position,b:Position)=>Math.hypot(a.x-b.x,a.y-b.y)
export const actualKeys=[{key:'d',x:1,y:1},{key:'s',x:1,y:-1},{key:'a',x:-1,y:-1},{key:'w',x:-1,y:1}]
/** Find a safe actual input on the existing swept kernel/scene. This only
 * selects a starting route; all movement itself must be by real authority. */
export function probeDirection(w:World,scene:Scene,vehicle:Position&{yaw?:number,speed?:number},road?:RoadVehicle,keysOnly=false):{key:string,x:number,y:number}|undefined{
 const physics=road?roadPrototype(road.kind).physics:vanPhysics,cap=road?roadPrototype(road.kind).speed*Math.max(.28,road.condition/100):12,originalYaw=normalizeYaw(vehicle.yaw)
 const candidates=keysOnly?actualKeys:[{key:'',x:Math.cos(originalYaw),y:Math.sin(originalYaw)},{key:'',x:-Math.cos(originalYaw),y:-Math.sin(originalYaw)},...actualKeys]
 const valid=candidates.map(input=>{
  let pose:VanPose={...vehicle,yaw:originalYaw,speed:0},ok=true
  for(let i=0;i<24;i++){
   pose=advanceVan(pose,input,(from,to)=>{
    const track=nextSurface(scene,w,from,to,true,physics.halfWidth)
    if(track!==undefined||carObstruction(scene,to,{x:Math.cos(to.yaw),y:Math.sin(to.yaw)},physics.halfLength,physics.halfWidth)||
     (road?hullOverlap(to,roadBounds(road),w.sites[1],vanPhysics):false)||(w.roadVehicles??[]).some(v=>v!==road&&hullOverlap(to,physics,v,roadBounds(v)))){ok=false;return}
    return {level:0}
   },cap,20,1,undefined,physics)
   if(!ok)break
  }
  return {input,travel:distance(vehicle,pose),ok}
 }).filter(r=>r.ok&&r.travel>1.5).sort((a,b)=>b.travel-a.travel)
 return valid[0]?.input
}
/** Test/diagnostic ONLY: actual 11 ground-road vehicles plus original van.
 * No fake rectangles, direct driver assignments, or production density
 * override. The same normal placement algorithm must genuinely fit them. */
export function prepareFleet(w:World,scene:Scene,ids:readonly string[],kinds:readonly RoadVehicleKind[]=['sedan']){
 spawnRoadVehicles(w,scene,11,kinds);assert.equal(w.roadVehicles?.length,11,'11 real road poses required for representative 12-car scene')
 const van=w.sites[1],s=w.store!;w.fixed=true;s.van.fuel=8000;s.items[s.equipment.auto_01].charge=80
 // Validate original van's existing authored spawn first. If necessary use
 // a nearby actually checked parking point; never overlap the new fleet.
 const start={x:van.x,y:van.y};let originalInput:ReturnType<typeof probeDirection>=undefined,door:Position|undefined
 for(const [dx,dy] of [[0,0],[4,0],[-4,0],[0,4],[0,-4],[8,0],[-8,0],[0,8],[0,-8]]){
  if(door)break
  for(const yaw of [normalizeYaw(van.yaw),0,Math.PI/2,Math.PI/4]){
   const q={x:start.x+dx,y:start.y+dy,level:0,yaw,speed:0,track:undefined},p={x:q.x+.65*Math.cos(yaw)-1.56*Math.sin(yaw),y:q.y+.65*Math.sin(yaw)+1.56*Math.cos(yaw),level:0}
   if(carObstruction(scene,q,{x:Math.cos(yaw),y:Math.sin(yaw)})||!onMap(scene,p,.41)||!traversable(scene,w,q,p,'walk')||w.roadVehicles!.some(v=>distance(v,q)<6||hullOverlap(v,roadBounds(v),q,vanPhysics)))continue
   Object.assign(van,q);const input=probeDirection(w,scene,van)
   if(!input)continue
   originalInput=input;door=p;break
  }
 }
 assert.ok(door&&originalInput,'real original van has a clear driving direction')
 const seats=[{id:ids[0],vehicle:'van',point:door,input:originalInput,initial:{x:van.x,y:van.y},fuel:s.van.fuel}]
 for(const [i,v] of w.roadVehicles!.entries()){
  const input=probeDirection(w,scene,v,v);assert.ok(input,'parked model has a real route '+v.id)
  seats.push({id:ids[i+1],vehicle:v.id,point:roadDoorPoint(v,0),input,initial:{x:v.x,y:v.y},fuel:v.fuelMl})
 }
 for(const slot of seats){if(!slot.id)continue;const p=w.players[slot.id];assert.ok(p);Object.assign(p,slot.point,{track:undefined});assert.match(interaction(w,slot.id)!.label,/Сесть за руль/)}
 return seats
}
export function naturalFleet(){const scene=buildScene('osm-47.141,9.521~map'),world=district(scene.map.header.id,scene);assert.ok(world.roadVehicles&&world.roadVehicles.length>=3);return {scene,world}}
