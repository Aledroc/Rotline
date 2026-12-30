import assert from 'node:assert/strict'
import test from 'node:test'
import {floorOf} from '../interiors/layout.ts'
import {tick,type Mob} from '../sim.ts'
import {restore} from '../persistence.ts'
import {change,isOpen,pointOf,setOpen} from '../worldgen/scene.ts'
import {offset} from '../worldgen/shape.ts'
import {emit} from '../sound/events.ts'
import {worldFrame} from '../inventory/public.ts'
import {distance} from '../worldgen/spatial.ts'
import {scene,ward} from './ward.ts'

test('Преграда · удары по услышанной двери сохраняются, чужая дверь не ломается',()=>{
 const {w,p,inputs}=ward(1)
 Object.assign(p,{x:930,y:910})
 const plan=scene.plans.get(w.sites[4].plan!)!
 const door=floorOf(scene,plan)!.walls.find(e=>e.id.endsWith('/partition/13'))!
 const at=pointOf(door),z:Mob={x:at.x,y:at.y-1,hp:100,cool:0,
  heard:{...at,until:500,seq:1,gate:door.id}}
 w.mobs=[z]
 for(let i=0;i<20;i++)tick(w,inputs)
 assert.equal(w.geo!.changes[door.id]?.doorDamage,undefined)
 const publicMob=JSON.parse(worldFrame(w,'p')).mobs[0]
 assert.equal(publicMob.bashing,true)
 assert.equal(publicMob.doorAttack,undefined)
 tick(w,inputs)
 assert.equal(w.geo!.changes[door.id]?.doorDamage,1)
 assert.ok(w.events.some(e=>e.type==='bash'))
 const restored=restore(JSON.parse(JSON.stringify(w)),'training',scene)
 restored.players.p.online=true
 assert.equal(restored.geo!.changes[door.id].doorDamage,1)
 for(let i=0;i<95;i++)tick(restored,inputs)
 assert.equal(restored.geo!.changes[door.id].broken,true)
 assert.ok(isOpen(restored,door))
 assert.equal(restored.geo!.changes[door.id].strength,undefined)
})

test('Преграда убежища · предупреждение и двадцать секунд до разрушения',()=>{
 const {w,p,inputs}=ward(1)
 Object.assign(p,{x:930,y:910})
 const plan=scene.plans.get(w.sites[0].plan!)!
 const door=plan.walls.find(e=>e.id===plan.entry)!
 const other=plan.walls.find(e=>e.kind==='door'&&e.id!==door.id)!
 assert.ok(other)
 change(w,other.id,{broken:true,open:true})
 const at=pointOf(door),position=offset(at,door.normal!,-.9)
 const z:Mob={...position,hp:100,cool:0,heard:{...at,until:1000,seq:1,gate:door.id}}
 w.mobs=[z]
 for(let i=0;i<21;i++)tick(w,inputs)
 assert.ok(p.notice?.text.includes('дверь убежища'))
 const warning=w.geo!.changes[plan.id].doorWarning!
 while(w.t<warning+399)tick(w,inputs)
 assert.equal(w.geo!.changes[door.id].broken,undefined)
 while(w.t<warning+430&&!w.geo!.changes[door.id].broken)tick(w,inputs)
 assert.equal(w.geo!.changes[door.id].broken,true)
 assert.ok(isOpen(w,door))
})

test('Преграда убежища · первая дверь не получает задержку последней двери',()=>{
 const {w,p,inputs}=ward(1)
 Object.assign(p,{x:930,y:910})
 const plan=scene.plans.get(w.sites[0].plan!)!
 const doors=plan.walls.filter(e=>e.kind==='door')
 assert.ok(doors.length>=2)
 const door=doors.find(e=>e.id===plan.entry)!,at=pointOf(door)
 const z:Mob={...offset(at,door.normal!,-.9),hp:100,cool:0,heard:{...at,until:500,seq:1,gate:door.id}}
 w.mobs=[z]
 for(let i=0;i<120&&!w.geo!.changes[door.id]?.broken;i++)tick(w,inputs)
 assert.equal(w.geo!.changes[door.id]?.broken,true)
 assert.ok(w.t-w.geo!.changes[plan.id].doorWarning!<400)
 assert.ok(doors.some(e=>e.id!==door.id&&!w.geo!.changes[e.id]?.broken))
})

test('Преграда · выстрел за закрытой дверью приводит к ударам по ней',()=>{
 const {w,p,inputs}=ward(1)
 const plan=scene.plans.get(w.sites[4].plan!)!
 const door=floorOf(scene,plan)!.walls.find(e=>e.id.endsWith('/partition/13'))!
 Object.assign(p,{x:1103,y:998.5})
 const z:Mob={x:1103,y:996.5,hp:100,cool:0,form:'ordinary'}
 w.mobs=[z]
 emit(w,{x:p.x,y:p.y,type:'shot',t:w.t,radius:58})
 for(let i=0;i<120&&!w.geo!.changes[door.id]?.broken;i++)tick(w,inputs)
 assert.equal(z.heard?.gate,door.id)
 assert.equal(w.geo!.changes[door.id]?.broken,true)
 assert.ok(isOpen(w,door))
})

test('Преграда · укрепление поглощает удары и сохраняется при перезапуске',()=>{
 const {w,p,inputs}=ward(1)
 Object.assign(p,{x:930,y:910})
 const plan=scene.plans.get(w.sites[4].plan!)!
 const door=floorOf(scene,plan)!.walls.find(e=>e.id.endsWith('/partition/13'))!
 const at=pointOf(door),z:Mob={x:at.x,y:at.y-1,hp:100,cool:0,
  heard:{...at,until:500,seq:1,gate:door.id}}
 w.mobs=[z]
 change(w,door.id,{strength:15})
 for(let i=0;i<21;i++)tick(w,inputs)
 assert.equal(w.geo!.changes[door.id].strength,5)
 assert.equal(w.geo!.changes[door.id].doorDamage,0)
 const next=restore(JSON.parse(JSON.stringify(w)),'training',scene)
 next.players.p.online=true
 for(let i=0;i<30;i++)tick(next,inputs)
 assert.equal(next.geo!.changes[door.id].strength,0)
 assert.equal(next.geo!.changes[door.id].doorDamage,.5)
 for(let i=0;i<120&&!next.geo!.changes[door.id].broken;i++)tick(next,inputs)
 assert.equal(next.geo!.changes[door.id].broken,true)
})

test('AI-01 · новый выстрел после открытия боковой двери меняет маршрут',()=>{
 const {w,p,inputs}=ward(1)
 const plan=scene.plans.get(w.sites[3].plan!)!
 const heavy=floorOf(scene,plan)!.walls.find(e=>e.heavy)!
 const side=plan.walls.find(e=>e.kind==='door'&&e.a.y===975)!
 Object.assign(p,{x:1013.7,y:971})
 const z:Mob={x:1010,y:966,hp:100,cool:0,form:'ordinary'}
 w.mobs=[z]
 const shot=()=>emit(w,{x:p.x,y:p.y,type:'shot',t:w.t,radius:58})
 shot();tick(w,inputs)
 assert.equal(z.heard?.gate,heavy.id)
 setOpen(w,side,true)
 shot()
 for(let i=0;i<140;i++)tick(w,inputs)
 assert.equal(z.heard?.gate,side.id)
 assert.ok(distance(z,pointOf(side))<1)
 assert.equal(w.geo!.changes[heavy.id]?.doorDamage,undefined)
})
