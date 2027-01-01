import assert from 'node:assert/strict'
import {clear,visible,interaction,type World} from '../sim.ts'
import {carObstruction,traversable,type Scene,type Position} from '../worldgen/scene.ts'
import {advanceVan,normalizeYaw,vanPhysics,type VanPose} from '../worldgen/van-dynamics.ts'
import {nextSurface} from '../worldgen/transport.ts'
import {around} from '../worldgen/spatial.ts'
import {roadBounds,roadPrototype,hullOverlap,type RoadVehicle} from '../worldgen/road-vehicle-state.ts'
import {roadDoorPoint} from '../worldgen/road-control.ts'
import {roadElectricalPoint} from '../inventory/road-electrical-service.ts'
import {roadRadiatorImpact} from '../worldgen/road-body.ts'
import {roadPayload,suspensionHandling} from '../worldgen/vehicle-suspension.ts'
import {actualKeys} from './road-density-fixture.ts'
export function roadNosePath(v:RoadVehicle){const b=roadBounds(v),at=(x:number,y:number):Position=>({x:v.x+x*Math.cos(v.yaw)-y*Math.sin(v.yaw),y:v.y+x*Math.sin(v.yaw)+y*Math.cos(v.yaw),level:v.level,track:v.track});return [roadDoorPoint(v,0),at(b.halfLength+.56,b.halfWidth+.60),roadElectricalPoint(v)]}
/** Test fixture only: use actual OSM facade edges and native physical hull
 * to find a straight legal player-driven impact, then a real backing/service
 * path. Never add simulated wall, mutate runtime position or invent outcome. */
export function roadCrashFixture(w:World,scene:Scene,id:string,v:RoadVehicle,passengerId?:string){
 const model=roadPrototype(v.kind),b=model.bounds,handling=suspensionHandling(roadPayload(w,v),100,false),origin={x:v.x,y:v.y},previous={...v},p=w.players[id],other=(q:VanPose)=>hullOverlap(q,b,w.sites[1],vanPhysics)||(w.roadVehicles??[]).some(a=>a!==v&&hullOverlap(q,b,a,roadBounds(a)))
 const buildings=scene.index.query(around(origin,120)).filter(x=>x.level===0).sort((a,b)=>a.id.localeCompare(b.id));let attempts=0
 for(const building of buildings){const ring=building.shape[0];for(let j=1;j<ring.length;j++){const a=ring[j-1],z=ring[j],length=Math.hypot(z[0]-a[0],z[1]-a[1]);if(length<3)continue;const mid={x:(a[0]+z[0])/2,y:(a[1]+z[1])/2}
  for(const key of actualKeys){const yaw=Math.atan2(key.y,key.x),dir={x:Math.cos(yaw),y:Math.sin(yaw)};if(Math.abs((z[0]-a[0])*dir.x+(z[1]-a[1])*dir.y)/length>.52)continue
   for(const run of [14,18,11]){
    const start:VanPose={x:mid.x-dir.x*(run+b.halfLength),y:mid.y-dir.y*(run+b.halfLength),level:0,yaw,speed:0},at=(d:number)=>({...start,x:start.x+dir.x*d,y:start.y+dir.y*d})
    if(carObstruction(scene,start,dir,b.halfLength,b.halfWidth)||other(start))continue
    // Cheap physical corridor prefilter before one actual swept preflight.
    let possible=true;for(let d=1;d<run-1;d+=1)if(carObstruction(scene,at(d),dir,b.halfLength,b.halfWidth)||other(at(d))){possible=false;break}if(!possible)continue
    let pose=start,hit=0,front=false,terrain=false;attempts++
    for(let i=0;i<100;i++){pose=advanceVan(pose,key,(from,to)=>{if(nextSurface(scene,w,from,to,true,b.halfWidth)!==undefined){terrain=true;return}const obstacle=carObstruction(scene,to,dir,b.halfLength,b.halfWidth);if(obstacle){if(obstacle==='solid'){hit=to.speed;front=roadRadiatorImpact(scene,v,to)}else terrain=true;return}if(other(to)){terrain=true;return}return {level:0}},model.speed,20,1,undefined,model.physics,handling);if(hit||terrain)break}
    if(terrain||!front||hit<10.5)continue
    const parked={...v,x:pose.x-dir.x*4.8,y:pose.y-dir.y*4.8,yaw,level:0,track:undefined,speed:0},path=roadNosePath(parked)
    if(carObstruction(scene,parked,dir,b.halfLength,b.halfWidth)||other(parked)||!path.every(q=>clear(w,q))||!path.slice(1).every((q,i)=>traversable(scene,w,path[i],q,'walk'))||!visible(w,path[2],parked,false))continue
    Object.assign(v,start,{track:undefined,condition:100});Object.assign(p,roadDoorPoint(v,0),{track:undefined});const peer=passengerId?roadDoorPoint(v,1):undefined;if(!clear(w,p)||!interaction(w,id)?.label.includes('Сесть за руль')||peer&&(!clear(w,peer)||!visible(w,peer,v,false)||!traversable(scene,w,v,peer,'walk'))){Object.assign(v,previous);continue}if(peer&&passengerId)Object.assign(w.players[passengerId],peer,{track:undefined})
    const reverse=actualKeys.find(k=>k.x===-key.x&&k.y===-key.y)!;return {start,key,dir,reverse,hit,stop:pose,attempts}
   }
  }
 }}
 assert.fail('No actual OSM swept nose collision and walkable service approach, attempts='+attempts)
}
