import assert from 'node:assert/strict'
import type {World} from '../sim.ts'
import {ground} from '../inventory/actors.ts'
import {move,issue} from '../inventory/ledger.ts'
/** Test fixture only: move the actual finite seeded cargo to ground, then
 * load genuine catalogue metal through the same physical capacity checks. */
export function loadCargo(w:World,key:string,id:string,target=.76){
 const s=w.store!,r=s.roots[key],floor=ground(s,w.players[id]);for(const k of r.contents.slice())assert.equal(move(s,s.items[k],floor).code,'')
 let left=Math.floor(r.maxLoadG*target/320),sample:string|undefined
 while(left>0){const n=Math.min(left,100),p=issue(s,floor,'salvage_11',n);assert.equal(move(s,p,r).code,'');sample=p.id;left-=n}
 return {root:r,sample:sample!,floor}
}

import {clear,interaction} from '../sim.ts'
import {carObstruction,onMap,traversable,type Scene} from '../worldgen/scene.ts'
import {advanceVan,vanPhysics,type VanPose} from '../worldgen/van-dynamics.ts'
import {nextSurface} from '../worldgen/transport.ts'
import {hullOverlap,roadBounds,roadPrototype,type RoadVehicle} from '../worldgen/road-vehicle-state.ts'
import {roadDoorPoint} from '../worldgen/road-control.ts'
import {roadPayload,roughVehicleSurface,suspensionHandling} from '../worldgen/vehicle-suspension.ts'
import {actualKeys,distance} from './road-density-fixture.ts'
import {tyreContact} from '../worldgen/tyre-pressure.ts'
import type {WheelSlot} from '../worldgen/van-wheels.ts'
/** Actual bundled OSM open rough ground; preflight only selects a legal
 * isolated parked test save. Both actual drives remain authoritative. */
export function roughShockRoute(w:World,scene:Scene,id:string,v:RoadVehicle,requireWheel?:WheelSlot){
 const home={...v},p=w.players[id],b=roadBounds(v),model=roadPrototype(v.kind),load=roadPayload(w,v),nearby=[home,scene.map.spawn[0],...scene.map.places.slice(0,8).map(x=>x.outside??x)]
 const roughHere=(p:VanPose)=>roughVehicleSurface(scene,p)&&(!requireWheel||roughVehicleSurface(scene,tyreContact(p,requireWheel,v)))
 const guard=(from:VanPose,to:VanPose)=>{
  if(nextSurface(scene,w,from,to,true,b.halfWidth)!==undefined||carObstruction(scene,to,{x:Math.cos(to.yaw),y:Math.sin(to.yaw)},b.halfLength,b.halfWidth)||hullOverlap(to,b,w.sites[1],vanPhysics)||(w.roadVehicles??[]).some(other=>other!==v&&hullOverlap(to,b,other,roadBounds(other))))return
  return {level:0}
 }
 for(const a of nearby)for(const d of [5,10,16,24,32,45])for(let n=0;n<8;n++)for(const key of actualKeys){
  const start={...home,x:a.x+d*Math.cos(n*Math.PI/4),y:a.y+d*Math.sin(n*Math.PI/4),yaw:Math.atan2(key.y,key.x),speed:0,level:0,track:undefined},door=roadDoorPoint(start,0)
  if(!onMap(scene,start,b.halfLength+b.halfWidth)||!roughHere(start)||!guard(start,start)||!clear(w,door)||!traversable(scene,w,start,door,'walk'))continue
  const runs=[10,100].map(health=>{let pose:VanPose=start,ok=true,total=0;for(let i=0;i<42;i++){const old=pose;pose=advanceVan(pose,key,(from,to)=>{if(!roughHere(to)){ok=false;return}const result=guard(from,to);if(!result)ok=false;return result},model.speed,20,1,undefined,model.physics,suspensionHandling(load,health,true));if(!ok)break;total+=distance(old,pose)}return {ok,total}})
  if(runs.some(r=>!r.ok||r.total<4.4))continue
  Object.assign(v,start);Object.assign(p,door);if(!interaction(w,id)?.label.startsWith('Сесть за руль')){Object.assign(v,home);continue}return {start,door,key,ticks:42}
 }
 assert.fail('No actual OSM physically clear repeated rough suspension route')
}
