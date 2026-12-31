import test from 'node:test'
import assert from 'node:assert/strict'
import {ward,scene,idle} from './ward.ts'
import {floorOf} from '../interiors/layout.ts'
import {roomOptions,defaultRoomOption,useRoom} from '../interiors/actions.ts'
import {canSleep,action} from '../sim.ts'
import {hour} from '../campaign.ts'
test('Actual hospital cot offers real sleep, furniture story is secondary inspection, E and T reuse one authority',()=>{
 const {w,p}=ward(1),f=floorOf(scene,scene.plans.get(w.sites[4].plan!)!)!,v=f.fixtures.find(v=>v.kind==='cot'&&!v.binding)!;assert.ok(v)
 Object.assign(p,v.stand);assert.ok(canSleep(w,p));const options=roomOptions(w,'p'),sleep=options.find(o=>o.subject===v.id&&o.op==='sleep')!;assert.ok(sleep&&!sleep.reason)
 assert.equal(defaultRoomOption(w,'p',options)?.op,'sleep');assert.ok(!options.some(o=>o.subject===v.id&&o.label.startsWith('Прочитать')))
 assert.ok(useRoom(w,'p',sleep));assert.equal(p.wake,w.t+4*hour);p.wake=0;action(w,'p','KeyT',idle);assert.equal(p.wake,w.t+4*hour)
 p.wake=0;p.food=1;assert.ok(!canSleep(w,p));assert.ok(roomOptions(w,'p').find(o=>o.subject===v.id&&o.op==='sleep')?.reason)
})
