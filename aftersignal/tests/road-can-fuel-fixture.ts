import assert from 'node:assert/strict'
import {freshStock,stockActors,stockRegions,actualStartupFaults} from './road-stock-fixture.ts'
import {roadCanFuelReason} from '../inventory/road-can-fuel.ts'
import {roadBounds,type RoadVehicle} from '../worldgen/road-vehicle-state.ts'
import {grant,refresh,rollDrops} from '../inventory/actors.ts'
import {refillStation,reachablePumps} from '../inventory/fuel-station.ts'
import {stationStock,type FuelStation} from '../worldgen/fuel-sites.ts'
import {clear,type World} from '../sim.ts'
import {sceneOf,traversable,type Position} from '../worldgen/scene.ts'
import {rootOf,verify} from '../inventory/ledger.ts'
/** Test fixture only: actual legal pre-entry actor side contacts, true
 * finite source fill using the existing station authority before joining.
 * No fake petrol/item, new car, map edits or movement after native entry. */
export function canSide(w:World,id:string,v:RoadVehicle,side:number,full=false){const scene=sceneOf(w)!,p=w.players[id],b=roadBounds(v),c=Math.cos(v.yaw),n=Math.sin(v.yaw)
 for(const x of [-.35,-.65,-b.halfLength*.65,-b.halfLength+.35])for(const extra of [.56,.42,.71]){
  const y=side*(b.halfWidth+extra),q:Position={x:v.x+x*c-y*n,y:v.y+x*n+y*c,level:0};if(!clear(w,q))continue;Object.assign(p,q,{track:undefined});const reason=roadCanFuelReason(w,id,v);if(full?reason.includes('Бак сверх номинала'):!reason)return q
 }throw Error('No actual legal rear side fuel contact '+v.id+' '+side)
}
export function actualCanAtStation(w:World,id:string,station:FuelStation){const scene=sceneOf(w)!,s=w.store!,p=w.players[id],prior=stationStock(w,station,'petrol');let at:Position|undefined
 for(const r of [.65,.85,1.05,1.25])for(let i=0;i<16&&!at;i++){const point={x:station.x+r*Math.cos(i*Math.PI/8),y:station.y+r*Math.sin(i*Math.PI/8),level:0};if(!clear(w,point)||!traversable(scene,w,point,station,'hand'))continue;Object.assign(p,point,{track:undefined});if(reachablePumps(w,id).some(q=>q.id===station.id))at=point}
 assert.ok(at,'actual existing station actor contact');const can=grant(w,id,'garage_07');assert.equal(rootOf(s,can).owner,id,'same actual own physical can');assert.equal(refillStation(w,id,can,'petrol'),'');assert.equal(can.fluid?.type,'garage_08');assert.equal(can.fluid?.ml,5000);assert.equal(stationStock(w,station,'petrol'),prior-5000);refresh(w,id);rollDrops(w);return can
}
export function roadCanFixture(ids:readonly [string,string]){const {w,scene}=freshStock(stockRegions[0]),s=w.store!,[a,b]=ids,v=w.roadVehicles!.find(v=>v.id==='road/hatchback/2')!;assert.ok(v&&!v.fuelMl);assert.deepEqual(actualStartupFaults(w,v),['fuel','oil','starter']);stockActors(w,ids);const station=scene.map.fuelStations!.find(x=>x.kinds.petrol&&stationStock(w,x,'petrol')>=10000)!;assert.ok(station);const sourceBefore=stationStock(w,station,'petrol'),cans=[actualCanAtStation(w,a,station),actualCanAtStation(w,b,station)],sourceAfter=stationStock(w,station,'petrol'),points=[canSide(w,a,v,1),canSide(w,b,v,-1)];assert.equal(sourceAfter,sourceBefore-10000);assert.ok(verify(s));console.log('ROTLINE_REAL_ROAD_CAN_SETUP '+JSON.stringify({region:w.region,car:v.id,x:v.x,y:v.y,points,source:station.id,sourceBefore,sourceAfter,actualCans:cans.map(c=>({id:c.id,ml:c.fluid?.ml})),faults:actualStartupFaults(w,v)}));return {w,scene,v,a,b,cans,points,station,sourceBefore,sourceAfter}}
