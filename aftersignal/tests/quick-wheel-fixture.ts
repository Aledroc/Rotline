import assert from 'node:assert/strict'
import {district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {readyActor} from '../inventory/state.ts'
import {grant,updateCarry} from '../inventory/actors.ts'
import {fluid,touch} from '../inventory/ledger.ts'
import {traversable,change} from '../worldgen/scene.ts'
import {inShape,orientedBox} from '../worldgen/shape.ts'
import {vanPumpReason} from '../inventory/fuel-station.ts'
import {nearVanHull,vanStatus} from '../worldgen/van-resources.ts'
import {distance} from '../worldgen/spatial.ts'
export function quickWheelFixture(ids:string[]){
 const scene=buildScene('osm-47.141,9.521~map'),world=district(scene.map.header.id,scene),s=world.store!,station=scene.map.fuelStations![0]!
 assert.ok(station)
 for(const [i,id] of ids.entries()){world.players[id]=spawnHero(world,i?'medic':'mechanic',i);readyActor(world,id)}
 world.mobs=[];world.fixed=true;s.van.fuel=10000;const battery=s.items[s.equipment.auto_01];battery.durability=75;battery.charge=50;touch(s,battery)
 change(world,station.id,{fuel:{petrol:8000}})
 Object.assign(world.sites[1],station.park,{speed:0,level:0})
 const hull=orientedBox(station.park,{x:Math.cos(station.park.yaw),y:Math.sin(station.park.yaw)},2.4,1.04),pool=[]
 for(const r of [.6,.85,1.06,1.2,1.35])for(let i=0;i<32;i++){
  const q={x:station.x+Math.cos(i*Math.PI/16)*r,y:station.y+Math.sin(i*Math.PI/16)*r,level:0}
  if(!inShape(q,hull)&&traversable(scene,world,q,q,'walk')&&traversable(scene,world,q,station,'hand')&&traversable(scene,world,q,station.park,'hand')&&nearVanHull(world,q))pool.push(q)
 }
 const [owner,partner]=ids
 const a=pool[0]!,b=pool.find(q=>distance(a,q)>.85)!;assert.ok(a&&b)
 Object.assign(world.players[owner],a);Object.assign(world.players[partner],b)
 const can=grant(world,owner,'garage_07');can.fluid=fluid('garage_08',1500);touch(s,can)
 const drink=grant(world,owner,'drink_01');drink.fluid=fluid('drink_01',500);touch(s,drink)
 world.players[owner].water=30;updateCarry(world)
 for(const id of ids)assert.equal(vanPumpReason(world,id,station),'')
 world.vehicleStatus=vanStatus(world)
 return {scene,world,station,owner,partner,can,drink}
}
