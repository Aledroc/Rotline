import assert from 'node:assert/strict'
import {spawnHero,clear,type World} from '../sim.ts'
import {readyActor} from '../inventory/state.ts'
import {naturalFleet} from './road-density-fixture.ts'
import {roadDoorReach,roadDoorSweepReason} from '../inventory/road-door.ts'
import {roadDoor} from '../worldgen/road-door-geometry.ts'
import {roadBounds,type RoadVehicle} from '../worldgen/road-vehicle-state.ts'
export const doorAt=(v:RoadVehicle,x:number,y:number)=>({x:v.x+x*Math.cos(v.yaw)-y*Math.sin(v.yaw),y:v.y+x*Math.sin(v.yaw)+y*Math.cos(v.yaw),level:v.level,track:v.track})
export function doorApproach(w:World,id:string,v:RoadVehicle,slot:number){
 const d=roadDoor(v.kind,slot)!,W=roadBounds(v).halfWidth,p=w.players[id]
 for(const x of [0,.28,-.28,.52,-.52])for(const y of [.52,.75,.98,1.05]){
  const at=doorAt(v,d.doorX+x,d.side*(W+y));if(!clear(w,at))continue;Object.assign(p,at)
  const a=roadDoorReach(w,id);if(a?.vehicle===v&&a.door.slot===slot&&!roadDoorSweepReason(w,v,d,true,id))return at
 }
}
export function roadDoorFixture(ids:readonly [string,string]){
 const {world:w,scene}=naturalFleet();w.mobs=[]
 for(const [i,id] of ids.entries()){w.players[id]=spawnHero(w,i?'medic':'mechanic',i);readyActor(w,id)}
 const a=w.roadVehicles!.find(v=>v.kind==='sedan')!,b=w.roadVehicles!.find(v=>v.kind==='minibus')!,left=doorApproach(w,ids[0],a,0),firstSlot=left?0:1,first=left??doorApproach(w,ids[0],a,1),second=doorApproach(w,ids[1],b,2);assert.ok(first,'real naturally parked sedan actual front door swept clearance');assert.ok(second,'real naturally parked minibus shared right slider swept clearance');return {world:w,scene,a,b,first,firstSlot,second}
}
