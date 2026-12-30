import assert from 'node:assert/strict'
import test from 'node:test'
import {floorOf} from '../interiors/layout.ts'
import {search} from '../infected/search.ts'
import {worldFrame} from '../inventory/public.ts'
import {restore} from '../persistence.ts'
import {tick,type Mob} from '../sim.ts'
import {setOpen,traversable} from '../worldgen/scene.ts'
import {scene,ward} from './ward.ts'

function fixture(){
 const setup=ward(1),{w,p}=setup
 Object.assign(p,{x:930,y:910})
 const plan=scene.plans.get(w.sites[4].plan!)!
 const door=floorOf(scene,plan)!.walls.find(e=>e.id.endsWith('/partition/13'))!
 const z:Mob={x:1103,y:996,hp:100,cool:0,form:'ordinary',
  sight:{yaw:0,progress:{},last:{x:1103,y:996,level:0,until:200}}}
 w.mobs=[z]
 return {...setup,z,door}
}

test('Поиск · доступный соседний выход, сохранение и завершение без знания позиции игрока',()=>{
 const {w,p,z,door,inputs}=fixture()
 setOpen(w,door,true)
 tick(w,inputs)
 const state=z.sight!.search!
 assert.ok(state.until-w.t>=160&&state.until-w.t<=300)
 assert.ok(state.points.length>0)
 assert.ok(state.points[0].y>997.5)
 assert.equal(JSON.parse(worldFrame(w,'p')).mobs[0].sight,undefined)
 const restored=restore(JSON.parse(JSON.stringify(w)),'training',scene)
 restored.players.p.online=true
 const body=restored.mobs[0]
 assert.deepEqual(body.sight!.search,state)
 Object.assign(p,{x:800,y:800}) // moving the unseen player cannot move the search target
 assert.deepEqual(search(w,z),state.points[0])
 let crossed=false
 for(let i=0;i<38;i++){
  const before={...body};tick(restored,inputs)
  assert.ok(traversable(scene,restored,before,body))
  crossed||=body.y>997.5
 }
 assert.ok(crossed,'заражённый проверил доступный выход')
 while(restored.t<state.until)tick(restored,inputs)
 assert.equal(body.sight!.search,undefined)
 assert.equal(body.sight!.last,undefined)
})

test('Поиск · закрытие прохода и повторное обнаружение меняют поведение',()=>{
 const {w,p,z,door,inputs}=fixture()
 setOpen(w,door,true)
 tick(w,inputs)
 assert.ok(z.sight!.search!.points[0].y>997.5)
 setOpen(w,door,false)
 for(let i=0;i<30;i++){
  const before={...z};tick(w,inputs)
  assert.ok(traversable(scene,w,before,z))
  assert.ok(z.y<997.5)
 }
 assert.ok(z.sight!.search!.next>0)
 Object.assign(p,{x:z.x+2,y:z.y,level:0})
 z.sight!.yaw=0
 for(let i=0;i<50&&z.sight!.search;i++)tick(w,inputs)
 assert.equal(z.sight!.search,undefined)
 assert.equal(z.sight!.last?.x,p.x)
})

test('Поиск · дальняя последняя точка не исчезает через десять секунд',()=>{
 const {w,z}=fixture()
 z.sight!.last={x:1096,y:996,level:0,until:200}
 w.t=201
 assert.deepEqual(search(w,z),z.sight!.last)
 assert.equal(z.sight!.search,undefined)
})
