import assert from 'node:assert/strict'
import {spawnHero,clear,visible} from '../sim.ts'
import {readyActor} from '../inventory/state.ts'
import {naturalFleet} from './road-density-fixture.ts'
import {roadDoorPoint} from '../worldgen/road-control.ts'
import {roadWindowPoint,type RoadWindowSlot} from '../worldgen/road-windows.ts'
import {reachableRoadWindow} from '../inventory/road-window-service.ts'
import {traversable} from '../worldgen/scene.ts'
import {roadPrototype} from '../worldgen/road-vehicle-state.ts'
/** Actual naturally parked OSM sedan and full multirow minibus; select real
 * physical pane and door positions, not synthetic box or runtime teleport. */
export function roadWindowFixture(ids:readonly [string,string]){
 const {world,scene}=naturalFleet();world.mobs=[];world.settlement.day={rain:1,tempC:0,windX:1,windY:0}
 for(const [i,id] of ids.entries()){world.players[id]=spawnHero(world,i?'medic':'mechanic',i);readyActor(world,id)}
 function choose(id:string,kind:'sedan'|'minibus',slot:RoadWindowSlot,seat:number){
  const v=world.roadVehicles!.find(a=>a.kind===kind)!;assert.ok(v,'actual natural '+kind);const pane=roadWindowPoint(v,slot,.52),door=roadDoorPoint(v,seat);assert.ok(clear(world,pane)&&clear(world,door)&&visible(world,pane,roadWindowPoint(v,slot),false));assert.ok(traversable(scene,world,pane,door,'walk'),'actual same-side pane-door path')
  Object.assign(world.players[id],pane,{track:undefined});const got=reachableRoadWindow(world,id,false);assert.equal(got?.vehicle,v);assert.equal(got?.slot,slot);assert.ok(seat<roadPrototype(kind).seats.length);return {v,pane,door,slot,seat}
 }
 return {world,scene,first:choose(ids[0],'sedan','0-left',0),second:choose(ids[1],'minibus','2-right',2)}
}
