import assert from 'node:assert/strict'
import {clear,spawnHero,visible,type World} from '../sim.ts'
import {readyActor} from '../inventory/state.ts'
import {roadDoorPoint} from '../worldgen/road-control.ts'
import {roadBounds,type RoadVehicle} from '../worldgen/road-vehicle-state.ts'
import {reachableRoadHeadlight} from '../inventory/road-headlight-service.ts'
import {roadDoorReach,roadDoorSweepReason} from '../inventory/road-door.ts'
import {roadDoor,roadDoorPanel,panelDistance2} from '../worldgen/road-door-geometry.ts'
import {roadHeadlightPoint,type RoadLampSide} from '../worldgen/road-headlights.ts'
import {traversable,type Scene} from '../worldgen/scene.ts'
import {naturalFleet} from './road-density-fixture.ts'
import {doorAt} from './road-door-fixture.ts'
export function lampPath(w:World,scene:Scene,id:string,v:RoadVehicle,side:RoadLampSide){const {halfLength:L,halfWidth:W}=roadBounds(v),p=w.players[id],driver=roadDoorPoint(v,0),corner=doorAt(v,L+.61,W+.61),sign=side==='left'?1:-1
 for(const x of [.52,.62,.75,.9])for(const y of [.65,.45,.85]){const pt=doorAt(v,L+x,sign*y*W),path=[driver,corner,pt];if(!path.every(q=>clear(w,q))||!path.slice(1).every((q,i)=>traversable(scene,w,path[i],q,'walk')))continue;Object.assign(p,pt);const a=reachableRoadHeadlight(w,id);if(a?.vehicle===v&&a.side===side)return path} }
export function roadHeadlightFixture(ids:readonly [string,string]){const {world:w,scene}=naturalFleet();w.mobs=[];w.t=15000;w.settlement.day={rain:0,tempC:20,windX:0,windY:0};for(const [i,id] of ids.entries()){w.players[id]=spawnHero(w,i?'medic':'mechanic',i);readyActor(w,id)}
 const choose=(id:string,kinds:string[],side:RoadLampSide)=>{for(const kind of kinds){const v=w.roadVehicles!.find(v=>v.kind===kind)!;const path=lampPath(w,scene,id,v,side);if(!path||!visible(w,roadHeadlightPoint(v,side),doorAt(v,8,0),false))continue;Object.assign(w.players[id],path[0],{track:undefined});const d=roadDoorReach(w,id),leaf=roadDoor(v.kind,0)!;if(d?.vehicle!==v||d.door.slot!==0||roadDoorSweepReason(w,v,leaf,true,id))continue
 const W=roadBounds(v).halfWidth,p=w.players[id],final=roadDoorPanel(v,leaf,1);let switchPoint:typeof path[number]|undefined
 for(const extra of [.62,.78,.96])for(const offset of [0,.24,-.24,.42,-.42]){const pt=doorAt(v,leaf.doorX+offset,W+extra);if(!clear(w,pt)||!traversable(scene,w,path[0],pt,'walk')||panelDistance2(pt,final)<.44**2)continue;Object.assign(p,pt);const reach=roadDoorReach(w,id);if(reach?.vehicle===v&&reach.door.slot===0&&!roadDoorSweepReason(w,v,leaf,true,id)){switchPoint=pt;break}}
 Object.assign(p,path[0]);if(!switchPoint)continue;return {id,v,side,path,switchPoint}}assert.fail('actual native road headlamp exterior and driver path '+side)}
 return {world:w,scene,first:choose(ids[0],['sedan','wagon','hatchback'],'left'),second:choose(ids[1],['boxtruck','flatbed','pickup'],'right')}
}
