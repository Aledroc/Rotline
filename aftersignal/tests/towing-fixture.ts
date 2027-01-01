import assert from 'node:assert/strict'
import {clear,spawnHero,visible,type World} from '../sim.ts'
import {readyActor} from '../inventory/state.ts'
import {grant,owned,personal,refresh} from '../inventory/actors.ts'
import {move,rootOf} from '../inventory/ledger.ts'
import {roadDoorPoint} from '../worldgen/road-control.ts'
import {naturalFleet,actualKeys,distance} from './road-density-fixture.ts'
import {hullOverlap,localVehiclePoint,roadHullContains,roadBounds,type RoadVehicle} from '../worldgen/road-vehicle-state.ts'
import {carObstruction,traversable,type Scene,type Position} from '../worldgen/scene.ts'
import {normalizeYaw,type VanPose} from '../worldgen/van-dynamics.ts'
import {towBodies,towBody,towHitch,towCableDef,type TowBody} from '../worldgen/tow-state.ts'
import {cableHitsHull,towCandidate} from '../worldgen/towing.ts'
export const at=(p:Position&{yaw?:number},x:number,y:number):Position=>({x:p.x+x*Math.cos(p.yaw??0)-y*Math.sin(p.yaw??0),y:p.y+x*Math.sin(p.yaw??0)+y*Math.cos(p.yaw??0),level:p.level??0,track:p.track})
export const forward=(p:Position&{yaw?:number},d:number):VanPose=>({...at(p,d,0),yaw:p.yaw??0,speed:0})
const legal=(scene:Scene,body:TowBody,p:VanPose,others:TowBody[])=>!carObstruction(scene,p,{x:Math.cos(p.yaw),y:Math.sin(p.yaw)},body.physics.halfLength,body.physics.halfWidth)&&!others.some(v=>hullOverlap(p,body.physics,v.pose,v.physics))
const pose=(p:Position,yaw:number):VanPose=>({...p,level:0,track:undefined,yaw,speed:0})
export function routeToHitch(lead:TowBody,follow:TowBody){const a=towHitch(lead,'rear'),b=towHitch(follow,'front'),mid={...a,x:(a.x+b.x)/2,y:(a.y+b.y)/2};const side=lead.physics.halfWidth+.80;return [at(lead.pose,-lead.physics.halfLength-.66,side),at(lead.pose,-lead.physics.halfLength-.66,0),mid]}
export function driverDoor(lead:TowBody){return lead.road?roadDoorPoint(lead.road,0):at(lead.pose,.65,1.56)}
export function driverRoute(lead:TowBody,follow:TowBody){return [...routeToHitch(lead,follow).reverse(),driverDoor(lead)]}
/** Test-only initial alignment: select legal poses on the bundled genuine
 * Vaduz road network; no terrain override, no mocked hulls or towing. Every
 * later movement and interaction uses the real shared authority. */
export function towingFixture(ids:readonly [string,string],original=false,blocked=false){
 const {world:w,scene}=naturalFleet();w.mobs=[];w.t=15000;w.settlement.day={rain:0,tempC:20,windX:0,windY:0};w.fixed=true
 for(const [i,id] of ids.entries()){w.players[id]=spawnHero(w,i?'medic':'mechanic',i);readyActor(w,id)}
 const lead=towBody(w,original?'van':w.roadVehicles!.find(v=>v.kind==='hatchback')!.id)!,follow=towBody(w,w.roadVehicles!.find(v=>v.kind==='boxtruck')!.id)!,wall=blocked?towBody(w,w.roadVehicles!.find(v=>v.kind==='coupe')!.id):undefined
 const s=w.store!;s.van.fuel=8000;s.items[s.equipment.auto_01].charge=80;s.items[s.equipment.auto_01].durability=100
 for(const body of [lead,follow])if(body.road){body.road.fuelMl=12000;body.road.condition=100;delete body.road.locked}
 const other=towBodies(w).filter(v=>v.id!==lead.id&&v.id!==follow.id&&v.id!==wall?.id),between=lead.physics.halfLength+follow.physics.halfLength+.15+1.85
 const roads=scene.map.roads.filter(r=>r.vehicle&&!r.bridge&&!r.link&&!r.tunnel&&!r.level&&r.width>=5.0&&distance(r.a,r.b)>8).sort((a,b)=>distance(b.a,b.b)-distance(a.a,a.b))
 // Prefer keyboard bearings near a genuine street. Wide roads and existing
 // open yards supply a real swept path; all hull tests remain exact map tests.
 const candidates=roads.flatMap(r=>{const length=distance(r.a,r.b),bearing=Math.atan2(r.b.y-r.a.y,r.b.x-r.a.x);return actualKeys.filter(k=>Math.min(Math.abs(normalizeYaw(Math.atan2(k.y,k.x)-bearing)),Math.abs(normalizeYaw(Math.atan2(k.y,k.x)-bearing-Math.PI)))<.60).flatMap(input=>[.22,.38,.50,.62,.78].flatMap(f=>[-1.2,0,1.2].map(offset=>({p:{x:r.a.x+(r.b.x-r.a.x)*f-Math.sin(bearing)*offset,y:r.a.y+(r.b.y-r.a.y)*f+Math.cos(bearing)*offset},input}))))})
 // Broader genuine parking/yard search if diagonal road orientation prevents
 // a keyboard-aligned path. Still exact OSM geometry, no new roads.
 const more=roads.slice(0,200).flatMap(r=>[.3,.5,.7].flatMap(f=>actualKeys.map(input=>({p:{x:r.a.x+(r.b.x-r.a.x)*f,y:r.a.y+(r.b.y-r.a.y)*f},input}))))
 const rejected={start:0,straight:0,third:0,foot:0,end:0,context:0};for(const a of [...candidates,...more]){const yaw=Math.atan2(a.input.y,a.input.x),l=pose(a.p,yaw),f=forward(l,-between);if(!legal(scene,lead,l,other)||!legal(scene,follow,f,other)||hullOverlap(l,lead.physics,f,follow.physics)){rejected.start++;continue}
  const total=blocked?0:6.3;let legalRoute=true
  for(let m=.0;m<=total+.01;m+=.30){const n=forward(l,m),q=forward(f,m);if(!legal(scene,lead,n,other)||!legal(scene,follow,q,other)){legalRoute=false;break}}
  if(!legalRoute){rejected.straight++;continue}
  const wpose=wall?pose(at(f,follow.physics.halfLength+wall.physics.halfLength+.36,follow.physics.halfWidth+wall.physics.halfWidth-.13),yaw):undefined
  if(wall&&wpose&&(!legal(scene,wall,wpose,other)||hullOverlap(wpose,wall.physics,l,lead.physics)||hullOverlap(wpose,wall.physics,f,follow.physics)||cableHitsHull(towHitch(lead,'rear',l),towHitch(follow,'front',f),wpose,wall.physics)||hullOverlap(wpose,wall.physics,forward(l,1),lead.physics)||!hullOverlap(wpose,wall.physics,forward(f,.45),follow.physics))){rejected.third++;continue}
  const lb={...lead,pose:l,road:lead.road?{...lead.road,...l}:undefined},fb={...follow,pose:f,road:follow.road?{...follow.road,...f}:undefined},path=driverRoute(lb,fb),hook=path[0],peer=at(l,-lead.physics.halfLength-.66,-Math.max(lead.physics.halfWidth,follow.physics.halfWidth)-1.12)
  // Same actual circular-foot clearance as roadHullContains (local .32m),
  // not a rotated .33m test square that falsely rejects every valid door.
  const footHull=(q:Position,p:Position&{yaw?:number},b:TowBody['physics'])=>{const z=localVehiclePoint(p,q);return Math.abs(z.x)<b.halfLength+.32&&Math.abs(z.y)<b.halfWidth+.32}
  const bodyHit=(q:Position)=>footHull(q,l,lead.physics)||footHull(q,f,follow.physics)||other.some(v=>footHull(q,v.pose,v.physics))
  if(![...path,peer].every(q=>clear(w,q)&&!bodyHit(q))||!path.slice(1).every((p,i)=>traversable(scene,w,path[i],p,'walk'))){rejected.foot++;continue}
  // Check paths for a real foot actor exiting the pair after driving.
  const end=driverRoute({...lb,pose:forward(l,5.3),road:lb.road?{...lb.road,...forward(l,5.3)}:undefined},{...fb,pose:forward(f,5.3)})
  if(!blocked&&(!end.every(q=>clear(w,q))||!end.slice(1).every((p,i)=>traversable(scene,w,end[i],p,'walk')))){rejected.end++;continue}
  const before=[{...lead.pose},{...follow.pose},{...wall?.pose},{x:w.players[ids[0]].x,y:w.players[ids[0]].y,level:w.players[ids[0]].level,track:w.players[ids[0]].track},{x:w.players[ids[1]].x,y:w.players[ids[1]].y,level:w.players[ids[1]].level,track:w.players[ids[1]].track}]
  Object.assign(lead.pose,l);Object.assign(follow.pose,f);if(wall&&wpose)Object.assign(wall.pose,wpose)
  Object.assign(w.players[ids[0]],hook);Object.assign(w.players[ids[1]],peer)
  const choice=towCandidate(w,ids[0]);if(choice?.leader.id!==lead.id||choice.follower.id!==follow.id){Object.assign(lead.pose,before[0]);Object.assign(follow.pose,before[1]);if(wall)Object.assign(wall.pose,before[2]);Object.assign(w.players[ids[0]],before[3]);Object.assign(w.players[ids[1]],before[4]);rejected.context++;continue}
  const cable=owned(s,ids[0],towCableDef)[0]??grant(w,ids[0],towCableDef);if(rootOf(s,cable).owner!==ids[0]){assert.equal(move(s,cable,personal(s,ids[0],'hands')).code,'');refresh(w,ids[0])}
  cable.durability=100
  return {world:w,scene,lead,follow,wall,hook,peer,path,input:a.input,cable,ids}
 }
 throw Error('Actual OSM clear aligned '+(original?'original ':'')+(blocked?'follower-blocked ':'')+'tow path missing '+JSON.stringify(rejected))
}
