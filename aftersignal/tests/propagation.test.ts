import assert from 'node:assert/strict'
import test from 'node:test'
import {emit,newCues} from '../sound/events.ts'
import {hear,propagate} from '../sound/propagation.ts'
import {worldFrame,commonFrame} from '../inventory/public.ts'
import {floorOf} from '../interiors/layout.ts'
import {pointOf,setOpen,traversable} from '../worldgen/scene.ts'
import {distance} from '../worldgen/spatial.ts'
import {scene,ward} from './ward.ts'
import {tick,type Mob} from '../sim.ts'
import {restore} from '../persistence.ts'

test('Слух заражённого · запоминает доступный проём и не раскрывает цель клиенту',()=>{
 for(const opened of [false,true]){
  const {w,p,inputs}=ward(1)
  const plan=scene.plans.get(w.sites[3].plan!)!
  const heavy=floorOf(scene,plan)!.walls.find(e=>e.heavy)!
  const side=plan.walls.find(e=>e.kind==='door'&&e.a.y===975)!
  setOpen(w,side,opened)
  Object.assign(p,{x:1013.7,y:971})
  const z:Mob={x:1010,y:966,hp:100,cool:0}
  w.mobs=[z]
  emit(w,{x:p.x,y:p.y,type:'shot',t:w.t,radius:58})
  tick(w,inputs)
  assert.ok(z.heard)
  assert.ok(distance(z.heard,pointOf(opened?side:heavy))<.01)
  assert.equal(JSON.parse(worldFrame(w,'p')).mobs[0].heard,undefined)
 }
})

test('Слух заражённого · старый неслышимый звук не появляется после открытия двери',()=>{
 const {w,p,inputs}=ward(1)
 const plan=scene.plans.get(w.sites[3].plan!)!
 const side=plan.walls.find(e=>e.kind==='door'&&e.a.y===975)!
 Object.assign(p,{x:1013.7,y:971})
 const z:Mob={x:1010,y:966,hp:100,cool:0}
 w.mobs=[z]
 emit(w,{x:p.x,y:p.y,type:'shot',t:w.t,radius:22})
 tick(w,inputs)
 assert.equal(z.heard,undefined)
 setOpen(w,side,true)
 tick(w,inputs)
 assert.equal(z.heard,undefined)
 emit(w,{x:p.x,y:p.y,type:'shot',t:w.t,radius:22})
 tick(w,inputs)
 assert.ok(z.heard)
 assert.ok(distance(z.heard,pointOf(side))<.01)
})

test('Слух заражённого · доходит до бокового входа по проходимому маршруту',()=>{
 const {w,p,inputs}=ward(1)
 const plan=scene.plans.get(w.sites[3].plan!)!
 const side=plan.walls.find(e=>e.kind==='door'&&e.a.y===975)!
 setOpen(w,side,true)
 Object.assign(p,{x:1013.7,y:971})
 const z:Mob={x:1010,y:966,hp:100,cool:0}
 w.mobs=[z]
 emit(w,{x:p.x,y:p.y,type:'shot',t:w.t,radius:58})
 let visited=false
 for(let i=0;i<120;i++){
  const before={...z}
  tick(w,inputs)
  if(i===0)assert.equal(z.heard?.gate,side.id)
  assert.ok(traversable(scene,w,before,z),'перемещение пересекает стену')
  // Investigation now continues after the first actual opening instead
  // of waiting forever beside it. Require the original reachable waypoint.
  if(distance(z,pointOf(side))<1)visited=true
 }
 assert.ok(visited,'заражённый достиг бокового входа')
})

test('Слух заражённого · память и обработанное событие сохраняются при перезапуске',()=>{
 const {w,p,inputs}=ward(1)
 const plan=scene.plans.get(w.sites[3].plan!)!
 const side=plan.walls.find(e=>e.kind==='door'&&e.a.y===975)!
 setOpen(w,side,true)
 Object.assign(p,{x:1013.7,y:971})
 const z:Mob={x:1010,y:966,hp:100,cool:0}
 w.mobs=[z]
 emit(w,{x:p.x,y:p.y,type:'shot',t:w.t,radius:58})
 tick(w,inputs)
 const saved=JSON.parse(JSON.stringify(w))
 const next=restore(saved,'training',scene)
 assert.deepEqual(next.mobs[0].heard,z.heard)
 assert.equal(next.mobs[0].heardSeq,z.heardSeq)
 next.players.p.online=true
 tick(next,inputs)
 assert.equal(next.mobs[0].heard?.until,z.heard?.until)
})

test('Акустика участка · при открытии боковой двери меняется направление выстрела',()=>{
 const {w,p,q}=ward()
 const plan=scene.plans.get(w.sites[3].plan!)!
 const heavy=floorOf(scene,plan)!.walls.find(e=>e.heavy)!
 const side=plan.walls.find(e=>e.kind==='door'&&e.a.y===975)!
 Object.assign(p,{x:1013.7,y:971})
 Object.assign(q,{x:1010,y:966})
 const shot={x:p.x,y:p.y,type:'shot',t:w.t,radius:58,emitter:'p'}
 const closed=propagate(w,p,q,58)!
 assert.equal(closed.gate,heavy.id)
 assert.equal(closed.loss,15)
 assert.ok(distance(closed,pointOf(heavy))<.01)
 assert.equal(propagate(w,p,q,22),undefined)
 emit(w,shot)
 const collect=newCues()
 const frame=()=>JSON.parse(worldFrame(w,'q'))
 const first=collect(frame().events)
 assert.equal(first.length,1)
 assert.equal(first[0].indirect,true)
 assert.equal(first[0].emitter,undefined)
 assert.equal(commonFrame(w).includes('"events"'),false)
 assert.ok(distance(first[0],pointOf(heavy))<.01)
 setOpen(w,side,true)
 const opened=propagate(w,p,q,22)!
 assert.equal(opened.gate,side.id)
 assert.equal(opened.loss,4)
 assert.ok(opened.cost<closed.cost)
 assert.equal(collect(frame().events).length,0)
 emit(w,shot)
 const [second]=collect(frame().events)
 assert.ok(distance(second,pointOf(side))<.01)
 assert.equal(second.loss,4)
 assert.equal(JSON.parse(worldFrame(w,'p')).events[0].cost,0)
})

test('Кэш акустики · состояние двери и координаты источника учитываются заново',()=>{
 const {w,p,q}=ward()
 const plan=scene.plans.get(w.sites[3].plan!)!
 const heavy=floorOf(scene,plan)!.walls.find(e=>e.heavy)!
 const side=plan.walls.find(e=>e.kind==='door'&&e.a.y===975)!
 Object.assign(p,{x:1013.7,y:971})
 Object.assign(q,{x:1010,y:966})
 const cue={seq:1,x:p.x,y:p.y,type:'shot',t:w.t,radius:58}
 assert.equal(hear(w,cue,q)?.gate,heavy.id)
 setOpen(w,side,true)
 assert.equal(hear(w,cue,q)?.gate,side.id)
 cue.x=q.x;cue.y=q.y
 assert.equal(hear(w,cue,q)?.cost,0)
 setOpen(w,side,false)
 cue.x=p.x;cue.y=p.y
 assert.equal(hear(w,cue,q)?.gate,heavy.id)
})

test('Акустика · обратный обход сохраняет затухание при смене двери и погоды',()=>{
 const {w}=ward()
 const plan=scene.plans.get(w.sites[3].plan!)!
 const side=plan.walls.find(e=>e.kind==='door'&&e.a.y===975)!
 const a={x:1013.7,y:971,level:0},b={x:1010,y:966,level:0}
 for(const rain of [0,1])for(const open of [false,true,false]){
  w.settlement.day={rain,tempC:16};setOpen(w,side,open)
  const forward=propagate(w,a,b,58)!,reverse=propagate(w,b,a,58)!
  assert.ok(forward&&reverse)
  assert.ok(Math.abs(forward.cost-reverse.cost)<1e-6)
  assert.equal(forward.loss,reverse.loss)
 }
})

test('Акустика больницы · дальность, обход стены, лестница и дождь на улице',()=>{
 const {w}=ward()
 const a={x:1103,y:996.5},b={x:1103,y:998.5}
 assert.equal(propagate(w,a,b,9),undefined)
 assert.equal(propagate(w,a,b,10)?.cost,9)
 const detour=propagate(w,{...a,x:1101},{...b,x:1101},13)!
 assert.ok(detour.cost>11&&detour.cost<12)
 assert.equal(detour.x,1103)
 const f=floorOf(scene,scene.plans.get(w.sites[4].plan!))!
 const step=f.fixtures.find(v=>v.link)!.stand
 assert.equal(propagate(w,step,{...step,level:1},4)?.cost,3)
 const outside={x:900,y:911},near={x:904,y:911}
 assert.equal(propagate(w,outside,near,5)?.cost,4)
 w.settlement.day={rain:1,tempC:16}
 assert.equal(propagate(w,outside,near,5),undefined)
 assert.equal(propagate(w,outside,near,8)?.cost,7)
 assert.equal(propagate(w,a,b,10)?.cost,9)
})
