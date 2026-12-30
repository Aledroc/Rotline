import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district,spawnHero} from '../sim.ts'
import {floorOf} from '../interiors/layout.ts'
import {emit} from '../sound/events.ts'
import {buildScene} from '../worldgen/loader.ts'
import {setOpen} from '../worldgen/scene.ts'
import {cellId} from '../worldgen/spatial.ts'
import {playtest} from './playtest.mjs'

const scene=buildScene('training'),world=district('training',scene),id=randomUUID()
const player=world.players[id]=spawnHero(world,'mechanic')
Object.assign(player,{x:1500,y:1500});world.mobs=[];world.settlement.day={rain:0,tempC:16}
const lower=scene.plans.get(world.sites[4].plan),stair=floorOf(scene,lower).fixtures.find(v=>v.link)
const upper=scene.plans.get(stair.link.find(key=>scene.plans.get(key)?.level===1))
const door=floorOf(scene,upper).walls.find(v=>v.id.endsWith('/partition/17'))
setOpen(world,door,true)
const point={x:1074.3,y:994.9,level:1},cell=cellId(point)
const group={id:cell,cell,kind:'residential',budget:1,pending:[0],dormant:[],dead:[],heading:0,fatigue:0,
 pendingMembers:{'0':{...point,place:4}}}
world.population={version:1,groups:{[cell]:group},last:0};world.t=499
emit(world,{x:stair.stand.x+1.5,y:stair.stand.y,level:0,type:'glass',radius:58,t:world.t})
await playtest({world,port:5279},async({open,read})=>{
 const view=await open('pending-portals',id,{enter:false}),leaks=[]
 view.page.on('websocket',socket=>socket.on('framereceived',({payload})=>{
  const packet=JSON.parse(payload.toString())
  if(packet.population!==undefined||packet.mobs?.some(m=>m.populationSlot!==undefined||m.remoteGoal!==undefined))leaks.push(packet)
 }))
 await view.enter()
 await view.wait(()=>read().population?.groups[cell]?.pendingMembers?.['0']?.goal?.nextLevel===0,'переход к лестнице',20000)
 const saved=read(),member=saved.population.groups[cell].pendingMembers['0']
 assert.equal(member.level,1)
 assert.equal(member.goal.gate,stair.id)
 assert.ok(member.entry)
 assert.deepEqual(leaks,[])
 await view.shot('pending-portals')
 console.log('Резерв · открытый проём, личная цель и закрытая память в игре')
})
