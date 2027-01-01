import assert from 'node:assert/strict'
import {clear,spawnHero,visible,type World} from '../sim.ts'
import {readyActor} from '../inventory/state.ts'
import {grant,owned,personal,refresh} from '../inventory/actors.ts'
import {move,rootOf} from '../inventory/ledger.ts'
import {roadDoorPoint} from '../worldgen/road-control.ts'
import {naturalFleet,actualKeys,distance} from './road-density-fixture.ts'
import {hullOverlap,roadHullContains,roadBounds,type RoadVehicle} from '../worldgen/road-vehicle-state.ts'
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
 const s=w.store!;s.van.fuel=8000;s.items[s.equipment.auto_01].charge=80
 for(const body of [lead,follow])if(body.road){body.road.fuelMl=12000;body.road.condition=100;delete body.road.locked}
 const other=towBodies(w).filter(v=>v.id!==lead.id&&v.id!==follow.id&&v.id!==wall?.id),between=lead.physics.halfLength+follow.physics.halfLength+.15+1.85
 const roads=scene.map.roads.filter(r=>r.vehicle&&!r.bridge&&!r.link&&!r.tunnel&&!r.level&&r.width>=5.0&&distance(r.a,r.b)>8).sort((a,b)=>distance(b.a,b.b)-distance(a.a,a.b))
 // Prefer keyboard bearings near a genuine street. Wide roads and existing
 // open yards supply a real swept path; all hull tests remain exact map tests.
 const candidates=roads.flatMap(r=>{const length=distance(r.a,r.b),bearing=Math.atan2(r.b.y-r.a.y,r.b.x-r.a.x);return actualKeys.filter(k=>Math.min(Math.abs(normalizeYaw(Math.atan2(k.y,k.x)-bearing)),Math.abs(normalizeYaw(Math.atan2(k.y,k.x)-bearing-Math.PI)))<.60).flatMap(input=>[.22,.38,.50,.62,.78].flatMap(f=>[-1.2,0,1.2].map(offset=>({p:{x:r.a.x+(r.b.x-r.a.x)*f-Math.sin(bearing)*offset,y:r.a.y+(r.b.y-r.a.y)*f+Math.cos(bearing)*offset},input}))))})
 // Broader genuine parking/yard search if diagonal road orientation prevents
 // a keyboard-aligned path. Still exact OSM geometry, no new roads.
 const more=roads.slice(0,200).flatMap(r=>[.3,.5,.7].flatMap(f=>actualKeys.map(input=>({p:{x:r.a.x+(r.b.x-r.a.x)*f,y:r.a.y+(r.b.y-r.a.y)*f},input}))))
 for(const a of [...candidates,...more]){const yaw=Math.atan2(a.input.y,a.input.x),l=pose(a.p,yaw),f=forward(l,-between);if(!legal(scene,lead,l,other)||!legal(scene,follow,f,other)||hullOverlap(l,lead.physics,f,follow.physics))continue
  const total=blocked?0:6.3;let legalRoute=true
  for(let m=.0;m<=total+.01;m+=.30){const n=forward(l,m),q=forward(f,m);if(!legal(scene,lead,n,other)||!legal(scene,follow,q,other)){legalRoute=false;break}}
  if(!legalRoute)continue
  const wpose=wall?pose(at(f,follow.physics.halfLength+wall.physics.halfLength+.36,follow.physics.halfWidth+wall.physics.halfWidth-.13),yaw):undefined
  if(wall&&wpose&&(!legal(scene,wall,wpose,other)||hullOverlap(wpose,wall.physics,l,lead.physics)||hullOverlap(wpose,wall.physics,f,follow.physics)||cableHitsHull(towHitch(lead,'rear',l),towHitch(follow,'front',f),wpose,wall.physics)||hullOverlap(wpose,wall.physics,forward(l,1),lead.physics)||!hullOverlap(wpose,wall.physics,forward(f,.45),follow.physics)))continue
  const lb={...lead,pose:l,road:lead.road?{...lead.road,...l}:undefined},fb={...follow,pose:f,road:follow.road?{...follow.road,...f}:undefined},path=driverRoute(lb,fb),hook=path[0],peer=at(l,-lead.physics.halfLength-.66,-Math.max(lead.physics.halfWidth,follow.physics.halfWidth)-1.12)
  const bodyHit=(q:Position)=>hullOverlap({...q,yaw:0},{halfLength:.33,halfWidth:.33},l,lead.physics)||hullOverlap({...q,yaw:0},{halfLength:.33,halfWidth:.33},f,follow.physics)||other.some(v=>hullOverlap({...q,yaw:0},{halfLength:.33,halfWidth:.33},v.pose,v.physics))
  if(![...path,peer].every(q=>clear(w,q)&&!bodyHit(q))||!path.slice(1).every((p,i)=>traversable(scene,w,path[i],p,'walk')))continue
  // Check paths for a real foot actor exiting the pair after driving.
  const end=driverRoute({...lb,pose:forward(l,5.3),road:lb.road?{...lb.road,...forward(l,5.3)}:undefined},{...fb,pose:forward(f,5.3)})
  if(!blocked&&(!end.every(q=>clear(w,q))||!end.slice(1).every((p,i)=>traversable(scene,w,end[i],p,'walk'))))continue
  Object.assign(lead.pose,l);Object.assign(follow.pose,f);if(wall&&wpose)Object.assign(wall.pose,wpose)
  Object.assign(w.players[ids[0]],hook);Object.assign(w.players[ids[1]],peer)
  const choice=towCandidate(w,ids[0]);if(choice?.leader.id!==lead.id||choice.follower.id!==follow.id)continue
  const cable=owned(s,ids[0],towCableDef)[0]??grant(w,ids[0],towCableDef);if(rootOf(s,cable).owner!==ids[0]){assert.equal(move(s,cable,personal(s,ids[0],'hands')).code,'');refresh(w,ids[0])}
  cable.durability=100
  return {world:w,scene,lead,follow,wall,hook,peer,path,input:a.input,cable,ids}
 }
 throw Error('Actual OSM clear aligned '+(original?'original ':'')+(blocked?'follower-blocked ':'')+'tow path missing')
}
