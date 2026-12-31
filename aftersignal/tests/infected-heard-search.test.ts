import assert from 'node:assert/strict'
import test from 'node:test'
import {heardSearchFixture} from './heard-search-fixture.ts'
import {dist,tick,type World} from '../sim.ts'
import {traversable} from '../worldgen/scene.ts'
import {worldFrame} from '../inventory/public.ts'
import {emit} from '../sound/events.ts'
import {restore} from '../persistence.ts'
import {detect} from '../infected/perception.ts'

const until=(w:World,id:string,condition:()=>boolean,max=260)=>{
 const inputs=new Map([[id,{x:0,y:0,run:false,slow:false}]])
 for(let i=0;i<max&&!condition();i++)tick(w,inputs)
 assert.ok(condition(),'bounded simulated time exhausted')
}
test('Direct sound: individual physical investigation, no omniscient target, one durable state, new sound or sight interrupts',()=>{
 const {world:w,p,scene,id,source,bodies,seq,cell}=heardSearchFixture()
 const [a,b]=bodies,roots=bodies.map(m=>m.lootRoot!)
 until(w,id,()=>bodies.every(m=>m.sight?.soundSearch!==undefined))
 const first=a.sight!.soundSearch!,second=b.sight!.soundSearch!,from={x:a.x,y:a.y}
 for(const [m,state] of [[a,first],[b,second]] as const){
  assert.equal(m.sight!.investigatedSeq,seq);assert.equal(state.seq,seq);assert.deepEqual(state.origin,source)
  assert.ok(state.points.length>1&&state.points.length<=4);assert.ok(state.points.every(q=>dist(q,source)<=2.21))
  assert.equal(m.sight!.last,undefined);assert.equal(m.heard?.seq,seq,'population-layer receipt retained')
 }
 assert.notDeepEqual(first.points,second.points,'members do not share a single waypoint list')
 const projected=JSON.parse(worldFrame(w,id));assert.equal(projected.mobs.length,2);assert.ok(projected.mobs.every((m:Record<string,unknown>)=>!('sight' in m)&&!('heard' in m)&&!('soundSearch' in m)))
 const saved=restore(JSON.parse(JSON.stringify(w)),'training',scene);saved.players[id].online=true
 assert.deepEqual(saved.mobs[0].sight!.soundSearch,first);assert.deepEqual(saved.mobs[1].sight!.soundSearch,second)
 const copy=saved.mobs[0]
 // Unobserved player position is not read by the investigation. Bodies keep
 // their old actual origin and own points, despite the observer moving away.
 Object.assign(saved.players[id],{x:925,y:910})
 const inputs=new Map([[id,{x:0,y:0,run:false,slow:false}]])
 let furthest=0
 while(saved.t<first.until){
  const before={...copy};tick(saved,inputs);assert.ok(traversable(scene,saved,before,copy),'physical route only')
  furthest=Math.max(furthest,dist(copy,from));assert.ok(dist(copy,source)<=2.5);assert.equal(copy.sight!.last,undefined)
 }
 assert.ok(furthest>1.3,'actual search movement beyond initial sound');assert.equal(copy.sight!.soundSearch,undefined)
 assert.equal(copy.sight!.investigatedSeq,seq);assert.equal(saved.mobs.length,2);assert.equal(saved.population!.groups[cell].budget,2)
 for(const [i,m] of saved.mobs.entries()){assert.equal(m.lootRoot,roots[i]);assert.deepEqual(saved.store!.roots[roots[i]].contents,w.store!.roots[roots[i]].contents)}
 // A later direct cue cancels an old local investigation without resetting
 // authoritative perception or inventing a portal. Then actual sight supersedes it.
 emit(w,{x:a.x+3,y:a.y,level:0,type:'noise',radius:28,t:w.t})
 tick(w,inputs);assert.equal(a.heard?.seq,seq+1);assert.equal(a.sight!.soundSearch,undefined)
 until(w,id,()=>a.sight!.soundSearch?.seq===seq+1,160)
 Object.assign(p,{x:a.x+.9,y:a.y});a.sight!.yaw=0
 for(let i=0;i<40&&!a.sight!.last;i++){w.t++;detect(w,a)}
 assert.ok(a.sight!.last);assert.equal(a.sight!.soundSearch,undefined)
})
