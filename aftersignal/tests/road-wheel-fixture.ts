import assert from 'node:assert/strict'
import {clear,spawnHero,type World} from '../sim.ts'
import {readyActor} from '../inventory/state.ts'
import {roadDoorPoint} from '../worldgen/road-control.ts'
import {roadWheelPoint,roadWheelReach} from '../inventory/road-wheel-service.ts'
import {roadWheelSize} from '../worldgen/road-prototypes.ts'
import type {WheelSlot} from '../worldgen/van-wheels.ts'
import {traversable,type Position} from '../worldgen/scene.ts'
import {naturalFleet,probeDirection} from './road-density-fixture.ts'
/** Actual naturally parked M sedan and L vehicle in bundled OSM Vaduz.
 * Fixture only selects accessible actual axle/door paths, never moves a car. */
export function roadWheelFixture(ids:readonly [string,string]){
 const {world,scene}=naturalFleet();world.mobs=[]
 for(const [i,id] of ids.entries()){world.players[id]=spawnHero(world,i?'medic':'mechanic',i);readyActor(world,id)}
 function choose(id:string,size:'M'|'L',slot:WheelSlot){
  const candidates=world.roadVehicles!.filter(v=>roadWheelSize(v.kind)===size).sort((a,b)=>Number(b.kind==='sedan')-Number(a.kind==='sedan')||Number(b.kind==='boxtruck')-Number(a.kind==='boxtruck'))
  for(const v of candidates){const wheel=roadWheelPoint(v,slot),door=roadDoorPoint(v,0),input=probeDirection(world,scene,v,v,true)
   if(!input?.key||!clear(world,wheel)||!clear(world,door)||!traversable(scene,world,wheel,door,'walk'))continue
   Object.assign(world.players[id],wheel,{track:undefined});if(roadWheelReach(world,id,v)!==slot)continue
   return {id,v,slot,wheel,door,input}
  }
  throw Error('Actual OSM district missing reachable '+size+' '+slot+' tyre route')
 }
 return {world,scene,first:choose(ids[0],'M','fl'),second:choose(ids[1],'L','rl')}
}
