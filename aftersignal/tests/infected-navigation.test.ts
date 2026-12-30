import assert from 'node:assert/strict'
import test from 'node:test'
import {direction} from '../infected/navigation.ts'
import {floorOf} from '../interiors/layout.ts'
import {move,type Mob} from '../sim.ts'
import {change,geometryRevision,passageRevision,setOpen,traversable} from '../worldgen/scene.ts'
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

test('Общий маршрут · соседи в четырёх метрах проверяют собственный проход',()=>{
 const {w}=ward(0)
 const plan=scene.plans.get(w.sites[4].plan!)!
 const door=floorOf(scene,plan)!.walls.find(e=>e.id.endsWith('/partition/13'))!
 const group:Mob[]=Array.from({length:12},(_,i)=>({x:1100.2+i*.25,y:996.5,hp:100,cool:0}))
 const target={x:1101,y:999}
 setOpen(w,door,true)
 for(const mob of group)assert.ok(direction(w,mob,target))
 setOpen(w,door,false)
 function advance(n:number){
  for(let i=0;i<n;i++){
   w.t++
   for(const mob of group){
    const before={...mob},d=direction(w,mob,target)
    if(d)move(w,mob,d,2)
    assert.ok(traversable(scene,w,before,mob),'чужой маршрут пересёк преграду')
   }
  }
 }
 advance(80)
 assert.ok(group.every(mob=>mob.y<997.5))
 setOpen(w,door,true)
 advance(240)
 assert.ok(group.every(mob=>distance(mob,target)<.3))
})

test('Общий маршрут · изменение двери в том же тике сбрасывает кэш геометрии',()=>{
 const {w}=ward(0)
 const plan=scene.plans.get(w.sites[4].plan!)!
 const door=floorOf(scene,plan)!.walls.find(e=>e.id.endsWith('/partition/13'))!
 const target={x:1101,y:999}
 const before:Mob={x:1101,y:996.5,hp:100,cool:0}
 const after:Mob={x:1101.13,y:996.5,hp:100,cool:0}
 setOpen(w,door,false)
 direction(w,before,target)
 setOpen(w,door,true)
 assert.ok(direction(w,after,target),'открытая дверь должна учитываться сразу')
 for(let i=0;i<220;i++){
  w.t++
  const start={...after},d=direction(w,after,target)
  if(d)move(w,after,d,2)
  assert.ok(traversable(scene,w,start,after))
 }
 assert.ok(distance(after,target)<.3)
})

test('Проходимость · повреждения сохраняются без сброса до изменения прохода',()=>{
 const {w}=ward(0)
 const plan=scene.plans.get(w.sites[4].plan!)!
 const door=floorOf(scene,plan)!.walls.find(e=>e.id.endsWith('/partition/13'))!
 const originalPassage=passageRevision(w),originalGeometry=geometryRevision(w)
 change(w,door.id,{doorDamage:10,strength:3})
 assert.equal(passageRevision(w),originalPassage)
 assert.equal(geometryRevision(w),originalGeometry+1)
 assert.equal(w.geo!.changes[door.id].doorDamage,10)
 change(w,door.id,{doorDamage:20})
 assert.equal(passageRevision(w),originalPassage)
 change(w,door.id,{broken:true})
 assert.equal(passageRevision(w),originalPassage+1)
 change(w,door.id,{broken:true,doorDamage:30})
 assert.equal(passageRevision(w),originalPassage+1)
 for(const patch of [{open:true},{curtain:true},{unlocked:true}]){
  const before=passageRevision(w)
  change(w,door.id,patch)
  assert.equal(passageRevision(w),before+1)
 }
 const before=passageRevision(w)
 change(w,door.id,{open:undefined})
 assert.equal(passageRevision(w),before+1)
})

test('Проходимость · внешний вход учитывает состояние участка',()=>{
 const {w}=ward(0)
 const site=w.sites[3],plan=scene.plans.get(site.plan!)!,door=scene.byEntry.get(plan.entry!)!
 setOpen(w,door,true)
 const before=passageRevision(w)
 // Compatibility with a site whose legacy open flag differs from its patch.
 site.open=false
 setOpen(w,door,true)
 assert.ok(passageRevision(w)>before)
 assert.equal(site.open,true)
})
