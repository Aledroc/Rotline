import assert from 'node:assert/strict'
import {brakeFixture} from './van-brake-fixture.ts'
import {roadDoorPoint} from '../worldgen/road-control.ts'
import {hullOverlap,sedanBounds,type RoadVehicle} from '../worldgen/road-vehicle-state.ts'
import {carObstruction,traversable,type Scene} from '../worldgen/scene.ts'
import {vanPhysics} from '../worldgen/van-dynamics.ts'
import type {World} from '../sim.ts'
/** Prepare two actual saved vehicles on verified clear training geometry.
 * The new-world road generation is tested separately; this fixture lets
 * both independent drivers move beside one another with native D input. */
export function parallelRoadFixture(w:World,scene:Scene,driver:string,roadDriver:string){
 assert.ok(w.roadVehicles?.length,'new geographic district has real parked sedan')
 const road=w.roadVehicles[0];w.roadVehicles=[road]
 const van=w.sites[1],path=brakeFixture(w,scene,driver)
 for(const side of [8,-8,11,-11,15,-15]){
  const start=path.at(0,side),candidate={...road,...start,yaw:path.yaw,speed:0,track:undefined}
  let clear=true
  for(let d=0;d<=23;d+=.5){
   const q={...candidate,...path.at(d,side)}
   if(carObstruction(scene,q,path.dir,sedanBounds.halfLength,sedanBounds.halfWidth)||hullOverlap(q,sedanBounds,{...van,...path.at(d)},vanPhysics)){clear=false;break}
  }
  if(!clear||!([0,1] as const).every(seat=>traversable(scene,w,candidate,roadDoorPoint(candidate,seat),'walk')))continue
  Object.assign(road,candidate);Object.assign(w.players[roadDriver],roadDoorPoint(road,0));return {road,van,path,roadStart:{x:road.x,y:road.y},vanStart:{x:van.x,y:van.y}}
 }
 assert.fail('No two parallel actual clear routes in training geometry')
}

import {quickWheelFixture} from './quick-wheel-fixture.ts'
import {nearRoadHull,roadHullContains} from '../worldgen/road-vehicle-state.ts'
import {roadPumpReason} from '../inventory/fuel-station.ts'
export function roadFuelFixture(ids:string[]){
 const f=quickWheelFixture(ids),{world:w,scene,station,owner}=f,v=w.roadVehicles?.[0]
 assert.ok(v,'mapped Vaduz road spawn');w.roadVehicles=[v]
 Object.assign(w.sites[1],scene.map.places[1],{yaw:0,speed:0,track:undefined})
 Object.assign(v,station.park,{level:0,speed:0,track:undefined})
 assert.equal(carObstruction(scene,v,{x:Math.cos(v.yaw),y:Math.sin(v.yaw)},sedanBounds.halfLength,sedanBounds.halfWidth),undefined)
 for(const r of [.65,.85,1.05,1.25,1.4])for(let i=0;i<32;i++){
  const q={x:station.x+Math.cos(i*Math.PI/16)*r,y:station.y+Math.sin(i*Math.PI/16)*r,level:0}
  if(roadHullContains(v,q)||!nearRoadHull(v,q,1.1)||!traversable(scene,w,q,q,'walk')||!traversable(scene,w,q,station,'hand'))continue
  Object.assign(w.players[owner],q)
  if(!roadPumpReason(w,owner,station,v))return {...f,road:v}
 }
 assert.fail('No actual sedan side and fuel pump approach in mapped Vaduz')
}
