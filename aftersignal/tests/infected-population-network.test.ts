import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import test from 'node:test'
import {district,spawnHero} from '../sim.ts'
import {restore} from '../persistence.ts'
import {buildScene} from '../worldgen/loader.ts'
import {roomTest} from './room.ts'
import {emit} from '../sound/events.ts'
import type {PopulationGroup} from '../infected/population.ts'
import {populate} from '../infected/origin.ts'
import type {Mob} from '../sim.ts'

test('Резерв WS · приватность, создание обитателей и сохранение после рестарта',async()=>{
 const scene=buildScene('training'),w=district('training',scene,{mode:'silence',spread:'normal'}),id=randomUUID()
 w.players[id]=spawnHero(w,'mechanic')
 const start=w.mobs.length,total=Object.values(w.population!.groups).reduce((n,g)=>n+g.budget,0)
 const room=await roomTest(w,5260),leaks:string[]=[]
 const inspect=(wire:string)=>{
  if(wire.includes('"population"')||wire.includes('"populationGroup"')||wire.includes('"populationSlot"')||wire.includes('"lootRoot"'))leaks.push('reserve')
 }
 try{
  const c=await room.join(id,'&mode=silence&spread=normal',inspect)
  await room.until(()=>c.world!.mobs.length>start,'Новые обитатели не активировались')
  await room.until(()=>room.read().mobs.length>start,'Активированное население не сохранено')
  const before=room.read(),target=before.mobs.find(z=>!w.mobs.some(first=>first.uid===z.uid))!
  assert.ok(target.uid&&target.lootRoot)
  assert.equal(before.store!.roots[target.lootRoot].unavailable,true)
  assert.equal(Object.values(before.population!.groups).reduce((n,g)=>n+g.budget,0),total)
  assert.ok(restore(before,'training',scene).population)
  await room.restart()
  const next=await room.join(id,'&mode=silence&spread=normal',inspect)
  assert.equal(next.world!.rules.mode,'silence')
  const after=room.read()
  const occupants=[...after.mobs,...Object.values(after.population!.groups).flatMap(g=>g.dormant)]
  const same=occupants.filter(z=>z.uid===target.uid)
  assert.equal(same.length,1)
  assert.equal(same[0].lootRoot,target.lootRoot)
  assert.equal(same[0].origin,target.origin)
  assert.equal(Object.values(after.population!.groups).reduce((n,g)=>n+g.budget,0),total)
  assert.ok(restore(after,'training',scene).population)
  assert.deepEqual(leaks,[])
 }finally{await room.dispose()}
})

test('Резерв WS · создание нового мира сразу учитывает выбранные правила',async()=>{
 const scene=buildScene('training'),fixture=district('training',scene),id=randomUUID()
 const room=await roomTest(fixture,5261,{newWorld:true})
 try{
  const c=await room.join(id,'&mode=silence&spread=strict')
  assert.deepEqual(c.world!.rules,{mode:'silence',spread:'strict'})
  await room.until(()=>room.read().population?.version===1,'Новый резерв не сохранён')
  const before=room.read()
  assert.equal(before.version,19)
  assert.ok(Object.values(before.population!.groups).some(g=>g.budget>0))
  await room.restart()
  const restored=await room.join(id,'&mode=silence&spread=strict')
  assert.deepEqual(restored.world!.rules,{mode:'silence',spread:'strict'})
  assert.ok(restore(room.read(),'training',scene).population)
 }finally{await room.dispose()}
})

test('Дальняя группа WS · путь к шуму сохраняется и не раскрывается клиенту',async()=>{
 const scene=buildScene('training'),w=district('training',scene),id=randomUUID()
 w.players[id]=spawnHero(w,'mechanic')
 Object.assign(w.players[id],{x:1500,y:1500})
 w.mobs=[];w.t=499
 const group:PopulationGroup={id:'3,5',cell:'3,5',kind:'sparse',budget:1,pending:[0],dormant:[],dead:[],heading:0,fatigue:0}
 w.population={version:1,groups:{[group.id]:group},last:0}
 emit(w,{x:288,y:352,level:0,t:w.t,type:'horn'})
 const room=await roomTest(w,5263),leaks:string[]=[]
 try{
  await room.join(id,'',wire=>{if(wire.includes('"population"')||wire.includes('"signals"'))leaks.push(wire)})
  await room.until(()=>room.read().population?.groups[group.id].cell==='4,5','Группа не сохранила маршрут')
  const before=room.read(),moved=before.population!.groups[group.id]
  assert.equal(moved.goal?.x,288)
  assert.equal(moved.fatigue,2)
  await room.restart()
  await room.join(id,'',wire=>{if(wire.includes('"population"')||wire.includes('"signals"'))leaks.push(wire)})
  const after=room.read()
  assert.deepEqual(after.population!.groups[group.id],moved)
  assert.ok(restore(after,'training',scene).population)
  assert.deepEqual(leaks,[])
 }finally{await room.dispose()}
})

test('Дальняя группа WS · раненный носитель и его вещи перемещаются и восстанавливаются вместе',async()=>{
 const scene=buildScene('training'),w=district('training',scene),id=randomUUID()
 w.players[id]=spawnHero(w,'mechanic')
 Object.assign(w.players[id],{x:1500,y:1500})
 w.mobs=[];w.t=499
 const body:Mob={x:224,y:352,hp:70,cool:0,arms:[45,0]}
 populate(w,body,'resident')
 const group:PopulationGroup={id:'3,5',cell:'3,5',kind:'sparse',budget:1,pending:[],dormant:[body],dead:[],heading:0,fatigue:0}
 body.populationGroup=group.id;body.populationSlot=0
 w.population={version:1,groups:{[group.id]:group},last:0}
 const items=[...w.store!.roots[body.lootRoot!].contents]
 emit(w,{x:288,y:352,level:0,t:w.t,type:'horn'})
 const room=await roomTest(w,5264)
 try{
  await room.join(id)
  await room.until(()=>room.read().population?.groups[group.id].cell==='4,5','Тело не переместилось')
  await room.restart()
  await room.join(id)
  const saved=room.read(),moved=saved.population!.groups[group.id].dormant[0]
  assert.equal(moved.uid,body.uid)
  assert.equal(moved.lootRoot,body.lootRoot)
  assert.equal(moved.origin,body.origin)
  assert.equal(moved.hp,70)
  assert.deepEqual(moved.arms,[45,0])
  assert.deepEqual({x:moved.x,y:moved.y},{x:288,y:352})
  assert.equal(saved.store!.roots[body.lootRoot!].where?.x,288)
  assert.deepEqual(saved.store!.roots[body.lootRoot!].contents,items)
  assert.ok(restore(saved,'training',scene).population)
 }finally{await room.dispose()}
})

test('Резерв WS · размер экрана сохраняет видимое тело и возвращает его до входа в кадр',async()=>{
 const scene=buildScene('training'),w=district('training',scene),id=randomUUID()
 w.players[id]=spawnHero(w,'mechanic')
 Object.assign(w.players[id],{x:224,y:352})
 const body:Mob={x:608,y:352,hp:70,cool:0}
 populate(w,body,'resident')
 const group:PopulationGroup={id:'9,5',cell:'9,5',kind:'sparse',budget:1,pending:[],dormant:[],dead:[],heading:0,fatigue:0}
 body.populationGroup=group.id;body.populationSlot=0
 w.mobs=[body];w.population={version:1,groups:{[group.id]:group},last:0}
 const room=await roomTest(w,5265)
 try{
  const c=await room.join(id)
  c.send({x:0,y:0,run:false,slow:false,viewRadius:400})
  await room.until(()=>c.world!.t>=10,'Нет тиков широкого экрана')
  assert.equal(c.world!.mobs.length,1)
  c.send({x:0,y:0,run:false,slow:false,viewRadius:256})
  await room.until(()=>c.world!.mobs.length===0,'Тело не выгрузилось за пределом экрана')
  c.send({x:0,y:0,run:false,slow:false,viewRadius:330})
  await room.until(()=>c.world!.mobs.length===1,'Тело не вернулось у границы экрана')
  assert.equal(c.world!.mobs[0].uid,body.uid)
  assert.equal(c.world!.mobs[0].hp,70)
 }finally{await room.dispose()}
})
