import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district,spawnHero} from '../sim.ts'
import {populate} from '../infected/origin.ts'
import {floorOf} from '../interiors/layout.ts'
import {emit} from '../sound/events.ts'
import {buildScene} from '../worldgen/loader.ts'
import {traversable} from '../worldgen/scene.ts'
import {playtest} from './playtest.mjs'

const scene=buildScene('training'),world=district('training',scene),id=randomUUID()
const plan=scene.plans.get(world.sites[4].plan),stair=floorOf(scene,plan).fixtures.find(v=>v.link)
const p=world.players[id]=spawnHero(world,'mechanic')
const spot=[[1.5,0],[-1.5,0],[0,1.5],[0,-1.5]].map(([x,y])=>({
 x:stair.stand.x+x,y:stair.stand.y+y,level:0
})).find(q=>traversable(scene,world,stair.stand,q))
assert.ok(spot)
Object.assign(p,spot)
const mob={...stair.stand,level:1,hp:73,cool:0,arms:[12,0]}
populate(world,mob,'resident');world.mobs=[mob]
const root=mob.lootRoot,items=[...world.store.roots[root].contents]
emit(world,{...stair.stand,type:'glass',radius:32,t:world.t})
await playtest({world,port:5272},async({open,read})=>{
 const view=await open('stairs',id)
 await view.wait((me,w)=>w.mobs[0]?.level===0,'переход заражённого по лестнице')
 assert.equal(view.world.mobs[0].heard,undefined)
 assert.equal(view.world.mobs[0].remoteGoal,undefined)
 await view.shot('infected-stairs')
 const saved=read(),body=saved.mobs[0]
 assert.equal(body.uid,mob.uid)
 assert.equal(body.level,0)
 assert.deepEqual(body.arms,[12,0])
 assert.equal(saved.store.roots[root].where.level,0)
 assert.deepEqual(saved.store.roots[root].contents,items)
 console.log('Лестница · заражённый перешёл на этаж игрока, имущество сохранено')
})
