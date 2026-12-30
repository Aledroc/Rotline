import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district,spawnHero} from '../sim.ts'
import {populate} from '../infected/origin.ts'
import {floorOf} from '../interiors/layout.ts'
import {emit} from '../sound/events.ts'
import {buildScene} from '../worldgen/loader.ts'
import {cellId} from '../worldgen/spatial.ts'
import {playtest} from './playtest.mjs'

const scene=buildScene('training'),world=district('training',scene),id=randomUUID()
const plan=scene.plans.get(world.sites[4].plan),stair=floorOf(scene,plan).fixtures.find(v=>v.link)
const upper=scene.plans.get(stair.link.find(key=>scene.plans.get(key)?.level===1))
const doors=floorOf(scene,upper).walls.filter(v=>v.id.endsWith('/partition/2')||v.id.endsWith('/partition/17'))
assert.equal(doors.length,2)
const player=world.players[id]=spawnHero(world,'mechanic')
Object.assign(player,{x:stair.stand.x+1.5,y:stair.stand.y,level:0})
const mob={x:1077,y:998.28,level:1,hp:73,cool:0,populationSlot:0,arms:[12,0]}
const cell=cellId(mob);mob.populationGroup=cell;populate(world,mob,'resident');mob.form='ordinary'
world.mobs=[mob];world.population={version:1,groups:{[cell]:{
 id:cell,cell,kind:'residential',budget:1,pending:[],dormant:[],dead:[],heading:0,fatigue:0
}},last:0}
const root=mob.lootRoot,items=[...world.store.roots[root].contents]
emit(world,{x:player.x,y:player.y,level:0,type:'glass',radius:58,t:world.t})
await playtest({world,port:5274},async({open,read})=>{
 const view=await open('sound-route',id,{enter:false}),leaks=[]
 view.page.on('websocket',socket=>socket.on('framereceived',({payload})=>{
  const packet=JSON.parse(payload.toString())
  if(packet.mobs?.some(m=>m.heard!==undefined||m.remoteGoal!==undefined||m.remoteConsumed!==undefined)||
   packet.events?.some(e=>e.steps!==undefined))leaks.push(packet)
 }))
 await view.enter()
 await view.wait((me,w)=>w.mobs[0]?.level===0,'две двери и лестница',30000)
 const saved=read(),body=saved.mobs[0]
 assert.ok(doors.every(door=>saved.geo.changes[door.id]?.broken))
 assert.equal(body.uid,mob.uid)
 assert.equal(saved.store.roots[root].where.level,0)
 assert.deepEqual(saved.store.roots[root].contents,items)
 assert.deepEqual(leaks,[])
 await view.shot('infected-sound-route')
 console.log('Две двери и лестница · физический проход, сохранённое имущество и закрытая память')
})
