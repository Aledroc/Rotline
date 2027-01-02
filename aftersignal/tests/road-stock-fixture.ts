import assert from 'node:assert/strict'
import {district,spawnHero,clear,visible,type World} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {defaultRules} from '../survival/model.ts'
import {readyActor} from '../inventory/state.ts'
import {roadDoorPoint} from '../worldgen/road-control.ts'
import {roadElectricalPoint,roadElectricalReach,roadCabService} from '../inventory/road-electrical-service.ts'
import {roadElectricalPart,roadStartupReason} from '../worldgen/road-electrical.ts'
import {roadStockDraw,roadStockBucket,roadStockFaults} from '../worldgen/road-stock.ts'
import {roadBounds,type RoadVehicle} from '../worldgen/road-vehicle-state.ts'
import {roadFrontGlassX} from '../worldgen/road-front-glass.ts'
import {reachableRoadFrontGlass} from '../inventory/road-front-glass-service.ts'
import {roadOilLow,roadOilFailure} from '../worldgen/road-oil.ts'
import type {Position} from '../worldgen/scene.ts'
import {verify,rootOf,move,children} from '../inventory/ledger.ts'
import {grant,refresh,personal,ground,rollDrops} from '../inventory/actors.ts'
import {talent} from '../characters/growth.ts'
import {probeDirection} from './road-density-fixture.ts'
export const stockRegions=['osm-47.141,9.521~map','osm-47.231,9.546~map'] as const
export function actualStartupFaults(w:World,v:RoadVehicle){const s=w.store!,o=s.roadOil![v.id];return [!v.fuelMl?'fuel':undefined,roadElectricalPart(s,v,'battery')!.charge<15?'charge':undefined,roadElectricalPart(s,v,'starter')!.durability<15?'starter':undefined,roadElectricalPart(s,v,'plugs')!.durability<15?'plugs':undefined,roadElectricalPart(s,v,'pump')!.durability<15?'pump':undefined,o.oil<roadOilLow(v.kind)?'oil':undefined].filter(Boolean).sort()}
export function freshStock(key:string){const scene=buildScene(key),w=district(key,scene,defaultRules(key));assert.equal(w.geo?.source,scene.map.header.source);assert.equal(scene.map.header.kind,'osm');assert.ok(!scene.map.header.testFixture&&w.roadVehicles?.length&&verify(w.store!));return {w,scene}}
export function stockActors(w:World,ids:readonly [string,string]){w.mobs=[];delete w.population;delete w.settlement.day;for(const [i,id] of ids.entries()){
 const p=w.players[id]=spawnHero(w,i?'mechanic':'medic',i);readyActor(w,id);const s=w.store!,hands=personal(s,id,'hands'),floor=ground(s,p);for(const item of children(s,hands))assert.equal(move(s,item,floor).code,'');refresh(w,id)
 }rollDrops(w)}
export function simpleStockFixture(ids:readonly [string,string]){
 const {w,scene}=freshStock(stockRegions[0]),s=w.store!,[driver,mechanic]=ids,car=w.roadVehicles!.find(v=>v.id==='road/ambulance/9')!;assert.ok(car&&car.id!==w.campaign.convoy?.vehicle&&!roadCabService(car));assert.equal(roadStockBucket(roadStockDraw(w.geo!.seed,car.id)),'simple');assert.deepEqual(roadStockFaults(w.geo!.seed,car.id,'simple'),['charge']);assert.deepEqual(actualStartupFaults(w,car),['charge']);assert.match(roadStartupReason(w,car),/АКБ/);assert.equal(roadOilFailure(w,car),undefined)
 stockActors(w,ids);const p=w.players[driver],q=w.players[mechanic],door=roadDoorPoint(car,0),service=roadElectricalPoint(car);Object.assign(p,door);Object.assign(q,service);assert.ok(clear(w,door)&&clear(w,service)&&visible(w,p,car,false)&&roadElectricalReach(w,mechanic,car),'actual simple generated car approachable at two distinct native contacts')
 const kit=grant(w,mechanic,'garage_12');assert.ok(rootOf(s,kit).owner===mechanic,'actual physical finite test-kit starting inventory');kit.charge=1;refresh(w,mechanic);rollDrops(w);const battery=roadElectricalPart(s,car,'battery')!,initial=talent(q,'mechanics',6)?36:24,input=probeDirection(w,scene,car,car,true);assert.ok(input,'actual original simple generated vehicle has native legal driving movement');assert.ok(verify(s))
 return {w,scene,car,driver,mechanic,kit,battery,initial,input}
}
export function donorStockFixture(w:World,id:string){const s=w.store!,p=w.players[id];for(const v of w.roadVehicles!){if(v===w.roadVehicles![0]||v.id===w.campaign.convoy?.vehicle||roadStockBucket(roadStockDraw(w.geo!.seed,v.id))!=='donor')continue
 const b=roadBounds(v),x=roadFrontGlassX(v.kind),c=Math.cos(v.yaw),n=Math.sin(v.yaw),poses:Position[]=[[b.halfLength+.42,0],[x,b.halfWidth+.42],[x,-b.halfWidth-.42],[b.halfLength+.5,b.halfWidth*.5]].map(([u,y])=>({x:v.x+u*c-y*n,y:v.y+u*n+y*c,level:0}));for(const q of poses){if(!clear(w,q))continue;Object.assign(p,q);if(reachableRoadFrontGlass(w,id)?.vehicle!==v)continue;const a=grant(w,id,'tools_02'),b=grant(w,id,'tools_04');assert.ok(rootOf(s,a).owner===id&&rootOf(s,b).owner===id);refresh(w,id);rollDrops(w);assert.equal(p.carry.hands,0);return v}
 }throw Error('No actual legal donor front-glass contact')}
export function burnedStockFixture(ids:readonly [string,string]){const {w,scene}=freshStock(stockRegions[1]),car=w.roadVehicles!.find(v=>v.burned);assert.ok(car,'actual natural Schellenberg ordinary burned car');stockActors(w,ids);const a=roadDoorPoint(car,0),b=roadDoorPoint(car,1);assert.ok(clear(w,a)&&clear(w,b));Object.assign(w.players[ids[0]],a);Object.assign(w.players[ids[1]],b);return {w,scene,car}}
