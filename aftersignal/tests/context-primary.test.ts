import test from 'node:test'
import assert from 'node:assert/strict'
import {fresh,hero,interaction,matchesPrimaryContext,door,action,type World} from '../sim.ts'

test('Server primary context · old door/body/actor cannot turn into a different E action',()=>{
 const w:World=fresh(),p=w.players.first=hero('mechanic')
 const q=w.players.second=hero('medic')
 w.mobs=[]
 Object.assign(p,door(w.sites[0]));Object.assign(q,p)
 const a=interaction(w,'first')!
 assert.equal(a.label,'Открыть дверь')
 assert.ok(matchesPrimaryContext(w,'first',a.context))
 // Another player opens the object between input and server validation.
 interaction(w,'second')!.run()
 const b=interaction(w,'first')!
 assert.equal(b.label,'Закрыть дверь')
 assert.notEqual(a.context,b.context)
 assert.equal(matchesPrimaryContext(w,'first',a.context),false)
 assert.equal(matchesPrimaryContext(w,'first',b.context),true)
 assert.equal(action(w,'first','KeyE',{x:0,y:0},false,undefined,Math.random,undefined,a.context),false)
 assert.equal(w.sites[0].open,true)
 // Same operation/name on another object is not the previous target.
 Object.assign(p,door(w.sites[2]))
 const c=interaction(w,'first')!
 assert.equal(c.label,'Открыть дверь')
 assert.notEqual(c.context,a.context)
 assert.equal(matchesPrimaryContext(w,'first',a.context),false)
 // Two bodies occupying the same point are still distinct identities.
 const corpse={x:p.x,y:p.y,level:0,bag:{drink_01:1}}
 w.dead=[{...corpse,root:'body-first'},{...corpse,root:'body-second'}]
 const d=interaction(w,'first')!
 assert.equal(d.label,'Поднять рюкзак')
 assert.ok(matchesPrimaryContext(w,'first',d.context))
 w.dead.shift()
 const e=interaction(w,'first')!
 assert.equal(e.label,d.label);assert.notEqual(e.context,d.context)
 assert.equal(matchesPrimaryContext(w,'first',d.context),false)
 // A new server-side job or invalid token cannot be canceled/triggered
 // accidentally by an old context-bearing tap.
 p.wake=10
 assert.equal(matchesPrimaryContext(w,'first',e.context),false)
 p.wake=0
 for(const invalid of [null,4,{},'x'.repeat(2049),undefined])assert.equal(matchesPrimaryContext(w,'first',invalid),false)
})


import {district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {floorOf} from '../interiors/layout.ts'
import {roomOptions,useRoom,workRoom,exactIntentOf} from '../interiors/actions.ts'

test('RoomUse exact choice rejects same-revision opposite radio action, including during timed work',()=>{
 const scene=buildScene('training'),w=district('training',scene),id='radio-context'
 const main=floorOf(scene,scene.plans.get(w.sites[0].plan!)!)!
 const fixture=main.fixtures.find(v=>v.kind==='radio')!
 assert.ok(fixture,'training main radio exists')
 const p=w.players[id]=spawnHero(w,'mechanic')
 Object.assign(p,fixture.stand);w.charge=100;w.radio=false
 const option=()=>roomOptions(w,id).find(o=>o.subject===fixture.id&&o.op==='listen')!
 const initial=option();assert.ok(initial&&!initial.reason)
 const old=exactIntentOf(initial);w.radio=true
 assert.equal(option().rev,old.rev);assert.notEqual(option().label,initial.label)
 assert.equal(useRoom(w,id,old),false);assert.equal(w.radio,true)
 assert.ok(useRoom(w,id,exactIntentOf(option())));assert.ok(p.job)
 w.radio=false;w.t=p.job!.until;assert.equal(workRoom(w,id,false),true)
 assert.ok(!p.job);assert.equal(w.radio,false)
})
