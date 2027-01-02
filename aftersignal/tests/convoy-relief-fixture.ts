import assert from 'node:assert/strict'
import {district,spawnHero,clear,visible} from '../sim.ts'
import {defaultRules,freeHands} from '../survival/model.ts'
import {buildScene} from '../worldgen/loader.ts'
import {readyActor} from '../inventory/state.ts'
import {roadCargoKey,roadCargoPoint,roadCargoRear} from '../inventory/road-cargo.ts'
import {roadHullContains} from '../worldgen/road-vehicle-state.ts'
import {nearVanHull} from '../worldgen/van-resources.ts'
import {removedWheel,wheelHardware} from '../worldgen/wheel-hardware-state.ts'
import {convoyRoute} from '../community/convoy.ts'
import {distance} from '../worldgen/spatial.ts'
import {metres} from '../worldgen/route.ts'
import {used,mass,verify} from '../inventory/ledger.ts'
import {traversable,type Position} from '../worldgen/scene.ts'

/** Actual fresh production rule path, genuine bundled OSM scenes only. No
 * event, crate, road vehicle or NPC manufactured by the test. Initial hero
 * stands are selected by actual ground/door/visibility requirements. */
export function convoyReliefFixture(ids:readonly [string,string]){
 const evidence:unknown[]=[]
 for(const key of ['osm-47.141,9.521~map','osm-47.231,9.546~map']){
  const scene=buildScene(key),w=district(key,scene,defaultRules(key)),s=w.store!,c=w.campaign.convoy
  evidence.push({key,workshop:w.sites[2]?.outside,minivans:w.roadVehicles?.filter(v=>v.kind==='minivan').map(v=>({id:v.id,x:v.x,y:v.y,actualCargoUsed:used(s,s.roots[roadCargoKey(v)]),direct:distance(v,w.sites[2]?.outside??w.sites[2])})),event:!!c})
  if(!c)continue
  assert.equal(scene.map.header.kind,'osm');assert.ok(!scene.map.header.testFixture)
  const v=w.roadVehicles!.find(v=>v.id===c.vehicle)!,root=s.roots[roadCargoKey(v)],rear=roadCargoRear(v),route=convoyRoute(w,rear,c.receiver)
  assert.ok(route&&route.length>=2,'actual production route remains valid after physical initialization');assert.equal(root.capacityMl,490000);assert.equal(root.maxLoadG,320000);assert.ok(used(s,root)<=490000&&mass(s,root)<=320000);assert.equal(c.rows.length,6);assert.ok(c.rows.every(row=>root.contents.includes(row.crate)&&s.items[row.crate].contents[0]===row.payload));assert.ok(removedWheel(s,v.id));assert.ok(s.items[wheelHardware(s,v.id)!.removed!.jack]);assert.ok(!v.locked&&!v.driver)
  // Peaceful isolated native mechanics scenario only, after genuine fresh
  // event eligibility succeeded with ordinary population in place.
  w.mobs=[];delete w.population;delete w.settlement.day
  const a=w.players[ids[0]]=spawnHero(w,'mechanic',0),b=w.players[ids[1]]=spawnHero(w,'mechanic',1);readyActor(w,ids[0]);readyActor(w,ids[1]);Object.assign(a,rear)
  const bAt=[.8,1,1.2].flatMap(d=>Array.from({length:16},(_,i):Position=>({x:c.driver.x+d*Math.cos(i*Math.PI/8),y:c.driver.y+d*Math.sin(i*Math.PI/8),level:0}))).find(p=>clear(w,p)&&distance(p,rear)>.8&&!nearVanHull(w,p,.36)&&!w.roadVehicles!.some(v=>roadHullContains(v,p,.36))&&visible(w,p,c.driver,false)&&traversable(scene,w,p,c.driver,'walk'))!
  assert.ok(bAt,'actual second player can approach driver');Object.assign(b,bAt);assert.ok(roadCargoPoint(w,ids[0],v));assert.equal(freeHands(a),2);assert.ok(verify(s))
  console.log('ROTLINE_CONVOY_FIXTURE '+JSON.stringify({region:key,vehicle:v.id,driver:c.driver,receiver:c.receiver,rear,bAt,routeMetres:metres(route),waypoints:route.length,cargoLitres:root.capacityMl/1000,used:used(s,root),seededLots:root.contents.length-6,crateIds:c.rows.map(r=>r.crate),payloadIds:c.rows.map(r=>r.payload),wheel:removedWheel(s,v.id),jack:wheelHardware(s,v.id)!.removed!.jack}))
  return {world:w,scene,v,c,root,rear,bAt,route}
 }
 assert.fail('No actual natural convoy; no synthetic vehicle or stock '+JSON.stringify(evidence))
}
