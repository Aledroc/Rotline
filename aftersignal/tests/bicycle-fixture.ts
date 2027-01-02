import assert from 'node:assert/strict'
import {district,spawnHero,clear,type World} from '../sim.ts'
import {naturalFleet,distance} from './road-density-fixture.ts'
import {gripKeys,realWeather} from './vehicle-grip-fixture.ts'
import {bicycleSurface,spawnBicycle,bicycleApproach} from '../worldgen/bicycle-control.ts'
import {bicycleCargo,bicycleId,bicyclePhysics,bicycleSpeed,bicycleContains,type Bicycle} from '../worldgen/bicycle-state.ts'
import {advanceVan,normalizeYaw,type VanPose} from '../worldgen/van-dynamics.ts'
import {readyActor} from '../inventory/state.ts'
import {grant,refresh,personal,ground,rollDrops} from '../inventory/actors.ts'
import {children,move,verify} from '../inventory/ledger.ts'
import {nearest} from '../worldgen/shape.ts'
import {traversable,type Position} from '../worldgen/scene.ts'
import {roadHullContains,roadBounds,hullOverlap} from '../worldgen/road-vehicle-state.ts'
import {defaultRules} from '../survival/model.ts'
export function bikeSide(w:World,b:Bicycle,sign=1):Position{return {x:b.x-Math.sin(b.yaw)*.90*sign,y:b.y+Math.cos(b.yaw)*.90*sign,level:0}}
/** Genuine current bundled district, exact normal new-world spawn path
 * first; one legal pre-start paved/foot-road pose with actual keyboard
 * direction and a proven physical sweep long enough for a real top speed. */
export function bicycleFixture(ids:readonly [string,string]){
 const {scene,world:old}=naturalFleet(),w=district(old.region,scene,defaultRules(old.region)),[owner,peer]=ids,s=w.store!;w.mobs=[];delete w.population;delete w.settlement.day;w.t=realWeather(w,false)
 assert.ok(!old.bicycle&&!old.store!.roots[bicycleCargo]);const bike=w.bicycle;assert.ok(bike&&bike.id===bicycleId,'actual fresh mapped native bicycle spawn');const naturalSpawn={...bike};assert.ok(bicycleSurface(w,scene,bike,bike));assert.ok(s.roots[bicycleCargo]&&!s.roots[bicycleCargo].contents.length)
 for(const [i,id] of ids.entries()){w.players[id]=spawnHero(w,'mechanic',i);readyActor(w,id);const hands=personal(s,id,'hands'),floor=ground(s,w.players[id]);for(const v of children(s,hands))assert.equal(move(s,v,floor).code,'');refresh(w,id);assert.equal(w.players[id].carry.hands,0)}
 const p=w.players[owner],q=w.players[peer],origin=scene.map.spawn[0],choices=scene.map.roads.filter(r=>r.foot&&!r.bridge&&!r.tunnel&&!r.link&&!r.level&&r.width>=3&&distance(r.a,r.b)>=25).map(r=>({r,score:distance(nearest(origin,r),origin)})).sort((a,b)=>a.score-b.score).slice(0,100)
 let key:typeof gripKeys[number]|undefined,road:string|undefined,travel=0,peak=0
 outer:for(const {r} of choices){const yaw=Math.atan2(r.b.y-r.a.y,r.b.x-r.a.x),dx=r.b.x-r.a.x,dy=r.b.y-r.a.y,L=Math.hypot(dx,dy)
  for(const direction of gripKeys){const bearing=Math.atan2(direction.y,direction.x);if(Math.min(Math.abs(normalizeYaw(bearing-yaw)),Math.abs(normalizeYaw(bearing-yaw-Math.PI)))>.19)continue
   for(const f of [.18,.28,.45,.65,.82])for(const offset of [0,.45,-.45]){
    const pose:Bicycle={...bike,x:r.a.x+dx*f-Math.sin(yaw)*offset,y:r.a.y+dy*f+Math.cos(yaw)*offset,yaw:bearing,speed:0},side=bikeSide(w,pose),other=bikeSide(w,pose,-1)
    if(!bicycleSurface(w,scene,pose,pose)||!clear(w,side)||!clear(w,other)||!traversable(scene,w,side,pose,'walk')||!traversable(scene,w,other,pose,'walk')||w.roadVehicles?.some(v=>roadHullContains(v,side)||roadHullContains(v,other)))continue
    let next:VanPose=pose,metres=0,top=0;for(let i=0;i<125;i++){const a=advanceVan(next,direction,(from,to)=>bicycleSurface(w,scene,from,to),bicycleSpeed,20,1,undefined,bicyclePhysics,undefined,undefined,false,true,true);metres+=distance(a,next);top=Math.max(top,a.speed);next=a;if(i>2&&!a.speed)break}
    if(metres<26||top<bicycleSpeed-1e-6||!bicycleSurface(w,scene,next,next))continue
    Object.assign(bike,pose);Object.assign(p,side);Object.assign(q,other);key=direction;road=r.id;travel=metres;peak=top;break outer
   }
  }
 }
 assert.ok(key&&road&&bicycleApproach(w,owner)&&bicycleApproach(w,peer),'actual native legal straight bicycle route and two side contacts');const item=grant(w,owner,'pantry_07');assert.ok(item&&s.items[item.id]);refresh(w,owner);rollDrops(w);assert.equal(p.carry.hands,0);assert.ok(verify(s))
 console.log('ROTLINE_REAL_BICYCLE_PREFLIGHT '+JSON.stringify({naturalSpawn:[naturalSpawn.x,naturalSpawn.y],road,realPose:[bike.x,bike.y],sweepTravel:travel,sweepPeak:peak*3.6,cargo:s.roots[bicycleCargo].contents.length}))
 return {w,scene,bike,owner,peer,key,road,item,old,naturalSpawn}
}
