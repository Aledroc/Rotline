import assert from 'node:assert/strict'
import {clear,spawnHero,visible,type World} from '../sim.ts'
import {readyActor} from '../inventory/state.ts'
import {roadDoorPoint} from '../worldgen/road-control.ts'
import {roadBounds,type RoadVehicle} from '../worldgen/road-vehicle-state.ts'
import {roadCabService,roadElectricalPoint,roadElectricalReach} from '../inventory/road-electrical-service.ts'
import {traversable,type Position,type Scene} from '../worldgen/scene.ts'
import {naturalFleet,probeDirection} from './road-density-fixture.ts'
export function roadElectricalFixture(ids:readonly [string,string]){
 const {scene,world}=naturalFleet();world.mobs=[]
 for(const [i,id] of ids.entries()){world.players[id]=spawnHero(world,i?'medic':'mechanic',i);readyActor(world,id)}
 function path(v:RoadVehicle):Position[]{
  const b=roadBounds(v),at=(x:number,y:number):Position=>({x:v.x+x*Math.cos(v.yaw)-y*Math.sin(v.yaw),y:v.y+x*Math.sin(v.yaw)+y*Math.cos(v.yaw),level:v.level,track:v.track})
  const nose=roadElectricalPoint(v),door=roadDoorPoint(v,0)
  return roadCabService(v)?[door]:[nose,at(b.halfLength+.56,b.halfWidth+.60),door]
 }
 function choose(id:string,cab:boolean){
  for(const v of world.roadVehicles!)if(roadCabService(v)===cab){
   const service=roadElectricalPoint(v),way=path(v),input=probeDirection(world,scene,v,v,true);if(!input?.key)continue
   if(!way.every(q=>clear(world,q))||!way.slice(1).every((q,i)=>traversable(scene,world,way[i],q,'walk'))||!visible(world,service,v,false))continue
   Object.assign(world.players[id],service,{track:undefined});if(!roadElectricalReach(world,id,v))continue
   return {id,v,service,path:way,input}
  }
  throw Error('Actual OSM district missing reachable '+(cab?'cab-side':'nose')+' service route')
 }
 return {world,scene,first:choose(ids[0],false),second:choose(ids[1],true)}
}
