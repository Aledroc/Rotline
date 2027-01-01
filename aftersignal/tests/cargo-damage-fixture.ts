import assert from 'node:assert/strict'
import {naturalFleet,actualKeys,distance} from './road-density-fixture.ts'
import {realWeather} from './vehicle-grip-fixture.ts'
import {spawnHero,clear,interaction,visible,type World} from '../sim.ts'
import {readyActor} from '../inventory/state.ts'
import {ground,rollDrops,grant,refresh,owned} from '../inventory/actors.ts'
import {issue,move,used,touch,verify} from '../inventory/ledger.ts'
import {definition} from '../inventory/catalog.ts'
import {seedVehicleStore} from '../interiors/supplies.ts'
import {roadDoorPoint} from '../worldgen/road-control.ts'
import {roadBounds,hullOverlap,roadPrototype,type RoadVehicle} from '../worldgen/road-vehicle-state.ts'
import {advanceVan,normalizeYaw,vanPhysics,type VanPose} from '../worldgen/van-dynamics.ts'
import {carObstruction,traversable,type Scene,type Position} from '../worldgen/scene.ts'
import {nextSurface} from '../worldgen/transport.ts'
import {around} from '../worldgen/spatial.ts'
import {vehicleTraction} from '../worldgen/vehicle-traction.ts'
import {roadPayload,vanPayload,roughVehicleSurface,suspensionHandling} from '../worldgen/vehicle-suspension.ts'
import {exhaustRearImpact} from '../worldgen/vehicle-exhaust.ts'
import {roadElectricalPart,roadStartupReason} from '../worldgen/road-electrical.ts'
export const at=(v:{x:number,y:number,yaw?:number,level?:number,track?:Position['track']},x:number,y:number):Position=>({x:v.x+x*Math.cos(v.yaw??0)-y*Math.sin(v.yaw??0),y:v.y+x*Math.sin(v.yaw??0)+y*Math.cos(v.yaw??0),level:v.level??0,track:v.track})
/** Trusted setup only: actual catalogue crates and equipment loaded by the
 * real ledger to >99% outer volume, modest actual mass. No hidden loot,
 * real IDs and no fake cargo volume or runtime teleport. */
export function fillPhysicalCargo(w:World,id:string,key:string){
 const s=w.store!,root=s.roots[key],floor=ground(s,w.players[id]);if(!root.tableVersion)seedVehicleStore(w,root,'trunk')
 for(const k of root.contents.slice())assert.equal(move(s,s.items[k],floor).code,'')
 const ceiling=root.capacityMl-2*definition('salvage_07').volumeMl,ids:string[]=[];for(const def of ['home_05','carry_06','garage_07','home_02','wear_01','salvage_02']){const d=definition(def);let n=0;while(used(s,root)+d.volumeMl<=ceiling&&n++<100){const p=issue(s,floor,def);assert.equal(move(s,p,root).code,'');ids.push(p.id)}}assert.ok(used(s,root)>root.capacityMl*.99);rollDrops(w);return {root,ids,actualUsed:used(s,root),crates:ids.filter(k=>s.items[k].definitionId==='home_05')}
}
/** Actual OSM facade and genuine reverse swept contact. Search only native
 * imported geometry, same existing rear-strip collision test as gameplay.
 * Recovery and both real door/rear service approaches physically clear. */
export function cargoReverseRoute(w:World,scene:Scene,id:string,v?:RoadVehicle){
 const vehicle=v??w.sites[1],b=v?roadBounds(v):vanPhysics,model=v?roadPrototype(v.kind):undefined,physics=model?.physics??vanPhysics,p=w.players[id],home={...vehicle},base=model?.speed??12,load=v?roadPayload(w,v):vanPayload(w)
 const other=(q:VanPose)=>!!v&&hullOverlap(q,b,w.sites[1],vanPhysics)||(w.roadVehicles??[]).some(a=>a!==v&&hullOverlap(q,b,a,roadBounds(a))),door=(q:VanPose)=>v?roadDoorPoint({...v,...q},0):at(q,.65,1.56)
 const buildings=scene.index.query(around(home,180)).filter(p=>p.level===0).sort((a,b)=>a.id.localeCompare(b.id));let attempts=0
 for(const building of buildings){const ring=building.shape[0];for(let j=1;j<ring.length;j++){const a=ring[j-1],z=ring[j],length=Math.hypot(z[0]-a[0],z[1]-a[1]);if(length<3)continue;const mid={x:(a[0]+z[0])/2,y:(a[1]+z[1])/2}
  for(const key of actualKeys){const moveYaw=Math.atan2(key.y,key.x),dir={x:Math.cos(moveYaw),y:Math.sin(moveYaw)},yaw=normalizeYaw(moveYaw+Math.PI),face={x:Math.cos(yaw),y:Math.sin(yaw)};if(Math.abs((z[0]-a[0])*dir.x+(z[1]-a[1])*dir.y)/length>.52)continue
   for(const run of [8,11,6]){
    const start:VanPose={x:mid.x-dir.x*(run+b.halfLength),y:mid.y-dir.y*(run+b.halfLength),level:0,yaw,speed:0},atDist=(d:number)=>({...start,x:start.x+dir.x*d,y:start.y+dir.y*d})
    if(carObstruction(scene,start,face,b.halfLength,b.halfWidth)||other(start))continue
    let valid=true;for(let d=1;d<run-1;d+=1)if(carObstruction(scene,atDist(d),face,b.halfLength,b.halfWidth)||other(atDist(d))){valid=false;break}if(!valid)continue
    const traction=vehicleTraction(w,scene,start,v?.kind),handling=suspensionHandling(load,100,roughVehicleSurface(scene,start));let pose=start,hit=0,rear=false,terrain=false;attempts++
    for(let i=0;i<130;i++){pose=advanceVan(pose,key,(from,to)=>{if(nextSurface(scene,w,from,to,true,b.halfWidth)!==undefined){terrain=true;return}const obstacle=carObstruction(scene,to,face,b.halfLength,b.halfWidth);if(obstacle){if(obstacle==='solid'){hit=to.speed;rear=exhaustRearImpact(scene,to,b)}else terrain=true;return}if(other(to)){terrain=true;return}return {level:0}},base*traction.speed,20,1,undefined,physics,handling,traction);if(hit||terrain)break}
    if(terrain||!rear||hit>-3.25)continue
    const parked:VanPose={...pose,x:pose.x-dir.x*4.8,y:pose.y-dir.y*4.8,speed:0},side=b.halfWidth+.63,rearPoint=at(parked,-b.halfLength-.54,0),path=[door(parked),at(parked,-b.halfLength-.52,side),rearPoint]
    if(carObstruction(scene,parked,face,b.halfLength,b.halfWidth)||other(parked)||!path.every(p=>clear(w,p))||!path.slice(1).every((p,i)=>traversable(scene,w,path[i],p,'walk'))||!visible(w,rearPoint,parked,false))continue
    Object.assign(vehicle,start,{track:undefined});Object.assign(p,door(start),{track:undefined});if(!clear(w,p)||(v?!interaction(w,id)?.label.startsWith('Сесть за руль ·'):interaction(w,id)?.label!=='Сесть за руль')){Object.assign(vehicle,home);continue}
    const forward=actualKeys.find(k=>k.x===-key.x&&k.y===-key.y)!;return {start,key,forward,dir,stop:pose,hit,attempts,parked,path,building:building.id}
   }
  }
 }}
 assert.fail('No actual OSM reverse hard rear contact and reachable recovery, attempts='+attempts)
}
export function cargoDamageFixture(ids:readonly [string,string]){
 const {world:w,scene}=naturalFleet(),s=w.store!;w.mobs=[];delete w.settlement.day;w.t=realWeather(w,false);w.fixed=true;s.van.fuel=14000;s.items[s.equipment.auto_01].charge=80;s.items[s.equipment.auto_01].durability=100
 for(const [i,id] of ids.entries()){w.players[id]=spawnHero(w,i?'medic':'mechanic',i);readyActor(w,id)}
 const v=w.roadVehicles!.find(x=>x.kind==='sedan')!;v.condition=100;v.fuelMl=12000;delete v.locked;for(const name of ['battery','starter','belt','plugs','pump','airFilter'] as const){const p=roadElectricalPart(s,v,name)!;p.durability=100;if(name==='battery')p.charge=80;touch(s,p)}assert.ok(!roadStartupReason(w,v))
 const carFill=fillPhysicalCargo(w,ids[0],v.id+'/cargo'),vanFill=fillPhysicalCargo(w,ids[1],'van/trunk'),carRoute=cargoReverseRoute(w,scene,ids[0],v),vanRoute=cargoReverseRoute(w,scene,ids[1])
 const stock=ids.map(id=>{const supply=(d:string)=>owned(s,id,d)[0]??grant(w,id,d);return {metal:supply('salvage_11'),fastener:supply('salvage_12'),hammer:supply('tools_01'),wrench:supply('tools_04'),probe:supply('salvage_07')}});for(const id of ids)refresh(w,id);assert.ok(verify(s))
 return {world:w,scene,v,ids,carRoute,vanRoute,carFill,vanFill,stock}
}
