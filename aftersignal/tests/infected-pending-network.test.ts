import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import test from 'node:test'
import {district,spawnHero} from '../sim.ts'
import type {PopulationGroup} from '../infected/population.ts'
import {emit} from '../sound/events.ts'
import {buildScene} from '../worldgen/loader.ts'
import {roomTest} from './room.ts'

test('Резерв WS · два игрока не получают личные позиции и цели ожидающих',async()=>{
 const scene=buildScene('training'),w=district('training',scene),a=randomUUID(),b=randomUUID()
 w.players[a]=spawnHero(w,'mechanic');w.players[b]=spawnHero(w,'medic')
 Object.assign(w.players[a],{x:1500,y:1500});Object.assign(w.players[b],{x:1502,y:1500})
 const group:PopulationGroup={id:'3,5',cell:'3,5',kind:'sparse',budget:2,pending:[0,1],dormant:[],dead:[],heading:0,fatigue:0,
  pendingMembers:{'0':{x:250,y:352,level:0,place:'resident'},'1':{x:195,y:352,level:0,place:'resident'}}}
 w.mobs=[];w.t=499;w.settlement.day={rain:0,tempC:16};w.population={version:1,groups:{[group.id]:group},last:0}
 emit(w,{x:280,y:352,level:0,type:'glass',radius:32,t:w.t})
 const room=await roomTest(w,5277),leaks:string[]=[]
 try{
  const inspect=(wire:string)=>{if(wire.includes('"pendingMembers"')||wire.includes('"population"')||
   wire.includes('"populationSlot"')||wire.includes('"remoteGoal"'))leaks.push(wire)}
  await room.join(a,'',inspect);await room.join(b,'',inspect)
  await room.until(()=>room.read().population?.groups[group.id].pendingMembers?.['0'].x===314,'Участник не прошёл к звуку')
  const members=room.read().population!.groups[group.id].pendingMembers!
  assert.equal(members['0'].goal?.seq,1)
  assert.equal(members['1'].x,195)
  assert.equal(members['1'].goal,undefined)
  assert.deepEqual(leaks,[])
 }finally{await room.dispose()}
})
