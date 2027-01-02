import assert from 'node:assert/strict'
import {spawnHero,clear,visible,interaction,type World} from '../sim.ts'
import {readyActor} from '../inventory/state.ts'
import {move,touch,verify} from '../inventory/ledger.ts'
import {personal,refresh} from '../inventory/actors.ts'
import {naturalFleet,probeDirection,distance} from './road-density-fixture.ts'
import {doorApproach} from './road-door-fixture.ts'
import {roadDoorCandidates,roadDoorPoint} from '../worldgen/road-control.ts'
import {roadDoor} from '../worldgen/road-door-geometry.ts'
import {roadDoorSweepReason} from '../inventory/road-door.ts'
import {roadLockReach} from '../inventory/road-lock.ts'
import {roadElectricalPart,roadStartupReason} from '../worldgen/road-electrical.ts'
import {roadBounds,hullOverlap,type RoadVehicle} from '../worldgen/road-vehicle-state.ts'
import {roadWindowKey,roadWindowSlots} from '../worldgen/road-windows.ts'
import {carObstruction,traversable,type Position} from '../worldgen/scene.ts'
import {vanPhysics} from '../worldgen/van-dynamics.ts'
import {realWeather} from './vehicle-grip-fixture.ts'
/** Only the isolated starting save is prepared: choose an actual existing
 * parked body with four legal approaches/real swept door paths and a native
 * driving input. No running-game movement, occupancy or revisions assigned. */
export function sedanFourFixture(ids:readonly [string,string,string,string]){
 const {world:w,scene}=naturalFleet();w.mobs=[];delete w.settlement.day;w.t=realWeather(w,false)
 for(const [i,id] of ids.entries()){const p=w.players[id]=spawnHero(w,i?'medic':'mechanic',i);p.profile.look.topColor=[0,3,7,8][i];readyActor(w,id)}
 const v=w.roadVehicles!.find(a=>a.kind==='sedan')!,s=w.store!;assert.ok(v);v.condition=100;v.fuelMl=12000;delete v.locked
 for(const name of ['battery','starter','belt','plugs','pump','airFilter'] as const){const p=roadElectricalPart(s,v,name)!;p.durability=100;if(name==='battery')p.charge=80;touch(s,p)}
 const key=s.items[s.roadLocks![v.id]],mounts=structuredClone(s.roadWindows![v.id].mounted);assert.equal(move(s,key,personal(s,ids[0],'pocket')).code,'');refresh(w,ids[0])
 const old={...v},bounds=roadBounds(v),steps=[0,1.5,-1.5,3,-3,4.5,-4.5,6,-6],directions=[old.yaw,old.yaw+Math.PI]
 let route:ReturnType<typeof probeDirection>,start:Position[]|undefined
 find:for(const d of steps)for(const yaw of directions){
  const q={...old,x:old.x+d*Math.cos(old.yaw),y:old.y+d*Math.sin(old.yaw),yaw:Math.atan2(Math.sin(yaw),Math.cos(yaw))}
  if(carObstruction(scene,q,{x:Math.cos(q.yaw),y:Math.sin(q.yaw)},bounds.halfLength,bounds.halfWidth)||hullOverlap(q,bounds,w.sites[1],vanPhysics)||(w.roadVehicles??[]).some(a=>a!==v&&hullOverlap(q,bounds,a,roadBounds(a))))continue
  Object.assign(v,q)
  for(const [i,id] of ids.entries())Object.assign(w.players[id],roadDoorPoint(v,i))
  if(ids.some((id,i)=>!clear(w,w.players[id])||!visible(w,w.players[id],v,false)||!traversable(scene,w,w.players[id],v,'walk')||!roadDoorCandidates(v,w.players[id]).includes(i)))continue
  const rearL=doorApproach(w,ids[2],v,2),rearR=doorApproach(w,ids[3],v,3);if(!rearL||!rearR)continue
  if(ids.some((id,i)=>ids.slice(i+1).some(other=>distance(w.players[id],w.players[other])<.76)))continue
  if(!roadLockReach(w,ids[0],v)?.handle||[2,3].some(i=>!!roadDoorSweepReason(w,v,roadDoor('sedan',i)!,true,ids[i])))continue
  route=probeDirection(w,scene,v,v,true);if(!route)continue
  if(ids.some((id,i)=>!roadDoorCandidates(v,w.players[id]).includes(i)||!interaction(w,id)?.label.startsWith(i?'Сесть пассажиром':'Сесть за руль')))continue
  start=ids.map(id=>({...w.players[id],track:undefined}));break find
 }
 assert.ok(start&&route,'actual native ground sedan with four free approaches, rear door sweeps, real drive and exact hint')
 assert.ok(!roadStartupReason(w,v));assert.ok(verify(s));return {world:w,scene,v,ids,key,mounts,start,route}
}
/** Produce the exact former two-seat/two-mounted-glass schema from a
 * detached isolated starting save. No new parts or items granted. */
export function oldSedanSave(w:World,v:RoadVehicle){
 const old=JSON.parse(JSON.stringify(w)) as World,car=old.roadVehicles!.find(x=>x.id===v.id)!,s=old.store!,r=s.roadWindows![v.id],root=s.roots[roadWindowKey(v.id)];delete car.rearPassengers
 for(const slot of roadWindowSlots('sedan').slice(2)){const id=r.mounted[slot];delete s.items[id];delete r.mounted[slot];delete r.open[slot];delete r.generation[slot];root.contents=root.contents.filter(x=>x!==id)}
 return old
}
