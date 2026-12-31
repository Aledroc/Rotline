import {test} from 'node:test'
import assert from 'node:assert/strict'
import {buildScene} from '../worldgen/loader.ts'
import {fuelKinds,stationStock,makeFuelStations} from '../worldgen/fuel-sites.ts'
import {carFits,traversable,change} from '../worldgen/scene.ts'
import {inShape,orientedBox} from '../worldgen/shape.ts'
import {district,spawnHero} from '../sim.ts'
import {readyActor} from '../inventory/state.ts'
import {grant,updateCarry} from '../inventory/actors.ts'
import {verify,fluid,touch} from '../inventory/ledger.ts'
import {refillStation,refuelParkedVan,vanPumpReason} from '../inventory/fuel-station.ts'

test('only actual OSM amenities, mapped grades; one station stock depleted by physical own canister/parked van',()=>{
 assert.deepEqual(fuelKinds({'fuel:diesel':'yes'}),{diesel:true,petrol:false,known:true})
 assert.deepEqual(fuelKinds({'fuel:octane_95':'yes','fuel:diesel':'no'}),{diesel:false,petrol:true,known:true})
 assert.equal(fuelKinds({'fuel:lpg':'yes'}).petrol,false)
 const scene=buildScene('osm-47.141,9.521~map'),sites=scene.map.fuelStations!
 assert.equal(sites.length,3)
 for(const s of sites){assert.ok(s.source.startsWith('osm/')&&s.modeled&&distanceFrom(s,s.anchor)<24);assert.ok(carFits(scene,s.park,{x:Math.cos(s.park.yaw),y:Math.sin(s.park.yaw)}));assert.ok(!carFits(scene,s,{x:1,y:0}))}
 const source=sites[0],w=district(scene.map.header.id,scene);w.mobs=[];w.players.a=spawnHero(w,'mechanic');w.players.b=spawnHero(w,'medic')
 readyActor(w,'a');readyActor(w,'b');const can=grant(w,'a','garage_07')!,other=grant(w,'b','garage_07')!
 Object.assign(w.sites[1],source.park,{speed:0});const point=approach(scene,w,source)
 Object.assign(w.players.a,point);Object.assign(w.players.b,point)
 w.store!.van.fuel=10000;change(w,source.id,{fuel:{petrol:8000}});updateCarry(w)
 assert.equal(refillStation(w,'b',can,'petrol'),'NO_ACCESS');assert.equal(refillStation(w,'a',can,'diesel'),'Подойдите к колонке с нужным топливом')
 assert.equal(refillStation(w,'a',can,'petrol'),'');assert.equal(can.fluid?.ml,5000);assert.equal(stationStock(w,source,'petrol'),3000)
 w.driver='b';assert.notEqual(vanPumpReason(w,'a',source),'');w.driver=''
 assert.equal(refuelParkedVan(w,'b',source),'');assert.equal(w.store!.van.fuel,13000);assert.equal(stationStock(w,source,'petrol'),0)
 assert.equal(refillStation(w,'b',other,'petrol'),'Колонка пуста');assert.equal(other.fluid,undefined)
 assert.equal(w.geo!.changes[source.id].rev,3);assert.ok(verify(w.store!))
 const restored=JSON.parse(JSON.stringify(w));assert.equal(stationStock(restored,source,'petrol'),0)
 assert.equal(makeFuelStations(scene,[{id:'osm/node/1',x:source.x,y:source.y,kind:'fuel',source:'building',level:0,active:true}]).length,0)
 console.log('Вадуц: 3 tagged source sites, verified park clearance; 8 L source → 5 L original canister + 3 L parked van, exhausted after save.')
})
const distanceFrom=(a:{x:number,y:number},b:{x:number,y:number})=>Math.hypot(a.x-b.x,a.y-b.y)
function approach(scene:ReturnType<typeof buildScene>,w:ReturnType<typeof district>,s:NonNullable<typeof scene.map.fuelStations>[number]){
 for(let i=0;i<16;i++){const point={x:s.x+Math.cos(i*Math.PI/8),y:s.y+Math.sin(i*Math.PI/8),level:0}
  if(!inShape(point,orientedBox(s.park,{x:Math.cos(s.park.yaw),y:Math.sin(s.park.yaw)},2.4,1.04))&&traversable(scene,w,point,point,'walk')&&traversable(scene,w,point,s,'hand')&&traversable(scene,w,point,s.park,'hand'))return point
 }throw Error('No station foot access')
}
