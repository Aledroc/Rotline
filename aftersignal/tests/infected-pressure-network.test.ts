import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import test from 'node:test'
import {district,spawnHero,type Mob} from '../sim.ts'
import {populate} from '../infected/origin.ts'
import type {PopulationGroup} from '../infected/population.ts'
import {buildScene} from '../worldgen/loader.ts'
import {roomTest} from './room.ts'

test('Давление WS · передышка переживает рестарт, а существующий заражённый остаётся',async()=>{
 const scene=buildScene('training'),w=district('training',scene),id=randomUUID()
 w.players[id]=spawnHero(w,'mechanic')
 Object.assign(w.players[id],{x:1040,y:1000})
 const body:Mob={x:927,y:910,hp:70,cool:0,populationGroup:'14,14',populationSlot:0}
 populate(w,body,'resident')
 const group:PopulationGroup={id:'14,14',cell:'14,14',kind:'residential',budget:2,pending:[1],dormant:[],dead:[],heading:0,fatigue:0}
 w.mobs=[body]
 w.population={version:1,groups:{[group.id]:group},last:0,realMs:0,relief:[{x:927,y:910,level:0,until:2500}]}
 const room=await roomTest(w,5266),leaks:string[]=[]
 try{
  const first=await room.join(id,'',wire=>{if(wire.includes('"population"')||wire.includes('"relief"'))leaks.push(wire)})
  await room.until(()=>(room.read().population!.realMs??0)>=500,'Передышка не сохранена')
  const before=room.read()
  assert.ok(before.population!.realMs!<2500)
  assert.equal(first.world!.mobs.length,1)
  assert.deepEqual(before.population!.groups[group.id].pending,[1])
  await room.restart()
  const next=await room.join(id,'',wire=>{if(wire.includes('"population"')||wire.includes('"relief"'))leaks.push(wire)})
  assert.equal(next.world!.mobs[0].uid,body.uid)
  await room.until(()=>next.world!.mobs.length===2,'Отложенный заражённый не появился')
  assert.ok(next.world!.mobs.some(m=>m.uid===body.uid&&m.hp===70))
  assert.deepEqual(leaks,[])
 }finally{await room.dispose()}
})
