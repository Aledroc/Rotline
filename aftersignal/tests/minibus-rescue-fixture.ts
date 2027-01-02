import assert from 'node:assert/strict'
import {naturalFleet,distance} from './road-density-fixture.ts'
import {gripKeys,gripGuard,realWeather} from './vehicle-grip-fixture.ts'
import {talkSpot} from './fourth-bed-fixture.ts'
import {rescueAt,prepareFourthBed,rescueWalkClear} from '../community/fourth-bed.ts'
import {clear,interaction,spawnHero} from '../sim.ts'
import {readyActor} from '../inventory/state.ts'
import {roadDoorPoint} from '../worldgen/road-control.ts'
import {roadHullContains,localVehiclePoint} from '../worldgen/road-vehicle-state.ts'
import {roadElectricalPart,roadIntakeDeficit} from '../worldgen/road-electrical.ts'
import {roadCargoKey,roadCargoRear} from '../inventory/road-cargo.ts'
import {ground,rollDrops} from '../inventory/actors.ts'
import {move,touch,verify} from '../inventory/ledger.ts'
import {traversable,type Position} from '../worldgen/scene.ts'
import {nearest} from '../worldgen/shape.ts'
import {normalizeYaw,type VanPose} from '../worldgen/van-dynamics.ts'
import {findRoute,metres} from '../worldgen/route.ts'
/** Select before launch an actual legal minibus pose near the same genuine
 * source survivor and a clear side-entry walking path on bundled Vaduz.
 * No generated geometry, moved survivor, remote boarding or edited game
 * after launch. The actual escort and drive must happen under authority. */
export function minibusRescueFixture(ids:readonly [string,string]){
 const [owner,driver]=ids,{world:w,scene}=naturalFleet(),s=w.store!;w.mobs=[];delete w.settlement.day;w.t=realWeather(w,false);prepareFourthBed(w)
 const npc=rescueAt(w);assert.ok(npc&&npc.phase==='waiting');const origin={x:npc.x,y:npc.y,level:0}
 for(const [i,id] of ids.entries()){w.players[id]=spawnHero(w,'mechanic',i);readyActor(w,id)}
 const p=w.players[owner],d=w.players[driver],v=w.roadVehicles!.find(a=>a.kind==='minibus')!,home={...v};assert.ok(v)
 v.condition=100;v.fuelMl=12000;v.fuelRemainder=0;delete v.locked
 for(const name of ['battery','starter','belt','plugs','pump','airFilter'] as const){const part=roadElectricalPart(s,v,name);assert.ok(part);part.durability=100;if(name==='battery')part.charge=80;touch(s,part)}
 const root=s.roots[roadCargoKey(v)],floor=ground(s,p);for(const id of root.contents.slice())assert.equal(move(s,s.items[id],floor).code,'');rollDrops(w);assert.equal(roadIntakeDeficit(w,v),0)
 const freeWalk=(a:Position,b:Position)=>rescueWalkClear(w,scene,a,b)
 const roads=scene.map.roads.filter(r=>r.vehicle&&!r.bridge&&!r.tunnel&&!r.link&&!r.level&&r.width>=3.5&&distance(r.a,r.b)>=3).map(r=>({r,q:nearest(origin,r)})).filter(a=>distance(a.q,origin)<130).sort((a,b)=>distance(a.q,origin)-distance(b.q,origin))
 // One bounded genuine alternative after the strict near/straight fixture
 // could not select a route: enumerate physically legal actual road poses,
 // then use the existing native pathfinder for actual walking waypoints.
 const candidates:{pose:VanPose,key:typeof gripKeys[number],road:string,door:Position,driverDoor:Position,sideStart:Position,end:Position,near:Position,sign:number}[]=[],counts={roads:roads.length,legal:0,drive:0,contacts:0,side:0,route:0}
 for(const {r,q} of roads.slice(0,70)){
  const angle=Math.atan2(r.b.y-r.a.y,r.b.x-r.a.x),axis={x:Math.cos(angle),y:Math.sin(angle)}
  let perRoad=0
  candidatePoses: for(const key of gripKeys){const yaw=Math.atan2(key.y,key.x),error=Math.min(Math.abs(normalizeYaw(yaw-angle)),Math.abs(normalizeYaw(yaw-angle-Math.PI)));if(error>.38)continue
   const c=Math.cos(yaw),n=Math.sin(yaw)
   for(const offset of [0,2,-2,4,-4,7,-7,11,-11])for(const lateral of [0,.5,-.5,1,-1]){
    const pose:VanPose={x:q.x+axis.x*offset-n*lateral,y:q.y+axis.y*offset+c*lateral,yaw,speed:0,level:0,track:undefined}
    if(!gripGuard(w,scene,v,pose,pose))continue;counts.legal++
    let clearDrive=true,last=pose;for(let m=.35;m<=6.5;m+=.35){const next={...pose,x:pose.x+m*c,y:pose.y+m*n};if(!gripGuard(w,scene,v,last,next)){clearDrive=false;break}last=next}if(!clearDrive)continue;counts.drive++
    Object.assign(v,pose);const door=roadDoorPoint(v,2),driverDoor=roadDoorPoint(v,0)
    if(distance(door,npc)<3||distance(door,npc)>65||!clear(w,roadCargoRear(v))||!clear(w,driverDoor)||!traversable(scene,w,v,driverDoor,'walk')){Object.assign(v,home);continue}counts.contacts++
    const at=(x:number,y:number):Position=>({x:v.x+x*c-y*n,y:v.y+x*n+y*c,level:0}),dx=-.12,dy=-1.63
    for(const sign of [1,-1]){
     const sideStart=at(dx-sign*2.5,dy),end=at(dx+sign*1.62,dy),near=at(dx+sign*1.05,dy)
     if(!freeWalk(sideStart,end)||!freeWalk(end,near))continue;counts.side++
     candidates.push({pose,key,road:r.id,door,driverDoor,sideStart,end,near,sign});perRoad++
    }
    Object.assign(v,home);if(perRoad>=8)break candidatePoses
   }
  }
  if(candidates.length>=80)break
 }
 candidates.sort((a,b)=>distance(a.door,origin)-distance(b.door,origin))
 for(const o of candidates.slice(0,60)){
  Object.assign(v,o.pose)
  const path=findRoute(scene,w,origin,o.sideStart,'walk',.55,5000)
  if(!path||metres(path)>65||!path.every((q,i)=>!i||freeWalk(path[i-1],q)))continue
  let start:Position;try{start=talkSpot(w,npc,path[1]??o.sideStart)}catch{continue}
  const join=[start,...path.slice(1)];if(!join.every((q,i)=>!i||freeWalk(join[i-1],q)))continue
  counts.route++
  Object.assign(p,start);Object.assign(d,o.driverDoor);if(!interaction(w,driver)?.label.startsWith('Сесть за руль'))continue
  assert.ok(verify(s));console.log('ROTLINE_REAL_MINIBUS_PREFLIGHT '+JSON.stringify({origin:npc.origin,originPoint:origin,road:o.road,pathMetres:metres(join),waypoints:join.length,door:o.door,counts}));return {w,scene,v,npc,origin,owner,driver,start,sideStart:o.sideStart,end:o.end,near:o.near,door:o.door,driverDoor:o.driverDoor,key:o.key,road:o.road,sign:o.sign,approachPath:join}
 }
 Object.assign(v,home)
 throw Error('No actual legal mapped minibus/clear escort door route near original Искра '+JSON.stringify({origin,counts,candidates:candidates.length}))
}
