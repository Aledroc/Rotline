import assert from 'node:assert/strict'
import {district,spawnHero,clear,visible} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {floorOf,zoneAt} from '../interiors/layout.ts'
import {change,planAt,traversable,type Position} from '../worldgen/scene.ts'
import {distance} from '../worldgen/spatial.ts'
import {readyActor} from '../inventory/state.ts'
import {grant,rollDrops,refresh} from '../inventory/actors.ts'
import {rootOf,verify} from '../inventory/ledger.ts'
import {expire} from '../survival/lifecycle.ts'
import {day} from '../characters/growth.ts'

/** Actual previously verified Vaduz bedroom and ordinary open door, isolated
 * prior save. No generated memorial geometry, no injected record or mark. */
export function humanMemorialFixture(ids:readonly [string,string,string]){
 const [owner,peer,dead]=ids,scene=buildScene('osm-47.141,9.521~map'),w=district(scene.map.header.id,scene)
 assert.equal(scene.map.header.kind,'osm');assert.ok(!scene.map.header.testFixture)
 w.t=6*day+(720-1100+1440)%1440*50;w.mobs=[];delete w.settlement.day
 for(const [i,id] of ids.entries()){w.players[id]=spawnHero(w,'mechanic',i);readyActor(w,id)}
 const s=w.store!,a=w.players[owner],b=w.players[peer],victim=w.players[dead]
 const plan=scene.plans.get('osm/way/1056616220@0/0/0')!,floor=floorOf(scene,plan)!,room=plan.id+'/zone/8',door=floor.walls.find(v=>v.id===plan.id+'/partition/16'&&v.kind==='door')!
 assert.ok(plan&&floor&&door&&!floor.legacyFallback);change(w,door.id,{open:true})
 const bodyAt={x:1807.9385734170983,y:172.64677571679158,level:0},bAt={x:1808.4332035720702,y:172.45250526151747,level:0},outside={x:1807.9801726013266,y:174.09617887253245,level:0}
 for(const q of [bodyAt,bAt,outside])assert.ok(clear(w,q)&&planAt(scene,q)?.id===plan.id)
 assert.equal(zoneAt(floor,bodyAt).id,room);assert.equal(zoneAt(floor,bAt).id,room);assert.notEqual(zoneAt(floor,outside).id,room);assert.ok(traversable(scene,w,bAt,bodyAt,'walk')&&traversable(scene,w,bodyAt,outside,'walk'))
 const aAt=[1.05,1.2,.9].flatMap(d=>Array.from({length:16},(_,i):Position=>({x:bodyAt.x+d*Math.cos(i*Math.PI/8),y:bodyAt.y+d*Math.sin(i*Math.PI/8),level:0}))).find(q=>clear(w,q)&&zoneAt(floor,q).id===room&&distance(q,bAt)>.65&&visible(w,q,bodyAt,false)&&traversable(scene,w,q,bodyAt,'walk'))!
 assert.ok(aAt,'actual separate donor stand in same room');Object.assign(a,aAt);Object.assign(b,bAt);Object.assign(victim,bodyAt)
 expire(w,dead);victim.online=false
 const body=w.dead.find(v=>v.record===victim.vital.deceased)!,root=s.roots[body.root!],record=w.settlement.records.find(v=>v.key===body.record)!
 assert.ok(body.root&&body.record&&record&&!record.turn&&!record.marked&&!root.unavailable)
 const aChalk=grant(w,owner,'utility_03'),bChalk=grant(w,peer,'utility_03');assert.equal(rootOf(s,aChalk).owner,owner);assert.equal(rootOf(s,bChalk).owner,peer)
 rollDrops(w);refresh(w,owner);refresh(w,peer);assert.ok(verify(s))
 console.log('ROTLINE_HUMAN_MEMORIAL_FIXTURE '+JSON.stringify({region:w.region,plan:plan.id,room,door:door.id,bodyAt,aAt,bAt,outside,body:root.id,record:record.key,diary:record.diary,chalk:[aChalk.id,bChalk.id]}))
 return {w,scene,plan,floor,room,door,bodyAt,aAt,bAt,outside,body,root,record,aChalk,bChalk,contents:root.contents.slice()}
}
