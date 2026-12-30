import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import test from 'node:test'
import {district,spawnHero} from '../sim.ts'
import type {PopulationGroup} from '../infected/population.ts'
import {floorOf} from '../interiors/layout.ts'
import {emit} from '../sound/events.ts'
import {buildScene} from '../worldgen/loader.ts'
import {setOpen} from '../worldgen/scene.ts'
import {cellId} from '../worldgen/spatial.ts'
import {roomTest} from './room.ts'

test('Резерв WS · открытый проём и личная цель скрыты от двух игроков',async()=>{
 const scene=buildScene('training'),w=district('training',scene),a=randomUUID(),b=randomUUID()
 w.players[a]=spawnHero(w,'mechanic');w.players[b]=spawnHero(w,'medic')
 Object.assign(w.players[a],{x:1500,y:1500});Object.assign(w.players[b],{x:1502,y:1500})
 const lower=scene.plans.get(w.sites[4].plan!)!,stair=floorOf(scene,lower)!.fixtures.find(v=>v.link)!
 const upper=scene.plans.get(stair.link!.find(id=>scene.plans.get(id)?.level===1)!)!
 const door=floorOf(scene,upper)!.walls.find(v=>v.id.endsWith('/partition/17'))!
 setOpen(w,door,true)
 const point={x:1074.3,y:994.9,level:1},id=cellId(point)
 const group:PopulationGroup={id,cell:id,kind:'residential',budget:1,pending:[0],dormant:[],dead:[],heading:0,fatigue:0,
  pendingMembers:{'0':{...point,place:4}}}
 w.mobs=[];w.t=499;w.settlement.day={rain:0,tempC:16};w.population={version:1,groups:{[id]:group},last:0}
 emit(w,{x:stair.stand.x+1.5,y:stair.stand.y,level:0,type:'glass',radius:58,t:w.t})
 const room=await roomTest(w,5278),leaks:string[]=[]
 try{
  const inspect=(wire:string)=>{if(wire.includes('"pendingMembers"')||wire.includes('"population"')||wire.includes('"remoteGoal"'))leaks.push(wire)}
  await room.join(a,'',inspect);await room.join(b,'',inspect)
  await room.until(()=>room.read().population?.groups[id].pendingMembers?.['0'].goal?.nextLevel===0,'Участник не прошёл открытый проём')
  const member=room.read().population!.groups[id].pendingMembers!['0']
  assert.equal(member.level,1)
  assert.equal(member.goal?.gate,stair.id)
  assert.ok(member.entry)
  assert.deepEqual(leaks,[])
 }finally{await room.dispose()}
})
