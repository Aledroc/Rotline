import test from 'node:test'
import assert from 'node:assert/strict'
import {emit,newCues,stereo} from '../sound/events.ts'
import {samples,texture} from '../sound/contact.ts'
import {fresh} from '../sim.ts'
import {restore} from '../persistence.ts'

test('Звук • событие один раз у каждого клиента, второй звук на том же тике и перезапуск',()=>{
 const w=fresh(),a=newCues(),b=newCues()
 const pos={x:1,y:2,t:0,type:'use'}
 emit(w,pos)
 assert.equal(a(w.events).length,1)
 assert.equal(a(w.events).length,0)
 emit(w,{...pos,action:'drink'})
 assert.equal(a(w.events).length,1)
 assert.equal(b(w.events).length,2)
 const next=restore(w,'')
 emit(next,{...pos,action:'mend'})
 for(const get of [a,b]){
  const delta=get(next.events)
  assert.equal(delta.length,1)
  assert.equal(delta[0].action,'mend')
 }
 assert.equal(texture(w.events[1]),'water')
 assert.equal(texture(next.events[2]),'rustle')
})
test('Контакты • панорама в координатах камеры, конечные моноимпульсы и вариативность',()=>{
 assert.ok(stereo(2,2,0)>.99)
 assert.ok(Math.abs(stereo(2,2,1))<.01)
 assert.ok(stereo(2,2,2)<-.99)
 assert.equal(stereo(0,0,3),0)
 for(const kind of ['shot','step','crack','hurt','hit','latch','scrape','radio','motor','glass','water','tool','rustle'] as const){
  const first=samples(kind,0,48000)
  for(let n=1;n<6;n++){
   const data=samples(kind,n,48000)
   assert.ok(data.some(v=>Math.abs(v)>.007))
   assert.ok(data.every(v=>Number.isFinite(v)))
   assert.notDeepEqual(data,first)
   assert.ok(Math.abs(data.at(-1)!)<.002)
  }
 }
})
