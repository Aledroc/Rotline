import assert from 'node:assert/strict'
import {naturalFleet,distance} from './road-density-fixture.ts'
import {clear,spawnHero,interaction,type World} from '../sim.ts'
import {readyActor} from '../inventory/state.ts'
import {ground,rollDrops} from '../inventory/actors.ts'
import {move,touch} from '../inventory/ledger.ts'
import {roadDoorPoint} from '../worldgen/road-control.ts'
import {roadBounds,hullOverlap,type RoadVehicle,type RoadVehicleKind} from '../worldgen/road-vehicle-state.ts'
import {carObstruction,traversable,type Scene,type Position} from '../worldgen/scene.ts'
import {nextSurface} from '../worldgen/transport.ts'
import {normalizeYaw,vanPhysics,type VanPose} from '../worldgen/van-dynamics.ts'
import {roadGroundSurface} from '../worldgen/vehicle-tread-surface.ts'
import {weatherAt} from '../survival/weather.ts'
import {roadElectricalPart,roadIntakeDeficit,roadStartupReason} from '../worldgen/road-electrical.ts'
import {roadCargoKey} from '../inventory/road-cargo.ts'
import {roadPayload} from '../worldgen/vehicle-suspension.ts'
export const gripKeys=[{keys:['a'],x:-1,y:-1},{keys:['d'],x:1,y:1},{keys:['w'],x:-1,y:1},{keys:['s'],x:1,y:-1},{keys:['a','s'],x:1,y:-3},{keys:['d','w'],x:-1,y:3},{keys:['d','s'],x:3,y:-1},{keys:['a','w'],x:-3,y:1}]
export function realWeather(w:World,wet:boolean){
 // Actual naturally selected front, no forced fake renderer precipitation.
 // Seek consistent daytime for native screenshots and >25 real sec of test.
 for(let t=20000;t<720000;t+=500){const minute=(1100+t/50)%1440;if(minute<590||minute>920)continue
  const all=[0,200,500].map(d=>weatherAt(t+d,w.region,w.geo?.seed,w.geo?.climateProfile,w.geo?.calendarStart));if(all.every(a=>a.tempC>4&&(wet?a.rain>=.22:a.rain===0)))return t
 }
 throw Error('Actual same OSM region has no suitable natural '+(wet?'wet':'dry')+' daylight front')
}
export function gripGuard(w:World,scene:Scene,v:RoadVehicle,from:VanPose,to:VanPose){const b=roadBounds(v),track=nextSurface(scene,w,from,to,true,b.halfWidth);if(track!==undefined||carObstruction(scene,to,{x:Math.cos(to.yaw),y:Math.sin(to.yaw)},b.halfLength,b.halfWidth)||hullOverlap(to,b,w.sites[1],vanPhysics)||(w.roadVehicles??[]).some(a=>a!==v&&hullOverlap(to,b,a,roadBounds(a))))return;return {level:0}}
/** Actual bundled OSM paved road, explicit asphalt tags along every sampled
 * metre and checked native rotated hull/other cars. Test-only initial poses
 * on genuine imported geometry. No runtime teleport, mocked surface/force
 * or artificial road. Empty healthy car is the supplied GDD reference. */
export function gripFixture(ids:readonly [string,string],wet=false,length=48,kind:RoadVehicleKind='sedan'){
 const {world:w,scene}=naturalFleet();w.mobs=[];delete w.settlement.day;w.t=realWeather(w,wet)
 for(const [i,id] of ids.entries()){w.players[id]=spawnHero(w,i?'medic':'mechanic',i);readyActor(w,id)}
 const v=w.roadVehicles!.find(v=>v.kind===kind)!,s=w.store!,p=w.players[ids[0]],other=w.players[ids[1]],home={...v};assert.ok(v)
 v.condition=100;v.fuelMl=12000;v.fuelRemainder=0;delete v.locked
 for(const name of ['battery','starter','belt','plugs','pump','airFilter'] as const){const part=roadElectricalPart(s,v,name);assert.ok(part);part.durability=100;if(name==='battery')part.charge=80;touch(s,part)}
 const cargo=s.roots[roadCargoKey(v)],floor=ground(s,p);for(const id of cargo.contents.slice())assert.equal(move(s,s.items[id],floor).code,'');rollDrops(w);assert.equal(roadPayload(w,v),0);assert.equal(roadIntakeDeficit(w,v),0);assert.ok(!roadStartupReason(w,v))
 const possible=scene.map.roads.filter(r=>r.surface==='asphalt'&&r.vehicle&&!r.bridge&&!r.tunnel&&!r.link&&!r.level&&r.width>=5.0&&distance(r.a,r.b)>=length+5).flatMap(r=>{const angle=Math.atan2(r.b.y-r.a.y,r.b.x-r.a.x);return gripKeys.map(key=>({r,key,yaw:Math.atan2(key.y,key.x),error:Math.min(Math.abs(normalizeYaw(Math.atan2(key.y,key.x)-angle)),Math.abs(normalizeYaw(Math.atan2(key.y,key.x)-angle-Math.PI)))})).filter(a=>a.error<.11)}).sort((a,b)=>a.error-b.error||distance(b.r.a,b.r.b)-distance(a.r.a,a.r.b))
 for(const a of possible){const {r,key,yaw}=a,u={x:Math.cos(yaw),y:Math.sin(yaw)},middle={x:(r.a.x+r.b.x)/2,y:(r.a.y+r.b.y)/2};for(const lateral of [0,.45,-.45,.85,-.85]){
  const start:VanPose={x:middle.x-u.x*length/2-u.y*lateral,y:middle.y-u.y*length/2+u.x*lateral,yaw,speed:0,level:0,track:undefined},at=(d:number,side=0)=>({...start,x:start.x+u.x*d-u.y*side,y:start.y+u.y*d+u.x*side})
  if(roadGroundSurface(scene,start)!=='asphalt'||!gripGuard(w,scene,v,start,start))continue
  let valid=true,last=start;for(let d=.4;d<=length+.001;d+=.4){const q=at(d);if(roadGroundSurface(scene,q)!=='asphalt'||!gripGuard(w,scene,v,last,q)){valid=false;break}last=q}if(!valid)continue
  const door=roadDoorPoint({...v,...start},0),peer=at(0,-2.0);if(![door,peer].every(q=>clear(w,q))||!traversable(scene,w,start,door,'walk'))continue
  Object.assign(v,start);Object.assign(p,door);Object.assign(other,peer);if(!interaction(w,ids[0])?.label.startsWith('Сесть за руль')){Object.assign(v,home);continue}
  return {world:w,scene,v,ids,key,at,start,door,peer,home,road:r.id,weather:weatherAt(w.t,w.region,w.geo?.seed,w.geo?.climateProfile,w.geo?.calendarStart),length}
 }}
 throw Error('No actual explicit asphalt '+length+'m legal keyboard route in bundled Vaduz: '+possible.length+' road/bearing candidates')
}
