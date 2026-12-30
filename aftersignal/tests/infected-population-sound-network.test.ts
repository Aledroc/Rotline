import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import test from 'node:test'
import {district,spawnHero,type Mob} from '../sim.ts'
import {populate} from '../infected/origin.ts'
import type {PopulationGroup} from '../infected/population.ts'
import {emit} from '../sound/events.ts'
import {hear} from '../sound/propagation.ts'
import {setOpen} from '../worldgen/scene.ts'
import {buildScene} from '../worldgen/loader.ts'
import {floorOf} from '../interiors/layout.ts'
import {cellId} from '../worldgen/spatial.ts'
import {roomTest} from './room.ts'

test('Дальний слух WS · сохранённый проём и личные вещи переживают аварийный рестарт',async()=>{
 const scene=buildScene('training'),w=district('training',scene),id=randomUUID()
 w.players[id]=spawnHero(w,'mechanic')
 Object.assign(w.players[id],{x:1500,y:1500})
 const plan=scene.plans.get(w.sites[3].plan!)!
 const side=plan.walls.find(e=>e.kind==='door'&&e.a.y===975)!
 setOpen(w,side,true)
 const body:Mob={x:1010,y:962,level:0,hp:70,cool:0,populationGroup:'15,15',populationSlot:0}
 populate(w,body,'resident')
 const group:PopulationGroup={id:'15,15',cell:'15,15',kind:'residential',budget:1,pending:[],dormant:[body],dead:[],heading:0,fatigue:0}
 w.mobs=[];w.t=499;w.population={version:1,groups:{[group.id]:group},last:0}
 emit(w,{x:1013.7,y:971,level:0,type:'shot',t:w.t,radius:32})
 const expected=hear(w,w.events.at(-1)!,body)!,root=body.lootRoot!,items=[...w.store!.roots[root].contents]
 assert.ok(expected.gate)
 const room=await roomTest(w,5267),leaks:string[]=[]
 try{
  const inspect=(wire:string)=>{if(wire.includes('"population"')||wire.includes('"arrivals"')||wire.includes('"sight"'))leaks.push(wire)}
  await room.join(id,'',inspect)
  await room.until(()=>!!room.read().population?.groups[group.id].goal,'Звук группы не сохранён')
  const before=room.read(),goal=before.population!.groups[group.id].goal!
  assert.equal(goal.gate,expected.gate)
  assert.equal(goal.x,expected.x)
  assert.equal(goal.y,expected.y)
  await room.restart()
  await room.join(id,'',inspect)
  const after=room.read(),saved=after.population!.groups[group.id]
  assert.deepEqual(saved.goal,goal)
  assert.equal(saved.dormant[0].uid,body.uid)
  assert.equal(saved.dormant[0].hp,70)
  assert.equal(saved.dormant[0].lootRoot,root)
  assert.deepEqual(after.store!.roots[root].contents,items)
  assert.deepEqual(leaks,[])
 }finally{await room.dispose()}
})

test('Дальний слух WS · разделённые участники сохраняют индивидуальные маршруты',async()=>{
 const scene=buildScene('training'),w=district('training',scene),id=randomUUID()
 w.players[id]=spawnHero(w,'mechanic')
 Object.assign(w.players[id],{x:1500,y:1500})
 const one:Mob={x:224,y:352,level:0,hp:70,cool:0,populationGroup:'3,5',populationSlot:0,arms:[45,0]}
 const two:Mob={x:700,y:352,level:0,hp:85,cool:0,populationGroup:'3,5',populationSlot:1,legs:[0,12]}
 populate(w,one,'resident');populate(w,two,'resident')
 const group:PopulationGroup={id:'3,5',cell:'3,5',kind:'sparse',budget:2,pending:[],dormant:[one,two],dead:[],heading:0,fatigue:0}
 w.mobs=[];w.t=499;w.population={version:1,groups:{[group.id]:group},last:0}
 emit(w,{x:288,y:352,level:0,type:'horn',t:w.t})
 emit(w,{x:764,y:352,level:0,type:'horn',t:w.t})
 const oneItems=[...w.store!.roots[one.lootRoot!].contents],twoItems=[...w.store!.roots[two.lootRoot!].contents]
 const room=await roomTest(w,5268),leaks:string[]=[]
 try{
  const inspect=(wire:string)=>{if(wire.includes('"population"')||wire.includes('"remoteGoal"'))leaks.push(wire)}
  await room.join(id,'',inspect)
  await room.until(()=>room.read().population?.groups[group.id].dormant[1].x===764,'Разделённые участники не переместились')
  await room.restart()
  await room.join(id,'',inspect)
  const saved=room.read(),bodies=saved.population!.groups[group.id].dormant
  assert.deepEqual(bodies.map(m=>m.uid),[one.uid,two.uid])
  assert.deepEqual(bodies.map(m=>m.x),[288,764])
  assert.deepEqual(bodies.map(m=>m.remoteGoal?.seq),[1,2])
  assert.deepEqual(bodies[0].arms,[45,0])
  assert.deepEqual(bodies[1].legs,[0,12])
  assert.deepEqual(saved.store!.roots[one.lootRoot!].contents,oneItems)
  assert.deepEqual(saved.store!.roots[two.lootRoot!].contents,twoItems)
  assert.deepEqual(leaks,[])
 }finally{await room.dispose()}
})

test('Дальний слух WS · личная память активного тела не передаётся клиенту',async()=>{
 const scene=buildScene('training'),w=district('training',scene),id=randomUUID()
 w.players[id]=spawnHero(w,'mechanic')
 Object.assign(w.players[id],{x:1040,y:940})
 const plan=scene.plans.get(w.sites[3].plan!)!
 const side=plan.walls.find(e=>e.kind==='door'&&e.a.y===975)!
 setOpen(w,side,true)
 const body:Mob={x:1010,y:962,level:0,hp:70,cool:0,populationGroup:'15,15',populationSlot:0}
 populate(w,body,'resident')
 const group:PopulationGroup={id:'15,15',cell:'15,15',kind:'residential',budget:1,pending:[],dormant:[],dead:[],heading:0,fatigue:0}
 w.mobs=[body];w.t=499;w.population={version:1,groups:{[group.id]:group},last:0}
 emit(w,{x:1013.7,y:971,level:0,type:'shot',t:w.t,radius:32})
 const room=await roomTest(w,5269),leaks:string[]=[]
 try{
  const inspect=(wire:string)=>{if(wire.includes('"remoteGoal"')||wire.includes('"population"'))leaks.push(wire)}
  const first=await room.join(id,'',inspect)
  await room.until(()=>!!room.read().mobs[0]?.remoteGoal,'Личная память не сохранена')
  const before=room.read().mobs[0].remoteGoal!
  assert.ok(before.gate)
  assert.equal(first.world!.mobs[0].remoteGoal,undefined)
  await room.restart()
  const next=await room.join(id,'',inspect)
  assert.deepEqual(room.read().mobs[0].remoteGoal,before)
  assert.equal(next.world!.mobs[0].remoteGoal,undefined)
  assert.deepEqual(leaks,[])
 }finally{await room.dispose()}
})

test('Дальний слух WS · переход по лестнице и вещи сохраняются после аварийного рестарта',async()=>{
 const scene=buildScene('training'),w=district('training',scene),id=randomUUID()
 w.players[id]=spawnHero(w,'mechanic')
 Object.assign(w.players[id],{x:1500,y:1500})
 const plan=scene.plans.get(w.sites[4].plan!)!
 const stair=floorOf(scene,plan)!.fixtures.find(v=>v.link)!
 const body:Mob={...stair.stand,level:1,hp:73,cool:0,populationSlot:0,arms:[12,0]}
 const cell=cellId(body);body.populationGroup=cell;populate(w,body,'resident')
 const group:PopulationGroup={id:cell,cell,kind:'residential',budget:1,pending:[],dormant:[body],dead:[],heading:0,fatigue:0}
 w.mobs=[];w.t=499;w.population={version:1,groups:{[cell]:group},last:0}
 const root=body.lootRoot!,items=[...w.store!.roots[root].contents]
 emit(w,{...stair.stand,type:'glass',radius:32,t:w.t})
 const room=await roomTest(w,5270),leaks:string[]=[]
 try{
  const inspect=(wire:string)=>{if(wire.includes('"nextLevel"')||wire.includes('"remoteGoal"')||wire.includes('"population"'))leaks.push(wire)}
  await room.join(id,'',inspect)
  await room.until(()=>room.read().population?.groups[cell].dormant[0]?.level===0,'Нет перехода по лестнице')
  await room.restart()
  await room.join(id,'',inspect)
  const saved=room.read(),restored=saved.population!.groups[cell].dormant[0]
  assert.equal(restored.uid,body.uid)
  assert.equal(restored.level,0)
  assert.equal(restored.hp,73)
  assert.deepEqual(restored.arms,[12,0])
  assert.equal(saved.store!.roots[root].where?.level,0)
  assert.deepEqual(saved.store!.roots[root].contents,items)
  assert.deepEqual(leaks,[])
 }finally{await room.dispose()}
})

test('Лестница WS · активный переход не раскрывает память и переживает рестарт',async()=>{
 const scene=buildScene('training'),w=district('training',scene),id=randomUUID()
 w.players[id]=spawnHero(w,'mechanic')
 const plan=scene.plans.get(w.sites[4].plan!)!
 const stair=floorOf(scene,plan)!.fixtures.find(v=>v.link)!
 Object.assign(w.players[id],stair.stand)
 const body:Mob={...stair.stand,level:1,hp:73,cool:0,arms:[12,0]}
 populate(w,body,'resident');w.mobs=[body]
 const root=body.lootRoot!,items=[...w.store!.roots[root].contents]
 emit(w,{...stair.stand,type:'glass',radius:32,t:w.t})
 const room=await roomTest(w,5271),leaks:string[]=[]
 try{
  const inspect=(wire:string)=>{if(wire.includes('"nextLevel"')||wire.includes('"heard"'))leaks.push(wire)}
  const first=await room.join(id,'',inspect)
  assert.equal(first.world!.mobs[0].heard,undefined)
  await room.until(()=>room.read().mobs[0]?.level===0,'Нет перехода активного заражённого')
  await room.restart()
  await room.join(id,'',inspect)
  const saved=room.read(),restored=saved.mobs[0]
  assert.equal(restored.uid,body.uid)
  assert.equal(restored.level,0)
  assert.deepEqual(restored.arms,[12,0])
  assert.equal(saved.store!.roots[root].where?.level,0)
  assert.deepEqual(saved.store!.roots[root].contents,items)
  assert.deepEqual(leaks,[])
 }finally{await room.dispose()}
})
