import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district,spawnHero} from '../sim.ts'
import {populate} from '../infected/origin.ts'
import {floorOf} from '../interiors/layout.ts'
import {emit} from '../sound/events.ts'
import {hear} from '../sound/propagation.ts'
import {buildScene} from '../worldgen/loader.ts'
import {cellId} from '../worldgen/spatial.ts'
import {playtest} from './playtest.mjs'

const scene=buildScene('training'),world=district('training',scene),id=randomUUID()
const plan=scene.plans.get(world.sites[4].plan),stair=floorOf(scene,plan).fixtures.find(v=>v.link)
const player=world.players[id]=spawnHero(world,'mechanic')
Object.assign(player,{x:1077,y:998.28,level:1})
const mob={...stair.stand,hp:73,cool:0,populationSlot:0,arms:[12,0]}
const cell=cellId(mob);mob.populationGroup=cell;populate(world,mob,'resident');mob.form='ordinary'
world.mobs=[mob];world.population={version:1,groups:{[cell]:{
 id:cell,cell,kind:'residential',budget:1,pending:[],dormant:[],dead:[],heading:0,fatigue:0
}},last:0}
const root=mob.lootRoot,items=[...world.store.roots[root].contents]
emit(world,{x:player.x,y:player.y,level:1,type:'glass',radius:58,t:world.t})
const arrival=hear(world,world.events[0],mob)
assert.equal(arrival.steps?.length,3)
const door=arrival.steps[1].gate
await playtest({world,port:5275},async({open,read})=>{
 const view=await open('after-stairs',id,{enter:false}),leaks=[]
 view.page.on('websocket',socket=>socket.on('framereceived',({payload})=>{
  const packet=JSON.parse(payload.toString())
  if(packet.mobs?.some(m=>m.heard!==undefined||m.remoteGoal!==undefined||m.remoteConsumed!==undefined)||
   packet.events?.some(e=>e.steps!==undefined))leaks.push(packet)
 }))
 await view.enter()
 await view.wait((me,w)=>w.mobs[0]?.level===1&&w.geo?.changes[door]?.broken,'лестница и дверь на новом этаже',30000)
 const saved=read(),body=saved.mobs[0]
 assert.equal(body.uid,mob.uid)
 assert.equal(saved.store.roots[root].where.level,1)
 assert.deepEqual(saved.store.roots[root].contents,items)
 assert.deepEqual(leaks,[])
 await view.shot('infected-after-stairs')
 console.log('Лестница и дверь на новом этаже · сохранённое имущество и закрытая память')
})
