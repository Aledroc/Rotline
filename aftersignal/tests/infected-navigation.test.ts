import assert from 'node:assert/strict'
import test from 'node:test'
import {direction} from '../infected/navigation.ts'
import {floorOf} from '../interiors/layout.ts'
import {move,type Mob} from '../sim.ts'
import {setOpen,traversable} from '../worldgen/scene.ts'
import {distance} from '../worldgen/spatial.ts'
import {scene,ward} from './ward.ts'

test('Маршрут заражённого · обход стены, закрытие и повторное открытие двери',()=>{
 const {w}=ward(0)
 const plan=scene.plans.get(w.sites[4].plan!)!
 const door=floorOf(scene,plan)!.walls.find(e=>e.id.endsWith('/partition/13'))!
 const z:Mob={x:1101,y:996.5,hp:100,cool:0},target={x:1101,y:999}
 setOpen(w,door,true)
 assert.equal(traversable(scene,w,z,target),false)
 function run(count:number){
  for(let i=0;i<count;i++){
   w.t++
   const before={...z},d=direction(w,z,target)
   if(d)move(w,z,d,2)
   assert.ok(traversable(scene,w,before,z),'маршрут пересёк преграду')
  }
 }
 run(8)
 setOpen(w,door,false)
 run(60)
 assert.ok(z.y<997.5)
 setOpen(w,door,true)
 run(200)
 assert.ok(distance(z,target)<.2)
})

test('Общий маршрут · каждая особь проверяет свой проход после изменения двери',()=>{
 const {w}=ward(0)
 const plan=scene.plans.get(w.sites[4].plan!)!
 const door=floorOf(scene,plan)!.walls.find(e=>e.id.endsWith('/partition/13'))!
 const group:Mob[]=Array.from({length:12},(_,i)=>({x:1101+i*.001,y:996.5,hp:100,cool:0}))
 const target={x:1101,y:999}
 setOpen(w,door,true)
 for(const m of group)assert.ok(direction(w,m,target))
 setOpen(w,door,false)
 for(let i=0;i<80;i++){
  w.t++
  for(const m of group){
   const before={...m},d=direction(w,m,target)
   if(d)move(w,m,d,2)
   assert.ok(traversable(scene,w,before,m))
   assert.ok(m.y<997.5)
  }
 }
 setOpen(w,door,true)
 for(let i=0;i<180;i++){
  w.t++
  for(const m of group){const d=direction(w,m,target);if(d)move(w,m,d,2)}
 }
 assert.ok(group.every(m=>distance(m,target)<.2))
})
