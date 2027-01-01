import assert from 'node:assert/strict'
import {spawnHero,clear,type World} from '../sim.ts'
import {readyActor} from '../inventory/state.ts'
import {naturalFleet} from './road-density-fixture.ts'
import {roadDoorPoint} from '../worldgen/road-control.ts'
import {roadBounds,type RoadVehicle} from '../worldgen/road-vehicle-state.ts'
import {roadFrontGlassX} from '../worldgen/road-front-glass.ts'
import {reachableRoadFrontGlass} from '../inventory/road-front-glass-service.ts'
import {sceneOf,traversable} from '../worldgen/scene.ts'
import {doorAt} from './road-door-fixture.ts'
/** Actual side corner of front windshield, reached by real player movement
 * from a real driver entrance in packaged OSM. No fake cabin point. */
export function frontGlassApproach(w:World,id:string,v:RoadVehicle){
 const scene=sceneOf(w)!,p=w.players[id],x=roadFrontGlassX(v.kind),W=roadBounds(v).halfWidth,door=roadDoorPoint(v,0)
 for(const a of [.12,.24,0,-.12])for(const extra of [.52,.68,.85]){
  const q=doorAt(v,x+a,W+extra);if(!clear(w,q)||!traversable(scene,w,q,door,'walk'))continue
  Object.assign(p,q,{track:undefined});if(reachableRoadFrontGlass(w,id)?.vehicle===v)return q
 }
}
export function roadFrontGlassFixture(ids:readonly [string,string]){
 const {world:w,scene}=naturalFleet();w.mobs=[];w.settlement.day={rain:1,tempC:0,windX:1,windY:0}
 for(const [i,id] of ids.entries()){w.players[id]=spawnHero(w,i?'medic':'mechanic',i);readyActor(w,id)}
 const a=w.roadVehicles!.find(v=>v.kind==='sedan')!,b=w.roadVehicles!.find(v=>v.kind==='minibus')!,first=frontGlassApproach(w,ids[0],a),second=frontGlassApproach(w,ids[1],b);assert.ok(first&&second,'actual real front pane corner approaches');return {world:w,scene,a,b,first,second}
}
