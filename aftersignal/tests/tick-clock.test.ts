import test from 'node:test'
import assert from 'node:assert/strict'
import {nextTick} from '../tick-clock.ts'

test('20 Гц · опоздания таймера не накапливаются',()=>{
 let deadline=50
 for(let i=1;i<=200;i++){
  const actual=Math.ceil(deadline/15.625)*15.625
  deadline=nextTick(deadline,actual+4,50)
  assert.equal(deadline,(i+1)*50)
 }
})

test('После паузы нет серии мгновенных тиков',()=>{
 const resumed=nextTick(50,2000,50)
 assert.equal(resumed,2025)
 assert.equal(nextTick(resumed,2026,50),2075)
})
