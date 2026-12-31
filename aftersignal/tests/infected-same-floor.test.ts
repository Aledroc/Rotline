import assert from 'node:assert/strict'
import test from 'node:test'
import {district,spawnHero,tick,type Mob} from '../sim.ts'
import {populationStep,type PopulationGroup} from '../infected/population.ts'
import {populate} from '../infected/origin.ts'
import {soundPortal} from '../infected/sound-route.ts'
import {emit} from '../sound/events.ts'
import {hear,propagate} from '../sound/propagation.ts'
import {restore} from '../persistence.ts'
import {worldFrame} from '../inventory/public.ts'
import {isOpen,setOpen,traversable} from '../worldgen/scene.ts'
import {cellId} from '../worldgen/spatial.ts'
import {scene,ward} from './ward.ts'
import {sameFloorFixture} from './same-floor-fixture.ts'

test('Q2.1 • same-floor sound leads through two actual doors; last portal and stock persist after restart',()=>{
 const {w,p,inputs}=ward(1)
 w.settlement.day={rain:0,tempC:16};Object.assign(p,{x:930,y:910,level:0})
 const f=sameFloorFixture(w,scene),body:Mob={...f.listener,hp:100,cool:0}
 populate(w,body,'resident');body.form='ordinary';w.mobs=[body]
 const stock=w.store!.roots[body.lootRoot!],items=[...stock.contents]
 const event={...f.source,type:'glass',radius:58,t:w.t}
 emit(w,event)
 const heard=hear(w,w.events.at(-1)!,body,true)!
 assert.deepEqual(heard.steps,f.arrival.steps)
 assert.ok(heard.steps!.every(s=>Math.hypot(s.x-f.source.x,s.y-f.source.y)>.05))
 assert.equal(hear(w,w.events.at(-1)!,body)?.steps,undefined)
 tick(w,inputs);assert.equal(body.heard?.steps?.length,2)
 // A public event has no hidden portal chain, and the original source is not
 // leaked through heard/remoteGoal, population or any extra frame field.
 assert.ok(!JSON.stringify(JSON.parse(worldFrame(w,'p')).mobs).includes('"steps"'))
 assert.equal(JSON.parse(worldFrame(w,'p')).mobs[0].heard,undefined)
 let n=0
 while(body.heard?.steps?.length===2&&n++<400){
  const before={...body};tick(w,inputs);assert.ok(traversable(scene,w,before,body))
 }
 assert.ok(n<400,'first physically traversed opening');assert.equal(body.heard?.steps,undefined)
 assert.equal(body.heard?.finishPortal?.finish,true);assert.ok(isOpen(w,f.gates[0]))
 assert.equal(w.geo!.changes[f.gates[1].id]?.broken,undefined)
 const next=restore(JSON.parse(JSON.stringify(w)),'training',scene),m=next.mobs[0]
 next.players.p.online=true
 assert.deepEqual(m.heard?.finishPortal,body.heard?.finishPortal)
 const final=m.heard!.finishPortal!,mid={x:final.x+final.toward!.x*.002,y:final.y+final.toward!.y*.002}
 for(let i=0;i<420&&m.heard?.finishPortal;i++){
  const before={...m};tick(next,inputs);assert.ok(traversable(scene,next,before,m))
 }
 assert.ok(isOpen(next,f.gates[1]),'second door physically opened')
 assert.equal(m.heard,undefined);assert.ok((m.x-mid.x)*final.toward!.x+(m.y-mid.y)*final.toward!.y>=.4)
 assert.equal(m.uid,body.uid);assert.deepEqual(next.store!.roots[stock.id].contents,items);assert.equal(next.store!.roots[stock.id].where!.x,m.x)
 assert.equal(next.mobs.length,1)
})
test('Q2.1 • off-screen pending or dormant participant keeps the private same-floor chain, respects closed door and completes exactly once',()=>{
 for(const mode of ['pending','dormant']){
  const w=district('training',scene),p=w.players.p=spawnHero(w,'mechanic')
  Object.assign(p,{x:1500,y:1500});w.mobs=[];w.settlement.day={rain:0,tempC:16}
  const f=sameFloorFixture(w,scene,true),id=cellId(f.listener)
  const group:PopulationGroup={id,cell:id,kind:'residential',budget:1,pending:mode==='pending'?[0]:[],dormant:[],dead:[],heading:0,fatigue:0}
  if(mode==='pending')group.pendingMembers={'0':{...f.listener,place:4}}
  else{
   const mob:Mob={...f.listener,hp:65,cool:0,populationGroup:id,populationSlot:0,arms:[12,0]}
   populate(w,mob,4);group.dormant=[mob]
  }
  w.population={version:1,groups:{[id]:group},last:0}
  w.t=1;emit(w,{...f.source,type:'glass',radius:58,t:1});populationStep(w)
  const actor=mode==='pending'?group.pendingMembers!['0']:group.dormant[0]
  const goal=()=>mode==='pending'?group.pendingMembers!['0'].goal:group.dormant[0].remoteGoal
  assert.equal(goal()?.steps?.length,2)
  const before={x:actor.x,y:actor.y,level:actor.level}
  w.t=500;populationStep(w);assert.deepEqual({x:actor.x,y:actor.y,level:actor.level},before)
  setOpen(w,f.gates[0],true)
  // Group hearing is retained in the participant's existing personal memory.
  w.t=1000;populationStep(w);assert.equal(goal()?.steps,undefined);assert.equal(goal()?.finishPortal?.finish,true)
  assert.equal(goal()?.gate,f.gates[1].id)
  const invalid=JSON.parse(JSON.stringify(w)),bad=invalid.population.groups[id]
  const invalidFinal=mode==='pending'?bad.pendingMembers['0'].goal.finishPortal:bad.dormant[0].remoteGoal.finishPortal
  invalidFinal.toward.x=2
  assert.throws(()=>restore(invalid,'training',scene),/Поврежд|Потеряны вещи заражённого/)
  const save=restore(JSON.parse(JSON.stringify(w)),'training',scene),g=save.population!.groups[id]
  save.players.p.online=true
  const moved=mode==='pending'?g.pendingMembers!['0']:g.dormant[0]
  const current=()=>mode==='pending'?g.pendingMembers!['0'].goal:g.dormant[0].remoteGoal
  assert.equal(current()?.finishPortal?.finish,true)
  setOpen(save,f.gates[1],true)
  const portal=soundPortal(save,current()!.finishPortal!)!
  save.t=1500;populationStep(save)
  assert.equal(current(),undefined);assert.deepEqual({x:moved.x,y:moved.y,level:moved.level},portal.far)
  // No duplicate spawned body or extra stock; final step is consumed.
  assert.equal(g.pending.length+g.dormant.length+g.dead.length,1);assert.equal(save.mobs.length,0)
  if(mode==='dormant'){
   const body=g.dormant[0];assert.equal(body.hp,65);assert.deepEqual(body.arms,[12,0]);assert.equal(save.store!.roots[body.lootRoot!].where!.x,body.x)
   assert.ok(body.remoteConsumed)
  }
  save.t=2000;populationStep(save);assert.equal(current(),undefined)
 }
})
