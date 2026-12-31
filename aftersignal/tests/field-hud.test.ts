import {test} from 'node:test'
import assert from 'node:assert/strict'
import {reserveState} from '../hud/field.ts'
test('survival reserve warnings use explicit thresholds inclusive at the danger boundary',()=>{
 assert.equal(reserveState(30,30),'low')
 assert.equal(reserveState(31,30),'warn')
 assert.equal(reserveState(45,30),'warn')
 assert.equal(reserveState(46,30),'good')
 assert.equal(reserveState(10,10),'low')
 assert.equal(reserveState(100,35),'good')
})
