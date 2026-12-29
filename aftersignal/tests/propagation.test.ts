import assert from 'node:assert/strict'
import test from 'node:test'
import {emit,newCues} from '../sound/events.ts'
import {propagate} from '../sound/propagation.ts'
import {worldFrame,commonFrame} from '../inventory/public.ts'
import {floorOf} from '../interiors/layout.ts'
import {pointOf,setOpen} from '../worldgen/scene.ts'
import {distance} from '../worldgen/spatial.ts'
import {scene,ward} from './ward.ts'

test('Акустика участка · при открытии боковой двери меняется направление выстрела',()=>{
 const {w,p,q}=ward()
 const plan=scene.plans.get(w.sites[3].plan!)!
 const heavy=floorOf(scene,plan)!.walls.find(e=>e.heavy)!
 const side=plan.walls.find(e=>e.kind==='door'&&e.a.y===975)!
 Object.assign(p,{x:1013.7,y:971})
 Object.assign(q,{x:1010,y:966})
 const shot={x:p.x,y:p.y,type:'shot',t:w.t,radius:58,emitter:'p'}
 const closed=propagate(w,p,q,58)!
 assert.equal(closed.gate,heavy.id)
 assert.equal(closed.loss,15)
 assert.ok(distance(closed,pointOf(heavy))<.01)
 assert.equal(propagate(w,p,q,22),undefined)
 emit(w,shot)
 const collect=newCues()
 const frame=()=>JSON.parse(worldFrame(w,'q'))
 const first=collect(frame().events)
 assert.equal(first.length,1)
 assert.equal(first[0].indirect,true)
 assert.equal(first[0].emitter,undefined)
 assert.equal(commonFrame(w).includes('"events"'),false)
 assert.ok(distance(first[0],pointOf(heavy))<.01)
 setOpen(w,side,true)
 const opened=propagate(w,p,q,22)!
 assert.equal(opened.gate,side.id)
 assert.equal(opened.loss,4)
 assert.ok(opened.cost<closed.cost)
 assert.equal(collect(frame().events).length,0)
 emit(w,shot)
 const [second]=collect(frame().events)
 assert.ok(distance(second,pointOf(side))<.01)
 assert.equal(second.loss,4)
 assert.equal(JSON.parse(worldFrame(w,'p')).events[0].cost,0)
})

test('Акустика больницы · дальность, обход стены, лестница и дождь на улице',()=>{
 const {w}=ward()
 const a={x:1103,y:996.5},b={x:1103,y:998.5}
 assert.equal(propagate(w,a,b,9),undefined)
 assert.equal(propagate(w,a,b,10)?.cost,9)
 const detour=propagate(w,{...a,x:1101},{...b,x:1101},13)!
 assert.ok(detour.cost>11&&detour.cost<12)
 assert.equal(detour.x,1103)
 const f=floorOf(scene,scene.plans.get(w.sites[4].plan!))!
 const step=f.fixtures.find(v=>v.link)!.stand
 assert.equal(propagate(w,step,{...step,level:1},4)?.cost,3)
 const outside={x:900,y:911},near={x:904,y:911}
 assert.equal(propagate(w,outside,near,5)?.cost,4)
 w.settlement.day={rain:1,tempC:16}
 assert.equal(propagate(w,outside,near,5),undefined)
 assert.equal(propagate(w,outside,near,8)?.cost,7)
 assert.equal(propagate(w,a,b,10)?.cost,9)
})
