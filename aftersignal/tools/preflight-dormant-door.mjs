import assert from 'node:assert/strict'
import {dormantDoorFixture,ids} from '../tests/dormant-door-fixture.ts'
import {roomOptions,useRoom} from '../interiors/actions.ts'
import {tick} from '../sim.ts'
import {distance} from '../worldgen/spatial.ts'
import {isOpen,traversable} from '../worldgen/scene.ts'
import {restore} from '../persistence.ts'
const f=dormantDoorFixture(),{world:w,scene,group,mob,route,inputs}=f,uid=mob.uid,root=mob.lootRoot,oldItems=[...w.store.roots[root].contents],p=w.players[ids[0]]
const action=roomOptions(w,ids[0]).find(o=>o.subject===route.pane.id&&o.op==='smash'&&!o.reason)
assert(action&&useRoom(w,ids[0],{subject:action.subject,op:action.op,rev:action.rev}), 'real native context action')
assert(p.job?.subject===route.pane.id&&p.job?.op==='smash')
while(p.job&&w.t<40)tick(w,inputs)
assert(w.geo.changes[route.pane.id]?.broken,'actual timed native physical glass broken')
const cue=w.events.find(e=>e.type==='glass');assert(cue&&cue.radius===32)
const receipt=mob.remoteGoal;assert(receipt&&receipt.gate===route.door.id&&receipt.seq<=w.eventSerial&&!receipt.nextLevel&&receipt.until>w.t,'real existing group hearing receipt from genuine native glass action '+JSON.stringify({receipt,events:w.events}))
assert(group.dormant[0]===mob&&w.mobs.length===0&&!mob.heard,'known actual body is still dormant within18 of source')
assert(!isOpen(w,route.door)&&!w.geo.changes[route.door.id]?.doorDamage&&traversable(scene,w,mob,{...route.point,level:0},'vision')===false)
const signal=(w.population.signals??[]).find(s=>s.seq===receipt.seq);const arrival=signal?.arrivals?.[group.id]?.members?.['0'];assert(arrival?.gate===route.door.id)
const afterAction={tick:w.t,cue,receipt,arrival,doorDamage:w.geo.changes[route.door.id]?.doorDamage??0}
p.online=false;inputs.delete(ids[0]) // isolated baseline simulation of observed disconnect, real native later
while(w.t<500)tick(w,inputs)
const saved=restore(JSON.parse(JSON.stringify(w)),w.region,scene),body=saved.population.groups[group.id].dormant[0]
assert(body.uid===uid&&body.lootRoot===root&&distance(body,route.body)<.001&&saved.mobs.length===0&&body.remoteGoal?.gate===route.door.id)
assert.deepEqual(saved.store.roots[root].contents,oldItems)
assert(!isOpen(saved,route.door)&&(saved.geo.changes[route.door.id]?.doorDamage??0)===0,'actual current parent dormant known body stays behind genuine closed obstacle')
console.log('ROTLINE_Q21_DORMANT_DOOR_PREFLIGHT '+JSON.stringify({plan:route.plan,door:route.door.id,pane:route.pane.id,body:route.body,near:route.near,far:route.far,point:route.point,cost:route.cost,loss:route.loss,sourceDistance:distance(route.near,route.body),farDistance:distance(route.far,route.body),actualTimedAction:afterAction,baselineTick:saved.t,baselineDamage:saved.geo.changes[route.door.id]?.doorDamage??0,knownUid:uid,rootPreserved:true,actualDormant:true}))
