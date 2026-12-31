import test from 'node:test'
import assert from 'node:assert/strict'
import {heldRepeatEpoch} from '../input/held-repeat.ts'
const held=new Set(['KeyA','KeyD','ShiftLeft','KeyC','KeyZ'])
test('soft menu clear retains only accepted physical holds; fresh press and keyup delimit resume',()=>{
 const epoch=heldRepeatEpoch(held)
 assert.equal(epoch.mayResume('KeyD','KeyD'),false)
 epoch.fresh('ArrowRight','KeyD')
 assert.equal(epoch.mayResume('ArrowRight','KeyD'),true)
 assert.equal(epoch.mayResume('KeyD','KeyD'),false)
 assert.equal(epoch.mayResume('ArrowRight','KeyA'),false)
 epoch.fresh('KeyE','KeyE')
 assert.equal(epoch.mayResume('KeyE','KeyE'),false)
 epoch.release('ArrowRight')
 assert.equal(epoch.mayResume('ArrowRight','KeyD'),false)
 epoch.fresh('ArrowRight','KeyD')
 assert.equal(epoch.mayResume('ArrowRight','KeyD'),true)
})
test('disconnect, visibility or blur reset never treats ongoing native repeat as fresh input',()=>{
 const epoch=heldRepeatEpoch(held)
 epoch.fresh('KeyA','KeyA');epoch.fresh('ShiftRight','ShiftLeft')
 epoch.reset()
 assert.equal(epoch.mayResume('KeyA','KeyA'),false)
 assert.equal(epoch.mayResume('ShiftRight','ShiftLeft'),false)
 epoch.release('KeyA');epoch.fresh('KeyA','KeyA')
 assert.equal(epoch.mayResume('KeyA','KeyA'),true)
 assert.equal(epoch.mayResume('ShiftRight','ShiftLeft'),false)
})
