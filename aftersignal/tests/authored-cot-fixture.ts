import assert from 'node:assert/strict'
import {district,spawnHero,clear,canSleep,visible} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {floorOf,zoneAt} from '../interiors/layout.ts'
import {nearbyFixtures} from '../interiors/actions.ts'
import {change,planAt} from '../worldgen/scene.ts'
import {readyActor} from '../inventory/state.ts'
import {day} from '../characters/growth.ts'

/** Actual pinned same house and authored ordinary cot previously confirmed
 * in Q2.8 sanitation. Clean isolated prior save (no dead/food fixture). */
export function authoredCotFixture(ids:readonly [string,string]){
 const [owner,peer]=ids,scene=buildScene('osm-47.141,9.521~map'),w=district(scene.map.header.id,scene)
 assert.equal(scene.map.header.kind,'osm');assert.ok(!scene.map.header.testFixture)
 const plan=scene.plans.get('osm/way/1056616220@0/0/0')!,f=floorOf(scene,plan)!,bed=f.fixtures.find(v=>v.id===plan.id+'/zone/8/slot/0')!
 assert.ok(bed?.kind==='cot'&&!bed.binding);const door=f.walls.find(v=>v.id===plan.id+'/partition/16')!;assert.equal(door.kind,'door')
 change(w,door.id,{open:true})
 w.t=6*day+(720-1100+1440)%1440*50;w.mobs=[];delete w.settlement.day
 for(const [i,id] of ids.entries()){w.players[id]=spawnHero(w,'mechanic',i);readyActor(w,id)}
 const sleepAt={x:1809.1739993207484,y:171.42051981105902,level:0},peerAt={x:1808.4332035720702,y:172.45250526151747,level:0}
 const a=w.players[owner],b=w.players[peer]
 Object.assign(a,sleepAt,{alertness:35,energy:65});Object.assign(b,peerAt,{alertness:50,energy:70})
 assert.ok(clear(w,a)&&clear(w,b)&&planAt(scene,a)?.id===plan.id&&planAt(scene,b)?.id===plan.id)
 assert.equal(zoneAt(f,a).id,bed.room);assert.equal(zoneAt(f,b).id,bed.room)
 assert.equal(nearbyFixtures(w,a).find(v=>v.kind==='cot'&&!v.binding)?.id,bed.id)
 assert.ok(canSleep(w,a)&&visible(w,b,a,false))
 console.log('ROTLINE_ACTUAL_COT_FIXTURE '+JSON.stringify({plan:plan.id,bed:bed.id,room:bed.room,door:door.id,centre:bed.centre,front:bed.front,bounds:bed.bounds,sleepAt,peerAt}))
 return {w,scene,plan,f,bed,door,a,b,sleepAt,peerAt}
}
