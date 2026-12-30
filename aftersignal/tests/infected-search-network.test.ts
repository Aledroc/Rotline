import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import test from 'node:test'
import {floorOf} from '../interiors/layout.ts'
import {district,spawnHero,type Mob} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {setOpen} from '../worldgen/scene.ts'
import {roomTest} from './room.ts'

test('Поиск WS · скрытая память и продолжение после аварийного рестарта',async()=>{
 const scene=buildScene('training'),w=district('training',scene),id=randomUUID()
 w.players[id]=spawnHero(w,'mechanic')
 Object.assign(w.players[id],{x:930,y:910})
 const plan=scene.plans.get(w.sites[4].plan!)!
 const door=floorOf(scene,plan)!.walls.find(e=>e.id.endsWith('/partition/13'))!
 setOpen(w,door,true)
 const z:Mob={x:1103,y:996,hp:100,cool:0,form:'ordinary',
  sight:{yaw:0,progress:{},last:{x:1103,y:996,level:0,until:200}}}
 w.mobs=[z]
 const room=await roomTest(w,5262),leaks:string[]=[]
 try{
  const first=await room.join(id,'',wire=>{if(wire.includes('"sight"')||wire.includes('"search"'))leaks.push(wire)})
  await room.until(()=>!!room.read().mobs[0].sight?.search,'Поиск не сохранён')
  const before=room.read(),search=before.mobs[0].sight!.search!
  assert.ok(search.until>before.t)
  assert.equal(first.world!.mobs[0].sight,undefined)
  await room.restart()
  const next=await room.join(id,'',wire=>{if(wire.includes('"sight"')||wire.includes('"search"'))leaks.push(wire)})
  await room.until(()=>next.world!.t>before.t+5,'Поиск после перезапуска не продолжился')
  const after=room.read()
  assert.equal(after.mobs[0].sight!.search!.until,search.until)
  assert.ok(after.mobs[0].y>=before.mobs[0].y)
  assert.deepEqual(leaks,[])
 }finally{await room.dispose()}
})
