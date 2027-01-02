import assert from 'node:assert/strict'
import {spawnHero,interaction,type World} from '../sim.ts'
import {readyActor} from '../inventory/state.ts'
import {naturalFleet,prepareFleet,actualKeys,distance} from './road-density-fixture.ts'
import {fleetStorm} from './fleet-stress-fixture.ts'
import {roadDoorPoint} from '../worldgen/road-control.ts'
import {roadKinds,roadBounds,hullOverlap,type RoadVehicle,type RoadVehicleKind} from '../worldgen/road-vehicle-state.ts'
import {vanPhysics} from '../worldgen/van-dynamics.ts'
import {carObstruction,onMap,traversable,type Position} from '../worldgen/scene.ts'
import {nextSurface} from '../worldgen/transport.ts'
import {groundTreadSurface} from '../worldgen/vehicle-tread-surface.ts'
import {vehicleGroundSurface} from '../worldgen/vehicle-suspension.ts'
import {tractionFor} from '../worldgen/vehicle-traction.ts'
import {weatherAt} from '../survival/weather.ts'
/** Actual prior saved parked poses on genuine bundled Vaduz outdoor soil.
 * Preflight only finds clear physical paths; never writes game poses after
 * entry, changes weather, adds a fake road/patch, or grants dirty state. */
export function bodyMudFixture(ids:readonly [string,string]){
 const {scene,world}=naturalFleet();world.mobs=[];world.t=fleetStorm(world);delete world.settlement.day
 const weather=weatherAt(world.t,world.region,world.geo!.seed,world.geo!.climateProfile,world.geo!.calendarStart);assert(weather.rain>.65&&!weather.snow&&weather.tempC>0)
 for(const [i,id] of ids.entries()){world.players[id]=spawnHero(world,'mechanic',i);readyActor(world,id)}
 prepareFleet(world,scene,[ids[0]],roadKinds)
 const van=world.sites[1],fleet=world.roadVehicles!,soil=(v:Position,kind?:RoadVehicleKind)=>{
  const t=tractionFor(vehicleGroundSurface(scene,v),weather.rain,weather.tempC,kind)
  return groundTreadSurface(scene,v,weather)==='mud'&&t.wet&&(t.terrain==='earth'||t.terrain==='gravel')
 }
 const vanDoor=(v:Position&{yaw:number}):Position=>({x:v.x+.65*Math.cos(v.yaw)-1.56*Math.sin(v.yaw),y:v.y+.65*Math.sin(v.yaw)+1.56*Math.cos(v.yaw),level:0})
 function find(id:string,road?:RoadVehicle){
  const base=road??van,old={...base},bounds=road?roadBounds(road):vanPhysics,kind=road?.kind??'van',actor=world.players[id],origins=[base,scene.map.spawn[0],...scene.map.places.slice(0,14).map(s=>s.outside??s)]
  let probes=0
  for(const a of origins)for(const d of [0,5,10,16,24,32,45,65])for(let n=0;n<(d?8:1);n++)for(const input of actualKeys){
   const yaw=Math.atan2(input.y,input.x),dir={x:Math.cos(yaw),y:Math.sin(yaw)},v={...base,x:a.x+Math.cos(n*Math.PI/4)*d,y:a.y+Math.sin(n*Math.PI/4)*d,level:0,yaw,speed:0,track:undefined},door=road?roadDoorPoint(v as RoadVehicle,0):vanDoor(v)
   const blocked=(q:typeof v)=>carObstruction(scene,q,dir,bounds.halfLength,bounds.halfWidth)||fleet.some(o=>o!==road&&hullOverlap(q,bounds,o,roadBounds(o)))||!!road&&hullOverlap(q,bounds,van,vanPhysics)
   if(!soil(v,road?.kind)||blocked(v)||!onMap(scene,door,.41)||!traversable(scene,world,v,door,'walk'))continue
   // A conservative actual straight path beyond the 4m cosmetic threshold,
   // with braking margin and no bridge, water, building or other car.
   let prev=v,ok=true;probes++
   for(let m=.45;m<=10.35;m+=.45){const q={...v,x:v.x+dir.x*m,y:v.y+dir.y*m};if(!soil(q,road?.kind)||blocked(q)||nextSurface(scene,world,prev,q,true,bounds.halfWidth)!==undefined){ok=false;break}prev=q}
   if(!ok)continue
   Object.assign(base,v);Object.assign(actor,door,{track:undefined});const ticket=interaction(world,id)
   if(!ticket||ticket.reason||!ticket.label.startsWith('Сесть за руль')){Object.assign(base,old);continue}
   return {id,key:road?.id??'van',kind,route:input,start:{x:v.x,y:v.y},yaw,probes}
  }
  Object.assign(base,old)
  return undefined
 }
 const a=find(ids[0]);assert(a,'actual legal muddy van path in natural storm')
 let road:RoadVehicle|undefined,b:ReturnType<typeof find>
 for(const v of fleet.filter(v=>!v.locked&&(v.kind==='hatchback'||v.kind==='sedan'))){const candidate=find(ids[1],v);if(candidate){road=v;b=candidate;break}}
 assert(road&&b,'actual separately legal muddy road vehicle path, no fabricated soil')
 assert(distance(a.start,b.start)>3)
 return {world,scene,weather,a,b,road,van}
}
