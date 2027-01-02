import assert from 'node:assert/strict'
import {dormantDoorFixture,ids} from '../tests/dormant-door-fixture.ts'
import {roomOptions,useRoom} from '../interiors/actions.ts'
import {tick} from '../sim.ts'
import {distance} from '../worldgen/spatial.ts'
import {change,isOpen,pointOf,bindScene} from '../worldgen/scene.ts'
import {nextSoundGoal} from '../infected/sound-route.ts'
import {restore} from '../persistence.ts'
function start(strength=0){
 const f=dormantDoorFixture(),{world:w,scene,mob,route,inputs}=f,root=mob.lootRoot,items=[...w.store.roots[root].contents]
 if(strength)change(w,route.door.id,{strength})
 const action=roomOptions(w,ids[0]).find(o=>o.subject===route.pane.id&&o.op==='smash'&&!o.reason)
 assert(action&&useRoom(w,ids[0],{subject:action.subject,op:action.op,rev:action.rev}))
 while(w.players[ids[0]].job&&w.t<40)tick(w,inputs)
 assert(w.geo.changes[route.pane.id]?.broken&&mob.remoteGoal?.gate===route.door.id&&w.mobs.length===0)
 while(w.t<35)tick(w,inputs)
 assert.equal(w.geo.changes[route.door.id]?.doorDamage??0,0,'near actual online source cannot cause dormant door hit')
 function leave(){w.players[ids[0]].online=false;inputs.delete(ids[0])}
 leave()
 return {...f,root,items,leave,disconnected:w.t}
}
function hits(w,route,inputs,limit){
 const list=[];let prior=w.geo.changes[route.door.id]?.rev??0
 for(let i=0;i<limit&&!isOpen(w,route.door);i++){
  tick(w,inputs);const state=w.geo.changes[route.door.id]??{},rev=state.rev??0
  if(rev!==prior){list.push({t:w.t,damage:state.doorDamage??0,strength:state.strength??0,broken:!!state.broken});prior=rev}
 }
 return list
}
const ordinary=start(),{world:w,mob,route,inputs,root,items,scene}=ordinary
// Isolated focused save guard: an exact already-advanced local step of the
// SAME genuine heard route must never be dragged back to the older gate.
// This is derived from the actual receipt via the native helper, not a
// fabricated audible target, and is never injected into the live browser.
const advancedWorld=structuredClone(w);bindScene(advancedWorld,scene)
const advancedBody=advancedWorld.population.groups[ordinary.group.id].dormant[0],advanced=nextSoundGoal(advancedBody.remoteGoal,w.t+160)
assert(advanced?.gate===route.pane.id&&advanced.seq===advancedBody.remoteGoal.seq)
advancedBody.heard=advanced
assert.deepEqual(hits(advancedWorld,route,inputs,140),[]);assert.equal(advancedBody.heard.gate,route.pane.id)
const a=hits(w,route,inputs,250)
assert.deepEqual(a.map(s=>s.damage),[1,2,3,4])
assert(a[0].t>=ordinary.disconnected+20&&a.slice(1).every((v,i)=>v.t-a[i].t===30)&&a.at(-1).broken)
assert(distance(mob,route.body)<.001&&w.mobs.length===0&&w.population.groups[ordinary.group.id].dormant[0]===mob&&!mob.heard,'actual remote work never overwrites fresh local activation memory')
assert.deepEqual(w.store.roots[root].contents,items);const beforeCross={...mob}
while(w.t<500)tick(w,inputs)
const mid=pointOf(route.door),afterCross=distance(beforeCross,mob)
assert(afterCross>1.2&&mob.remoteGoal?.gate===route.pane.id&&distance(w.store.roots[root].where,mob)<.001,'actual old sampled, verified physical open portal crossing after break')
assert.deepEqual(w.store.roots[root].contents,items)
const reinforced=start(20),b=hits(reinforced.world,reinforced.route,reinforced.inputs,260)
assert.deepEqual(b.map(s=>[s.strength,s.damage]),[[10,0],[0,0],[0,1],[0,2],[0,3],[0,4]])
assert(b.slice(1).every((v,i)=>v.t-b[i].t===30),'actual shared native reinforcement absorption and cadence')
const paused=start(),pw=paused.world,pr=paused.route
while(!(pw.geo.changes[pr.door.id]?.doorDamage)&&pw.t<100)tick(pw,paused.inputs)
const first=pw.t;assert.equal(pw.geo.changes[pr.door.id]?.doorDamage,1)
pw.players[ids[0]].online=true;paused.inputs.set(ids[0],{x:0,y:0,run:false,slow:false,viewRadius:256,nativeLivingView:true})
for(let i=0;i<35;i++)tick(pw,paused.inputs)
assert.equal(pw.geo.changes[pr.door.id]?.doorDamage,1,'actual near active cell handoff never hits while observed')
paused.leave();const left=pw.t
const resumed=hits(pw,pr,paused.inputs,220)
assert.equal(resumed[0]?.damage,2);assert(resumed[0].t>=left+20&&resumed.every((s,i)=>!i||s.t-resumed[i-1].t===30))
const restart=start(),rw=restart.world,rr=restart.route
while(!(rw.geo.changes[rr.door.id]?.doorDamage)&&rw.t<100)tick(rw,restart.inputs)
assert.equal(rw.geo.changes[rr.door.id].doorDamage,1);const savedTick=rw.t
const saved=restore(JSON.parse(JSON.stringify(rw)),rw.region,restart.scene)
saved.players[ids[1]].online=true
const restoredBody=saved.population.groups[restart.group.id].dormant[0]
assert.equal(restoredBody.uid,restart.mob.uid);assert.equal(restoredBody.lootRoot,restart.root);assert.equal(restoredBody.heard,undefined)
assert.deepEqual(saved.store.roots[restart.root].contents,restart.items)
const resumedSaved=hits(saved,rr,restart.inputs,250)
assert.deepEqual(resumedSaved.map(s=>s.damage),[2,3,4])
assert(resumedSaved[0].t>=savedTick+30&&resumedSaved.slice(1).every((v,i)=>v.t-resumedSaved[i].t===30),'recorded prior hit cannot be replayed or moved early after save')
console.log('ROTLINE_Q21_DORMANT_DOOR_FOCUS '+JSON.stringify({plan:route.plan,door:route.door.id,pane:route.pane.id,uid:mob.uid,source:ordinary.disconnected,ordinary:a,closedNearBefore:true,reinforced:b,paused:{first,left,resumed},restart:{savedTick,resumedSaved},actualCross:{tick:w.t,meters:afterCross,remaining:mob.remoteGoal?.gate},advancedLocalSameSeqGuard:true,sameRoot:true}))
