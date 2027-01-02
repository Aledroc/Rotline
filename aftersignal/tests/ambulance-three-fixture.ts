import assert from 'node:assert/strict'
import {spawnHero,clear,visible,interaction,type World} from '../sim.ts'
import {readyActor} from '../inventory/state.ts'
import {move,touch,verify} from '../inventory/ledger.ts'
import {personal,refresh} from '../inventory/actors.ts'
import {naturalFleet,probeDirection,distance} from './road-density-fixture.ts'
import {doorAt} from './road-door-fixture.ts'
import {roadDoorCandidates,roadDoorPoint} from '../worldgen/road-control.ts'
import {roadDoor} from '../worldgen/road-door-geometry.ts'
import {roadDoorSweepReason} from '../inventory/road-door.ts'
import {roadLockReach} from '../inventory/road-lock.ts'
import {roadElectricalPart,roadStartupReason} from '../worldgen/road-electrical.ts'
import {roadBounds,hullOverlap,type RoadVehicle} from '../worldgen/road-vehicle-state.ts'
import {carObstruction,traversable,type Position} from '../worldgen/scene.ts'
import {vanPhysics} from '../worldgen/van-dynamics.ts'
import {realWeather} from './vehicle-grip-fixture.ts'
/** Prepare only the isolated prior save at an actual native ambulance road
 * pose, with two distinct physical approach points at its single right door.
 * All later seat changes and travel use the existing server/player actions. */
export function ambulanceThreeFixture(ids:readonly [string,string,string]){
 const {world:w,scene}=naturalFleet();w.mobs=[];delete w.settlement.day;w.t=realWeather(w,false)
 for(const [i,id] of ids.entries()){const p=w.players[id]=spawnHero(w,i?'medic':'mechanic',i);p.profile.look.topColor=[0,7,3][i];readyActor(w,id)}
 const v=w.roadVehicles!.find(a=>a.kind==='ambulance')!,s=w.store!;assert.ok(v);v.condition=100;v.fuelMl=12000;delete v.locked
 for(const name of ['battery','starter','belt','plugs','pump','airFilter'] as const){const p=roadElectricalPart(s,v,name)!;p.durability=100;if(name==='battery')p.charge=80;touch(s,p)}
 const key=s.items[s.roadLocks![v.id]],mounts=structuredClone(s.roadWindows![v.id].mounted);assert.equal(move(s,key,personal(s,ids[0],'pocket')).code,'');refresh(w,ids[0])
 const old={...v},bounds=roadBounds(v),steps=[0,1.5,-1.5,3,-3,4.5,-4.5,6,-6],directions=[old.yaw,old.yaw+Math.PI]
 let route:ReturnType<typeof probeDirection>,start:Position[]|undefined
 find:for(const d of steps)for(const yaw of directions){
  const q={...old,x:old.x+d*Math.cos(old.yaw),y:old.y+d*Math.sin(old.yaw),yaw:Math.atan2(Math.sin(yaw),Math.cos(yaw))}
  if(carObstruction(scene,q,{x:Math.cos(q.yaw),y:Math.sin(q.yaw)},bounds.halfLength,bounds.halfWidth)||hullOverlap(q,bounds,w.sites[1],vanPhysics)||(w.roadVehicles??[]).some(a=>a!==v&&hullOverlap(q,bounds,a,roadBounds(a))))continue
  Object.assign(v,q)
  for(const off of [-.60,.60,-.55,.55]){
   Object.assign(w.players[ids[0]],roadDoorPoint(v,0));Object.assign(w.players[ids[1]],doorAt(v,1.18,-(bounds.halfWidth+.52)));Object.assign(w.players[ids[2]],doorAt(v,1.18+off,-(bounds.halfWidth+1.06)))
   if(ids.some((id,i)=>!clear(w,w.players[id])||!visible(w,w.players[id],v,false)||!traversable(scene,w,w.players[id],v,'walk')||!roadDoorCandidates(v,w.players[id]).includes(i)))continue
   if(ids.some((id,i)=>ids.slice(i+1).some(other=>distance(w.players[id],w.players[other])<.72)))continue
   if(!roadLockReach(w,ids[0],v)?.handle||roadDoorSweepReason(w,v,roadDoor('ambulance',0)!,true,ids[0]))continue
   route=probeDirection(w,scene,v,v,true);if(!route)continue
   if(ids.some((id,i)=>!interaction(w,id)?.label.startsWith(i?'Сесть пассажиром':'Сесть за руль')))continue
   start=ids.map(id=>({...w.players[id],track:undefined}));break find
  }
 }
 assert.ok(start&&route,'actual native ground ambulance with shared right door, three clear nonoverlapping approaches and real drive')
 assert.ok(!roadStartupReason(w,v));assert.ok(verify(s));return {world:w,scene,v,ids,key,mounts,start,route}
}
/** Former two-seat ambulance had the exact same physical pane ledger. */
export function oldAmbulanceSave(w:World,v:RoadVehicle){
 const old=JSON.parse(JSON.stringify(w)) as World;delete old.roadVehicles!.find(x=>x.id===v.id)!.rearPassengers;return old
}
