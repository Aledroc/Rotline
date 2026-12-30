import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import test from 'node:test'
import {district,spawnHero,type Mob} from '../sim.ts'
import {populate} from '../infected/origin.ts'
import type {PopulationGroup} from '../infected/population.ts'
import {floorOf} from '../interiors/layout.ts'
import {emit} from '../sound/events.ts'
import {buildScene} from '../worldgen/loader.ts'
import {cellId} from '../worldgen/spatial.ts'
import {roomTest} from './room.ts'

test('Звук WS · дверь, лестница и вещи переживают два аварийных рестарта',async()=>{
 const scene=buildScene('training'),w=district('training',scene),id=randomUUID()
 const plan=scene.plans.get(w.sites[4].plan!)!
 const stair=floorOf(scene,plan)!.fixtures.find(v=>v.link)!
 const upper=scene.plans.get(stair.link!.find(key=>scene.plans.get(key)?.level===1)!)!
 const door=floorOf(scene,upper)!.walls.find(v=>v.id.endsWith('/partition/17'))!
 const p=w.players[id]=spawnHero(w,'mechanic')
 Object.assign(p,{x:stair.stand.x+1.5,y:stair.stand.y,level:0})
 const body:Mob={x:1077,y:996.72,level:1,hp:73,cool:0,arms:[12,0],populationSlot:0}
 const cell=cellId(body);body.populationGroup=cell;populate(w,body,'resident');body.form='ordinary'
 const group:PopulationGroup={id:cell,cell,kind:'residential',budget:1,pending:[],dormant:[],dead:[],heading:0,fatigue:0}
 w.mobs=[body];w.population={version:1,groups:{[cell]:group},last:0}
 const root=body.lootRoot!,items=[...w.store!.roots[root].contents]
 emit(w,{x:p.x,y:p.y,level:0,type:'glass',radius:58,t:w.t})
 const room=await roomTest(w,5273),leaks:string[]=[]
 try{
  const inspect=(wire:string)=>{
   const packet=JSON.parse(wire)
   if(packet.mobs?.some((m:Record<string,unknown>)=>m.heard!==undefined||m.remoteGoal!==undefined||m.remoteConsumed!==undefined)||
    packet.events?.some((e:Record<string,unknown>)=>e.steps!==undefined))leaks.push(wire)
  }
  await room.join(id,'',inspect)
  await room.until(()=>!!room.read().geo?.changes[door.id]?.doorDamage,'Дверь не повреждается')
  const before=room.read(),first=before.mobs[0]
  assert.equal(first.heard?.steps?.length,2)
  await room.restart()
  await room.join(id,'',inspect)
  await room.until(()=>room.read().mobs[0]?.level===0,'Цепочка не довела до лестницы')
  await room.restart()
  await room.join(id,'',inspect)
  const saved=room.read(),restored=saved.mobs[0]
  assert.equal(restored.uid,body.uid)
  assert.equal(restored.level,0)
  assert.deepEqual(restored.arms,[12,0])
  assert.equal(saved.geo!.changes[door.id].broken,true)
  assert.equal(saved.store!.roots[root].where?.level,0)
  assert.deepEqual(saved.store!.roots[root].contents,items)
  assert.equal(restored.remoteConsumed,1)
  assert.deepEqual(leaks,[])
 }finally{await room.dispose()}
})
