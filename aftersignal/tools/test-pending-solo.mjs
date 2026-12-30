import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district,spawnHero} from '../sim.ts'
import {populationStep} from '../infected/population.ts'
import {emit} from '../sound/events.ts'
import {buildScene} from '../worldgen/loader.ts'
import {playtest} from './playtest.mjs'

const scene=buildScene('training'),world=district('training',scene),id=randomUUID()
const player=world.players[id]=spawnHero(world,'mechanic')
Object.assign(player,{x:1500,y:1500});world.mobs=[];world.settlement.day={rain:0,tempC:16}
const group={id:'16,15',cell:'16,15',kind:'sparse',budget:2,pending:[0,1],dormant:[],dead:[],heading:0,fatigue:0,
 pendingMembers:{'0':{x:1077,y:998,level:0,place:'resident'},'1':{x:1103,y:996,level:0,place:'resident'}}}
world.population={version:1,groups:{[group.id]:group},last:0}
world.t=1;emit(world,{x:1074,y:991.325,level:0,type:'glass',radius:32,t:1});populationStep(world)
assert.equal(group.pendingMembers['0'].goal?.seq,1)
assert.equal(group.pendingMembers['1'].goal,undefined)
Object.assign(player,{x:1080,y:1020})
await playtest({world,port:5276},async({open,read})=>{
 const view=await open('pending-solo',id,{enter:false}),leaks=[]
 view.page.on('websocket',socket=>socket.on('framereceived',({payload})=>{
  const packet=JSON.parse(payload.toString())
  if(packet.population!==undefined||packet.mobs?.some(m=>m.populationSlot!==undefined||m.remoteGoal!==undefined||m.heard!==undefined))leaks.push(packet)
 }))
 await view.enter()
 await view.wait(()=>{
  const saved=read(),g=saved.population?.groups[group.id]
  return g&&g.pending.length===0&&saved.mobs.filter(m=>m.populationGroup===group.id).length===2
 },'индивидуальное появление',20000)
 const saved=read(),members=saved.mobs.filter(m=>m.populationGroup===group.id)
 assert.equal(new Set(members.map(m=>m.uid)).size,2)
 assert.equal(new Set(members.map(m=>m.populationSlot)).size,2)
 assert.deepEqual(leaks,[])
 await view.shot('pending-solo')
 console.log('Два участника резерва · одиночный запуск, независимые слоты и закрытая память')
})
