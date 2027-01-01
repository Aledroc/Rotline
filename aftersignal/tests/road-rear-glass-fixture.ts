import assert from 'node:assert/strict'
import {spawnHero,clear,type World} from '../sim.ts'
import {readyActor} from '../inventory/state.ts'
import {naturalFleet} from './road-density-fixture.ts'
import {roadBounds,type RoadVehicle} from '../worldgen/road-vehicle-state.ts'
import {reachableRoadRearGlass} from '../inventory/road-rear-glass-service.ts'
import {type RoadRearGlassSlot} from '../worldgen/road-rear-glass.ts'
import {doorAt} from './road-door-fixture.ts'
export function rearGlassApproach(w:World,id:string,v:RoadVehicle,slot:RoadRearGlassSlot){const p=w.players[id],{halfLength:L,halfWidth:W}=roadBounds(v);for(const y of slot==='center'?[0,W*.45,-W*.45]:[W*.55,W*.35,W*.78].map(k=>slot==='left'?k:-k))for(const x of [.52,.62,.75,.9]){const pt=doorAt(v,-L-x,y);if(!clear(w,pt))continue;Object.assign(p,pt,{track:undefined});const got=reachableRoadRearGlass(w,id);if(got?.vehicle===v&&got.slot===slot)return pt}}
export function roadRearGlassFixture(ids:readonly [string,string],kind:'minibus'|'hatchback'='minibus'){const {world:w,scene}=naturalFleet();w.mobs=[];w.settlement.day={rain:1,tempC:0,windX:1,windY:0};for(const [i,id] of ids.entries()){w.players[id]=spawnHero(w,i?'medic':'mechanic',i);readyActor(w,id)}const a=w.roadVehicles!.find(v=>v.kind===kind)!,b=w.roadVehicles!.find(v=>v.kind==='ambulance')!,first=rearGlassApproach(w,ids[0],a,'center'),second=rearGlassApproach(w,ids[1],b,'left');assert.ok(first&&second,'real naturally parked rear pane access');return {world:w,scene,a,b,first,second}}
