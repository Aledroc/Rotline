import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import test from 'node:test'
import {floorOf} from '../interiors/layout.ts'
import {district,spawnHero,type Mob} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {change,pointOf} from '../worldgen/scene.ts'
import {roomTest} from './room.ts'

test('Преграда WS · прочность и работа удара переживают аварийный рестарт',async()=>{
 const scene=buildScene('training'),w=district('training',scene),id=randomUUID()
 w.players[id]=spawnHero(w,'mechanic')
 Object.assign(w.players[id],{x:930,y:910})
 const plan=scene.plans.get(w.sites[4].plan!)!
 const door=floorOf(scene,plan)!.walls.find(e=>e.id.endsWith('/partition/13'))!
 const at=pointOf(door),z:Mob={x:at.x,y:at.y-1,hp:100,cool:0,
  heard:{...at,until:500,seq:1,gate:door.id}}
 w.mobs=[z]
 change(w,door.id,{strength:15})
 const room=await roomTest(w,5252)
 try{
  const first=await room.join(id)
  await room.until(()=>first.world!.geo!.changes[door.id]?.strength===5,'Первый удар')
  await room.until(()=>room.read().geo!.changes[door.id]?.strength===5,'Сохранение первого удара')
  await room.restart()
  const second=await room.join(id)
  assert.equal(second.world!.geo!.changes[door.id].strength,5)
  assert.equal(second.world!.geo!.changes[door.id].doorDamage,0)
  await room.until(()=>second.world!.geo!.changes[door.id]?.broken===true,'Разрушение после рестарта')
  const saved=room.read().geo!.changes[door.id]
  assert.equal(saved.strength,0)
  assert.equal(saved.broken,true)
 }finally{await room.dispose()}
})
